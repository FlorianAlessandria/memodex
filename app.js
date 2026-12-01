/* Mémodex — interface : étagère, booster, classeur, toutes les cartes, atelier.
   Ce fichier est assemblé à partir du dossier app-src (un fichier par partie). */
'use strict';
(function () {
const M = window.Memodex;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const NOMS_MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o));
const pad2 = n => String(n).padStart(2, '0');
const esc = M.esc;
const aujourdhui = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const estMobile = () => window.matchMedia('(max-width: 820px)').matches;
// Préfixe unique pour les identifiants SVG de chaque dessin affiché.
let compteurP = 0;
const prefixe = () => 'x' + (++compteurP).toString(36) + '_';

// ================= Polices =================
const FONT_CSS = (window.MEMODEX_FONTS || []).map(f => `@font-face{font-family:'${f.family}';font-weight:${f.weight};font-style:${f.style};src:url(${f.data}) format('woff2')}`).join('');
const styleEl = document.createElement('style'); styleEl.textContent = FONT_CSS; document.head.appendChild(styleEl);

// ================= État =================
// S.series : les collections (le nom « series » est gardé pour les sauvegardes existantes).
function etatVide() {
  return { version: 3, series: {}, cartes: {}, courant: { serie: null, carte: null }, reglages: { decX: 0, decY: 0, dernierExport: null } };
}
let S = etatVide();

// ================= Collections =================
// Une collection est mensuelle (mois + année) ou personnalisée (nom, symbole, mot devant les numéros).
// Elle a une date (pour le rangement), un booster (titre, sous-titre, image de l'avant)
// et la liste ordonnée de ses cartes : cet ordre donne les numéros.
const serieCourante = () => S.series[S.courant.serie] || null;
function serieDe(id) { for (const k in S.series) if (S.series[k].cartes.includes(id)) return S.series[k]; return null; }
function cleDe(id) { for (const k in S.series) if (S.series[k].cartes.includes(id)) return k; return null; }
const carteCourante = () => S.cartes[S.courant.carte] || null;
const cartesDe = serie => (serie ? serie.cartes.map(id => S.cartes[id]).filter(Boolean) : []);
const toutesCartes = () => Object.values(S.cartes);
const nomDe = s => (s.type === 'mensuelle' ? `${NOMS_MOIS[s.mois - 1]} ${s.annee}` : (s.nom || 'Sans nom'));
const dateDe = s => s.date || (s.type === 'mensuelle' ? `${s.annee}-${pad2(s.mois)}-01` : '2000-01-01');
function prefixeDe(s) {
  const p = (s.prefixe || '').trim();
  if (p) return p.toUpperCase();
  return s.type === 'mensuelle' ? M.libelleSerie(s.annee, s.mois) : (s.nom || 'Sans nom').toUpperCase().slice(0, 16);
}
function symboleDe(s) {
  if (s.type === 'mensuelle') return M.MOIS[(s.mois || 1) - 1];
  const y = s.symbole || {};
  if (y.image) return { image: y.image };
  return M.SYM[y.id] || M.SYM.coeur;
}
function ordreCollections() {
  return Object.keys(S.series).sort((a, b) => dateDe(S.series[a]).localeCompare(dateDe(S.series[b])) || nomDe(S.series[a]).localeCompare(nomDe(S.series[b]), 'fr') || a.localeCompare(b));
}
function dateLisible(iso) { const [a, m, j] = String(iso).split('-').map(Number); return a && m ? `${j || 1} ${NOMS_MOIS[m - 1].toLowerCase()} ${a}` : ''; }
// Les promos sont numérotées pour tout le classeur, dans l'ordre des collections puis des cartes.
function promos() {
  const res = {}; let n = 0;
  ordreCollections().forEach(k => cartesDe(S.series[k]).forEach(c => { if (c.promo && c.categorie !== 'theme') res[c.id] = ++n; }));
  return res;
}
const numerosDe = serie => (serie ? M.numeros(cartesDe(serie), prefixeDe(serie), promos()) : {});
const queThemes = s => { const l = cartesDe(s); return l.length > 0 && l.every(c => c.categorie === 'theme'); };
// Réglages du booster d'une collection (avant personnalisable, le reste est fixe).
function boosterCfg(s) {
  const th = queThemes(s), b = s.booster || {}, mens = s.type === 'mensuelle';
  const [a, m] = dateDe(s).split('-').map(Number);
  return {
    entete: mens ? 'Booster de souvenirs' : 'Édition spéciale',
    grand: (b.titre || '').trim() || (mens ? `${NOMS_MOIS[s.mois - 1]} ${s.annee}` : nomDe(s)),
    petit: (b.sousTitre || '').trim() || (mens ? 'Série du mois' : (m ? `${NOMS_MOIS[m - 1]} ${a}` : '')),
    bandeau: th ? 'Cartes thème' : 'Cartes souvenirs',
    embleme: th && !b.image ? 'themes' : 'symbole',
    symbole: symboleDe(s), image: b.image || null,
    libelle: prefixeDe(s), legende: th ? 'themes' : 'raretes'
  };
}
function normaliserCollection(s) {
  s.cartes = Array.isArray(s.cartes) ? s.cartes : [];
  s.booster = Object.assign({ titre: '', sousTitre: '', image: null }, s.booster || {});
  if (s.type === 'mensuelle') { s.annee = +s.annee || new Date().getFullYear(); s.mois = Math.min(12, Math.max(1, +s.mois || 1)); }
  else { s.type = 'perso'; s.nom = s.nom || 'Sans nom'; s.symbole = s.symbole || { id: 'coeur' }; }
  if (!s.date) s.date = s.type === 'mensuelle' ? `${s.annee}-${pad2(s.mois)}-01` : aujourdhui();
  if (s.prefixe == null) s.prefixe = '';
}
// Anciennes « séries du mois » → collections. Les séries vides disparaissent,
// et les cartes thème rejoignent la collection « Cartes thème ».
function migrer(E) {
  const themes = []; let dateThemes = null;
  for (const k of Object.keys(E.series)) {
    const s = E.series[k];
    s.cartes = (s.cartes || []).filter(id => E.cartes[id]);
    if (s.type) { normaliserCollection(s); continue; }
    const date = `${s.annee}-${pad2(s.mois)}-01`;
    const th = s.cartes.filter(id => E.cartes[id].categorie === 'theme');
    s.cartes = s.cartes.filter(id => E.cartes[id].categorie !== 'theme');
    if (th.length) { themes.push(...th); if (!dateThemes || date < dateThemes) dateThemes = date; }
    if (!s.cartes.length) { delete E.series[k]; continue; }
    const pre = (s.libelle || '').trim(); delete s.libelle;
    Object.assign(s, { type: 'mensuelle', prefixe: pre, date });
    normaliserCollection(s);
  }
  if (themes.length) {
    const t = E.series.themes || (E.series.themes = { type: 'perso', nom: 'Cartes thème', symbole: { id: 't-grand-moment' }, prefixe: 'THÈMES', date: dateThemes, booster: { titre: 'Les thèmes', sousTitre: 'Édition spéciale', image: null }, cartes: [] });
    normaliserCollection(t);
    themes.forEach(id => { if (!t.cartes.includes(id)) t.cartes.push(id); });
  }
  if (E.courant && E.courant.serie && !E.series[E.courant.serie]) E.courant.serie = null;
  if (E.reglages) delete E.reglages.boosters;
  E.version = 3;
}
function nouvelleCle(type, annee, mois) {
  const k = type === 'mensuelle' ? `${annee}-${pad2(mois)}` : 'p' + uid();
  return S.series[k] ? 'p' + uid() : k;
}
const collectionDuMois = (a, m, sauf) => Object.keys(S.series).find(k => k !== sauf && S.series[k].type === 'mensuelle' && S.series[k].annee === a && S.series[k].mois === m) || null;

function nouvelleCarte(cat) {
  const base = { id: uid(), categorie: cat, theme: 'resto', rarete: 'commune', promo: false, nom: '', image: null, imageAuto: false, infos: '', regle: '', titreRegle: '' };
  if (cat === 'moment') Object.assign(base, { stade: 'base', evolueDe: '', evolueDeNom: '', ps: '100', nom: 'Nouveau moment',
    talent: { actif: false, nom: '', texte: '' },
    capacites: [{ cout: ['resto', 'quotidien'], nom: 'Première capacité', valeur: '30', texte: 'Décris ce qui s’est passé, avec une pointe d’humour.' }, { cout: [], nom: '', valeur: '', texte: '' }],
    faiblesse: { theme: 'animaux', valeur: '×2' }, resistance: { theme: '', valeur: '−30' }, retraite: 1, petitePhrase: 'Une petite phrase pour se souvenir.' });
  if (cat === 'objet') Object.assign(base, { nom: 'Nouvel objet', effet1: 'Ce que fait cet objet.', effet2: '' });
  if (cat === 'lieu') Object.assign(base, { nom: 'Nouveau lieu', effet1: 'Tant que ce lieu est en jeu…', effet2: '' });
  if (cat === 'personnage') Object.assign(base, { nom: 'Nouveau personnage', apparitions: 1, effet1: 'Ce que fait ce personnage.', effet2: '' });
  if (cat === 'citation') Object.assign(base, { nom: 'Titre de la citation', citation: { phrase: 'La phrase culte du mois.', auteur: 'Qui l’a dite', contexte: 'Dans quelles circonstances.' } });
  if (cat === 'theme') Object.assign(base, { rarete: null, devise: '' });
  return base;
}
// Garnit un tableau de capacités incomplet (anciennes cartes)
function completer(card) { if (card.categorie === 'moment') { card.capacites = card.capacites || []; while (card.capacites.length < 2) card.capacites.push({ cout: [], nom: '', valeur: '', texte: '' }); } }
const titreCarte = c => (c.categorie === 'theme' ? 'Thème ' + (M.TH[c.theme] || M.THEMES[0]).nom : (c.nom || 'Sans nom'));
const estRare = c => ['holo', 'full-art', 'secrete'].includes(c.rarete);

// ================= Enregistrement (IndexedDB) =================
// Le texte des cartes est dans « kv/etat ». Chaque image est enregistrée à part, dans « img »,
// et n'est relue que quand on en a besoin.
const DB = {
  db: null,
  open() { return new Promise(res => { try { const r = indexedDB.open('memodex', 2); r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); if (!d.objectStoreNames.contains('img')) d.createObjectStore('img'); }; r.onsuccess = () => { this.db = r.result; res(); }; r.onerror = () => res(); } catch (e) { res(); } }); },
  op(store, mode, fn) { return new Promise(res => { if (!this.db) { res(null); return; } try { const tx = this.db.transaction(store, mode); const rq = fn(tx.objectStore(store)); tx.oncomplete = () => res(rq ? rq.result : null); tx.onerror = tx.onabort = () => res(null); } catch (e) { res(null); } }); },
  getEtat() { return this.op('kv', 'readonly', s => s.get('etat')); },
  setEtat(v) { return this.op('kv', 'readwrite', s => s.put(v, 'etat')); },
  getImg(id) { return this.op('img', 'readonly', s => s.get(id)); },
  putImg(id, data) { return this.op('img', 'readwrite', s => s.put(data, id)); },
  delImg(id) { return this.op('img', 'readwrite', s => s.delete(id)); },
  keysImg() { return this.op('img', 'readonly', s => s.getAllKeys()); }
};
const aEcrire = new Set();
// Donne un identifiant aux images qui n'en ont pas (anciennes sauvegardes) et les marque à enregistrer.
function normaliserImages(toutMarquer) {
  toutesCartes().forEach(c => { const im = c.image; if (!im || !im.data) return; if (!im.id) { im.id = uid(); aEcrire.add(im.id); } else if (toutMarquer) aEcrire.add(im.id); });
}
function etatLeger() {
  const cartes = {};
  for (const id in S.cartes) { const c = S.cartes[id]; if (c.image) { const im = Object.assign({}, c.image); delete im.data; cartes[id] = Object.assign({}, c, { image: im }); } else cartes[id] = c; }
  return Object.assign({}, S, { cartes });
}
async function donneesImage(id) {
  const c = toutesCartes().find(o => o.image && o.image.id === id && o.image.data);
  if (c) return c.image.data;
  let d = await DB.getImg(id);
  if (!d) { d = await Partage.lireImage(id); if (d) DB.putImg(id, d); }
  return d || null;
}
async function chargerImages(cartes) {
  for (const c of cartes) {
    const im = c && c.image; if (!im || im.data || !im.id) continue;
    const d = await donneesImage(im.id);
    if (d) im.data = d;
  }
}
// Images réduites, pour l'étagère, le classeur et les grilles : bien plus légères à afficher.
const minis = new Map();
function reduire(data, max, type) {
  return new Promise(res => {
    if (/^data:image\/svg/.test(data)) { res(data); return; }
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      if (k >= 1 && data.length < 350000 && !type) { res(data); return; }
      const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const g = cv.getContext('2d');
      if (type !== 'image/png') { g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, w, h); }
      g.drawImage(img, 0, 0, w, h);
      res(cv.toDataURL(type || 'image/jpeg', 0.86));
    };
    img.onerror = () => res(null);
    img.src = data;
  });
}
function mini(id) {
  if (!minis.has(id)) {
    minis.set(id, donneesImage(id).then(d => (d ? reduire(d, 760) : null)).then(d => { if (!d) minis.delete(id); return d; }));
  }
  return minis.get(id);
}
function lireFichierImage(file) {
  return new Promise(res => { const rd = new FileReader(); rd.onload = () => res(rd.result); rd.onerror = () => res(null); rd.readAsDataURL(file); });
}
function cartesUtiles(serie) {
  const l = cartesDe(serie);
  l.slice().forEach(c => { if (c.evolueDe && S.cartes[c.evolueDe]) l.push(S.cartes[c.evolueDe]); });
  return l;
}
let saveTimer = null, ecriture = Promise.resolve();
function sauver() {
  if (!DB.db) { $('#etat').textContent = 'Enregistrement indisponible'; return; }
  $('#etat').textContent = 'Enregistrement…'; clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { ecriture = ecriture.then(ecrire); }, 400);
}
async function ecrire() {
  for (const id of [...aEcrire]) {
    const c = toutesCartes().find(o => o.image && o.image.id === id && o.image.data);
    if (c) await DB.putImg(id, c.image.data);
    aEcrire.delete(id);
  }
  await DB.setEtat(etatLeger());
  $('#etat').textContent = 'Enregistré ✓';
  Partage.apresSauvegarde();
}
async function nettoyerImages() {
  const cles = await DB.keysImg(); if (!cles) return;
  const utiles = new Set(toutesCartes().map(c => c.image && c.image.id).filter(Boolean));
  for (const k of cles) if (!utiles.has(k) && !aEcrire.has(k)) await DB.delImg(k);
}

