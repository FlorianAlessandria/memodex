/* Mémodex — accès direct à Google Drive.
   Sert dès que le site est publié (https) et que config.js contient l'identifiant Google.
   Imite la petite partie de l'API « dossier » du navigateur dont Mémodex a besoin. */
'use strict';
window.MemodexDrive = (function () {
  const CLIENT = (window.MEMODEX_GOOGLE_CLIENT_ID || '').trim();
  const actif = () => !!CLIENT && /^https?:$/.test(location.protocol);
  const API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  const DOSSIER = 'application/vnd.google-apps.folder';
  let jeton = null, expire = 0, client = null, attente = null;

  function chargerGoogle() {
    if (window.google && google.accounts) return Promise.resolve();
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  }
  if (actif()) chargerGoogle().catch(() => {});
  // À appeler depuis un clic : ouvre la fenêtre de connexion Google.
  function connecter() {
    return new Promise((res, rej) => {
      if (!window.google || !google.accounts) { rej(new Error('Google indisponible')); return; }
      if (!client) client = google.accounts.oauth2.initTokenClient({ client_id: CLIENT, scope: 'https://www.googleapis.com/auth/drive', callback: () => {} });
      client.callback = r => { if (r && r.access_token) { jeton = r.access_token; expire = Date.now() + (r.expires_in - 60) * 1000; res(true); } else rej(new Error('refus')); };
      client.error_callback = e => rej(e);
      client.requestAccessToken({ prompt: '' });
    });
  }
  const valide = () => !!jeton && Date.now() < expire;

  async function api(url, opts) {
    if (!valide()) { const e = new Error('auth'); e.auth = true; throw e; }
    opts = opts || {}; opts.headers = Object.assign({ Authorization: 'Bearer ' + jeton }, opts.headers || {});
    const r = await fetch(url, opts);
    if (r.status === 401) { jeton = null; const e = new Error('auth'); e.auth = true; throw e; }
    if (!r.ok) throw new Error('Drive ' + r.status);
    return r;
  }
  const PARTAGE = 'supportsAllDrives=true&includeItemsFromAllDrives=true';
  async function enfants(id) {
    const l = []; let page = '';
    do {
      const q = encodeURIComponent(`'${id}' in parents and trashed=false`);
      const r = await (await api(`${API}?q=${q}&fields=nextPageToken,files(id,name,mimeType,modifiedTime,createdTime)&pageSize=1000&orderBy=createdTime&${PARTAGE}${page ? '&pageToken=' + page : ''}`)).json();
      l.push(...r.files); page = r.nextPageToken || '';
    } while (page);
    return l;
  }
  async function creer(meta, contenu) {
    if (contenu == null) return (await api(`${API}?fields=id,name,mimeType,modifiedTime&${PARTAGE}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) })).json();
    const fd = new FormData();
    fd.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
    fd.append('file', contenu instanceof Blob ? contenu : new Blob([contenu]));
    return (await api(`${UP}?uploadType=multipart&fields=id,name,mimeType,modifiedTime&${PARTAGE}`, { method: 'POST', body: fd })).json();
  }

  function fichier(f, parent) {
    let info = f;
    return {
      kind: 'file', name: f.name, get dateModif() { return info && info.modifiedTime ? Date.parse(info.modifiedTime) : 0; },
      async getFile() {
        const blob = await (await api(`${API}/${info.id}?alt=media&${PARTAGE}`)).blob();
        return new File([blob], info.name, { lastModified: Date.parse(info.modifiedTime) || Date.now(), type: blob.type });
      },
      async createWritable() {
        const parts = [];
        return {
          async write(x) { parts.push(x); },
          async close() {
            const blob = new Blob(parts);
            if (info.id) info = await (await api(`${UP}/${info.id}?uploadType=media&fields=id,name,mimeType,modifiedTime&${PARTAGE}`, { method: 'PATCH', body: blob })).json();
            else info = await creer({ name: info.name, parents: [parent.id] }, blob);
            parent.cache[info.name] = info;
          }
        };
      }
    };
  }
  function dossier(id, nom) {
    const d = {
      kind: 'directory', name: nom, id, cache: null, drive: true,
      async queryPermission() { return valide() ? 'granted' : 'prompt'; },
      async requestPermission() { try { await connecter(); return 'granted'; } catch (e) { return 'denied'; } },
      async rafraichir() { const l = await enfants(id); d.cache = {}; l.forEach(f => { if (!d.cache[f.name]) d.cache[f.name] = f; }); return d.cache; },
      async trouver(n) { if (!d.cache) await d.rafraichir(); if (!d.cache[n]) await d.rafraichir(); return d.cache[n]; },
      async getDirectoryHandle(n, o) {
        let f = await d.trouver(n);
        if (!f) { if (!(o && o.create)) throw new DOMException('absent', 'NotFoundError'); f = await creer({ name: n, mimeType: DOSSIER, parents: [id] }); d.cache[n] = f; }
        return dossier(f.id, n);
      },
      async getFileHandle(n, o) {
        let f = await d.trouver(n);
        if (!f) { if (!(o && o.create)) throw new DOMException('absent', 'NotFoundError'); f = { name: n }; }
        return fichier(f, d);
      },
      async removeEntry(n) { const f = await d.trouver(n); if (!f) return; await api(`${API}/${f.id}?${PARTAGE}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) }); delete d.cache[n]; },
      async *entries() { const c = await d.rafraichir(); for (const n in c) yield [n, c[n].mimeType === DOSSIER ? dossier(c[n].id, n) : fichier(c[n], d)]; }
    };
    return d;
  }
  // Lien collé depuis Drive (…/folders/ID…) ou identifiant seul.
  function idDuLien(t) { t = (t || '').trim(); const m = /folders\/([a-zA-Z0-9_-]+)/.exec(t) || /[?&]id=([a-zA-Z0-9_-]+)/.exec(t); return m ? m[1] : (/^[a-zA-Z0-9_-]{15,}$/.test(t) ? t : null); }
  async function infoDossier(id) {
    const r = await (await api(`${API}/${id}?fields=id,name,mimeType&${PARTAGE}`)).json();
    if (r.mimeType !== DOSSIER) throw new Error('pas un dossier');
    return r;
  }
  // Le prénom et l'adresse du compte Google connecté.
  async function utilisateur() { const r = await (await api('https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)')).json(); return r.user || null; }
  // Le dossier partagé inscrit dans config.js (lien ou identifiant), s'il y en a un.
  const dossierConfig = () => idDuLien(window.MEMODEX_DRIVE_FOLDER || '');
  return { actif, connecter, dossier, idDuLien, infoDossier, utilisateur, dossierConfig };
})();