// ---- Petit message en bas de l'écran, avec un bouton facultatif ----
let toastTimer = null, toastFn = null;
function toast(texte, action, fn, duree) {
  $('#toastTxt').textContent = texte;
  const b = $('#toastAction'); b.hidden = !action; b.textContent = action || ''; toastFn = fn || null;
  $('#toast').hidden = false; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').hidden = true; toastFn = null; }, duree || 9000);
}
$('#toastAction').addEventListener('click', () => { const f = toastFn; $('#toast').hidden = true; toastFn = null; clearTimeout(toastTimer); if (f) f(); });

// ================= Contexte de rendu =================
function ctxPour(card, p) {
  const serie = serieDe(card.id) || serieCourante();
  const ctx = { p: p || 'c', numero: serie ? (numerosDe(serie)[card.id] || '') : '', symbole: serie ? symboleDe(serie) : null, mois: serie && serie.mois };
  if (card.categorie === 'moment' && card.stade !== 'base') {
    const src = card.evolueDe && S.cartes[card.evolueDe];
    ctx.vignette = src ? { image: src.image, nom: src.nom } : { image: null, nom: card.evolueDeNom || '' };
  }
  return ctx;
}
function svgCarte(card, opts) {
  opts = opts || {};
  const b = opts.bleed == null ? 24 : opts.bleed;
  const vb = `${-b} ${-b} ${504 + 2 * b} ${704 + 2 * b}`;
  const r = opts.verso ? { svg: M.verso(opts.p || 'v'), warn: [], fen: null } : M.renderCard(card, ctxPour(card, opts.p));
  let body = r.svg;
  if (opts.arrondi) body = `<defs><clipPath id="${opts.p || 'c'}coin"><rect x="0" y="0" width="504" height="704" rx="32"/></clipPath></defs><g clip-path="url(#${opts.p || 'c'}coin)">${body}</g>`;
  return { svg: body, vb, warn: r.warn, fen: r.fen };
}
const arrondir = (p, contenu) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 504 704"><defs><clipPath id="${p}coin"><rect width="504" height="704" rx="32"/></clipPath></defs><g clip-path="url(#${p}coin)">${contenu}</g></svg>`;
// Une carte pour l'étagère, le classeur, les grilles : avec les images réduites.
async function svgVignette(card, p) {
  p = p || prefixe();
  const c = Object.assign({}, card);
  if (card.image && card.image.id) c.image = Object.assign({}, card.image, { data: await mini(card.image.id) });
  const ctx = ctxPour(card, p);
  const vi = ctx.vignette && ctx.vignette.image;
  if (vi && vi.id) ctx.vignette = Object.assign({}, ctx.vignette, { image: Object.assign({}, vi, { data: await mini(vi.id) }) });
  return arrondir(p, M.renderCard(c, ctx).svg);
}
const svgVerso = p => { p = p || prefixe(); return arrondir(p, M.verso(p)); };
const svgBooster = (serie, p, vb) => M.boosterFace(boosterCfg(serie), p || prefixe(), vb);
const svgSymbole = (sym, taille) => `<svg class="symb" viewBox="0 0 24 24" width="${taille}" height="${taille}" aria-hidden="true">${M.symbole(sym, 0, 0, 24)}</svg>`;

// ================= Atelier : aperçu =================
let vue = 'recto', fenCourante = null, mode = 'une';
const fenetreImage = () => (vue === 'recto' && mode === 'une' ? fenCourante : null);
const LIBELLES = { nom: 'Nom', infos: 'Bandeau d’infos', capacites: 'Talent et capacités', petitePhrase: 'Petite phrase', evolueDe: 'Nom de la carte précédente', effet: 'Effet', contexte: 'Contexte', phrase: 'Phrase', regle: 'Règle', devise: 'Devise' };
const atelierVisible = () => document.body.dataset.vue === 'atelier';
function rendreApercu() {
  const card = carteCourante();
  const zone = $('#zoneSvg');
  const fp = $('#chkFondPerdu').checked;
  $('#apercu').classList.toggle('fondperdu', fp);
  if (!card && vue === 'recto') { fenCourante = null; zone.innerHTML = '<div class="vide" style="padding:40px;text-align:center">Ajoute une carte avec le bouton « Ajouter » à gauche.</div>'; $('#avert').textContent = ''; $('#holo').classList.remove('on'); return; }
  const r = svgCarte(card || {}, { bleed: fp ? 24 : 0, arrondi: !fp, verso: vue === 'verso', p: 'ap' });
  fenCourante = r.fen;
  zone.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r.vb}">${r.svg}${fp ? '<rect x="0" y="0" width="504" height="704" rx="32" fill="none" stroke="#C0392B" stroke-width="1.5" stroke-dasharray="6 5"/>' : ''}</svg>`;
  const holo = card && estRare(card) && vue === 'recto' && $('#chkHolo').checked;
  $('#holo').classList.toggle('on', !!holo);
  const w = vue === 'recto' ? r.warn : [];
  $('#avert').textContent = w.length ? 'Texte trop long : ' + [...new Set(w)].map(k => LIBELLES[k] || k).join(', ') + '. Raccourcis-le, il est déjà à la taille minimale.' : '';
  $$('#form .champ').forEach(el => el.classList.toggle('trop', w.includes(el.dataset.warn)));
  $('#aideImage').textContent = card && card.image && card.image.data && fenetreImage() ? 'Glisse l’image pour la déplacer, molette pour zoomer.' : '';
}
let rafPending = false;
function majApercu() {
  if (rafPending || !atelierVisible() || !serieCourante()) return;
  rafPending = true;
  requestAnimationFrame(() => { rafPending = false; if (!serieCourante()) return; if (mode === 'toutes') rendreGrille(); else rendreApercu(); rendreListe(); });
}

// ---- Vue « Toutes les cartes » de l'atelier : une grille de 3 colonnes, comme la planche A4 ----
const signatures = {};
function signature(card, ctx) { return JSON.stringify(card, (k, v) => (k === 'data' ? undefined : v)) + '|' + ctx.numero + '|' + JSON.stringify(ctx.symbole && (ctx.symbole.id || ctx.symbole.image || ctx.symbole.label)) + '|' + (ctx.vignette ? (ctx.vignette.nom || '') + (ctx.vignette.image ? ctx.vignette.image.id + JSON.stringify([ctx.vignette.image.zoom, ctx.vignette.image.ox, ctx.vignette.image.oy, ctx.vignette.image.filtre, !!ctx.vignette.image.data]) : '') : '') + '|' + !!(card.image && card.image.data); }
function rendreGrille() {
  const el = $('#grille'), serie = serieCourante(), cartes = cartesDe(serie), num = numerosDe(serie);
  const ordre = cartes.map(c => c.id).join(',');
  if (el.dataset.ordre !== ordre || el.dataset.serie !== S.courant.serie) {
    el.dataset.ordre = ordre; el.dataset.serie = S.courant.serie;
    for (const k in signatures) delete signatures[k];
    el.innerHTML = cartes.length ? cartes.map(c => `<button type="button" class="vignette" data-id="${c.id}"><span class="vsvg"></span><span class="vnum"></span></button>`).join('') : '<div class="vide" style="grid-column:1/-1;text-align:center;padding:40px">Aucune carte dans cette collection. Ajoute-en une avec le bouton « Ajouter » à gauche.</div>';
  }
  let warnCourant = [];
  cartes.forEach((c, i) => {
    const b = el.children[i]; if (!b) return;
    b.classList.toggle('actif', c.id === S.courant.carte);
    const sig = signature(c, ctxPour(c));
    if (signatures[c.id] !== sig) {
      signatures[c.id] = sig;
      const r = svgCarte(c, { bleed: 0, arrondi: true, p: 'g' + i + '_' });
      b.querySelector('.vsvg').innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r.vb}">${r.svg}</svg>`;
      b.dataset.warn = [...new Set(r.warn)].join(',');
      b.querySelector('.vnum').textContent = (num[c.id] || '') + (r.warn.length ? ' · texte trop long' : '');
      b.classList.toggle('alerte', r.warn.length > 0);
    }
    if (c.id === S.courant.carte) warnCourant = (b.dataset.warn || '').split(',').filter(Boolean);
  });
  $$('#form .champ').forEach(x => x.classList.toggle('trop', warnCourant.includes(x.dataset.warn)));
}
function majMode() {
  $('#mUne').classList.toggle('on', mode === 'une'); $('#mToutes').classList.toggle('on', mode === 'toutes');
  $('#scene').classList.toggle('grille', mode === 'toutes');
  $('#grille').hidden = mode !== 'toutes'; if (mode === 'toutes') $('#grille').dataset.ordre = '';
}
$('#mUne').addEventListener('click', () => { mode = 'une'; majMode(); majApercu(); });
$('#mToutes').addEventListener('click', () => { mode = 'toutes'; majMode(); majApercu(); });
$('#grille').addEventListener('click', e => { const b = e.target.closest('.vignette'); if (!b) return; S.courant.carte = b.dataset.id; rendreForm(); majApercu(); sauver(); });
$('#grille').addEventListener('dblclick', e => { const b = e.target.closest('.vignette'); if (!b) return; S.courant.carte = b.dataset.id; mode = 'une'; vue = 'recto'; majMode(); majVue(); rendreForm(); majApercu(); });

// Glisser / zoomer l'image dans l'aperçu
(function () {
  const ap = $('#apercu');
  let drag = null;
  const pt = e => { const svg = ap.querySelector('svg'); if (!svg) return null; const m = svg.getScreenCTM(); if (!m) return null; const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(m.inverse()); };
  const dans = (q, f) => q && f && q.x >= f.x && q.x <= f.x + f.w && q.y >= f.y && q.y <= f.y + f.h;
  const active = () => { const c = carteCourante(); return c && c.image && c.image.data && fenetreImage() ? c : null; };
  ap.addEventListener('pointerdown', e => {
    const card = active(); if (!card) return;
    const f = fenetreImage(), q = pt(e);
    if (!dans(q, f)) return;
    drag = { q, ox: card.image.ox || 0, oy: card.image.oy || 0, f };
    ap.setPointerCapture(e.pointerId); ap.style.cursor = 'grabbing'; e.preventDefault();
  });
  ap.addEventListener('pointermove', e => {
    const card = active();
    if (!drag) { ap.style.cursor = card && dans(pt(e), fenetreImage()) ? 'grab' : ''; return; }
    if (!card) return;
    const q = pt(e);
    card.image.ox = drag.ox + (q.x - drag.q.x) / drag.f.w;
    card.image.oy = drag.oy + (q.y - drag.q.y) / drag.f.h;
    majApercu();
  });
  const fin = () => { if (drag) { drag = null; ap.style.cursor = ''; sauver(); } };
  ap.addEventListener('pointerup', fin); ap.addEventListener('pointercancel', fin);
  ap.addEventListener('wheel', e => {
    const card = active(); if (!card || !dans(pt(e), fenetreImage())) return;
    e.preventDefault();
    card.image.zoom = Math.min(6, Math.max(1, (card.image.zoom || 1) * (e.deltaY < 0 ? 1.06 : 1 / 1.06)));
    const z = $('#zoomImage'); if (z) z.value = card.image.zoom;
    majApercu(); sauver();
  }, { passive: false });
})();

// ================= Atelier : liste des cartes =================
function majSousBarre() {
  const s = serieCourante(); if (!s) return;
  const n = s.cartes.length;
  $('#atCollection').innerHTML = `${svgSymbole(symboleDe(s), 24)}<span>${esc(nomDe(s))}</span><small>${n} carte${n > 1 ? 's' : ''} · ${esc(prefixeDe(s))}</small>`;
}
function rendreListe() {
  const serie = serieCourante(); if (!serie) return;
  $('#titreSerie').textContent = 'Cartes de la collection';
  const cartes = cartesDe(serie);
  const num = numerosDe(serie);
  const el = $('#cartes');
  [...sel].forEach(id => { if (!serie.cartes.includes(id)) sel.delete(id); });
  majBarre(cartes.length);
  if (!cartes.length) { el.innerHTML = '<div class="vide">Aucune carte dans cette collection. Choisis un type et clique sur « Ajouter ».</div>'; return; }
  el.innerHTML = cartes.map(c => {
    const C = M.CATS[c.categorie];
    const t = C.atout ? { c: C.c, nom: C.nom } : (M.TH[c.theme] || M.THEMES[0]);
    const meta = [(C.atout ? 'Atout · ' : '') + C.nom, c.rarete ? M.RAR[c.rarete].nom : '', c.promo ? 'Promo' : ''].filter(Boolean).join(' · ');
    return `<div class="carte-item${c.id === S.courant.carte ? ' actif' : ''}" data-id="${c.id}" draggable="true"><input type="checkbox" class="selc" aria-label="Sélectionner"${sel.has(c.id) ? ' checked' : ''}><span class="poignee" title="Glisser pour déplacer" aria-hidden="true">⠿</span><span class="pastille" style="background:${t.c}"></span><div class="txt"><div class="nom">${esc(titreCarte(c))}</div><div class="meta">${esc((num[c.id] || '').split(' · ').pop())} · ${esc(meta)}</div></div><div class="mini"><button data-act="haut" title="Monter" aria-label="Monter">▲</button><button data-act="bas" title="Descendre" aria-label="Descendre">▼</button></div><div class="mini"><button data-act="dupl" title="Dupliquer" aria-label="Dupliquer">⧉</button><button data-act="suppr" title="Supprimer" aria-label="Supprimer">✕</button></div></div>`;
  }).join('');
}
// --- Sélection et suppression (sans confirmation, mais avec « Annuler ») ---
const sel = new Set();
function majBarre(n) {
  $('#barreSel').hidden = !n;
  $('#selTout').checked = n > 0 && sel.size === n; $('#selTout').indeterminate = sel.size > 0 && sel.size < n;
  const b = $('#btnSupprSel'); b.disabled = !sel.size; b.textContent = sel.size ? `Supprimer (${sel.size})` : 'Supprimer';
}
function supprimerCartes(ids) {
  const serie = serieCourante(); if (!serie) return;
  ids = ids.filter(id => serie.cartes.includes(id)); if (!ids.length) return;
  const a = { cle: S.courant.serie, ordre: serie.cartes.slice(), cartes: {}, evo: [], courant: S.courant.carte };
  const premier = Math.min(...ids.map(id => serie.cartes.indexOf(id)));
  ids.forEach(id => {
    const nom = S.cartes[id] ? S.cartes[id].nom : '';
    // Les cartes qui évoluaient de celle-ci gardent son nom.
    toutesCartes().forEach(c => { if (c.evolueDe === id) { a.evo.push([c.id, c.evolueDe, c.evolueDeNom]); c.evolueDe = ''; c.evolueDeNom = nom || c.evolueDeNom || ''; } });
    a.cartes[id] = S.cartes[id]; delete S.cartes[id]; sel.delete(id);
  });
  serie.cartes = serie.cartes.filter(id => !ids.includes(id));
  if (ids.includes(S.courant.carte)) S.courant.carte = serie.cartes[Math.min(premier, serie.cartes.length - 1)] || null;
  toast(ids.length > 1 ? `${ids.length} cartes supprimées` : 'Carte supprimée', 'Annuler', () => {
    if (!S.series[a.cle]) return;
    Object.assign(S.cartes, a.cartes);
    const s = S.series[a.cle], ajoutees = s.cartes.filter(id => !a.ordre.includes(id));
    s.cartes = a.ordre.filter(id => S.cartes[id]).concat(ajoutees);
    a.evo.forEach(([id, de, nom]) => { if (S.cartes[id]) { S.cartes[id].evolueDe = de; S.cartes[id].evolueDeNom = nom; } });
    if (S.courant.serie === a.cle) S.courant.carte = a.courant;
    rendreTout(); sauver();
  }, 12000);
  majSousBarre(); rendreForm(); majApercu(); sauver();
}
$('#selTout').addEventListener('change', e => { sel.clear(); if (e.target.checked && serieCourante()) serieCourante().cartes.forEach(id => sel.add(id)); majApercu(); });
$('#btnSupprSel').addEventListener('click', () => supprimerCartes([...sel]));
function dupliquer(id) {
  const serie = serieCourante(); if (!serie || !S.cartes[id]) return;
  const c = clone(S.cartes[id]); c.id = uid(); S.cartes[c.id] = c;
  serie.cartes.splice(serie.cartes.indexOf(id) + 1, 0, c.id); S.courant.carte = c.id;
}
$('#cartes').addEventListener('click', e => {
  const item = e.target.closest('.carte-item'); if (!item) return;
  const id = item.dataset.id, serie = serieCourante(), i = serie.cartes.indexOf(id);
  if (e.target.classList.contains('selc')) { if (e.target.checked) sel.add(id); else sel.delete(id); majBarre(serie.cartes.length); return; }
  const act = e.target.dataset && e.target.dataset.act;
  if (act === 'suppr') { supprimerCartes([id]); return; }
  if (act === 'haut' && i > 0) { serie.cartes.splice(i, 1); serie.cartes.splice(i - 1, 0, id); }
  else if (act === 'bas' && i < serie.cartes.length - 1) { serie.cartes.splice(i, 1); serie.cartes.splice(i + 1, 0, id); }
  else if (act === 'dupl') { dupliquer(id); majSousBarre(); rendreForm(); }
  else if (!act) { S.courant.carte = id; vue = 'recto'; majVue(); rendreForm(); }
  majApercu(); sauver();
});
// Glisser-déposer pour réordonner
(function () {
  const el = $('#cartes'); let src = null;
  const nettoyer = () => el.querySelectorAll('.cible-haut,.cible-bas,.deplace').forEach(x => x.classList.remove('cible-haut', 'cible-bas', 'deplace'));
  const moitie = (item, e) => { const r = item.getBoundingClientRect(); return e.clientY > r.top + r.height / 2; };
  el.addEventListener('dragstart', e => { const it = e.target.closest('.carte-item'); if (!it) return; src = it.dataset.id; it.classList.add('deplace'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', src); });
  el.addEventListener('dragover', e => { if (!src) return; const it = e.target.closest('.carte-item'); if (!it) return; e.preventDefault(); const bas = moitie(it, e); el.querySelectorAll('.cible-haut,.cible-bas').forEach(x => x.classList.remove('cible-haut', 'cible-bas')); if (it.dataset.id !== src) it.classList.add(bas ? 'cible-bas' : 'cible-haut'); });
  el.addEventListener('drop', e => {
    const it = e.target.closest('.carte-item'); if (!src || !it) return; e.preventDefault();
    const cible = it.dataset.id, l = serieCourante().cartes;
    if (cible !== src) { l.splice(l.indexOf(src), 1); l.splice(l.indexOf(cible) + (moitie(it, e) ? 1 : 0), 0, src); majApercu(); sauver(); }
    src = null; nettoyer();
  });
  el.addEventListener('dragend', () => { src = null; nettoyer(); });
})();
$('#btnAjouter').addEventListener('click', () => {
  const serie = serieCourante(); if (!serie) return;
  const c = nouvelleCarte($('#selNouvelle').value);
  S.cartes[c.id] = c; serie.cartes.push(c.id); S.courant.carte = c.id; vue = 'recto'; majVue();
  majSousBarre(); rendreForm(); majApercu(); sauver();
});
$('#btnThemes').addEventListener('click', () => {
  const serie = serieCourante(); if (!serie) return;
  const deja = new Set(cartesDe(serie).filter(c => c.categorie === 'theme').map(c => c.theme));
  let n = 0, premier = null;
  M.THEMES.forEach(t => { if (deja.has(t.id)) return; const c = nouvelleCarte('theme'); c.theme = t.id; S.cartes[c.id] = c; serie.cartes.push(c.id); premier = premier || c.id; n++; });
  if (!n) { alert('Les 9 cartes thème sont déjà dans cette collection.'); return; }
  S.courant.carte = premier; vue = 'recto'; majVue(); majSousBarre(); rendreForm(); majApercu(); sauver();
});
$('#btnCopierDepuis').addEventListener('click', () => { if (S.courant.serie) location.hash = '#/cartes/copier/' + encodeURIComponent(S.courant.serie); });
$('#btnReglagesCollection').addEventListener('click', () => { if (S.courant.serie) ouvrirCollection(S.courant.serie); });

// ================= Atelier : formulaire =================
function getP(o, path) { return path.split('.').reduce((a, k) => (a == null ? a : a[k]), o); }
function setP(o, path, v) { const ks = path.split('.'); let a = o; ks.slice(0, -1).forEach(k => { if (a[k] == null) a[k] = /^\d+$/.test(k) ? [] : {}; a = a[k]; }); a[ks[ks.length - 1]] = v; }
const badgeSvg = (t, size) => `<svg viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true">${M.badge(t, 0, 0, 40)}</svg>`;

function champ(label, path, opts) {
  opts = opts || {};
  const card = carteCourante(); const v = getP(card, path);
  const val = v == null ? '' : v;
  const warn = opts.warn ? ` data-warn="${opts.warn}"` : '';
  if (opts.type === 'textarea') return `<label class="champ"${warn}><span>${label}</span><textarea data-path="${path}" rows="${opts.rows || 2}" placeholder="${esc(opts.ph || '')}">${esc(val)}</textarea></label>`;
  if (opts.type === 'select') return `<label class="champ"${warn}><span>${label}</span><select data-path="${path}"${opts.num ? ' data-num="1"' : ''}>${opts.options.map(([k, l]) => `<option value="${esc(k)}"${String(k) === String(val) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  if (opts.type === 'check') return `<label class="check"><input type="checkbox" data-path="${path}"${v ? ' checked' : ''}> ${label}</label>`;
  return `<label class="champ"${warn}><span>${label}</span><input type="${opts.type || 'text'}" data-path="${path}"${opts.num ? ' data-num="1"' : ''} value="${esc(val)}" placeholder="${esc(opts.ph || '')}"${opts.min != null ? ` min="${opts.min}"` : ''}${opts.max != null ? ` max="${opts.max}"` : ''}></label>`;
}
function pickerTheme(path, liste) {
  const card = carteCourante(); const v = getP(card, path);
  return `<div class="themes" data-pick="${path}">${(liste || M.THEMES).map(t => `<button type="button" class="${t.id === v ? 'on' : ''}" data-val="${t.id}" title="${t.nom}" aria-label="${t.nom}">${badgeSvg(t, 28)}</button>`).join('')}</div>`;
}
function editeurCout(i) {
  const card = carteCourante(); const cout = (card.capacites[i] && card.capacites[i].cout) || [];
  return `<div class="champ"><span>Coût (clique un badge pour l’ajouter, sur le coût pour l’enlever)</span><div class="cout" data-cout="${i}">${cout.length ? cout.map((tid, j) => `<button type="button" data-suppr="${j}" title="Enlever" aria-label="Enlever ${M.TH[tid] ? M.TH[tid].nom : ''}">${badgeSvg(M.TH[tid] || M.TH.quotidien, 26)}</button>`).join('') : '<span class="vide2">aucun coût</span>'}</div><div class="themes" data-ajcout="${i}">${M.THEMES.map(t => `<button type="button" data-val="${t.id}" title="Ajouter ${t.nom}" aria-label="Ajouter ${t.nom}">${badgeSvg(t, 24)}</button>`).join('')}</div></div>`;
}
const pleine = card => card.rarete === 'full-art' || card.rarete === 'secrete';
function caseAgrandir(card, quoi) {
  if (pleine(card)) return `<div class="petit">En full art, ${quoi} occupe déjà toute la carte.</div>`;
  return `<div style="margin-bottom:9px">${champ(`Agrandir ${quoi} quand le texte laisse de la place`, 'imageAuto', { type: 'check' })}</div>`;
}
function blocImage() {
  const card = carteCourante();
  const img = card.image;
  const filtres = [['', 'Aucun']].concat(Object.keys(M.FILTRES).map(k => [k, M.FILTRES[k].nom]));
  return `<fieldset><legend>Image</legend><div class="champ"><span>Photo, dessin ou capture (JPEG ou PNG)</span><input type="file" id="fichierImage" accept="image/*"></div>${caseAgrandir(card, 'l’image')}${img ? `<div class="ligne"><div class="champ"><span>Zoom</span><input type="range" id="zoomImage" min="1" max="6" step="0.01" value="${img.zoom || 1}"></div>${champ('Filtre', 'image.filtre', { type: 'select', options: filtres })}</div><div class="ligne"><button type="button" class="btn" id="recentrer">Recentrer</button><button type="button" class="btn" id="retirerImage">Retirer l’image</button></div>` : '<div class="petit">Sans image, un emplacement vide s’affiche.</div>'}</fieldset>`;
}
function rendreForm() {
  const card = carteCourante(); const el = $('#form');
  if (!card || !serieCourante()) { el.innerHTML = '<h2>Carte</h2><div class="vide">Sélectionne ou ajoute une carte.</div>'; return; }
  const cat = card.categorie;
  const rareteOpts = M.RARETES.map(r => [r.id, r.nom]);
  let h = `<h2>${M.CATS[cat].atout ? 'Atout · ' : ''}${M.CATS[cat].nom}</h2>`;
  if (cat !== 'theme') {
    h += `<fieldset><legend>Type</legend><div class="ligne">${champ('Rareté', 'rarete', { type: 'select', options: rareteOpts })}${cat === 'moment' ? champ('Stade', 'stade', { type: 'select', options: [['base', 'Base'], ['evolution-1', 'Évolution 1'], ['evolution-2', 'Évolution 2']] }) : ''}</div>`;
    h += `<div>${champ('Carte promo (numérotée à part, pour tout le classeur)', 'promo', { type: 'check' })}</div>`;
    if (cat === 'moment' && card.stade !== 'base') {
      const choix = [['', '— Autre (saisir le nom) —']];
      ordreCollections().forEach(k => S.series[k].cartes.forEach(id => { const c = S.cartes[id]; if (c && c.id !== card.id && c.categorie === 'moment') choix.push([c.id, `${c.nom || 'Sans nom'} (${nomDe(S.series[k])})`]); }));
      h += `<div style="margin-top:9px">${champ('Évolue de', 'evolueDe', { type: 'select', options: choix })}</div>`;
      if (!card.evolueDe) h += champ('Nom de la carte précédente', 'evolueDeNom', { warn: 'evolueDe' });
    }
    h += `</fieldset>`;
  }
  if (cat === 'moment' || cat === 'theme') h += `<fieldset><legend>Thème</legend>${pickerTheme('theme')}</fieldset>`;
  if (cat === 'theme') {
    h += `<fieldset><legend>Texte</legend>${champ('Devise (vide = devise du thème)', 'devise', { type: 'textarea', warn: 'devise', ph: (M.TH[card.theme] || M.THEMES[0]).devise })}</fieldset>`;
    el.innerHTML = h; return;
  }
  h += `<fieldset><legend>En-tête</legend><div class="ligne">${champ(cat === 'citation' ? 'Titre' : 'Nom', 'nom', { warn: 'nom' })}${cat === 'moment' ? `<div style="flex:0 0 90px">${champ('PS', 'ps')}</div>` : ''}${cat === 'personnage' ? `<div style="flex:0 0 110px">${champ('Apparitions', 'apparitions', { type: 'number', num: true, min: 1 })}</div>` : ''}</div>`;
  h += champ(cat === 'citation' ? 'Date et lieu' : 'Bandeau d’infos (date · lieu · durée)', 'infos', { warn: 'infos', ph: '8 nov. 2026 · Chez nous · Durée : 4 h' }) + `</fieldset>`;
  if (cat === 'citation') {
    h += `<fieldset><legend>Citation</legend>${champ('La phrase', 'citation.phrase', { type: 'textarea', rows: 3, warn: 'phrase' })}${caseAgrandir(card, 'la phrase')}${champ('Auteur', 'citation.auteur')}${champ('Contexte', 'citation.contexte', { type: 'textarea', warn: 'contexte' })}</fieldset>`;
  } else h += blocImage();
  if (cat === 'moment') {
    h += `<fieldset><legend>Talent (optionnel)</legend>${champ('Afficher un talent', 'talent.actif', { type: 'check' })}${card.talent && card.talent.actif ? champ('Nom du talent', 'talent.nom', { warn: 'capacites' }) + champ('Texte du talent', 'talent.texte', { type: 'textarea', warn: 'capacites' }) : ''}</fieldset>`;
    [0, 1].forEach(i => {
      h += `<fieldset><legend>Capacité ${i + 1}${i ? ' (optionnelle)' : ''}</legend>${editeurCout(i)}<div class="ligne">${champ('Nom', `capacites.${i}.nom`, { warn: 'capacites' })}<div style="flex:0 0 90px">${champ('Dégâts', `capacites.${i}.valeur`, { ph: 'vide = aucun' })}</div></div>${champ('Texte', `capacites.${i}.texte`, { type: 'textarea', warn: 'capacites' })}</fieldset>`;
    });
    const themesOpt = [['', 'Aucune']].concat(M.THEMES.map(t => [t.id, t.nom]));
    h += `<fieldset><legend>Faiblesse, résistance, retraite</legend><div class="ligne">${champ('Faiblesse', 'faiblesse.theme', { type: 'select', options: themesOpt })}<div style="flex:0 0 80px">${champ('Valeur', 'faiblesse.valeur')}</div></div><div class="ligne">${champ('Résistance', 'resistance.theme', { type: 'select', options: themesOpt })}<div style="flex:0 0 80px">${champ('Valeur', 'resistance.valeur')}</div></div>${champ('Retraite (nombre de badges Quotidien)', 'retraite', { type: 'number', num: true, min: 0, max: 5 })}</fieldset>`;
    h += `<fieldset><legend>Petite phrase</legend>${champ('Texte en italique en bas de la carte', 'petitePhrase', { type: 'textarea', warn: 'petitePhrase' })}</fieldset>`;
  }
  if (['objet', 'lieu', 'personnage'].includes(cat)) {
    h += `<fieldset><legend>Effet</legend>${champ('Premier paragraphe', 'effet1', { type: 'textarea', rows: 3, warn: 'effet' })}${champ('Second paragraphe (optionnel)', 'effet2', { type: 'textarea', warn: 'effet' })}</fieldset>`;
  }
  if (cat !== 'moment') h += `<fieldset><legend>Règle</legend>${M.CATS[cat].titreRegle ? champ('Titre de la règle (vide = titre par défaut)', 'titreRegle', { ph: M.CATS[cat].titreRegle }) : ''}${champ('Texte de la règle (vide = règle par défaut)', 'regle', { type: 'textarea', warn: 'regle', ph: M.CATS[cat].regle })}</fieldset>`;
  el.innerHTML = h;
  brancherImage();
}
const STRUCTURE = new Set(['rarete', 'stade', 'promo', 'talent.actif', 'evolueDe']);
$('#form').addEventListener('input', e => {
  const t = e.target, path = t.dataset.path; if (!path) return;
  const card = carteCourante(); if (!card) return;
  let v = t.type === 'checkbox' ? t.checked : t.value;
  if (t.dataset.num) v = v === '' ? '' : Number(v);
  setP(card, path, v);
  if (STRUCTURE.has(path)) rendreForm();
  if (path === 'evolueDe' && v && S.cartes[v]) chargerImages([S.cartes[v]]).then(majApercu);
  majApercu(); sauver();
});
$('#form').addEventListener('click', e => {
  const card = carteCourante(); if (!card) return;
  const b = e.target.closest('button'); if (!b) return;
  const pick = b.closest('[data-pick]');
  if (pick) { setP(card, pick.dataset.pick, b.dataset.val); pick.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); majApercu(); sauver(); return; }
  const aj = b.closest('[data-ajcout]');
  if (aj) { const cp = card.capacites[+aj.dataset.ajcout]; cp.cout = cp.cout || []; if (cp.cout.length < 4) cp.cout.push(b.dataset.val); rendreForm(); majApercu(); sauver(); return; }
  const co = b.closest('[data-cout]');
  if (co && b.dataset.suppr != null) { card.capacites[+co.dataset.cout].cout.splice(+b.dataset.suppr, 1); rendreForm(); majApercu(); sauver(); }
});
function brancherImage() {
  const f = $('#fichierImage');
  if (f) f.addEventListener('change', () => { const file = f.files[0]; if (file) chargerFichierImage(file); });
  const z = $('#zoomImage'); if (z) z.addEventListener('input', () => { carteCourante().image.zoom = +z.value; majApercu(); sauver(); });
  const r = $('#recentrer'); if (r) r.addEventListener('click', () => { Object.assign(carteCourante().image, { zoom: 1, ox: 0, oy: 0 }); rendreForm(); majApercu(); sauver(); });
  const x = $('#retirerImage'); if (x) x.addEventListener('click', () => { carteCourante().image = null; rendreForm(); majApercu(); sauver(); });
}
function chargerFichierImage(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const MAX = 1800; let w = img.naturalWidth, h = img.naturalHeight;
      const k = Math.min(1, MAX / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(img, 0, 0, w, h);
      const png = /png|gif|webp/.test(file.type);
      const data = cv.toDataURL(png ? 'image/png' : 'image/jpeg', 0.9);
      const card = carteCourante(), id = uid();
      card.image = { id, data, w, h, zoom: 1, ox: 0, oy: 0, filtre: (card.image && card.image.filtre) || '' };
      aEcrire.add(id);
      rendreForm(); majApercu(); sauver();
    };
    img.onerror = () => alert('Cette image n’a pas pu être lue. Essaie un JPEG ou un PNG.');
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

// ================= Atelier : recto / verso =================
function majVue() { $('#vRecto').classList.toggle('on', vue === 'recto'); $('#vVerso').classList.toggle('on', vue === 'verso'); }
$('#vRecto').addEventListener('click', () => { vue = 'recto'; majVue(); majApercu(); });
$('#vVerso').addEventListener('click', () => { vue = 'verso'; majVue(); majApercu(); });
$('#chkFondPerdu').addEventListener('change', majApercu);
$('#chkHolo').addEventListener('change', majApercu);
$('#apercu').addEventListener('mousemove', e => { const r = e.currentTarget.getBoundingClientRect(); $('#holo').style.backgroundPosition = `${(e.clientX - r.left) / r.width * 100}% ${(e.clientY - r.top) / r.height * 100}%`; });
function rendreAtelier() { if (!serieCourante()) return; majSousBarre(); rendreForm(); majVue(); majMode(); majApercu(); }

// ================= Impression =================
const GX = 4.5, GY = 10.5, CW = 67, CH = 92;
function repereCoupe(n) {
  const rows = Math.ceil(n / 3); let s = '';
  const xs = [], ys = [];
  for (let c = 0; c < 3; c++) xs.push(GX + 2 + c * CW, GX + 65 + c * CW);
  for (let r = 0; r < rows; r++) ys.push(GY + 2 + r * CH, GY + 90 + r * CH);
  const bas = GY + rows * CH;
  xs.forEach(x => { s += `<path d="M${x} ${GY - 6}V${GY - 1}M${x} ${bas + 1}V${bas + 6}"/>`; });
  ys.forEach(y => { s += `<path d="M0.8 ${y}H${GX - 0.8}M${GX + 3 * CW + 0.8} ${y}H${210 - 0.8}"/>`; });
  return `<g stroke="#000" stroke-width="0.2" fill="none">${s}</g>`;
}
// Repères à chaque coin de chaque carte, dans le fond perdu (2 mm) : ils restent visibles
// sur les cartes du milieu après les premières coupes, et disparaissent à la découpe.
function reperesCoins(n) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const x0 = GX + 2 + (i % 3) * CW, y0 = GY + 2 + Math.floor(i / 3) * CH, x1 = x0 + 63, y1 = y0 + 88;
    [[x0, y0, -1, -1], [x1, y0, 1, -1], [x0, y1, -1, 1], [x1, y1, 1, 1]].forEach(([x, y, sx, sy]) => {
      d += `M${x + sx * 0.35} ${y}H${x + sx * 1.9}M${x} ${y + sy * 0.35}V${y + sy * 1.9}`;
    });
  }
  return `<path d="${d}" fill="none" stroke="#FFFFFF" stroke-width="0.55" stroke-linecap="square"/><path d="${d}" fill="none" stroke="#000000" stroke-width="0.2"/>`;
}
function pageCartes(cards, verso, dec, prefix) {
  let s = '';
  cards.forEach((card, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const c = verso ? 2 - col : col;
    const x = GX + c * CW + (verso ? dec.x : 0), y = GY + row * CH + (verso ? dec.y : 0);
    const r = svgCarte(card, { bleed: 16, verso, p: `${prefix}${i}_` });
    s += `<svg x="${x}" y="${y}" width="${CW}" height="${CH}" viewBox="${r.vb}">${r.svg}</svg>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297" width="210mm" height="297mm">${s}${verso ? '' : repereCoupe(cards.length) + reperesCoins(cards.length)}</svg>`;
}
function pagesTest(dec) {
  let r = '', v = '';
  for (let i = 0; i < 9; i++) {
    const col = i % 3, row = Math.floor(i / 3);
    const cx = GX + col * CW + CW / 2, cy = GY + row * CH + CH / 2;
    r += `<rect x="${GX + 2 + col * CW}" y="${GY + 2 + row * CH}" width="63" height="88" rx="4" fill="none" stroke="#999" stroke-width="0.25"/><path d="M${cx - 8} ${cy}H${cx + 8}M${cx} ${cy - 8}V${cy + 8}" stroke="#C0392B" stroke-width="0.4"/><text x="${cx}" y="${cy + 14}" text-anchor="middle" font-family="Nunito" font-weight="800" font-size="3.5" fill="#C0392B">${i + 1}</text>`;
    const vx = GX + (2 - col) * CW + CW / 2 + dec.x, vy = cy + dec.y;
    v += `<circle cx="${vx}" cy="${vy}" r="5" fill="none" stroke="#2F6699" stroke-width="0.4"/><path d="M${vx - 8} ${vy}H${vx + 8}M${vx} ${vy - 8}V${vy + 8}" stroke="#2F6699" stroke-width="0.4"/><text x="${vx}" y="${vy + 14}" text-anchor="middle" font-family="Nunito" font-weight="800" font-size="3.5" fill="#2F6699">${i + 1}</text>`;
  }
  const tete = t => `<text x="105" y="6" text-anchor="middle" font-family="Nunito" font-weight="800" font-size="3" fill="#3A2E22">${t}</text>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297" width="210mm" height="297mm">${tete('Test d’alignement · recto : croix rouges')}${r}${repereCoupe(9)}</svg>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297" width="210mm" height="297mm">${tete('Test d’alignement · verso : les cercles bleus doivent tomber sur les croix rouges')}${v}</svg>`
  ];
}
// Un seul bouton : les cartes (rectos puis versos) et le booster de la collection.
async function imprimer() {
  const serie = serieCourante(); if (!serie) return;
  const tout = $('input[name=quoi]:checked').value === 'serie';
  const cards = tout ? cartesDe(serie) : [carteCourante()].filter(Boolean);
  await chargerImages(tout ? cartesUtiles(serie) : cards.concat(cards.map(c => S.cartes[c.evolueDe]).filter(Boolean)));
  const dec = { x: +S.reglages.decX || 0, y: +S.reglages.decY || 0 };
  const pages = [];
  if ($('#pCartes').checked && cards.length) {
    for (let i = 0; i < cards.length; i += 9) {
      const lot = cards.slice(i, i + 9);
      pages.push(pageCartes(lot, false, dec, 'r' + i + '_'));
      pages.push(pageCartes(lot, true, dec, 'v' + i + '_'));
    }
  }
  const nb = +$('#pBooster').value;
  if (nb) { const cfg = boosterCfg(serie); pages.push(M.boosterPage(nb === 2 ? [cfg, cfg] : [cfg, null], 'pb')); }
  if ($('#pTest').checked) pages.push(...pagesTest(dec));
  if (!pages.length) { alert('Rien à imprimer : coche au moins une option, et vérifie que la collection contient des cartes.'); return; }
  $('#print-root').innerHTML = pages.map(p => `<div class="page">${p}</div>`).join('');
  $('#dlgImprimer').close();
  const imgs = [...$('#print-root').querySelectorAll('image')];
  Promise.all(imgs.map(im => new Promise(res => { const i = new Image(); i.onload = i.onerror = res; i.src = im.getAttribute('href'); }))).then(() => setTimeout(() => window.print(), 300));
}
window.addEventListener('afterprint', () => { $('#print-root').innerHTML = ''; });
$('#btnImprimer').addEventListener('click', () => $('#dlgImprimer').showModal());
$('#pAnnuler').addEventListener('click', () => $('#dlgImprimer').close());
$('#pGo').addEventListener('click', imprimer);

// ================= PNG 300 dpi =================
function telecharger(blob, nom) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
const nomFichier = s => (s || 'carte').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
function pngBlob(card, verso, p) {
  return new Promise((res, rej) => {
    const r = svgCarte(card || {}, { bleed: 24, verso, p: p || 'png' });
    const W = 815, H = 1110;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r.vb}" width="${W}" height="${H}"><defs><style>${FONT_CSS}</style></defs>${r.svg}</svg>`;
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => setTimeout(() => {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      cv.getContext('2d').drawImage(img, 0, 0, W, H);
      URL.revokeObjectURL(url);
      cv.toBlob(b => (b ? res(b) : rej(new Error('png'))), 'image/png');
    }, 350);
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('svg')); };
    img.src = url;
  });
}
const echecPng = () => alert('L’export PNG a échoué dans ce navigateur. Utilise plutôt « Imprimer la collection » puis « Enregistrer au format PDF ».');
$('#btnPng').addEventListener('click', () => {
  const card = carteCourante(); if (!card) return;
  const verso = vue === 'verso';
  pngBlob(card, verso).then(b => telecharger(b, `memodex-${verso ? 'verso' : nomFichier(card.nom || card.categorie)}-300dpi.png`), echecPng);
});
// --- Archive .zip (sans compression) ---
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zip(fichiers) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  fichiers.forEach(f => {
    const nom = enc.encode(f.nom), crc = crc32(f.data), n = f.data.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, time, true); lh.setUint16(12, date, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, n, true); lh.setUint32(22, n, true); lh.setUint16(26, nom.length, true); lh.setUint16(28, 0, true);
    parts.push(lh.buffer, nom, f.data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, time, true); ch.setUint16(14, date, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, n, true); ch.setUint32(24, n, true); ch.setUint16(28, nom.length, true); ch.setUint32(42, off, true);
    central.push(ch.buffer, nom);
    off += 30 + nom.length + n;
  });
  const taille = central.reduce((a, b) => a + (b.byteLength || b.length), 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, fichiers.length, true); fin.setUint16(10, fichiers.length, true); fin.setUint32(12, taille, true); fin.setUint32(16, off, true);
  return new Blob([...parts, ...central, fin.buffer], { type: 'application/zip' });
}
$('#btnPngSerie').addEventListener('click', async () => {
  const serie = serieCourante(), cartes = cartesDe(serie);
  if (!cartes.length) { alert('Cette collection ne contient aucune carte.'); return; }
  const btn = $('#btnPngSerie'), texte = btn.textContent; btn.disabled = true;
  try {
    await chargerImages(cartesUtiles(serie));
    const num = numerosDe(serie), fichiers = [];
    for (let i = 0; i < cartes.length; i++) {
      btn.textContent = `Export ${i + 1}/${cartes.length}…`;
      const c = cartes[i], b = await pngBlob(c, false, 'z' + i);
      fichiers.push({ nom: `${String(i + 1).padStart(2, '0')}-${nomFichier(num[c.id])}-${nomFichier(c.categorie === 'theme' ? 'theme-' + c.theme : c.nom)}.png`, data: new Uint8Array(await b.arrayBuffer()) });
    }
    fichiers.push({ nom: 'verso.png', data: new Uint8Array(await (await pngBlob(null, true, 'zv')).arrayBuffer()) });
    telecharger(zip(fichiers), `memodex-${nomFichier(nomDe(serie))}-png.zip`);
  } catch (e) { echecPng(); }
  btn.disabled = false; btn.textContent = texte;
});

// ================= Nouvelle collection / réglages de la collection =================
// Un brouillon est modifié pendant qu'on remplit le formulaire ; l'aperçu (booster + bas de carte)
// suit en direct. Rien n'est enregistré avant « Créer » ou « Enregistrer ».
const DC = { k: null, b: null, dateAuto: false };
function remplirSymboles() {
  const y = DC.b.symbole || {};
  const groupes = [['dessins', 'Dessins'], ['mois', 'Mois'], ['themes', 'Thèmes']];
  $('#dcSymboles').innerHTML = groupes.map(([g, nom]) => `<div class="groupe">${nom}</div>` + M.SYMBOLES.filter(s => s.groupe === g).map(s => `<button type="button" data-sym="${s.id}" class="${!y.image && y.id === s.id ? 'on' : ''}" title="${esc(s.nom)}" aria-label="${esc(s.nom)}">${svgSymbole(s, 28)}</button>`).join('')).join('') +
    `<div class="groupe">Ton image</div><button type="button" data-sym="__image" class="importer${y.image ? ' on' : ''}" title="Importer ta propre image" aria-label="Importer ta propre image">${y.image ? svgSymbole({ image: y.image }, 28) : '+'}</button>`;
}
function ouvrirCollection(k) {
  DC.k = k && S.series[k] ? k : null;
  if (DC.k) { DC.b = clone(S.series[DC.k]); normaliserCollection(DC.b); DC.dateAuto = false; }
  else {
    const d = new Date();
    let a = d.getFullYear(), m = d.getMonth() + 1;
    while (collectionDuMois(a, m)) { m++; if (m > 12) { m = 1; a++; } }   // le mois en cours existe déjà : on propose le suivant
    DC.b = { type: 'mensuelle', annee: a, mois: m, nom: '', symbole: { id: 'coeur' }, prefixe: '', date: `${a}-${pad2(m)}-01`, booster: { titre: '', sousTitre: '', image: null }, cartes: [] };
    DC.dateAuto = true;
  }
  $('#dcTitre').textContent = DC.k ? `Réglages de « ${nomDe(DC.b)} »` : 'Nouvelle collection';
  $('#dcValider').textContent = DC.k ? 'Enregistrer' : 'Créer la collection';
  $('#dcSupprimer').hidden = !DC.k;
  $('#dcType').hidden = !!DC.k;
  $('#dcMois').innerHTML = NOMS_MOIS.map((n, i) => `<option value="${i + 1}">${n}</option>`).join('');
  remplirFormCollection();
  $('#dlgCollection').showModal();
}
function remplirFormCollection() {
  const b = DC.b;
  $$('#dcType button').forEach(x => x.classList.toggle('on', x.dataset.type === b.type));
  $('#dcMensuelle').hidden = b.type !== 'mensuelle'; $('#dcPerso').hidden = b.type === 'mensuelle';
  $('#dcMois').value = b.mois || 1; $('#dcAnnee').value = b.annee || new Date().getFullYear();
  $('#dcNom').value = b.nom || '';
  $('#dcPrefixe').value = b.prefixe || '';
  $('#dcDate').value = b.date || aujourdhui();
  $('#dcTitreB').value = b.booster.titre || ''; $('#dcSous').value = b.booster.sousTitre || '';
  remplirSymboles(); majAideCollection(); majApercuCollection();
}
function majAideCollection() {
  const b = DC.b, cfg = boosterCfg(Object.assign({}, b, { cartes: [], booster: { titre: '', sousTitre: '', image: null } }));
  $('#dcPrefixe').placeholder = (b.nom || 'Nom de la collection').toUpperCase().slice(0, 16);
  $('#dcTitreB').placeholder = cfg.grand; $('#dcSous').placeholder = cfg.petit;
  $('#dcImgRetirer').hidden = !b.booster.image;
  $('#dcImgBtn').textContent = b.booster.image ? 'Changer l’image…' : 'Choisir une image…';
  $('#dcErreur').textContent = '';
}
let rafDC = false;
function majApercuCollection() {
  if (rafDC) return; rafDC = true;
  requestAnimationFrame(() => {
    rafDC = false;
    const s = Object.assign({}, DC.b, { cartes: DC.k && S.series[DC.k] ? S.series[DC.k].cartes : [] });
    $('#dcBooster').innerHTML = M.boosterFace(boosterCfg(s), 'dcb');
    // Le bas d'une carte, en grand : le symbole et le mot devant les numéros.
    const normales = cartesDe(s).filter(c => c.categorie !== 'theme' && !c.promo && c.rarete !== 'secrete').length;
    const num = `${prefixeDe(s)} · 001/${String(Math.max(1, normales)).padStart(3, '0')}`;
    const carte = nouvelleCarte('moment'); carte.theme = 'quotidien'; carte.petitePhrase = '';
    const r = M.renderCard(carte, { p: 'dcp', numero: num, symbole: symboleDe(s) });
    const tw = M.width(num, M.fnt('N', 800, 12)), droite = 449, sx = droite - tw - 20;
    const cadres = `<rect x="${sx - 2.5}" y="657" width="20" height="20" rx="4" fill="none" stroke="#C0392B" stroke-width="1.6" stroke-dasharray="3 2"/><rect x="${droite - tw - 3}" y="657" width="${tw + 6}" height="20" rx="4" fill="none" stroke="#2F6699" stroke-width="1.6" stroke-dasharray="3 2"/>`;
    const x0 = Math.min(330, sx - 12);
    $('#dcPied').innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} 652 ${470 - x0} 28">${r.svg}${cadres}</svg>`;
  });
}
function majDateAuto() {
  if (!DC.dateAuto) return;
  DC.b.date = DC.b.type === 'mensuelle' ? `${DC.b.annee}-${pad2(DC.b.mois)}-01` : aujourdhui();
  $('#dcDate').value = DC.b.date;
}
$('#dcType').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || DC.k) return;
  DC.b.type = b.dataset.type; DC.b.prefixe = ''; majDateAuto(); remplirFormCollection();
  if (DC.b.type === 'perso') $('#dcNom').focus();
});
$('#dcMois').addEventListener('change', e => { DC.b.mois = +e.target.value; majDateAuto(); majAideCollection(); majApercuCollection(); });
$('#dcAnnee').addEventListener('input', e => { if (+e.target.value > 1999) { DC.b.annee = +e.target.value; majDateAuto(); majAideCollection(); majApercuCollection(); } });
$('#dcNom').addEventListener('input', e => { DC.b.nom = e.target.value; majAideCollection(); majApercuCollection(); });
$('#dcPrefixe').addEventListener('input', e => { DC.b.prefixe = e.target.value; majApercuCollection(); });
$('#dcDate').addEventListener('input', e => { DC.b.date = e.target.value; DC.dateAuto = false; majAideCollection(); majApercuCollection(); });
$('#dcTitreB').addEventListener('input', e => { DC.b.booster.titre = e.target.value; majApercuCollection(); });
$('#dcSous').addEventListener('input', e => { DC.b.booster.sousTitre = e.target.value; majApercuCollection(); });
$('#dcSymboles').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sym === '__image') { $('#dcSymFichier').click(); return; }
  DC.b.symbole = { id: b.dataset.sym }; remplirSymboles(); majApercuCollection();
});
$('#dcSymFichier').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const d = await lireFichierImage(f), r = d && await reduire(d, 192, 'image/png');
  if (!r) { alert('Cette image n’a pas pu être lue. Essaie un PNG ou un JPEG.'); return; }
  DC.b.symbole = { image: r }; remplirSymboles(); majApercuCollection();
});
$('#dcImgBtn').addEventListener('click', () => $('#dcImgFichier').click());
$('#dcImgFichier').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const d = await lireFichierImage(f), r = d && await reduire(d, 640);
  if (!r) { alert('Cette image n’a pas pu être lue. Essaie un PNG ou un JPEG.'); return; }
  DC.b.booster.image = r; majAideCollection(); majApercuCollection();
});
$('#dcImgRetirer').addEventListener('click', () => { DC.b.booster.image = null; majAideCollection(); majApercuCollection(); });
$('#dcAnnuler').addEventListener('click', () => $('#dlgCollection').close());
$('#dcSupprimer').addEventListener('click', () => { const k = DC.k; $('#dlgCollection').close(); supprimerCollection(k); });
$('#dcValider').addEventListener('click', () => {
  const b = DC.b;
  b.nom = (b.nom || '').trim(); b.prefixe = (b.prefixe || '').trim();
  b.booster.titre = (b.booster.titre || '').trim(); b.booster.sousTitre = (b.booster.sousTitre || '').trim();
  if (b.type === 'perso' && !b.nom) { $('#dcErreur').textContent = 'Donne un nom à la collection.'; $('#dcNom').focus(); return; }
  if (b.type === 'mensuelle') {
    b.annee = +b.annee; b.mois = +b.mois;
    const autre = collectionDuMois(b.annee, b.mois, DC.k);
    if (autre) {
      $('#dcErreur').innerHTML = `La collection ${esc(nomDe(S.series[autre]))} existe déjà. <button class="lien" type="button" id="dcOuvrirAutre">L’ouvrir</button>`;
      $('#dcOuvrirAutre').addEventListener('click', () => { $('#dlgCollection').close(); location.hash = '#/atelier/' + encodeURIComponent(autre); });
      return;
    }
  }
  if (!b.date) b.date = b.type === 'mensuelle' ? `${b.annee}-${pad2(b.mois)}-01` : aujourdhui();
  if (DC.k && S.series[DC.k]) {
    b.cartes = S.series[DC.k].cartes; normaliserCollection(b); S.series[DC.k] = b;
    $('#dlgCollection').close(); sauver(); rendreTout(); toast('Collection enregistrée');
  } else {
    const k = nouvelleCle(b.type, b.annee, b.mois);
    b.cartes = []; normaliserCollection(b); S.series[k] = b;
    $('#dlgCollection').close(); sauver();
    location.hash = '#/atelier/' + encodeURIComponent(k);
  }
});
$('#btnNouvelle').addEventListener('click', () => ouvrirCollection(null));
function supprimerCollection(k) {
  const s = S.series[k]; if (!s) return;
  const n = s.cartes.length;
  if (!confirm(n ? `Supprimer « ${nomDe(s)} » et ses ${n} carte${n > 1 ? 's' : ''} ?` : `Supprimer « ${nomDe(s)} » ?`)) return;
  const cartes = {};
  s.cartes.forEach(id => { cartes[id] = S.cartes[id]; delete S.cartes[id]; });
  delete S.series[k];
  if (S.courant.serie === k) { S.courant.serie = null; S.courant.carte = null; }
  sauver();
  if (location.hash.startsWith('#/atelier')) location.hash = '#/'; else rendreTout();
  toast(`« ${nomDe(s)} » supprimée`, 'Annuler', () => { S.series[k] = s; Object.assign(S.cartes, cartes); sauver(); rendreTout(); }, 12000);
}
function copierCarte(id, k) {
  const src = S.cartes[id], s = S.series[k]; if (!src || !s) return null;
  const c = clone(src); c.id = uid();
  S.cartes[c.id] = c; s.cartes.push(c.id); sauver();
  return c.id;
}

// ================= Navigation =================
// #/ : étagère · #/booster/<collection> · #/classeur[/<collection>] · #/cartes[/copier/<collection>] · #/atelier/<collection>
function lireRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [v, a, b] = h.split('/').map(x => decodeURIComponent(x || ''));
  return { v: v || 'etagere', a, b };
}
let routeCourante = { v: 'etagere' };
async function route() {
  const r = lireRoute();
  if (!['etagere', 'classeur', 'cartes', 'atelier', 'booster'].includes(r.v)) { location.hash = '#/'; return; }
  if (r.v !== 'booster') fermerOuverture(true);
  fermerLoupe();
  if (r.v === 'atelier') {
    if (!S.series[r.a]) { location.hash = '#/'; return; }
    if (S.courant.serie !== r.a) { S.courant.serie = r.a; S.courant.carte = S.series[r.a].cartes[0] || null; vue = 'recto'; sauver(); }
    if (!S.cartes[S.courant.carte] || !S.series[r.a].cartes.includes(S.courant.carte)) S.courant.carte = S.series[r.a].cartes[0] || null;
  }
  routeCourante = r;
  document.body.dataset.vue = r.v === 'booster' ? 'etagere' : r.v;
  $$('.onglets a').forEach(a => a.classList.toggle('on', a.dataset.vue === document.body.dataset.vue));
  if (r.v === 'atelier') await chargerImages(cartesUtiles(serieCourante()));
  rendreVue();
  if (r.v === 'booster') ouvrirBooster(r.a);
}
function rendreVue() {
  const v = document.body.dataset.vue;
  if (v === 'etagere') rendreEtagere();
  else if (v === 'classeur') rendreClasseur(routeCourante.a);
  else if (v === 'cartes') rendreToutes();
  else if (v === 'atelier') { if (!serieCourante()) { location.hash = '#/'; return; } rendreAtelier(); }
}
function rendreTout() { majRappel(); rendreVue(); }
window.addEventListener('hashchange', route);
let resizeT = null;
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { const v = document.body.dataset.vue; if (v === 'etagere') rendreEtagere(); else if (v === 'classeur') afficherDouble(); }, 150); });

// ================= Étagère =================
function rendreEtagere() {
  const keys = ordreCollections().reverse();
  const nC = toutesCartes().length;
  $('#etagereSous').textContent = keys.length ? `${keys.length} collection${keys.length > 1 ? 's' : ''} · ${nC} carte${nC > 1 ? 's' : ''}` : '';
  const el = $('#rayons');
  if (!keys.length) {
    el.innerHTML = `<div class="etagere-vide"><h2>L’étagère est vide</h2><p>Crée une première collection : un mois, ou une édition spéciale.</p>${estMobile() ? '<p>La création se fait sur ordinateur.</p>' : '<button class="btn primaire" type="button" data-act="nouvelle">+ Nouvelle collection</button>'}</div>`;
    return;
  }
  const larg = (el.clientWidth || 900) - (estMobile() ? 20 : 52);
  const g = estMobile() ? 16 : 34;
  const w = estMobile() ? Math.min(160, Math.floor((larg - g) / 2)) : 168;
  const n = Math.max(1, Math.floor((larg + g) / (w + g)));
  let h = '';
  for (let i = 0; i < keys.length; i += n) {
    const lot = keys.slice(i, i + n);
    h += `<div class="rayon" style="--n:${n};--w:${w}px;--g:${g}px">` +
      lot.map(k => `<button type="button" class="booster" data-k="${esc(k)}" data-act="ouvrir" aria-label="Ouvrir le booster ${esc(nomDe(S.series[k]))}">${svgBooster(S.series[k])}</button>`).join('') +
      '<div class="planche"></div>' +
      lot.map(k => { const s = S.series[k], c = s.cartes.length; return `<div class="etiquette"><div class="nom">${svgSymbole(symboleDe(s), 16)}<span>${esc(nomDe(s))}</span></div><div class="meta"><span>${c} carte${c > 1 ? 's' : ''}</span><button class="lien desktop" type="button" data-k="${esc(k)}" data-act="modifier">Modifier</button></div></div>`; }).join('') +
      '</div>';
  }
  el.innerHTML = h;
}
$('#rayons').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  if (b.dataset.act === 'ouvrir') location.hash = '#/booster/' + encodeURIComponent(b.dataset.k);
  else if (b.dataset.act === 'modifier') location.hash = '#/atelier/' + encodeURIComponent(b.dataset.k);
  else if (b.dataset.act === 'nouvelle') ouvrirCollection(null);
});

// ================= Ouvrir un booster =================
// Le booster se déchire, puis les cartes arrivent une à une, dans l'ordre de la collection :
// un toucher retourne la carte, le suivant passe à la carte d'après. Pour finir, toutes les cartes.
const O = { k: null, cartes: [], i: -1, etat: 'ferme' };
function ouvrirBooster(k) {
  const s = S.series[k]; if (!s) { location.hash = '#/'; return; }
  O.k = k; O.cartes = cartesDe(s); O.i = -1; O.etat = 'ferme';
  $('#ouverture').hidden = false; document.body.classList.add('sans-defilement');
  $('#oTitre').innerHTML = `${svgSymbole(symboleDe(s), 22)}<span>${esc(nomDe(s))}</span>`;
  const cfg = boosterCfg(s), p = prefixe();
  $('#oScene').innerHTML = `<button type="button" class="o-booster" id="oBooster" aria-label="Ouvrir le booster"><div class="o-haut">${M.boosterFace(cfg, p + 'h', '36 0 72 14')}</div><div class="o-corps">${M.boosterFace(cfg, p + 'c', '36 14 72 104')}</div></button>`;
  $('#oAide').innerHTML = O.cartes.length ? 'Touche le booster pour l’ouvrir' : 'Ce booster est encore vide.';
  $('#oActions').innerHTML = O.cartes.length ? '' : '<button class="btn primaire desktop" type="button" data-act="atelier">Ajouter des cartes</button>';
  O.cartes.forEach(c => { if (c.image && c.image.id) mini(c.image.id); });
}
function fermerOuverture(sansNav) {
  if ($('#ouverture').hidden) return;
  $('#ouverture').hidden = true; $('#oScene').innerHTML = ''; O.etat = 'ferme';
  if ($('#loupe').hidden) document.body.classList.remove('sans-defilement');
  if (!sansNav && location.hash.startsWith('#/booster')) location.hash = '#/';
}
function dechirer() {
  if (!O.cartes.length) return;
  O.etat = 'dechire';
  $('#oBooster').classList.add('dechire');
  $('#oAide').textContent = '';
  setTimeout(() => {
    if (O.etat !== 'dechire') return;
    $('#oScene').innerHTML = `<div class="o-pile">${svgVerso()}${svgVerso()}</div>`;
    O.etat = 'cartes';
    $('#oActions').innerHTML = '<button class="btn" type="button" data-act="tout">Tout voir</button>';
    montrerCarte(0);
  }, 700);
}
async function montrerCarte(i) {
  O.i = i; const c = O.cartes[i];
  const el = document.createElement('div');
  el.className = 'o-carte entree'; el.dataset.rarete = c.rarete || ''; if (c.promo) el.dataset.promo = '1';
  el.innerHTML = `<div class="o-inner"><div class="face dos">${svgVerso()}</div><div class="face recto"><div class="chargement"></div></div></div><div class="holo"></div>`;
  $('#oScene').appendChild(el);
  const pile = $('#oScene .o-pile'); if (pile) pile.style.visibility = O.cartes.length - i > 1 ? 'visible' : 'hidden';
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('entree')));
  $('#oAide').innerHTML = `Carte ${i + 1} sur ${O.cartes.length} · touche pour la retourner`;
  const svg = await svgVignette(c);
  const r = el.querySelector('.recto'); if (r) r.innerHTML = svg;
}
function avancer() {
  if (O.etat === 'ferme') { dechirer(); return; }
  if (O.etat !== 'cartes') return;
  const el = $('#oScene .o-carte:not(.partie)'); if (!el) return;
  const c = O.cartes[O.i];
  if (!el.classList.contains('retournee')) {
    el.classList.add('retournee');
    if (estRare(c) || c.promo) setTimeout(() => el.classList.add('brille'), 420);
    const r = c.promo ? 'Promo' : (c.rarete && M.RAR[c.rarete] ? M.RAR[c.rarete].nom : '');
    $('#oAide').innerHTML = `${esc(titreCarte(c))}${r ? ` · <b>${esc(r)}</b>` : ''}<br><span style="font-weight:700;opacity:.7">${O.i + 1} sur ${O.cartes.length} · touche pour continuer</span>`;
    return;
  }
  el.classList.add('partie'); setTimeout(() => el.remove(), 480);
  if (O.i + 1 < O.cartes.length) montrerCarte(O.i + 1); else recap();
}
async function recap() {
  O.etat = 'fini';
  const n = O.cartes.length;
  $('#oScene').innerHTML = `<div class="o-recap">${O.cartes.map(c => `<button type="button" class="o-mini" data-id="${c.id}" aria-label="${esc(titreCarte(c))}"><span class="vsvg"></span></button>`).join('')}</div>`;
  $('#oAide').innerHTML = `${n} carte${n > 1 ? 's' : ''} dans ce booster`;
  $('#oActions').innerHTML = '<button class="btn" type="button" data-act="etagere">Retour à l’étagère</button><button class="btn" type="button" data-act="classeur">Voir dans le classeur</button><button class="btn primaire desktop" type="button" data-act="atelier">Modifier la collection</button>';
  for (const b of $$('#oScene .o-mini')) { const c = S.cartes[b.dataset.id]; if (!c) continue; const svg = await svgVignette(c); const v = b.querySelector('.vsvg'); if (v) v.innerHTML = svg; }
}
$('#oScene').addEventListener('click', e => {
  const m = e.target.closest('.o-mini');
  if (m) { ouvrirLoupe(m.dataset.id, O.cartes.map(c => c.id)); return; }
  if (O.etat !== 'fini') avancer();
});
$('#oActions').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'tout') recap();
  else if (a === 'etagere') location.hash = '#/';
  else if (a === 'classeur') location.hash = '#/classeur/' + encodeURIComponent(O.k);
  else if (a === 'atelier') location.hash = '#/atelier/' + encodeURIComponent(O.k);
});
$('#oFermer').addEventListener('click', () => fermerOuverture());

// ================= Classeur =================
// Les collections dans l'ordre de leur date ; chacune commence par une page de garde,
// puis ses cartes par pages de 9, dans l'ordre de la collection.
const CL = { pages: [], i: 0, cible: null };
function pagesClasseur() {
  const pages = [];
  ordreCollections().forEach(k => {
    const l = cartesDe(S.series[k]);
    pages.push({ t: 'garde', k });
    for (let i = 0; i < l.length; i += 9) pages.push({ t: 'cartes', k, ids: l.slice(i, i + 9).map(c => c.id) });
  });
  return pages;
}
const parDouble = () => (window.innerWidth >= 1000 ? 2 : 1);
function rendreClasseur(cible) {
  CL.pages = pagesClasseur();
  $('#clAller').innerHTML = '<option value="">Aller à une collection…</option>' + ordreCollections().map(k => `<option value="${esc(k)}">${esc(nomDe(S.series[k]))}</option>`).join('');
  if (cible && cible !== CL.cible && S.series[cible]) CL.i = Math.max(0, CL.pages.findIndex(p => p.k === cible));
  CL.cible = cible || null;
  afficherDouble();
}
function pageHtml(pg, num) {
  if (!pg) return '<div class="cl-page vierge"></div>';
  const s = S.series[pg.k];
  if (pg.t === 'garde') {
    const n = s.cartes.length;
    return `<div class="cl-page garde"><div class="cl-booster">${svgBooster(s)}</div><h2>${svgSymbole(symboleDe(s), 22)}<span>${esc(nomDe(s))}</span></h2><p>${esc(dateLisible(dateDe(s)))} · ${n} carte${n > 1 ? 's' : ''}</p><div class="cl-num">${num + 1}</div></div>`;
  }
  return `<div class="cl-page"><div class="pochettes">${Array.from({ length: 9 }, (_, j) => (pg.ids[j] ? `<button type="button" class="pochette" data-id="${pg.ids[j]}" aria-label="${esc(titreCarte(S.cartes[pg.ids[j]]))}"><span class="vsvg"></span></button>` : '<div class="pochette"></div>')).join('')}</div><div class="cl-num">${num + 1}</div></div>`;
}
function afficherDouble() {
  const n = parDouble(), el = $('#clDouble');
  el.classList.toggle('deux', n === 2); el.classList.toggle('une', n === 1);
  if (!CL.pages.length) {
    el.innerHTML = '<div class="cl-page garde"><h2>Le classeur est vide</h2><p>Les cartes de vos collections viendront se ranger ici.</p></div>';
    $('#clPrec').disabled = $('#clSuiv').disabled = true; $('#clPage').textContent = ''; return;
  }
  CL.i = Math.max(0, Math.min(CL.i - (CL.i % n), CL.pages.length - 1));
  const pages = []; for (let j = 0; j < n; j++) pages.push(CL.pages[CL.i + j] || null);
  el.innerHTML = pages.map((pg, j) => pageHtml(pg, CL.i + j)).join('<div class="anneaux"><span></span><span></span><span></span><span></span></div>');
  $('#clPrec').disabled = CL.i <= 0; $('#clSuiv').disabled = CL.i + n >= CL.pages.length;
  const fin = Math.min(CL.pages.length, CL.i + n);
  $('#clPage').textContent = fin > CL.i + 1 ? `Pages ${CL.i + 1} et ${fin} sur ${CL.pages.length}` : `Page ${CL.i + 1} sur ${CL.pages.length}`;
  remplirPochettes(el);
}
async function remplirPochettes(racine) {
  for (const v of racine.querySelectorAll('.pochette[data-id] .vsvg')) {
    const c = S.cartes[v.parentElement.dataset.id]; if (!c) continue;
    const svg = await svgVignette(c);
    if (v.isConnected) v.innerHTML = svg;
  }
}
function tourner(d) {
  const n = parDouble(), ni = CL.i - (CL.i % n) + d * n;
  if (ni < 0 || ni >= CL.pages.length) return;
  const el = $('#clDouble');
  el.classList.add(d > 0 ? 'sort-g' : 'sort-d');
  setTimeout(() => {
    CL.i = ni; afficherDouble();
    el.classList.remove('sort-g', 'sort-d'); el.classList.add(d > 0 ? 'sort-d' : 'sort-g');
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('sort-g', 'sort-d')));
  }, 200);
}
$('#clPrec').addEventListener('click', () => tourner(-1));
$('#clSuiv').addEventListener('click', () => tourner(1));
$('#clAller').addEventListener('change', e => { const k = e.target.value; if (!k) return; CL.i = Math.max(0, CL.pages.findIndex(p => p.k === k)); afficherDouble(); e.target.value = ''; });
$('#clDouble').addEventListener('click', e => { const b = e.target.closest('.pochette[data-id]'); if (b) ouvrirLoupe(b.dataset.id, CL.pages.flatMap(p => p.ids || [])); });
(function () {
  let x0 = null; const el = $('#clLivre');
  el.addEventListener('pointerdown', e => { x0 = e.clientX; });
  el.addEventListener('pointerup', e => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 60) tourner(dx < 0 ? 1 : -1); });
})();

// ================= Toutes les cartes =================
const TC = { copier: null, obs: null, liste: [] };
const sansAccents = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function texteCarte(c) {
  const l = [titreCarte(c), c.infos, c.petitePhrase, c.effet1, c.effet2, c.regle, c.titreRegle, c.devise, c.evolueDeNom];
  if (c.talent) l.push(c.talent.nom, c.talent.texte);
  (c.capacites || []).forEach(x => l.push(x.nom, x.texte));
  if (c.citation) l.push(c.citation.phrase, c.citation.auteur, c.citation.contexte);
  return sansAccents(l.filter(Boolean).join(' '));
}
let tcInit = false;
function rendreToutes() {
  if (!tcInit) {
    tcInit = true;
    $('#tcType').innerHTML = '<option value="">Tous les types</option>' + [['moment', 'Moments'], ['objet', 'Objets'], ['lieu', 'Lieux'], ['personnage', 'Personnages'], ['citation', 'Citations'], ['theme', 'Cartes thème']].map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
    $('#tcTheme').innerHTML = '<option value="">Tous les thèmes</option>' + M.THEMES.map(t => `<option value="${t.id}">${esc(t.nom)}</option>`).join('');
    $('#tcRarete').innerHTML = '<option value="">Toutes les raretés</option>' + M.RARETES.map(r => `<option value="${r.id}">${esc(r.nom)}</option>`).join('') + '<option value="promo">Promo</option>';
  }
  const r = routeCourante;
  TC.copier = r.a === 'copier' && S.series[r.b] ? r.b : null;
  $('#tcCopier').hidden = !TC.copier;
  if (TC.copier) $('#tcCopierTxt').textContent = `Choisis la carte à copier dans « ${nomDe(S.series[TC.copier])} ».`;
  const co = $('#tcCollection'), v = co.value;
  co.innerHTML = '<option value="">Toutes les collections</option>' + ordreCollections().map(k => `<option value="${esc(k)}">${esc(nomDe(S.series[k]))}</option>`).join('');
  co.value = S.series[v] ? v : '';
  filtrer();
}
function filtrer() {
  const q = sansAccents($('#tcRecherche').value.trim()), type = $('#tcType').value, th = $('#tcTheme').value, ra = $('#tcRarete').value, co = $('#tcCollection').value;
  const mots = q ? q.split(/\s+/) : [];
  const res = [];
  ordreCollections().forEach(k => {
    if (co && co !== k) return;
    const num = numerosDe(S.series[k]);
    cartesDe(S.series[k]).forEach(c => {
      if (type && c.categorie !== type) return;
      if (th && !((c.categorie === 'moment' || c.categorie === 'theme') && c.theme === th)) return;
      if (ra === 'promo' ? !c.promo : (ra && c.rarete !== ra)) return;
      if (mots.length) { const t = texteCarte(c); if (!mots.every(m => t.includes(m))) return; }
      res.push({ c, k, num: num[c.id] || '' });
    });
  });
  TC.liste = res.map(x => x.c.id);
  $('#tcCompte').textContent = `${res.length} carte${res.length > 1 ? 's' : ''}`;
  const g = $('#tcGrille');
  if (TC.obs) TC.obs.disconnect();
  g.innerHTML = res.length
    ? res.map(({ c, k, num }) => `<button type="button" class="tc-carte" data-id="${c.id}"><span class="vsvg"></span><span class="tc-nom">${esc(titreCarte(c))}</span><span class="tc-meta">${esc(nomDe(S.series[k]))}${num ? ' · ' + esc(num.split(' · ').pop()) : ''}</span></button>`).join('')
    : `<div class="vide" style="grid-column:1/-1;text-align:center;padding:40px">${toutesCartes().length ? 'Aucune carte ne correspond à ta recherche.' : 'Aucune carte pour l’instant.'}</div>`;
  TC.obs = new IntersectionObserver(entrees => entrees.forEach(en => {
    if (!en.isIntersecting) return;
    TC.obs.unobserve(en.target);
    const c = S.cartes[en.target.dataset.id];
    if (c) svgVignette(c).then(svg => { const v = en.target.querySelector('.vsvg'); if (v) v.innerHTML = svg; });
  }), { root: $('#vCartes'), rootMargin: '400px' });
  g.querySelectorAll('.tc-carte').forEach(b => TC.obs.observe(b));
}
['#tcRecherche', '#tcType', '#tcTheme', '#tcRarete', '#tcCollection'].forEach(s => $(s).addEventListener('input', filtrer));
$('#tcGrille').addEventListener('click', e => {
  const b = e.target.closest('.tc-carte'); if (!b) return;
  if (TC.copier) {
    const k = TC.copier, id = copierCarte(b.dataset.id, k);
    if (id) { S.courant.serie = k; S.courant.carte = id; location.hash = '#/atelier/' + encodeURIComponent(k); toast(`Carte copiée dans « ${nomDe(S.series[k])} »`); }
    return;
  }
  ouvrirLoupe(b.dataset.id, TC.liste);
});
$('#tcCopierAnnuler').addEventListener('click', () => { location.hash = TC.copier ? '#/atelier/' + encodeURIComponent(TC.copier) : '#/cartes'; });

// ================= Loupe : une carte en grand =================
const L = { liste: [], i: 0 };
function ouvrirLoupe(id, liste) {
  L.liste = liste && liste.includes(id) ? liste.slice() : [id]; L.i = L.liste.indexOf(id);
  $('#loupe').hidden = false; document.body.classList.add('sans-defilement');
  afficherLoupe();
}
function fermerLoupe() {
  if ($('#loupe').hidden) return;
  $('#loupe').hidden = true; $('#lCarte .l-svg').innerHTML = '';
  if ($('#ouverture').hidden) document.body.classList.remove('sans-defilement');
}
async function afficherLoupe() {
  const id = L.liste[L.i], c = S.cartes[id]; if (!c) { fermerLoupe(); return; }
  const s = serieDe(id), lc = $('#lCarte');
  lc.classList.toggle('rare', estRare(c) || !!c.promo); lc.style.transform = '';
  lc.querySelector('.l-svg').innerHTML = '<div class="chargement"></div>';
  const num = s ? (numerosDe(s)[id] || '') : '';
  $('#lInfo').innerHTML = `<b>${esc(titreCarte(c))}</b><span>${s ? svgSymbole(symboleDe(s), 15) + ' ' + esc(nomDe(s)) : ''}${num ? ' · ' + esc(num.split(' · ').pop()) : ''}</span>${L.liste.length > 1 ? `<span style="opacity:.7;font-size:12.5px">${L.i + 1} / ${L.liste.length}</span>` : ''}`;
  $('#lPrec').disabled = L.i <= 0; $('#lSuiv').disabled = L.i >= L.liste.length - 1;
  const svg = await svgVignette(c);
  if (L.liste[L.i] === id && !$('#loupe').hidden) lc.querySelector('.l-svg').innerHTML = svg;
}
function loupeAller(d) { const n = L.i + d; if (n < 0 || n >= L.liste.length) return; L.i = n; afficherLoupe(); }
$('#lPrec').addEventListener('click', () => loupeAller(-1));
$('#lSuiv').addEventListener('click', () => loupeAller(1));
$('#lFermer').addEventListener('click', fermerLoupe);
(function () {
  const lc = $('#lCarte');
  lc.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = lc.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    lc.style.transform = `perspective(1200px) rotateY(${((x - 0.5) * 14).toFixed(2)}deg) rotateX(${((0.5 - y) * 12).toFixed(2)}deg)`;
    lc.querySelector('.holo').style.backgroundPosition = `${x * 100}% ${y * 100}%`;
  });
  lc.addEventListener('pointerleave', () => { lc.style.transform = ''; });
  let x0 = null;
  $('#loupe').addEventListener('pointerdown', e => { x0 = e.clientX; });
  $('#loupe').addEventListener('pointerup', e => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 60 && e.pointerType !== 'mouse') loupeAller(dx < 0 ? 1 : -1); });
})();
$('#lModifier').addEventListener('click', () => {
  const id = L.liste[L.i], k = cleDe(id); if (!k) return;
  S.courant.serie = k; S.courant.carte = id; vue = 'recto';
  fermerLoupe(); fermerOuverture(true);
  if (location.hash === '#/atelier/' + encodeURIComponent(k)) route(); else location.hash = '#/atelier/' + encodeURIComponent(k);
});
$('#lCopier').addEventListener('click', () => ouvrirCopier(L.liste[L.i]));

// ---- Copier une carte dans une collection ----
let cpId = null;
function ouvrirCopier(id) {
  cpId = id; const sienne = cleDe(id);
  $('#cpListe').innerHTML = ordreCollections().reverse().map(k => { const s = S.series[k], n = s.cartes.length; return `<button type="button" data-k="${esc(k)}">${svgSymbole(symboleDe(s), 22)}<span>${esc(nomDe(s))}${k === sienne ? ' (la sienne)' : ''}</span><small>${n} carte${n > 1 ? 's' : ''}</small></button>`; }).join('');
  $('#dlgCopier').showModal();
}
$('#cpListe').addEventListener('click', e => {
  const b = e.target.closest('[data-k]'); if (!b) return;
  const k = b.dataset.k, id = copierCarte(cpId, k);
  $('#dlgCopier').close();
  if (id) toast(`Carte copiée dans « ${nomDe(S.series[k])} »`, 'Ouvrir', () => { S.courant.serie = k; S.courant.carte = id; fermerLoupe(); location.hash = '#/atelier/' + encodeURIComponent(k); });
  rendreVue();
});
$('#cpAnnuler').addEventListener('click', () => $('#dlgCopier').close());

// ---- Clavier ----
document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  if (!$('#loupe').hidden) {
    if (e.key === 'Escape') fermerLoupe(); else if (e.key === 'ArrowRight') loupeAller(1); else if (e.key === 'ArrowLeft') loupeAller(-1);
    return;
  }
  if (!$('#ouverture').hidden) {
    if (e.key === 'Escape') fermerOuverture();
    else if ([' ', 'Enter', 'ArrowRight'].includes(e.key)) { e.preventDefault(); if (O.etat !== 'fini') avancer(); }
    return;
  }
  if (document.body.dataset.vue === 'classeur' && !/INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) {
    if (e.key === 'ArrowRight') tourner(1); else if (e.key === 'ArrowLeft') tourner(-1);
  }
});

// ================= Sauvegarde et réglages =================
function majRappel() {
  const el = $('#rappel');
  if (Partage.connecte()) { el.textContent = ''; el.classList.remove('alerte'); return; }   // Drive garde déjà une copie par jour
  const d = S.reglages.dernierExport, n = toutesCartes().length;
  const jours = d ? Math.floor((Date.now() - new Date(d).getTime()) / 864e5) : null;
  let txt, alerte = false;
  if (jours == null) { txt = n ? 'Aucune sauvegarde' : ''; alerte = n > 0; }
  else { txt = jours === 0 ? 'Sauvegarde exportée aujourd’hui' : `Dernière sauvegarde : il y a ${jours} jour${jours > 1 ? 's' : ''}`; alerte = jours > 30; }
  el.textContent = txt; el.classList.toggle('alerte', alerte);
  el.title = alerte ? 'Connecte le classeur à Google Drive, ou exporte une sauvegarde : « Réglages » › « Exporter une sauvegarde ».' : '';
}
function ouvrirMenu() {
  $('#mDecX').value = S.reglages.decX || 0; $('#mDecY').value = S.reglages.decY || 0;
  $('#dlgMenu').showModal();
}
$('#btnMenu').addEventListener('click', ouvrirMenu);
$('#rappel').addEventListener('click', ouvrirMenu);
$('#mFermer').addEventListener('click', () => $('#dlgMenu').close());
$('#mDecX').addEventListener('input', e => { S.reglages.decX = +e.target.value || 0; sauver(); });
$('#mDecY').addEventListener('input', e => { S.reglages.decY = +e.target.value || 0; sauver(); });
$('#mExporter').addEventListener('click', async () => {
  const btn = $('#mExporter'); btn.disabled = true;
  await chargerImages(toutesCartes());   // la sauvegarde contient toutes les images
  S.reglages.dernierExport = new Date().toISOString();
  telecharger(new Blob([JSON.stringify(S)], { type: 'application/json' }), `memodex-sauvegarde-${aujourdhui()}.json`);
  btn.disabled = false; majRappel(); sauver();
});
$('#mImporter').addEventListener('click', () => $('#fichierSauvegarde').click());
$('#fichierSauvegarde').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const d = JSON.parse(rd.result); if (!d.series || !d.cartes) throw new Error();
      if (!confirm('Remplacer tout le classeur par cette sauvegarde ?' + (Partage.connecte() ? ' Le remplacement s’appliquera aussi chez l’autre, via Google Drive.' : ''))) return;
      S = Object.assign(etatVide(), d); S.reglages = Object.assign(etatVide().reglages, d.reglages || {}); S.courant = { serie: null, carte: null };
      migrer(S); toutesCartes().forEach(completer); normaliserImages(true); minis.clear();
      sauver(); $('#dlgMenu').close();
      if (location.hash === '#/' || location.hash === '') rendreTout(); else location.hash = '#/';
    } catch (err) { alert('Ce fichier n’est pas une sauvegarde Mémodex valide.'); }
    e.target.value = '';
  };
  rd.readAsText(f);
});
// Ajoute les cartes d'un fichier (sauvegarde ou lot de cartes) sans rien effacer.
// Chaque carte reçoit un nouvel identifiant ; une collection du même mois est complétée.
$('#mAjouter').addEventListener('click', () => $('#fichierAjout').click());
$('#fichierAjout').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const d = JSON.parse(rd.result); if (!d.series || !d.cartes) throw new Error();
      const E = { series: clone(d.series), cartes: d.cartes };
      migrer(E);
      const nouv = {}; Object.keys(E.cartes).forEach(id => { nouv[id] = uid(); });
      let n = 0, premiere = null;
      Object.keys(E.series).sort((a, b) => dateDe(E.series[a]).localeCompare(dateDe(E.series[b]))).forEach(k => {
        const src = E.series[k];
        let dk = src.type === 'mensuelle' ? collectionDuMois(src.annee, src.mois) : (S.series[k] ? k : null);
        if (!dk) { dk = src.type === 'mensuelle' ? nouvelleCle('mensuelle', src.annee, src.mois) : (k === 'themes' ? 'themes' : 'p' + uid()); S.series[dk] = Object.assign({}, src, { cartes: [] }); normaliserCollection(S.series[dk]); }
        const dest = S.series[dk];
        src.cartes.forEach(old => {
          const c = E.cartes[old]; if (!c) return;
          const id = nouv[old]; c.id = id; if (c.evolueDe && nouv[c.evolueDe]) c.evolueDe = nouv[c.evolueDe];
          completer(c); S.cartes[id] = c; dest.cartes.push(id); n++;
          if (!premiere) premiere = dk;
        });
      });
      normaliserImages(false);
      sauver(); $('#dlgMenu').close(); rendreTout();
      alert(n + (n > 1 ? ' cartes ajoutées.' : ' carte ajoutée.'));
    } catch (err) { alert('Ce fichier ne contient pas de cartes Mémodex.'); }
    e.target.value = '';
  };
  rd.readAsText(f);
});

// ================= Classeur partagé (Google Drive, en ligne) =================
// Chaque appareil écrit son propre fichier dans « donnees/ » et lit ceux des autres :
// personne n'écrit jamais dans le fichier d'un autre, donc pas de conflit.
// Chaque fichier contient tout le classeur, avec la date de la dernière modification de chaque
// carte et de chaque collection : à la fusion, la version la plus récente gagne.
// Les images des cartes sont des fichiers à part dans « images/ », jamais modifiés ni effacés.
// Une copie du classeur est aussi rangée chaque jour dans « sauvegardes/ ».
const Partage = (function () {
  const enLigne = !!(window.MemodexDrive && MemodexDrive.actif());
  let dossier = null;                 // le dossier Drive (ou, dans les tests, un dossier simulé)
  let meta = null;                    // { device, nom, t, del, ts, delS, sig, sigS }
  let vus = {};                       // fichier d'un autre appareil → date de modification déjà lue
  let imagesPresentes = null;         // noms des fichiers dans images/
  let enCours = Promise.resolve(), minuterie = null, dernierOk = 0, erreur = '', aConnecter = false;

  const kv = (k, v) => (v === undefined ? DB.op('kv', 'readonly', s => s.get(k)) : DB.op('kv', 'readwrite', s => s.put(v, k)));
  const sigCarte = c => JSON.stringify(c, (k, v) => (k === 'data' ? undefined : v));
  const sigSerie = s => JSON.stringify(s);
  const propre = nom => (nom || 'moi').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'moi';
  const monFichier = () => `${propre(meta.nom)}-${meta.device}.json`;
  async function sousDossier(nom) { return dossier.getDirectoryHandle(nom, { create: true }); }
  async function ecrireFichier(dir, nom, contenu) { const h = await dir.getFileHandle(nom, { create: true }); const w = await h.createWritable(); await w.write(contenu); await w.close(); }
  async function lister(dir) { const l = []; for await (const [nom, h] of dir.entries()) if (h.kind === 'file') l.push(nom); return l; }

  // ---- Repérer les changements faits sur cet appareil ----
  function noterChangements() {
    const now = Date.now(); let n = 0;
    for (const id in S.cartes) { const g = sigCarte(S.cartes[id]); if (meta.sig[id] !== g) { meta.sig[id] = g; meta.t[id] = now; n++; } }
    for (const id in meta.sig) if (!S.cartes[id]) { delete meta.sig[id]; meta.del[id] = now; n++; }
    for (const k in S.series) { const g = sigSerie(S.series[k]); if (meta.sigS[k] !== g) { meta.sigS[k] = g; meta.ts[k] = now; n++; } }
    for (const k in meta.sigS) if (!S.series[k]) { delete meta.sigS[k]; meta.delS[k] = now; n++; }
    return n;
  }
  function resigner() {
    meta.sig = {}; meta.sigS = {};
    for (const id in S.cartes) meta.sig[id] = sigCarte(S.cartes[id]);
    for (const k in S.series) meta.sigS[k] = sigSerie(S.series[k]);
  }

  // ---- Fusionner le fichier d'un autre appareil ----
  function fusionner(R) {
    let n = 0;
    const ids = new Set([...Object.keys(R.t || {}), ...Object.keys(R.del || {})]);
    for (const id of ids) {
      const rEdit = R.cartes && R.cartes[id] ? (R.t[id] || 0) : 0, rDel = (R.del || {})[id] || 0;
      const lEdit = S.cartes[id] ? (meta.t[id] || 0) : 0, lDel = meta.del[id] || 0;
      if (Math.max(rEdit, rDel) <= Math.max(lEdit, lDel)) continue;
      if (rEdit >= rDel) {
        const c = clone(R.cartes[id]), loc = S.cartes[id];
        if (c.image && loc && loc.image && loc.image.id === c.image.id && loc.image.data) c.image.data = loc.image.data;
        completer(c); S.cartes[id] = c; meta.t[id] = rEdit; n++;
      } else if (S.cartes[id]) { delete S.cartes[id]; meta.del[id] = rDel; n++; }
      else meta.del[id] = rDel;
    }
    const rdelS = R.delS || {};
    for (const k in rdelS) {
      const t = rdelS[k];
      if (t > (meta.delS[k] || 0)) meta.delS[k] = t;
      if (S.series[k] && t > (meta.ts[k] || 0)) { delete S.series[k]; n++; }
    }
    for (const k in (R.ts || {})) {
      const rs = R.series && R.series[k];
      if (!rs || R.ts[k] <= (meta.ts[k] || 0) || R.ts[k] <= (meta.delS[k] || 0)) continue;
      if (!rs.type && !(rs.cartes || []).length) continue;            // ancienne série vide
      const avant = S.series[k];
      S.series[k] = clone(rs); meta.ts[k] = R.ts[k]; n++;
      // une carte ajoutée ici au même moment n'est pas perdue
      if (avant) avant.cartes.forEach(id => { if (S.cartes[id] && !S.series[k].cartes.includes(id) && !serieDe(id)) S.series[k].cartes.push(id); });
    }
    return n;
  }
  function ranger() {
    // retire des collections les cartes supprimées, et range les cartes orphelines
    const place = new Set();
    for (const k in S.series) S.series[k].cartes = S.series[k].cartes.filter(id => S.cartes[id] && !place.has(id) && place.add(id));
    const orphelines = Object.keys(S.cartes).filter(id => !place.has(id));
    if (orphelines.length) {
      let k = S.courant.serie && S.series[S.courant.serie] ? S.courant.serie : ordreCollections().pop();
      if (!k) { k = 'p' + uid(); S.series[k] = { type: 'perso', nom: 'Cartes à ranger', symbole: { id: 'cadeau' }, prefixe: 'À RANGER', date: aujourdhui(), booster: { titre: '', sousTitre: '', image: null }, cartes: [] }; }
      S.series[k].cartes.push(...orphelines);
    }
    if (S.courant.serie && !S.series[S.courant.serie]) { S.courant.serie = null; S.courant.carte = null; }
    if (S.courant.carte && !S.cartes[S.courant.carte]) S.courant.carte = serieCourante() ? serieCourante().cartes[0] || null : null;
  }
  // Après une fusion : mise au format des collections, rangement. Ce qui change à cette étape
  // est daté de maintenant (pour être partagé) ; le reste garde les dates reçues.
  function apresFusion() {
    const avant = {}; for (const k in S.series) avant[k] = sigSerie(S.series[k]);
    migrer(S); ranger(); toutesCartes().forEach(completer);
    const now = Date.now();
    meta.sig = {}; for (const id in S.cartes) meta.sig[id] = sigCarte(S.cartes[id]);
    for (const k in S.series) { const g = sigSerie(S.series[k]); if (avant[k] !== g) meta.ts[k] = now; meta.sigS[k] = g; }
    for (const k in avant) if (!S.series[k]) { meta.delS[k] = now; delete meta.sigS[k]; }
  }

  // ---- Images ----
  const extDe = d => (/^data:image\/(\w+)/.exec(d) || [, 'png'])[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg');
  async function envoyerImages() {
    const dir = await sousDossier('images');
    if (!imagesPresentes) imagesPresentes = new Set(await lister(dir));
    const ids = new Set(toutesCartes().map(c => c.image && c.image.id).filter(Boolean));
    for (const id of ids) {
      if ([...imagesPresentes].some(f => f.startsWith(id + '.'))) continue;
      const c = toutesCartes().find(o => o.image && o.image.id === id && o.image.data);
      const data = c ? c.image.data : await DB.getImg(id);
      if (!data) continue;
      const nom = `${id}.${extDe(data)}`;
      await ecrireFichier(dir, nom, await (await fetch(data)).blob());
      imagesPresentes.add(nom);
    }
  }
  async function lireImage(id) {
    if (!dossier || aConnecter || !(await autorise(false))) return null;
    try {
      const dir = await sousDossier('images');
      if (!imagesPresentes) imagesPresentes = new Set(await lister(dir));
      let nom = [...imagesPresentes].find(f => f.startsWith(id + '.'));
      if (!nom) { imagesPresentes = new Set(await lister(dir)); nom = [...imagesPresentes].find(f => f.startsWith(id + '.')); }
      if (!nom) return null;
      const f = await (await dir.getFileHandle(nom)).getFile();
      // le type vient de l'extension : certains stockages ne le gardent pas
      const ext = nom.split('.').pop().toLowerCase();
      const type = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }[ext] || f.type;
      const blob = new Blob([f], { type });
      return await new Promise(res => { const rd = new FileReader(); rd.onload = () => res(rd.result); rd.onerror = () => res(null); rd.readAsDataURL(blob); });
    } catch (e) { return null; }
  }

  // ---- Une synchronisation complète ----
  async function synchro(ecrireQuandMeme) {
    if (!dossier || aConnecter || !(await autorise(false))) { majEtat(); return; }
    try {
      const local = noterChangements();
      const dir = await sousDossier('donnees');
      let recues = 0; const qui = new Set();
      for (const nom of await lister(dir)) {
        if (!nom.endsWith('.json') || nom === monFichier()) continue;
        const h = await dir.getFileHandle(nom);
        const date = h.dateModif || (await h.getFile()).lastModified;
        if (vus[nom] === date) continue;
        let texte;
        try { texte = await (await h.getFile()).text(); } catch (e) { if (e.auth) throw e; continue; }
        try {
          const R = JSON.parse(texte);
          if (R.app === 'memodex') { const n = fusionner(R); if (n) { recues += n; qui.add(R.nom || 'quelqu’un'); } }
          vus[nom] = date;
        } catch (e) { /* fichier en cours d'écriture : on réessaiera */ }
      }
      if (recues) {
        apresFusion();
        await DB.setEtat(etatLeger());
        rendreTout();
        annoncer(`Classeur mis à jour par ${[...qui].join(', ')}`);
      }
      if (local || recues || ecrireQuandMeme) {
        await envoyerImages();
        const contenu = JSON.stringify({ app: 'memodex', format: 2, device: meta.device, nom: meta.nom, ecrit: Date.now(), series: S.series, cartes: etatLeger().cartes, t: meta.t, del: meta.del, ts: meta.ts, delS: meta.delS });
        await ecrireFichier(dir, monFichier(), contenu);
        await sauvegardeDuJour(contenu);
      }
      await kv('partage', meta);
      dernierOk = Date.now(); erreur = '';
    } catch (e) {
      if (e && e.auth) { aConnecter = true; erreur = ''; }
      else { erreur = 'Drive injoignable'; console.warn(e); }
    }
    majEtat();
  }
  async function sauvegardeDuJour(contenu) {
    const dir = await sousDossier('sauvegardes'), nom = `${aujourdhui()}-${propre(meta.nom)}.json`;
    await ecrireFichier(dir, nom, contenu);
    // on garde les 60 dernières copies de cet appareil
    const miennes = (await lister(dir)).filter(f => f.endsWith(`-${propre(meta.nom)}.json`)).sort();
    for (const f of miennes.slice(0, Math.max(0, miennes.length - 60))) { try { await dir.removeEntry(f); } catch (e) {} }
  }
  const lancer = force => { enCours = enCours.then(() => synchro(force)); return enCours; };
  async function autorise(demander) {
    if (!dossier) return false;
    try {
      const o = { mode: 'readwrite' };
      if ((await dossier.queryPermission(o)) === 'granted') return true;
      return demander ? (await dossier.requestPermission(o)) === 'granted' : false;
    } catch (e) { return false; }
  }

  // ---- Interface ----
  function annoncer(txt) { $('#etat').textContent = txt; setTimeout(() => { if ($('#etat').textContent === txt) $('#etat').textContent = 'Enregistré ✓'; }, 6000); }
  function majEtat() {
    const pill = $('#partageEtat'), ban = $('#banniere');
    const config = enLigne && MemodexDrive.dossierConfig();
    if (!enLigne) {
      pill.hidden = true;
      ban.hidden = false; $('#banniereBtn').hidden = true;
      $('#banniereTxt').textContent = 'Le partage avec Google Drive n’est pas encore configuré (voir le guide). En attendant, les cartes restent dans ce navigateur.';
      $('#pEtat').textContent = 'Mémodex doit être ouvert depuis son adresse en ligne, avec config.js rempli, pour se connecter à Google Drive.';
      $('#pConnecter').hidden = true; $('#pDossier').hidden = true;
    } else if (aConnecter || !dossier) {
      pill.hidden = false; pill.classList.add('alerte'); pill.textContent = '☁ Se connecter'; pill.title = 'Se connecter à Google pour synchroniser le classeur';
      ban.hidden = false; $('#banniereBtn').hidden = false;
      $('#banniereTxt').textContent = dossier ? 'Connecte-toi avec Google pour synchroniser le classeur partagé.' : 'Connecte-toi avec Google pour retrouver et partager vos cartes.';
      $('#pEtat').textContent = 'Pas connecté à Google Drive pour le moment.';
      $('#pConnecter').hidden = false; $('#pDossier').hidden = true;
    } else {
      ban.hidden = true; pill.hidden = false;
      pill.classList.toggle('alerte', !!erreur);
      pill.textContent = erreur ? '☁ ' + erreur : (dernierOk ? '☁ À jour' : '☁ Synchronisation…');
      pill.title = `Dossier partagé : ${dossier.name}` + (dernierOk ? ` · dernière synchro à ${new Date(dernierOk).toLocaleTimeString('fr-FR')}` : '');
      $('#pEtat').textContent = `Connecté au dossier « ${dossier.name} » en tant que ${meta.nom}.` + (dernierOk ? ` Dernière synchro à ${new Date(dernierOk).toLocaleTimeString('fr-FR')}.` : '');
      $('#pConnecter').hidden = true; $('#pDossier').hidden = !!config;
    }
    majRappel();
  }
  // À appeler depuis un clic : la fenêtre de connexion Google s'ouvre aussitôt.
  async function connecter(changerDossier) {
    if (!enLigne) { alert('Ouvre Mémodex depuis son adresse en ligne pour te connecter à Google Drive (voir le guide).'); return; }
    try { await MemodexDrive.connecter(); } catch (e) { alert('La connexion à Google a été annulée ou n’a pas abouti.'); majEtat(); return; }
    let id = changerDossier ? null : (MemodexDrive.dossierConfig() || (dossier && dossier.id) || null);
    if (!id) {
      const lien = prompt('Colle le lien du dossier Google Drive partagé (ouvre le dossier dans Drive, puis copie l’adresse de la page) :');
      id = MemodexDrive.idDuLien(lien);
      if (!id) { if (lien) alert('Ce lien ne ressemble pas à un lien de dossier Google Drive.'); majEtat(); return; }
    }
    let info;
    try { info = await MemodexDrive.infoDossier(id); }
    catch (e) { alert('Impossible d’ouvrir le dossier partagé. Vérifie qu’il est bien partagé avec ce compte Google, avec le rôle « Éditeur ».'); majEtat(); return; }
    try { const u = await MemodexDrive.utilisateur(); if (u && u.displayName) meta.nom = u.displayName.split(' ')[0]; } catch (e) {}
    if (!meta.nom || meta.nom === 'moi') meta.nom = (prompt('Ton prénom (pour savoir qui a modifié le classeur) :') || '').trim() || 'moi';
    if (!dossier || dossier.id !== info.id) { vus = {}; imagesPresentes = null; }
    dossier = MemodexDrive.dossier(info.id, info.name);
    await kv('dossier', { drive: info.id, name: info.name }); await kv('partage', meta);
    aConnecter = false; erreur = ''; dernierOk = 0;
    $('#etat').textContent = 'Synchronisation…'; majEtat();
    await lancer(true);
    minis.clear(); rendreTout();
  }

  async function demarrer() {
    meta = (await kv('partage')) || null;
    if (!meta || !meta.device) meta = { device: Math.random().toString(36).slice(2, 8), nom: 'moi', t: {}, del: {}, ts: {}, delS: {}, sig: null, sigS: null };
    meta.delS = meta.delS || {};
    if (!meta.sig) { resigner(); const now = Date.now(); for (const id in S.cartes) meta.t[id] = meta.t[id] || now; for (const k in S.series) meta.ts[k] = meta.ts[k] || now; }
    await kv('partage', meta);
    $('#pConnecter').addEventListener('click', () => connecter(false));
    $('#pDossier').addEventListener('click', () => connecter(true));
    $('#banniereBtn').addEventListener('click', () => connecter(false));
    $('#partageEtat').addEventListener('click', () => (aConnecter || !dossier ? connecter(false) : lancer(true)));
    if (enLigne) {
      const sauve = await kv('dossier');
      const id = MemodexDrive.dossierConfig() || (sauve && sauve.drive) || null;
      if (id) dossier = MemodexDrive.dossier(id, (sauve && sauve.drive === id && sauve.name) || 'Mémodex');
      aConnecter = true;                 // une connexion Google (un clic) à chaque ouverture
    }
    majEtat();
    setInterval(() => { if (dossier && !aConnecter && !document.hidden) lancer(false); }, 8000);
    window.addEventListener('focus', () => { if (dossier && !aConnecter) lancer(false); });
  }
  function apresSauvegarde() { if (!dossier || aConnecter) return; clearTimeout(minuterie); minuterie = setTimeout(() => lancer(false), 1200); }
  const connecte = () => !!dossier && !aConnecter;
  // pour les tests automatiques : brancher un dossier simulé
  window.__memodexPartage = { brancher: async h => { dossier = h; vus = {}; imagesPresentes = null; aConnecter = false; return lancer(true); }, synchro: () => lancer(false), nom: n => { meta.nom = n; } };
  return { demarrer, apresSauvegarde, lireImage, connecte, majEtat };
})();

// ================= Démarrage =================
(async function () {
  const fams = window.MEMODEX_FONTS || [];
  try { await Promise.all(fams.map(f => document.fonts.load(`${f.style} ${f.weight} 16px ${f.family}`))); } catch (e) {}
  await DB.open();
  const d = await DB.getEtat();
  if (d && d.series) {
    S = Object.assign(etatVide(), d);
    S.reglages = Object.assign(etatVide().reglages, d.reglages || {});
    S.courant = Object.assign({ serie: null, carte: null }, d.courant || {});
  }
  migrer(S);                          // anciennes séries du mois → collections
  toutesCartes().forEach(completer);
  normaliserImages(false);
  await route();
  $('#etat').textContent = 'Prêt';
  sauver();
  await Partage.demarrer();
  nettoyerImages();
})();
})();
