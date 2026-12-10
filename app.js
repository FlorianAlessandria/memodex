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
// ---- Collections en préparation ----
// Une nouvelle collection reste en préparation jusqu'à ce que son créateur indique qu'il l'a
// offerte : lui la voit normalement, l'autre ne voit qu'un booster gris, sans rien dessus.
function estAMoi(s) {
  const a = s && s.auteur; if (!a) return true;
  const m = Partage.moi();
  return (!!m && a.id === m.id) || a.id === 'appareil:' + Partage.appareil();
}
const estVisible = s => !!s && (!s.prepa || estAMoi(s));
const collectionsVisibles = () => ordreCollections().filter(k => estVisible(S.series[k]));
// Le classeur et « Toutes les cartes » ne montrent que les collections offertes : une collection
// en préparation reste sur l'étagère (et dans l'atelier), même pour celui ou celle qui la prépare.
const collectionsOffertes = () => ordreCollections().filter(k => S.series[k] && !S.series[k].prepa);
function dateLisible(iso) { const [a, m, j] = String(iso).split('-').map(Number); return a && m ? `${j || 1} ${NOMS_MOIS[m - 1].toLowerCase()} ${a}` : ''; }
// Les promos sont numérotées pour tout le classeur, dans l'ordre des collections puis des cartes.
function promos() {
  const res = {}; let n = 0;
  ordreCollections().forEach(k => cartesDe(S.series[k]).forEach(c => { if (c.promo && c.categorie !== 'theme') res[c.id] = ++n; }));
  return res;
}
const numerosDe = serie => (serie ? M.numeros(cartesDe(serie), prefixeDe(serie), promos()) : {});
const queThemes = s => { const l = cartesDe(s); return l.length > 0 && l.every(c => c.categorie === 'theme'); };
// Réglages du booster d'une collection. Personnalisée : son nom en titre, son sous-titre, et son
// logo au centre (le même qu'en bas des cartes ; une image se met dans le cercle).
function boosterCfg(s) {
  const th = queThemes(s), b = s.booster || {}, mens = s.type === 'mensuelle';
  const sym = symboleDe(s), img = sym && sym.image ? sym.image : null;
  return {
    entete: mens ? 'Booster de souvenirs' : 'Édition spéciale',
    grand: mens ? ((b.titre || '').trim() || `${NOMS_MOIS[s.mois - 1]} ${s.annee}`) : nomDe(s),
    petit: mens ? ((b.sousTitre || '').trim() || 'Série du mois') : (b.sousTitre || '').trim(),
    bandeau: th ? 'Cartes thème' : 'Cartes souvenirs',
    embleme: th && !img ? 'themes' : 'symbole',
    symbole: img ? null : sym, image: img,
    libelle: prefixeDe(s), legende: th ? 'themes' : 'raretes'
  };
}
function normaliserCollection(s) {
  s.cartes = Array.isArray(s.cartes) ? s.cartes : [];
  s.booster = Object.assign({ titre: '', sousTitre: '', image: null }, s.booster || {});
  if (s.type === 'mensuelle') { s.annee = +s.annee || new Date().getFullYear(); s.mois = Math.min(12, Math.max(1, +s.mois || 1)); }
  else {
    s.type = 'perso'; s.nom = s.nom || 'Sans nom'; s.symbole = s.symbole || { id: 'coeur' };
    // Un seul logo pour le booster et les cartes : l'ancienne image du centre du booster devient le logo,
    // et le titre du booster est le nom de la collection.
    if (s.booster.image) { if (!s.symbole.image) s.symbole = { image: s.booster.image }; s.booster.image = null; }
    if (s.booster.titre) s.booster.titre = '';
  }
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
// Décembre 2026 (v3) : six raretés. Illustration, Illustration spéciale et Gravure deviennent Full art ;
// l'effet ne dépend plus que de la rareté (plus de Reverse) ; une citation n'entre plus dans un panorama.
const ANCIENNES_RARETES = ['illustration', 'illustration-speciale', 'gravure'];
function completer(card) {
  if (ANCIENNES_RARETES.includes(card.rarete)) card.rarete = 'full-art';
  if ('reverse' in card) delete card.reverse;
  if ('metal' in card) delete card.metal;
  if (card.categorie === 'citation' && card.panorama) card.panorama = null;
  if (card.categorie === 'moment') { card.capacites = card.capacites || []; while (card.capacites.length < 2) card.capacites.push({ cout: [], nom: '', valeur: '', texte: '' }); } }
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
// Chaque image réduite devient une adresse « blob: » très courte : les cartes affichées
// partout la réutilisent sans recopier l'image dans chaque dessin.
const versBlob = d => fetch(d).then(r => r.blob()).then(b => URL.createObjectURL(b)).catch(() => d);
function mini(id) {
  if (!minis.has(id)) {
    minis.set(id, donneesImage(id).then(d => (d ? reduire(d, 760) : null)).then(d => (d ? versBlob(d) : null)).then(d => { if (!d) minis.delete(id); return d; }));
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
  { const c = S.courant && carteCourante(); if (c && panoDe(c)) propagerImage(c); }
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
function ctxPour(card, p, sansPano) {
  const ctx = ctxBase(card, p);
  // Panorama : les titres des cartes voisines s'alignent sur le bloc de texte le plus haut.
  if (!sansPano && card.panorama && card.panorama.total > 1 && typeof membresPano === 'function') {
    const m = membresPano(card);
    if (m.length > 1) ctx.panoHaut = Math.max(...m.map(c => M.hauteurPanorama(c, ctxBase(c, 'hp'))));
  }
  return ctx;
}
function ctxBase(card, p) {
  const serie = serieDe(card.id) || serieCourante();
  const ctx = { p: p || 'c', numero: serie ? (numerosDe(serie)[card.id] || '') : '', symbole: serie ? symboleDe(serie) : null, mois: serie && serie.mois, annee: serie && (serie.annee || +(serie.date || '').slice(0, 4) || null) };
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
  return { svg: body, vb, warn: r.warn, fen: r.fen, place: r.place || 0 };
}
const attrFen = f => ` data-photo="${f ? [f.x, f.y, f.w, f.h].join(' ') : ''}"`;
const arrondir = (p, contenu, fen) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 504 704"${attrFen(fen)}><defs><clipPath id="${p}coin"><rect width="504" height="704" rx="32"/></clipPath></defs><g clip-path="url(#${p}coin)">${contenu}</g></svg>`;

// ---- Cartes affichées (étagère, booster, classeur, grilles, loupe) ----
// Chaque dessin est gardé en mémoire avec un préfixe d'identifiants provisoire : il est
// réutilisé tel quel, avec un nouveau préfixe à chaque affichage (deux copies d'un même
// dessin ne doivent jamais partager leurs identifiants).
const JETON = 'qZ7p_';
const cacheVig = new Map();
const avecPrefixe = (svg, p) => svg.split(JETON).join(p);
// Remplace le préfixe d'un dessin déjà affiché (pour le recopier ailleurs).
const reprefixer = (html, ancien, p) => (ancien ? html.split(ancien).join(p) : html);
async function svgVignette(card, p) {
  p = p || prefixe();
  const c = Object.assign({}, card);
  let cle = '';
  if (card.image && card.image.id) { const u = await mini(card.image.id); c.image = Object.assign({}, card.image, { data: u }); cle += '|' + (u || '-'); }
  const ctx = ctxPour(card, JETON);
  const vi = ctx.vignette && ctx.vignette.image;
  if (vi && vi.id) { const u = await mini(vi.id); ctx.vignette = Object.assign({}, ctx.vignette, { image: Object.assign({}, vi, { data: u }) }); cle += '|' + (u || '-'); }
  cle = signature(card, ctx) + cle;
  let s = cacheVig.get(cle);
  if (s) { cacheVig.delete(cle); cacheVig.set(cle, s); }   // le plus récent à la fin
  else {
    const r = M.renderCard(c, ctx);
    s = arrondir(JETON, r.svg, r.fen);
    cacheVig.set(cle, s);
    if (cacheVig.size > 500) cacheVig.delete(cacheVig.keys().next().value);
  }
  return avecPrefixe(s, p);
}
const svgVerso = p => { p = p || prefixe(); return arrondir(p, M.verso(p)); };
const svgBooster = (serie, p, vb) => M.boosterFace(boosterCfg(serie), p || prefixe(), vb);
// Le booster ouvert, gardé en souvenir (intercalaire du classeur) : sa déchirure dépend de la collection.
const graineDe = k => [...String(k)].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 2166136261);
const svgBoosterOuvert = (serie, k) => M.boosterOuvert(boosterCfg(serie), prefixe(), graineDe(k));
const svgSymbole = (sym, taille) => `<svg class="symb" viewBox="0 0 24 24" width="${taille}" height="${taille}" aria-hidden="true">${M.symbole(sym, 0, 0, 24)}</svg>`;
// ================= Cartes vivantes =================
// Partout (booster, toutes les cartes, loupe, atelier, classeur), une carte a du relief : elle
// s'incline sous la souris ou le doigt, et au gyroscope pour une grande carte (loupe, booster, aperçu
// de l'atelier). Son reflet est toujours là et s'avive quand elle bouge. Il dépend seulement de la
// rareté, il n'y a rien à choisir, et chaque rareté ajoute quelque chose à la précédente : commune
// (léger reflet de carton), peu commune (reflet d'argent), rare (reflet d'or doublé d'un filet), holo
// (un arc-en-ciel qui glisse selon l'angle et un reflet irisé), full art (nacre, irisation et reflet
// plus appuyés, fines lignes), secrète (deux prismes, l'arc-en-ciel, un éclair qui passe, des étoiles
// et les mêmes fines lignes). Une carte promo garde l'effet de sa rareté et y ajoute de grandes
// étoiles semées sur la carte.
// À l'impression, rien : un film se pose ensuite.
const RARETES_FX = ['peu-commune', 'rare', 'holo', 'full-art', 'secrete'];
const rareteFx = c => (!c || c.categorie === 'theme' || !RARETES_FX.includes(c.rarete) ? '' : c.rarete);
// le type de mise en page : m = moment, a = atout, t = carte thème
const fenDe = c => (!c ? '' : c.categorie === 'moment' ? 'm' : c.categorie === 'theme' ? 't' : 'a');
const ETOILES_SVG = (() => {
  let s = '', g = 11;
  const alea = () => { g = (g * 9301 + 49297) % 233280; return g / 233280; };
  for (let i = 0; i < 22; i++) {
    const x = +(6 + alea() * 88).toFixed(1), y = +(5 + alea() * 130).toFixed(1), r = +(1.4 + alea() * 2.6).toFixed(1), d = (alea() * 2.8).toFixed(2);
    s += `<path d="M${x} ${f2(y - r)}Q${x} ${y} ${f2(x + r)} ${y}Q${x} ${y} ${x} ${f2(y + r)}Q${x} ${y} ${f2(x - r)} ${y}Q${x} ${y} ${x} ${f2(y - r)}z" style="animation-delay:-${d}s"/>`;
  }
  return `<svg class="c3-etoiles" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`;
  function f2(n) { return Math.round(n * 10) / 10; }
})();
// Les calques d'une carte, de dessous à dessus : la nappe (full art : nacre ; secrète : second prisme),
// qui glisse en sens contraire de la lumière ; la seconde nacre (full art) ; l'arc-en-ciel (holo, full
// art, secrète) ; l'éclair (secrète) ; le reflet ; les fines lignes et une pointe de saturation qui
// ravive les couleurs (full art, secrète) ; les étoiles de la carte promo ; les étoiles qui
// scintillent (secrète).
const promoFx = c => !!(c && c.promo && c.categorie !== 'theme');
const couche = (cls, dedans) => `<div class="c3-fx c3-cadre ${cls}">${dedans}</div>`;
function couchesFx(r, promo) {
  const pr = promo ? couche('c3-cpr', '<i><b></b></i>') : '';
  if (!r) return couche('c3-cc', '<div class="c3-carton"></div>') + pr;   // carte simple : un léger reflet de carton
  let h = '';
  if (r === 'full-art' || r === 'secrete') h += couche('c3-cp', '<div class="c3-pail"></div>');
  if (r === 'full-art') h += couche('c3-cn', '<div class="c3-nacre"></div>');
  if (r === 'holo' || r === 'full-art' || r === 'secrete') h += couche('c3-ci', '<div class="c3-teinte"></div>');
  if (r === 'secrete') h += couche('c3-cg', '<div class="c3-glint"></div>');
  h += couche('c3-cf', '<div class="c3-foil"></div>');
  if (r === 'full-art' || r === 'secrete') h += couche('c3-ct', '<i><b></b></i>');
  if (r === 'full-art' || r === 'secrete') h += couche('c3-cs', '');
  return h + pr + (r === 'secrete' ? ETOILES_SVG : '');
}
// Une carte vivante. svg peut être vide : il sera mis plus tard dans .c3-svg.
function htmlCarte(c, svg, o) {
  o = o || {};
  const r = o.r != null ? o.r : rareteFx(c), pr = promoFx(c);
  return `<div class="c3${o.vivant ? ' vivant' : ''}${o.cls ? ' ' + o.cls : ''}" data-r="${r}"${pr ? ' data-promo="1"' : ''} data-fen="${fenDe(c)}"${c ? ` data-id="${esc(c.id)}"` : ''}${o.attrs || ''}><div class="c3-in"><div class="c3-svg">${svg || ''}</div>${couchesFx(r, pr)}</div></div>`;
}
// Change la rareté (et la mention promo) affichées d'une carte vivante (atelier).
function majFx(el, r, c) {
  if (c !== undefined) el.dataset.fen = fenDe(c);
  const pr = promoFx(c), cle = r + (pr ? '+promo' : '');
  const inn = el.querySelector('.c3-in');
  if (el._fx === cle && inn.querySelector(':scope>.c3-fx')) return;
  el._fx = cle; el.dataset.r = r;
  if (pr) el.dataset.promo = '1'; else delete el.dataset.promo;
  inn.querySelectorAll(':scope>.c3-fx,:scope>.c3-etoiles').forEach(x => x.remove());
  inn.insertAdjacentHTML('beforeend', couchesFx(r, pr));
  el._couches = null;
}
// Les étoiles de la carte promo : quelques grandes étoiles semées sur toute la carte (et non une
// tuile répétée, qui ferait une grille), de tailles et d'angles variés. Dessinées une fois.
(() => {
  let g = 5;
  const alea = () => { g = (g * 16807) % 2147483647; return g / 2147483647; };
  const a = v => Math.round(v * 10) / 10;
  const etoile = (x, y, R, rot, o) => {
    let d = '';
    for (let i = 0; i < 10; i++) { const an = Math.PI * i / 5 - Math.PI / 2 + rot, rr = i % 2 ? R * 0.45 : R; d += (i ? 'L' : 'M') + a(x + Math.cos(an) * rr) + ' ' + a(y + Math.sin(an) * rr); }
    return `<path d="${d}Z" fill="#fff" fill-opacity="${o}" stroke="#fff" stroke-width="${a(R * 0.12)}" stroke-linejoin="round"/>`;
  };
  // tailles en % de la largeur de la carte (repère 100 × 140) ; chaque étoile garde ses distances
  const tailles = [10, 9, 7, 6.5, 6, 5.5, 4.5, 4, 3.6, 3.2, 3, 2.6], faites = [];
  let svg = '';
  for (const R of tailles) {
    for (let essai = 0; essai < 400; essai++) {
      const x = 4 + alea() * 92, y = 4 + alea() * 132;
      if (faites.some(e => Math.hypot(e[0] - x, e[1] - y) < (e[2] + R) * 1.35 + 7)) continue;
      faites.push([x, y, R]); svg += etoile(x, y, R, alea() * 1.2, (0.55 + alea() * 0.4).toFixed(2)); break;
    }
  }
  const st = document.createElement('style');
  st.textContent = `.c3-cpr b{background-image:url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140" preserveAspectRatio="none">${svg}</svg>`)}")}`;
  document.head.appendChild(st);
})();
const borne = v => Math.min(1, Math.max(0, v));
function incliner(el, x, y, force) {
  if (!el) return;
  force = force == null ? 12 : force;   // 0 : la carte ne penche pas (classeur), seul son reflet suit
  el.classList.add('actif');
  const s = el.style;
  s.setProperty('--rx', ((x - 0.5) * force).toFixed(2) + 'deg');
  s.setProperty('--ry', ((0.5 - y) * force * 0.85).toFixed(2) + 'deg');
  s.setProperty('--mx', (x * 100).toFixed(1) + '%');
  s.setProperty('--my', (y * 100).toFixed(1) + '%');
  s.setProperty('--o', '1');
}
function relacher(el) {
  if (!el) return;
  lacherVite(el);
  el.classList.remove('actif');
  ['--rx', '--ry', '--mx', '--my', '--o'].forEach(k => el.style.removeProperty(k));
}
const versPointeur = (el, e, force) => { const r = el.getBoundingClientRect(); if (r.width) (e.pointerType === 'mouse' ? incliner : inclinerVite)(el, borne((e.clientX - r.left) / r.width), borne((e.clientY - r.top) / r.height), force); };
// Inclinaison rapide (téléphone : gyroscope, doigt). La carte tourne et sa lumière glisse par de
// simples transformations : rien à redessiner, le mouvement reste fluide même sur un téléphone.
// Le calque de lumière, agrandi, balaie la carte d'un bord à l'autre comme sous la souris. Le reflet
// s'avive d'autant plus que la carte penche ; tenue droite, il revient à son éclat de repos.
// (% du calque agrandi ; toujours une marge, pour que son bord n'entre jamais dans la carte)
const BALAYAGE = { 'peu-commune': 24, rare: 24, holo: 24, 'full-art': 24, secrete: 24, '': 18 };
const couchesDe = el => el._couches || (el._couches = { lum: [...el.querySelectorAll('.c3-foil,.c3-nacre,.c3-carton,.c3-ct>i,.c3-cpr>i')], nappe: [...el.querySelectorAll('.c3-pail,.c3-teinte')], tuile: [...el.querySelectorAll('.c3-ct b,.c3-cpr b')], fx: [...el.querySelectorAll('.c3-fx')] });
// pose : celle de la carte, quand elle n'est pas celle de la lumière (grille figée pendant un défilement)
function inclinerVite(el, x, y, force, gyro, pose) {
  const inn = el && el.querySelector('.c3-in'); if (!inn) return;
  force = force == null ? 12 : force;
  if (!el.classList.contains('gyro')) { el.classList.add('gyro', 'actif'); el._couches = null; }
  const px = pose ? pose.x : x, py = pose ? pose.y : y;
  inn.style.transform = `rotateY(${((px - 0.5) * force).toFixed(2)}deg) rotateX(${((0.5 - py) * force * 0.85).toFixed(2)}deg) scale(var(--sc,1))`;
  el._xy = [x, y];   // la dernière pose : un doigt qui prend la carte part de là
  const a = BALAYAGE[el.dataset.r || ''] || 20, c = couchesDe(el);
  const dx = (0.5 - x) * 2 * a, dy = (0.5 - y) * 2 * a;
  for (const f of c.lum) f.style.translate = `${dx.toFixed(2)}% ${dy.toFixed(2)}%`;
  for (const f of c.nappe) f.style.translate = `${(-dx * 0.6).toFixed(2)}% ${(-dy * 0.6).toFixed(2)}%`;
  for (const f of c.tuile) f.style.translate = `${(-dx * 2.5).toFixed(2)}% ${(-dy * 2.5).toFixed(2)}%`;   // la tuile reste en place sur la carte
  // l'intensité est posée sur les calques seuls (pas sur la carte : rien d'autre à recalculer)
  el._o = Math.min(1, Math.hypot(x - 0.5, y - 0.5) * 3.2).toFixed(3);
  for (const f of c.fx) f.style.setProperty('--o', el._o);
}
function lacherVite(el) {
  if (!el || !el.classList.contains('gyro')) return;
  const inn = el.querySelector('.c3-in'); if (inn) inn.style.transform = '';
  const c = couchesDe(el);
  for (const f of c.lum.concat(c.nappe, c.tuile)) f.style.translate = '';
  // le reflet s'éteint en douceur : la carte reprend son intensité du moment, puis la laisse retomber
  el.style.transition = 'none'; el.style.setProperty('--o', el._o || 0); getComputedStyle(el).getPropertyValue('--o'); el.style.transition = '';
  for (const f of c.fx) f.style.removeProperty('--o');
  el.classList.remove('gyro', 'actif'); el.style.removeProperty('--o'); el._couches = null;
}

// Relief au survol de la souris, pour toutes les cartes d'une zone.
function brancherSurvol(zone, force, sel) {
  let cur = null;
  zone.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const c = e.target.closest(sel || '.c3');
    if (c !== cur) { relacher(cur); cur = c && zone.contains(c) && !c.classList.contains('sortie') ? c : null; }
    if (cur) versPointeur(cur, e, force);
  });
  zone.addEventListener('pointerleave', () => { relacher(cur); cur = null; });
}
// Relief d'une grande carte (loupe, booster) : à la souris quand elle passe dessus, au doigt quand
// on glisse dessus. Un simple toucher (retourner la carte, passer à la suivante) ne la fait pas
// pencher : elle ne suit le doigt qu'une fois qu'il a glissé de quelques pixels, et elle le rejoint
// en douceur depuis sa pose du moment. Le doigt levé, elle revient lentement face à soi (accélère,
// puis ralentit), et le gyroscope la reprend là, sans à-coup. Après un glissé, le toucher ne compte
// pas comme un clic.
// Les boutons autour (fermer, carte précédente ou suivante…) et le fond ne la font pas pencher.
const CONTROLES = 'button,a,input,select,textarea,label,[role=button]:not(.c3)';
function brancherRelief(zone, trouver, force) {
  let depart = null, doigt = null, cible = null, cur = null, boucle = 0, prec = 0, finGlisse = -1e9, retour = null;
  const RETOUR = 750;   // ms pour revenir face à soi
  // la souris fait pencher la carte un peu avant de l'atteindre ; le doigt, seulement posé sur la carte
  const pres = (c, e, marge) => { const r = c.getBoundingClientRect(), m = r.width * (marge == null ? 0.18 : marge); return e.clientX > r.left - m && e.clientX < r.right + m && e.clientY > r.top - m && e.clientY < r.bottom + m; };
  const viser = (c, e) => { const r = c.getBoundingClientRect(); if (r.width) cible = [borne((e.clientX - r.left) / r.width), borne((e.clientY - r.top) / r.height)]; };
  function suivre(t) {
    boucle = 0;
    if (!doigt || !doigt.isConnected) { if (retour) { retour = null; doigt = null; Gyro.doigt(false); } return; }
    const dt = prec ? Math.min(50, t - prec) : 16; prec = t;
    if (retour) {
      // retour face à soi : départ et arrivée en douceur (cubique)
      const u = Math.min(1, (t - retour.t0) / RETOUR), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2;
      cur = [retour.de[0] + (0.5 - retour.de[0]) * e, retour.de[1] + (0.5 - retour.de[1]) * e];
      inclinerVite(doigt, cur[0], cur[1], force);
      if (u >= 1) { const el = doigt; doigt = null; retour = null; relacher(el); Gyro.doigt(false); return; }   // face à soi : le gyroscope reprend
    } else {
      const k = 1 - Math.exp(-dt / 60);
      cur[0] += (cible[0] - cur[0]) * k; cur[1] += (cible[1] - cur[1]) * k;
      inclinerVite(doigt, cur[0], cur[1], force);
    }
    boucle = requestAnimationFrame(suivre);
  }
  zone.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || e.target.closest(CONTROLES)) return;
    const c = trouver();
    depart = c && pres(c, e, 0) ? { x: e.clientX, y: e.clientY, c } : null;
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') {
      if (!depart) return;
      if (!doigt || retour) {
        if (Math.hypot(e.clientX - depart.x, e.clientY - depart.y) < 10) return;   // pas encore un glissé
        if (!retour || doigt !== depart.c) { if (doigt && doigt !== depart.c) relacher(doigt); cur = (depart.c._xy || [0.5, 0.5]).slice(); }
        doigt = depart.c; retour = null; Gyro.doigt(true); prec = 0;   // (repris pendant son retour : il repart de là où elle est)
      }
      viser(doigt, e);
      if (!boucle) boucle = requestAnimationFrame(suivre);
      return;
    }
    const c = trouver(); if (!c) return;
    if (pres(c, e) && !e.target.closest(CONTROLES)) versPointeur(c, e, force); else relacher(c);
  });
  const fin = e => {
    if (e.pointerType === 'mouse') return;
    if (doigt && !retour) { retour = { de: cur.slice(), t0: performance.now() }; finGlisse = retour.t0; if (!boucle) boucle = requestAnimationFrame(suivre); }
    depart = null;
  };
  zone.addEventListener('pointerup', fin); zone.addEventListener('pointercancel', fin);
  zone.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') relacher(trouver()); });
  // un glissé qui vient de finir n'est pas un clic (il ne retourne pas la carte, ne passe pas à la suivante)
  zone.addEventListener('click', e => { if (performance.now() - finGlisse < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
}

// ================= Gyroscope (téléphone) =================
// Sur téléphone, pas de souris : c'est en inclinant le téléphone qu'on incline la grande carte (loupe,
// booster, aperçu de l'atelier) et que son reflet glisse. La carte part dans le sens contraire du
// téléphone, comme si elle restait face à soi pendant que le téléphone bouge. Sans grande carte, le
// reflet des cartes à l'écran suit le téléphone ; dans l'onglet Cartes, elles penchent aussi, à peine
// (3°), et se figent en douceur pendant qu'on fait défiler ; ailleurs (classeur, fin d'un booster),
// elles restent à plat.
// Le « tout droit » est la façon dont le téléphone est tenu quand une carte apparaît ; il suit
// ensuite très lentement la main, et, quand elle ne bouge plus (plus d'une seconde), il la rejoint
// en douceur : la carte revient face à soi, sans à-coup. Les mouvements sont mesurés par rapport au téléphone lui-même
// (sa rotation depuis le « tout droit »), et non par rapport au sol : assis, debout ou allongé
// dans un lit, la carte réagit de la même façon, sans à-coup. Le gyroscope écoute dès l'ouverture de l'application, sans
// s'arrêter tant qu'elle est à l'écran. Sur iPhone, il faut une autorisation, qu'Apple n'accorde
// qu'après un geste : elle est demandée au tout premier toucher, n'importe où.
const Gyro = (() => {
  const dispo = matchMedia('(hover: none) and (pointer: coarse)').matches && 'DeviceOrientationEvent' in window;
  const sources = [];               // [trouver, force], dans l'ordre de priorité
  let ecoute = false, refus = false, accorde = false, cible = null, force = 12, base = null, doigt = false;
  let voulu = null, actuel = null, boucle = 0, prec = 0, groupe = [], vuGroupe = -1e9;
  // la grille : sa pose (pg) suit celle du téléphone, freinée par « suivi » (1 : elle suit ; 0 : figée,
  // pendant un défilement et un court instant après) ; elle ralentit puis repart, sans à-coup
  let pg = null, suivi = 1, defile = -1e9;
  const GRILLE = 6;   // ± 3° au plus (la grande carte : ± 12°)
  const forceGroupe = el => (el.closest('#tcContenu') ? GRILLE : 0);
  const borneG = v => Math.max(-0.5, Math.min(0.5, v));
  // L'orientation annoncée (alpha, bêta, gamma) devient un quaternion : contrairement aux angles, il
  // ne saute pas quand le téléphone passe à la verticale ou écran vers le bas (allongé sur le dos).
  const RAD = Math.PI / 180, COS35 = Math.cos(35 * RAD);
  const mulQ = (p, q) => [p[0] * q[0] - p[1] * q[1] - p[2] * q[2] - p[3] * q[3], p[0] * q[1] + p[1] * q[0] + p[2] * q[3] - p[3] * q[2], p[0] * q[2] - p[1] * q[3] + p[2] * q[0] + p[3] * q[1], p[0] * q[3] + p[1] * q[2] - p[2] * q[1] + p[3] * q[0]];
  const scal = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3];
  function quatDe(a, b, g) {
    const h = v => [Math.cos(v * RAD / 2), Math.sin(v * RAD / 2)];
    const [ca, sa] = h(a || 0), [cb, sb] = h(b), [cg, sg] = h(g);
    return mulQ(mulQ([ca, 0, 0, sa], [cb, sb, 0, 0]), [cg, 0, sg, 0]);
  }
  // l'écran tourné (paysage) : les axes de l'écran ne sont plus ceux du téléphone
  const normer = v => { const n = Math.hypot(v[0], v[1], v[2], v[3]); for (let i = 0; i < 4; i++) v[i] /= n; };
  // pour savoir si la main bouge : la pose moyenne des dernières dixièmes de seconde (qLisse) ; « calme »
  // va de 0 (la main bouge) à 1 (immobile depuis un moment : la référence rejoint la pose)
  let qLisse = null, prevT = 0, immobile = 0, calme = 0;
  const angleEcran = () => (screen.orientation && typeof screen.orientation.angle === 'number' ? screen.orientation.angle : (typeof window.orientation === 'number' ? window.orientation : 0)) * RAD;
  function trouverCible() { for (const [t, f] of sources) { const el = t(); if (el && el.isConnected) return [el, f]; } return null; }
  // Les cartes vivantes visibles, revues de temps en temps (pas à chaque image). Celles qui
  // arrivent prennent tout de suite la pose du téléphone ; celles qui partent sont lâchées.
  function majGroupe(t, tout) {
    if (!tout && t - vuGroupe < 400) return;
    vuGroupe = t;
    const neuf = cible || doigt ? [] : [...document.querySelectorAll('.c3.vivant')].filter(el => el.offsetParent && visibleA(el.getBoundingClientRect()));
    for (const el of groupe) if (!neuf.includes(el)) lacherVite(el);
    if (actuel) for (const el of neuf) if (!groupe.includes(el)) inclinerVite(el, actuel.x, actuel.y, forceGroupe(el), true, pg);
    groupe = neuf;
  }
  // Chaque mesure donne seulement la pose voulue ; les cartes la rejoignent en douceur, image par image.
  function surOrientation(e) {
    if (e.beta == null || e.gamma == null) return;
    if (doigt) return;                                        // un doigt tient la grande carte
    const t = performance.now(), c = trouverCible(), el = c ? c[0] : null;
    if (el !== cible) { if (cible) lacherVite(cible); cible = el; force = c ? c[1] : 12; actuel = null; pg = null; if (el) base = null; majGroupe(t, true); }
    else if (!cible) majGroupe(t);
    if (!cible && !groupe.length) return;                    // rien à bouger : on attend, sans s'arrêter d'écouter
    const q = quatDe(e.alpha, e.beta, e.gamma);
    // au premier relevé, ou après un grand changement (plus de 70° : on s'est retourné), on repart de là
    if (base && Math.abs(scal(base, q)) < COS35) base = null;
    if (!base) { base = q.slice(); qLisse = q.slice(); immobile = 0; calme = 0; }
    const dt = prevT ? Math.min(0.1, Math.max(0.001, (t - prevT) / 1000)) : 1 / 60; prevT = t;
    // la main bouge-t-elle ? Un écart de plus d'1° avec la pose moyenne : oui (le tremblement de la main, non)
    const sl = scal(qLisse, q) < 0 ? -1 : 1, kl = 1 - Math.exp(-dt / 0.5);
    for (let i = 0; i < 4; i++) qLisse[i] += (sl * q[i] - qLisse[i]) * kl;
    normer(qLisse);
    immobile = 2 * Math.acos(Math.min(1, Math.abs(scal(qLisse, q)))) / RAD > 1 ? 0 : immobile + dt;
    const pause = immobile > 1.2;
    calme += ((pause ? 1 : 0) - calme) * (1 - Math.exp(-dt / (pause ? 0.6 : 0.08)));
    // le « tout droit » suit la main : très lentement quand elle bouge (≈ 6 s), franchement à l'arrêt (≈ 1 s)
    const kb = 1 - Math.exp(-dt * (1 / 6 + calme / 0.9)), sg = scal(base, q) < 0 ? -1 : 1;
    for (let i = 0; i < 4; i++) base[i] += (sg * q[i] - base[i]) * kb;
    normer(base);
    // la rotation depuis le « tout droit », autour des axes du téléphone (en degrés)
    let r = mulQ([base[0], -base[1], -base[2], -base[3]], q); if (r[0] < 0) r = r.map(v => -v);
    const n = Math.hypot(r[1], r[2], r[3]), k = n > 1e-9 ? 2 * Math.atan2(n, r[0]) / n / RAD : 2 / RAD;
    const rx = r[1] * k, ry = r[2] * k, ae = angleEcran();
    const avant = rx * Math.cos(ae) - ry * Math.sin(ae), cote = rx * Math.sin(ae) + ry * Math.cos(ae);
    voulu = { x: 0.5 - borneG(cote / 40), y: 0.5 - borneG(avant / 40) };   // en sens contraire du téléphone
    relancer();
  }
  function relancer() { if (!boucle && voulu) { prec = 0; boucle = requestAnimationFrame(animer); } }
  function animer(t) {
    boucle = 0;
    if (!voulu || doigt) return;
    const dt = prec ? Math.min(50, t - prec) : 16; prec = t;
    const k = 1 - Math.exp(-dt / 70);
    if (!actuel) actuel = { x: 0.5, y: 0.5 };
    actuel.x += (voulu.x - actuel.x) * k; actuel.y += (voulu.y - actuel.y) * k;
    // la grande carte penche avec le téléphone ; les autres cartes, à peine (onglet Cartes) ou pas du tout
    if (cible) {
      if (!cible.isConnected) return; inclinerVite(cible, actuel.x, actuel.y, force, true);
      if (Math.abs(voulu.x - actuel.x) + Math.abs(voulu.y - actuel.y) > 0.0006) boucle = requestAnimationFrame(animer);
      return;
    }
    // pendant un défilement, la grille ralentit jusqu'à se figer ; ensuite, elle rejoint en douceur la pose du téléphone
    const fige = t - defile < 180;
    suivi += ((fige ? 0 : 1) - suivi) * (1 - Math.exp(-dt / (fige ? 80 : 320)));
    if (!pg) pg = { x: actuel.x, y: actuel.y };
    const kg = k * suivi;
    pg.x += (actuel.x - pg.x) * kg; pg.y += (actuel.y - pg.y) * kg;
    for (const el of groupe) inclinerVite(el, actuel.x, actuel.y, forceGroupe(el), true, pg);
    const reste = Math.abs(voulu.x - actuel.x) + Math.abs(voulu.y - actuel.y) + Math.abs(actuel.x - pg.x) + Math.abs(actuel.y - pg.y);
    if (reste > 0.0006 || fige || suivi < 0.995) boucle = requestAnimationFrame(animer);
  }
  // un défilement, n'importe où : la grille se fige (la boucle tourne pour la faire repartir ensuite)
  if (dispo) document.addEventListener('scroll', () => { defile = performance.now(); relancer(); }, { capture: true, passive: true });
  function lacherTout() { if (cible) lacherVite(cible); cible = null; for (const el of groupe) lacherVite(el); groupe = []; pg = null; }
  function lancer() { accorde = true; if (ecoute) return; ecoute = true; base = null; vuGroupe = -1e9; window.addEventListener('deviceorientation', surOrientation); }
  function arreter() { if (!ecoute) return; ecoute = false; window.removeEventListener('deviceorientation', surOrientation); lacherTout(); voulu = actuel = null; }
  function demander() {
    if (!dispo || refus) return;
    const D = window.DeviceOrientationEvent;
    if (typeof D.requestPermission === 'function') D.requestPermission().then(r => { if (r === 'granted') lancer(); else refus = true; }).catch(() => {});
    else lancer();
  }
  if (dispo) {
    // on écoute tout de suite : sur Android, ça suffit ; sur iPhone, les mesures arrivent dès que
    // l'autorisation est donnée (ou si elle l'a déjà été)
    lancer();
    const D = window.DeviceOrientationEvent;
    if (typeof D.requestPermission === 'function') {
      const premier = () => { document.removeEventListener('touchend', premier, true); document.removeEventListener('click', premier, true); demander(); };
      document.addEventListener('touchend', premier, true);
      document.addEventListener('click', premier, true);
    }
    // l'application revient à l'écran : on repart de la façon dont le téléphone est tenu maintenant
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') arreter(); else if (accorde) { lancer(); base = null; actuel = null; }
    });
  }
  return { dispo, demander, brancher: (trouver, f) => sources.push([trouver, f]), doigt: v => { doigt = v; if (v) { cible = null; actuel = null; pg = null; for (const el of groupe) lacherVite(el); groupe = []; } } };
})();

// ================= Petites animations =================
const attendre = ms => new Promise(r => setTimeout(r, ms));
const apresRendu = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
function montrerPlein(el) { el.hidden = false; void el.offsetWidth; el.classList.add('visible'); }
async function cacherPlein(el) { el.classList.remove('visible'); await attendre(360); if (!el.classList.contains('visible')) el.hidden = true; }
const versRect = r => ({ left: r.left, top: r.top, width: r.width, height: r.height });
const visibleA = r => r && r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
// Recopie le dessin d'une carte affichée, avec de nouveaux identifiants SVG.
function copieDessin(el) {
  const h = el ? el.innerHTML : '';
  const m = /id="([^"]+?)coin"/.exec(h);
  return m ? reprefixer(h, m[1], prefixe()) : h;
}
// Fait voler une copie de carte entre un petit rectangle (sa place) et un grand (la loupe).
// La copie est dessinée en grand puis réduite : elle reste nette. poche : la carte sort
// d'abord de sa pochette par le haut (aller), ou y redescend à la fin (retour). incl : l'inclinaison
// de la carte au départ (retour) ; la copie part ainsi penchée et se redresse en douceur en volant.
async function voler(html, petit, grand, retour, poche, genre, incl) {
  const el = document.createElement('div');
  el.className = 'vole ' + (genre || 'carte');
  el.innerHTML = incl && incl !== 'none' ? `<div class="vole-in" style="transform:${incl}">${html}</div>` : html;
  Object.assign(el.style, { left: grand.left + 'px', top: grand.top + 'px', width: grand.width + 'px', height: grand.height + 'px' });
  const T = (r, dy) => `translate(${(r.left - grand.left).toFixed(1)}px,${(r.top + (dy || 0) - grand.top).toFixed(1)}px) scale(${(r.width / grand.width).toFixed(4)},${(r.height / grand.height).toFixed(4)})`;
  const leve = poche ? -petit.height * 0.48 : 0;
  let kf;
  if (!retour) kf = poche ? [{ transform: T(petit), offset: 0, easing: 'cubic-bezier(.3,.1,.3,1)' }, { transform: T(petit, leve), offset: 0.32, easing: 'cubic-bezier(.25,.8,.25,1)' }, { transform: 'none', offset: 1 }] : [{ transform: T(petit) }, { transform: 'none' }];
  else kf = poche ? [{ transform: 'none', offset: 0, easing: 'cubic-bezier(.45,0,.3,1)' }, { transform: T(petit, leve), offset: 0.7, easing: 'cubic-bezier(.4,0,.6,1)' }, { transform: T(petit), offset: 1 }] : [{ transform: 'none' }, { transform: T(petit) }];
  // La copie est d'abord dessinée à sa position de départ, puis elle bouge : pas d'à-coup au démarrage.
  el.style.transform = kf[0].transform;
  document.body.appendChild(el);
  await apresRendu();
  const duree = poche ? 720 : (genre === 'booster' ? 620 : 520);
  const a = el.animate(kf, { duration: duree, easing: poche ? 'linear' : 'cubic-bezier(.22,.7,.2,1)', fill: 'forwards' });
  const inn = el.querySelector(':scope > .vole-in');
  if (inn) inn.animate([{ transform: incl }, { transform: 'perspective(1100px)' }], { duration: Math.min(duree, 420), easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
  try { await a.finished; } catch (e) { /* animation annulée */ }
  return el;
}
// Une gerbe d'éclats (et d'étoiles) autour d'un point de l'écran.
function eclats(x, y, o) {
  o = o || {};
  const n = o.n || 24, couleurs = o.couleurs || ['#FFE7A8', '#FFFFFF', '#E8C46A'];
  for (let i = 0; i < n; i++) {
    const e = document.createElement('i');
    const etoile = o.etoiles && i % 3 === 0;
    e.className = 'eclat' + (etoile ? ' etoile' : '');
    const t = (o.taille || 6) * (etoile ? 2.2 : 1) * (0.5 + Math.random());
    e.style.cssText = `left:${(x - t / 2).toFixed(1)}px;top:${(y - t / 2).toFixed(1)}px;width:${t.toFixed(1)}px;height:${t.toFixed(1)}px;background:${couleurs[i % couleurs.length]}`;
    document.body.appendChild(e);
    const ang = Math.random() * Math.PI * 2, d = (o.portee || 170) * (0.3 + Math.random() * 0.7);
    const dx = Math.cos(ang) * d, dy = Math.sin(ang) * d * (o.plat ? 0.35 : 1);
    e.animate([
      { transform: 'translate(0,0) scale(.4) rotate(0deg)', opacity: 1 },
      { transform: `translate(${(dx * 0.75).toFixed(1)}px,${(dy * 0.75).toFixed(1)}px) scale(1) rotate(90deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx.toFixed(1)}px,${(dy + (o.chute || 50)).toFixed(1)}px) scale(.2) rotate(180deg)`, opacity: 0 }
    ], { duration: (o.duree || 1000) * (0.65 + Math.random() * 0.7), delay: Math.random() * (o.etale || 90), easing: 'cubic-bezier(.12,.7,.3,1)', fill: 'both' }).finished.then(() => e.remove(), () => e.remove());
  }
}
// Entrée, espace : les cartes et boutons faits de <div role="button"> se comportent comme des boutons.
document.addEventListener('keydown', e => {
  const t = e.target;
  if ((e.key === 'Enter' || e.key === ' ') && t && t.getAttribute && t.getAttribute('role') === 'button' && t.tagName !== 'BUTTON') { e.preventDefault(); t.click(); }
});
// ================= Atelier : aperçu =================
let vue = 'recto', fenCourante = null, mode = 'une', glisseImage = false;
const fenetreImage = () => (vue === 'recto' && mode === 'une' ? fenCourante : null);
const LIBELLES = { nom: 'Nom', infos: 'Bandeau d’infos', capacites: 'Talent et capacités', petitePhrase: 'Petite phrase', evolueDe: 'Nom de la carte précédente', effet: 'Effet', contexte: 'Contexte', phrase: 'Phrase', regle: 'Règle', devise: 'Devise' };
const atelierVisible = () => document.body.dataset.vue === 'atelier';
function rendreApercu() {
  const card = carteCourante();
  const zone = $('#zoneSvg');
  const fp = $('#chkFondPerdu').checked;
  $('#apercu').classList.toggle('fondperdu', fp);
  const ap = $('#apercu');
  ap.classList.toggle('sans-fx', !$('#chkBrillance').checked);
  if (!card && vue === 'recto') { fenCourante = null; zone.innerHTML = '<div class="vide" style="padding:40px;text-align:center">Ajoute une carte avec le bouton « Ajouter » à gauche.</div>'; $('#avert').textContent = ''; majFx(ap, ''); return; }
  const r = svgCarte(card || {}, { bleed: fp ? 24 : 0, arrondi: !fp, verso: vue === 'verso', p: 'ap' });
  fenCourante = r.fen;
  zone.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r.vb}"${vue === 'recto' ? attrFen(r.fen) : ' data-photo=""'}>${r.svg}${fp ? '<rect x="0" y="0" width="504" height="704" rx="32" fill="none" stroke="#C0392B" stroke-width="1.5" stroke-dasharray="6 5"/>' : ''}</svg>`;
  majFx(ap, vue === 'recto' ? rareteFx(card) : '', vue === 'recto' ? card : null);   // au verso : ni rareté ni promo
  const ca = $('#caseAgrandir');
  if (ca && card) {
    const libre = r.place > 6 || !!card.imageAuto;
    ca.querySelector('input').disabled = !libre;
    $('#agrandirNote').textContent = libre ? '' : 'Pas de place libre pour l’instant : le texte remplit le bas de la carte.';
  }
  const w = vue === 'recto' ? r.warn : [];
  $('#avert').textContent = w.length ? 'Texte trop long : ' + [...new Set(w)].map(k => LIBELLES[k] || k).join(', ') + '. Raccourcis-le, il est déjà à la taille minimale.' : '';
  ap.classList.toggle('alerte', w.length > 0);
  $$('#form .champ').forEach(el => el.classList.toggle('trop', w.includes(el.dataset.warn)));
  // la fenêtre de l'image, qu'on déplace au doigt ou à la souris
  const f = fenetreImage(), avecImage = !!(card && card.categorie !== 'citation' && card.image && card.image.data && f), zi = $('#zoneImage');
  zi.hidden = !avecImage;
  if (avecImage) { const b = fp ? 24 : 0, W = 504 + 2 * b, H = 704 + 2 * b; Object.assign(zi.style, { left: (f.x + b) / W * 100 + '%', top: (f.y + b) / H * 100 + '%', width: f.w / W * 100 + '%', height: f.h / H * 100 + '%' }); }
  const doigt = matchMedia('(pointer: coarse)').matches, avecTampon = !!(card && vue === 'recto' && mode === 'une' && card.tampon && card.tampon.modele);
  // la zone du tampon, qu'on attrape au doigt sans faire défiler la page
  const tz = $('#zoneTampon'), td = avecTampon ? tamponApercu() : null;
  tz.hidden = !td;
  if (td) { const b = fp ? 24 : 0, W = 504 + 2 * b, H = 704 + 2 * b, r = Math.max(36, td.r); Object.assign(tz.style, { left: (td.x - r + b) / W * 100 + '%', top: (td.y - r + b) / H * 100 + '%', width: 2 * r / W * 100 + '%', height: 2 * r / H * 100 + '%' }); }
  $('#aideImage').textContent = [avecImage ? (doigt ? 'Glisse l’image du doigt pour la déplacer, pince pour zoomer.' : 'Glisse l’image pour la déplacer, molette pour zoomer.') : '', avecTampon ? (doigt ? 'Glisse le tampon pour le placer, pince-le ou tourne-le à deux doigts.' : 'Glisse le tampon pour le placer, molette sur le tampon pour sa taille (Maj + molette : son angle).') : ''].filter(Boolean).join(' ');
  majReglagesTampon();
}
let rafPending = false;
function majApercu() {
  if (rafPending || !atelierVisible() || !serieCourante()) return;
  rafPending = true;
  requestAnimationFrame(() => { rafPending = false; if (!serieCourante()) return; if (mode === 'toutes') rendreGrille(); else rendreApercu(); rendreListe(); majOnglets(); });
}

// ---- Vue « Toutes les cartes » de l'atelier : une grille de 3 colonnes, comme la planche A4 ----
const signatures = {};
function signature(card, ctx) { return JSON.stringify(card, (k, v) => (k === 'data' ? undefined : v)) + '|' + ctx.numero + '|' + (ctx.panoHaut || '') + '|' + JSON.stringify(ctx.symbole && (ctx.symbole.id || ctx.symbole.image || ctx.symbole.label)) + '|' + (ctx.vignette ? (ctx.vignette.nom || '') + (ctx.vignette.image ? ctx.vignette.image.id + JSON.stringify([ctx.vignette.image.zoom, ctx.vignette.image.ox, ctx.vignette.image.oy, ctx.vignette.image.filtre, !!ctx.vignette.image.data]) : '') : '') + '|' + !!(card.image && card.image.data); }
function rendreGrille() {
  const el = $('#grille'), serie = serieCourante(), cartes = cartesDe(serie), num = numerosDe(serie);
  const ordre = cartes.map(c => c.id).join(',');
  if (el.dataset.ordre !== ordre || el.dataset.serie !== S.courant.serie) {
    el.dataset.ordre = ordre; el.dataset.serie = S.courant.serie;
    for (const k in signatures) delete signatures[k];
    el.innerHTML = cartes.length ? cartes.map(c => `<div class="vignette" role="button" tabindex="0" data-id="${c.id}">${htmlCarte(c, '')}<span class="vnum"></span></div>`).join('') : '<div class="vide" style="grid-column:1/-1;text-align:center;padding:40px">Aucune carte dans cette collection. Ajoute-en une avec le bouton « Ajouter » à gauche.</div>';
  }
  let warnCourant = [];
  cartes.forEach((c, i) => {
    const b = el.children[i]; if (!b) return;
    b.classList.toggle('actif', c.id === S.courant.carte);
    const sig = signature(c, ctxPour(c));
    if (signatures[c.id] !== sig) {
      signatures[c.id] = sig;
      const r = svgCarte(c, { bleed: 0, arrondi: true, p: 'g' + i + '_' });
      const c3 = b.querySelector('.c3');
      c3.querySelector('.c3-svg').innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r.vb}"${attrFen(r.fen)}>${r.svg}</svg>`;
      majFx(c3, rareteFx(c), c);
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

// Glisser / zoomer l'image dans l'aperçu : à la souris (glisser, molette) ou au doigt
// (glisser, pincer à deux doigts). Le tampon passe avant la photo : on l'attrape pour le
// déplacer ; à deux doigts on le pince (taille) et on le tourne ; à la souris, la molette
// sur le tampon change sa taille, Maj + molette son angle.
const TAMPON_ZONE = { x0: 92, x1: 412, y0: 92, y1: 612 }, TAMPON_ECHELLE = [0.6, 1.6], TAMPON_ANGLE = [-90, 90];
const entre = (v, a, b) => Math.min(b, Math.max(a, v));
// Le tampon tel qu'il est dessiné dans l'aperçu : centre, rayon, taille, angle.
function tamponApercu() {
  const g = document.querySelector('#zoneSvg [data-tampon]'); if (!g) return null;
  const [x, y, r, e, a] = g.getAttribute('data-tampon').split(' ').map(Number);
  return { x, y, r, e, a };
}
const tamponModifie = t => !!(t && (t.pos || t.echelle != null || t.angle != null));
// Les réglages du tampon (formulaire) suivent l'aperçu : taille et angle réels, bouton « Placement auto ».
function majReglagesTampon() {
  const card = carteCourante(), t = card && card.tampon; if (!t || !t.modele) return;
  const ta = $('#tamponTaille'), an = $('#tamponAngle'), au = $('#tamponAuto'), d = tamponApercu();
  if (ta) ta.value = t.echelle != null ? t.echelle : d ? d.e : 1.12;
  if (an) an.value = t.angle != null ? t.angle : d ? d.a : -14;
  if (au) au.disabled = !tamponModifie(t);
}
(function () {
  const ap = $('#apercu');
  const doigts = new Map();
  let drag = null, pince = null, tp = null;
  const pt = e => { const svg = ap.querySelector('#zoneSvg svg'); if (!svg) return null; const m = svg.getScreenCTM(); if (!m) return null; const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(m.inverse()); };
  const dans = (q, f) => q && f && q.x >= f.x && q.x <= f.x + f.w && q.y >= f.y && q.y <= f.y + f.h;
  const active = () => { const c = carteCourante(); return c && c.categorie !== 'citation' && c.image && c.image.data && fenetreImage() ? c : null; };
  const reduit = () => ap.classList.contains('mini') || ap.classList.contains('grand');
  const depart = (card, q) => ({ q, ox: card.image.ox || 0, oy: card.image.oy || 0, f: fenetreImage() });
  // le tampon sous le pointeur (vue recto, une carte)
  const tamponSous = q => {
    const c = carteCourante();
    if (!q || vue !== 'recto' || mode !== 'une' || !c || !c.tampon || !c.tampon.modele) return null;
    const t = tamponApercu();
    return t && Math.hypot(q.x - t.x, q.y - t.y) <= Math.max(36, t.r) ? t : null;
  };
  // (re)part de la position actuelle du tampon et des doigts posés
  const departTampon = () => {
    const t = tp.card.tampon, pts = [...doigts.values()];
    Object.assign(tp, { x0: t.pos.x, y0: t.pos.y, e0: t.echelle, a0: t.angle, c0: pts[0], d0: null });
    if (pts.length >= 2) { const [a, b] = pts; Object.assign(tp, { c0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, r0: Math.atan2(b.y - a.y, b.x - a.x) }); }
  };
  ap.addEventListener('pointerdown', e => {
    if (reduit()) return;
    const q = pt(e);
    let t;
    if (tp || (!doigts.size && (t = tamponSous(q)))) {
      if (doigts.size >= 2) return;
      if (!tp) {
        const c = carteCourante();
        // on fige la place, la taille et l'angle du moment : le geste part de ce qu'on voit
        c.tampon.pos = { x: t.x, y: t.y };
        if (c.tampon.echelle == null) c.tampon.echelle = t.e;
        if (c.tampon.angle == null) c.tampon.angle = t.a;
        tp = { card: c };
      }
      doigts.set(e.pointerId, q);
      try { ap.setPointerCapture(e.pointerId); } catch (err) { /* rien */ }
      e.preventDefault();
      glisseImage = true; relacher(ap);
      departTampon(); ap.style.cursor = 'grabbing';
      return;
    }
    const card = active(); if (!card) return;
    if (!doigts.size && !dans(q, fenetreImage())) return;
    if (doigts.size >= 2) return;
    doigts.set(e.pointerId, q);
    try { ap.setPointerCapture(e.pointerId); } catch (err) { /* rien */ }
    e.preventDefault();
    glisseImage = true; relacher(ap);
    if (doigts.size === 1) { drag = depart(card, q); pince = null; ap.style.cursor = 'grabbing'; }
    else { const [a, b] = [...doigts.values()]; pince = Object.assign(depart(card, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: card.image.zoom || 1 }); drag = null; }
  });
  ap.addEventListener('pointermove', e => {
    if (tp && doigts.has(e.pointerId)) {
      const q = pt(e); if (!q) return;
      doigts.set(e.pointerId, q);
      const t = tp.card.tampon, pts = [...doigts.values()];
      let c = pts[0];
      if (tp.d0 && pts.length >= 2) {
        const [a, b] = pts; c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        t.echelle = +entre(tp.e0 * (Math.hypot(a.x - b.x, a.y - b.y) || 1) / tp.d0, ...TAMPON_ECHELLE).toFixed(2);
        let da = (Math.atan2(b.y - a.y, b.x - a.x) - tp.r0) * 180 / Math.PI;
        da = ((da + 540) % 360) - 180;
        t.angle = Math.round(entre(tp.a0 + da, ...TAMPON_ANGLE));
      }
      t.pos = { x: Math.round(entre(tp.x0 + c.x - tp.c0.x, TAMPON_ZONE.x0, TAMPON_ZONE.x1)), y: Math.round(entre(tp.y0 + c.y - tp.c0.y, TAMPON_ZONE.y0, TAMPON_ZONE.y1)) };
      majApercu(); majReglagesTampon();
      return;
    }
    const card = active();
    if (!doigts.has(e.pointerId)) {
      if (e.pointerType === 'mouse' && !reduit()) { const q = pt(e); ap.style.cursor = tamponSous(q) ? 'move' : card && dans(q, fenetreImage()) ? 'grab' : ''; }
      return;
    }
    const q = pt(e); if (!card || !q) return;
    doigts.set(e.pointerId, q);
    if (pince && doigts.size >= 2) {
      const [a, b] = [...doigts.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      card.image.zoom = Math.min(6, Math.max(1, pince.z * d / pince.d));
      card.image.ox = pince.ox + ((a.x + b.x) / 2 - pince.q.x) / pince.f.w;
      card.image.oy = pince.oy + ((a.y + b.y) / 2 - pince.q.y) / pince.f.h;
      const z = $('#zoomImage'); if (z) z.value = card.image.zoom;
    } else if (drag) {
      card.image.ox = drag.ox + (q.x - drag.q.x) / drag.f.w;
      card.image.oy = drag.oy + (q.y - drag.q.y) / drag.f.h;
    } else return;
    majApercu();
  });
  const fin = e => {
    if (!doigts.delete(e.pointerId)) return;
    if (tp) {
      if (doigts.size) { departTampon(); return; }
      tp = null; glisseImage = false; ap.style.cursor = ''; majReglagesTampon(); sauver();
      return;
    }
    const card = active();
    if (doigts.size === 1 && card) { pince = null; drag = depart(card, [...doigts.values()][0]); return; }
    if (!doigts.size) { drag = null; pince = null; glisseImage = false; ap.style.cursor = ''; sauver(); }
  };
  ap.addEventListener('pointerup', fin); ap.addEventListener('pointercancel', fin);
  ap.addEventListener('wheel', e => {
    if (reduit()) return;
    const q = pt(e), sous = tamponSous(q);
    if (sous) {
      e.preventDefault();
      const t = carteCourante().tampon, d = e.deltaY || e.deltaX;
      if (!d) return;
      if (e.shiftKey) t.angle = Math.round(entre((t.angle != null ? t.angle : sous.a) + (d < 0 ? 3 : -3), ...TAMPON_ANGLE));
      else t.echelle = +entre((t.echelle != null ? t.echelle : sous.e) * (d < 0 ? 1.05 : 1 / 1.05), ...TAMPON_ECHELLE).toFixed(2);
      majApercu(); majReglagesTampon(); sauver();
      return;
    }
    const card = active(); if (!card || !dans(q, fenetreImage())) return;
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
  $('#atCollection').innerHTML = `${svgSymbole(symboleDe(s), 24)}<span>${esc(nomDe(s))}</span><small>${n} carte${n > 1 ? 's' : ''} · ${esc(prefixeDe(s))}</small>${s.prepa ? '<span class="tag-prepa" title="Sur l’étagère, « Je l’ai offert » la rendra visible pour vous deux.">En préparation · visible seulement par toi</span>' : ''}`;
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
  placerPanoramas(serie);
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
  const c = clone(S.cartes[id]); c.id = uid(); c.panorama = null; S.cartes[c.id] = c;
  serie.cartes.splice(serie.cartes.indexOf(id) + 1, 0, c.id); S.courant.carte = c.id;
}
$('#cartes').addEventListener('click', e => {
  const item = e.target.closest('.carte-item'); if (!item) return;
  const id = item.dataset.id, serie = serieCourante(), i = serie.cartes.indexOf(id);
  if (e.target.classList.contains('selc')) { if (e.target.checked) sel.add(id); else sel.delete(id); majBarre(serie.cartes.length); return; }
  const act = e.target.dataset && e.target.dataset.act;
  if (act === 'suppr') { supprimerCartes([id]); return; }
  if ((act === 'haut' || act === 'bas') && panoDe(S.cartes[id])) deplacerPanorama(S.cartes[id], act === 'haut' ? -1 : 1);
  else if (act === 'haut' && i > 0) { serie.cartes.splice(i, 1); serie.cartes.splice(i - 1, 0, id); }
  else if (act === 'bas' && i < serie.cartes.length - 1) { serie.cartes.splice(i, 1); serie.cartes.splice(i + 1, 0, id); }
  else if (act === 'dupl') { dupliquer(id); majSousBarre(); rendreForm(); }
  else if (!act) { S.courant.carte = id; vue = 'recto'; majVue(); rendreForm(); if (estMobile()) ongletAtelier('carte'); }
  if (act) placerPanoramas(serie);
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
    if (cible !== src) { l.splice(l.indexOf(src), 1); l.splice(l.indexOf(cible) + (moitie(it, e) ? 1 : 0), 0, src); placerPanoramas(serieCourante()); majApercu(); sauver(); }
    src = null; nettoyer();
  });
  el.addEventListener('dragend', () => { src = null; nettoyer(); });
})();
$('#btnAjouter').addEventListener('click', () => ouvrirNouvelle());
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
const pleine = card => ['full-art'].concat(M.RARETES_PLEINES).includes(card.rarete) || !!panoDe(card);
// Commune, Peu commune, Rare : l'illustration a un cadre classique, de taille fixe. La case lui donne
// la place que le texte laisse libre, s'il en reste (l'aperçu dit s'il y en a). Holo, Full art,
// Secrète, panoramas et citations : la photo (ou la phrase) se place d'elle-même.
function caseAgrandir(card) {
  if (card.categorie === 'citation' || pleine(card) || card.rarete === 'holo') return '';
  return `<div class="agrandir" id="caseAgrandir">${champ('Agrandir l’illustration dans la place libre', 'imageAuto', { type: 'check' })}<div class="petit" id="agrandirNote"></div></div>`;
}
function blocImage() {
  const card = carteCourante();
  const img = card.image;
  const filtres = [['', 'Aucun']].concat(Object.keys(M.FILTRES).map(k => [k, M.FILTRES[k].nom]));
  return `<fieldset><legend>Image</legend><div class="champ"><span>Photo, dessin ou capture (JPEG ou PNG)</span><label class="btn fichier"><input type="file" id="fichierImage" accept="image/*">${img ? 'Changer l’image…' : 'Choisir une image…'}</label></div>${caseAgrandir(card, 'l’image')}${img ? `<div class="ligne"><div class="champ"><span>Zoom</span><input type="range" id="zoomImage" min="1" max="6" step="0.01" value="${img.zoom || 1}"></div>${champ('Filtre', 'image.filtre', { type: 'select', options: filtres })}</div><div class="ligne"><button type="button" class="btn" id="recentrer">Recentrer</button><button type="button" class="btn" id="retirerImage">Retirer l’image</button></div>` : '<div class="petit">Sans image, un emplacement vide s’affiche.</div>'}</fieldset>`;
}
function rendreForm() {
  const card = carteCourante(); const el = $('#form');
  if (!card || !serieCourante()) { el.innerHTML = '<h2>Carte</h2><div class="vide">Sélectionne ou ajoute une carte.</div>'; return; }
  const cat = card.categorie;
  const rareteOpts = M.RARETES.map(r => [r.id, r.nom]);
  let h = `<h2>${M.CATS[cat].atout ? 'Atout · ' : ''}${M.CATS[cat].nom}</h2>`;
  if (cat !== 'theme') {
    h += `<fieldset><legend>Type</legend>${blocRaretes(card)}${cat === 'moment' ? `<div class="ligne">${champ('Stade', 'stade', { type: 'select', options: [['base', 'Base'], ['evolution-1', 'Évolution 1'], ['evolution-2', 'Évolution 2']] })}</div>` : ''}`;
    h += `<div>${champ('Carte promo (numérotée à part, pour tout le classeur)', 'promo', { type: 'check' })}</div>`;
    if (cat === 'moment' && card.stade !== 'base') {
      const choix = [['', '— Autre (saisir le nom) —']];
      collectionsVisibles().forEach(k => S.series[k].cartes.forEach(id => { const c = S.cartes[id]; if (c && c.id !== card.id && c.categorie === 'moment') choix.push([c.id, `${c.nom || 'Sans nom'} (${nomDe(S.series[k])})`]); }));
      h += `<div style="margin-top:9px">${champ('Évolue de', 'evolueDe', { type: 'select', options: choix })}</div>`;
      if (!card.evolueDe) h += champ('Nom de la carte précédente', 'evolueDeNom', { warn: 'evolueDe' });
    }
    h += `</fieldset>`;
    h += blocFinitions(card);
  }
  if (cat === 'moment' || cat === 'theme') h += `<fieldset><legend>Thème</legend>${pickerTheme('theme')}</fieldset>`;
  if (cat === 'theme') {
    h += `<fieldset><legend>Texte</legend>${champ('Devise (vide = devise du thème)', 'devise', { type: 'textarea', warn: 'devise', ph: (M.TH[card.theme] || M.THEMES[0]).devise })}</fieldset>`;
    h += blocFinitions(card);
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
  remplirGalerie(card);
}
const STRUCTURE = new Set(['rarete', 'stade', 'promo', 'talent.actif', 'evolueDe', 'metal', 'reverse', 'tampon.modele', 'tampon.forme']);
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
$('#chkBrillance').addEventListener('change', majApercu);
// L'aperçu a le même relief et les mêmes brillances que partout ailleurs (sauf pendant
// qu'on déplace l'image, pour que la carte reste immobile).
$('#apercu').addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; if (glisseImage) { relacher($('#apercu')); return; } versPointeur($('#apercu'), e, 7); });
$('#apercu').addEventListener('pointerleave', () => relacher($('#apercu')));
brancherSurvol($('#grille'), 9);
function rendreAtelier() { if (!serieCourante()) return; if (estMobile() && mode !== 'une') mode = 'une'; majSousBarre(); rendreForm(); majVue(); majMode(); majApercu(); majOnglets(); }

// ================= Atelier sur téléphone =================
// Deux onglets : « Cartes » (la liste, pour choisir, ajouter, ranger) et « Carte » (l'aperçu
// au-dessus du formulaire). Choisir ou ajouter une carte ouvre l'onglet « Carte ».
let ongletVoulu = null;
function ongletAtelier(o) {
  document.body.dataset.at = o;
  majOnglets();
  if (o === 'carte' && mode !== 'une') { mode = 'une'; majMode(); majApercu(); }
  const at = $('.atelier'); if (at && estMobile()) at.scrollTop = 0;
  majMiniApercu();
}
function majOnglets() {
  const s = serieCourante(), c = carteCourante(), o = document.body.dataset.at || 'cartes';
  $('#atOngletCartes').textContent = s ? `Cartes · ${s.cartes.length}` : 'Cartes';
  $('#atOngletCarte').textContent = c ? `Carte · ${titreCarte(c) || 'sans nom'}` : 'Carte';
  $$('.at-onglets button').forEach(b => { const on = b.dataset.at === o; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
}
$$('.at-onglets button').forEach(b => b.addEventListener('click', () => ongletAtelier(b.dataset.at)));
// Quand on descend dans le formulaire, l'aperçu reste visible dans un coin, en petit (et en
// rouge si un texte est trop long) ; un toucher l'agrandit, un autre le remet dans son coin.
let majMiniApercu = () => {};
(function () {
  const ap = $('#apercu'), place = $('#apercuPlace'), fond = $('#apercuFond');
  let dehors = false;
  const voulu = () => estMobile() && dehors && document.body.dataset.at === 'carte' && atelierVisible() && mode === 'une';
  majMiniApercu = () => {
    if (ap.classList.contains('grand')) { if (!atelierVisible() || document.body.dataset.at !== 'carte') reduire(); return; }
    const v = voulu();
    if (v === ap.classList.contains('mini')) return;
    if (v) { place.style.height = place.offsetHeight + 'px'; ap.classList.add('mini'); relacher(ap); }
    else { ap.classList.remove('mini'); place.style.height = ''; }
  };
  new IntersectionObserver(es => { const e = es[es.length - 1]; dehors = !e.isIntersecting || e.intersectionRatio < 0.3; majMiniApercu(); }, { root: $('.atelier'), threshold: [0, 0.3] }).observe(place);
  function agrandir() { if (!place.style.height) place.style.height = place.offsetHeight + 'px'; ap.classList.remove('mini'); ap.classList.add('grand'); fond.hidden = false; }
  function reduire() { ap.classList.remove('grand'); fond.hidden = true; if (!voulu()) place.style.height = ''; majMiniApercu(); }
  ap.addEventListener('click', e => {
    if (ap.classList.contains('mini')) { e.stopPropagation(); agrandir(); }
    else if (ap.classList.contains('grand')) { e.stopPropagation(); reduire(); }
  });
  fond.addEventListener('click', reduire);
  // au téléphone, l'aperçu de la carte suit le gyroscope dès qu'il est à l'écran (sauf pendant qu'on déplace l'image)
  Gyro.brancher(() => (atelierVisible() && vue === 'recto' && mode === 'une' && !glisseImage && carteCourante() && (ap.classList.contains('grand') || visibleA(ap.getBoundingClientRect())) ? ap : null), 16);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && ap.classList.contains('grand')) { e.preventDefault(); reduire(); } });
  window.addEventListener('hashchange', () => { if (ap.classList.contains('grand')) reduire(); else majMiniApercu(); });
})();

// ================= Dessins d'exemple (« Nouvelle carte ») =================
// Une scène par type de carte (style plat, formes simples), recomposée pour la mise en page de
// chaque rareté, comme si elle avait été dessinée pour elle :
//   st = 'cadre' (photo encadrée : Commune, Peu commune, Rare) | 'holo' | 'plein' (Full art) | 'secrete'
//   f  = la fenêtre de la photo, en unités de carte (le dessin a exactement sa taille)
//   z  = sa partie vraiment visible {x0, y0, x1, y1}, en unités de la fenêtre (sous l'en-tête, au-dessus du texte)
// Le sujet garde la même taille d'une rareté à l'autre ; le décor se range autrement : plan serré pour
// une photo encadrée, plan large pour la Holo, scène haute pour la Full art et la Secrète. Les parties
// cachées (sous le verre, sous les fondus) ne reçoivent que du décor calme.
const SCENES_EXEMPLE = (() => {
  const n = v => Math.round(v * 10) / 10;
  const doc = (W, H, b) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(W)} ${n(H)}" width="${n(W * 2)}" height="${n(H * 2)}">${b}</svg>`;
  const hasard = s => () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const coeur = (x, y, w, col, op) => { const k = w / 28; return `<path d="M${n(x)} ${n(y + 9 * k)}C${n(x - 14 * k)} ${n(y)} ${n(x - 12 * k)} ${n(y - 12 * k)} ${n(x - 6 * k)} ${n(y - 12 * k)}C${n(x - 2 * k)} ${n(y - 12 * k)} ${n(x)} ${n(y - 9 * k)} ${n(x)} ${n(y - 7 * k)}C${n(x)} ${n(y - 9 * k)} ${n(x + 2 * k)} ${n(y - 12 * k)} ${n(x + 6 * k)} ${n(y - 12 * k)}C${n(x + 12 * k)} ${n(y - 12 * k)} ${n(x + 14 * k)} ${n(y)} ${n(x)} ${n(y + 9 * k)}Z" fill="${col}"${op ? ` fill-opacity="${op}"` : ''}/>`; };
  const eclat = (x, y, k, col, op) => `<path d="M${n(x)} ${n(y - k)}Q${n(x)} ${n(y)} ${n(x + k)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y + k)}Q${n(x)} ${n(y)} ${n(x - k)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y - k)}Z" fill="${col || '#FFFFFF'}"${op ? ` fill-opacity="${op}"` : ''}/>`;
  const LUMIERES = ['#F2C94C', '#E36E5B', '#4FA3A0', '#A98BC9', '#E5873B'];
  // une guirlande lumineuse entre deux points (chaînette), ampoules à l'échelle u
  function guirlande(x0, y0, x1, y1, creux, u, lueur, decal) {
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + creux * 2;
    let g = `<path d="M${n(x0)} ${n(y0)} Q${n(mx)} ${n(my)} ${n(x1)} ${n(y1)}" stroke="#5A4632" stroke-width="${n(0.016 * u)}" fill="none"/>`;
    const nb = Math.max(2, Math.round(Math.abs(x1 - x0) / (0.3 * u)));
    for (let i = 0; i < nb; i++) {
      const t = (i + 0.5) / nb, x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1;
      const c = LUMIERES[(i + (decal || 0)) % LUMIERES.length], r = 0.05 * u;
      g += `<circle cx="${n(x)}" cy="${n(y + r + 0.04 * u)}" r="${n(r * (lueur ? 3.4 : 2.6))}" fill="${c}" fill-opacity="${lueur ? 0.3 : 0.18}"/>` +
        `<rect x="${n(x - 0.016 * u)}" y="${n(y - 0.005 * u)}" width="${n(0.032 * u)}" height="${n(0.045 * u)}" rx="${n(0.008 * u)}" fill="#5A4632"/>` +
        `<ellipse cx="${n(x)}" cy="${n(y + r + 0.04 * u)}" rx="${n(r * 0.78)}" ry="${n(r)}" fill="${c}"/><ellipse cx="${n(x - r * 0.25)}" cy="${n(y + r * 0.7 + 0.04 * u)}" rx="${n(r * 0.22)}" ry="${n(r * 0.34)}" fill="#FFFFFF" fill-opacity="0.65"/>`;
    }
    return g;
  }
  // une plante en pot (x, y = bas du pot)
  function plante(x, y, u, k, pot) {
    k = k || 1; pot = pot || '#C1683F';
    const a = v => n(v * u * k);
    return `<path d="M${n(x - 0.13 * u * k)} ${n(y - 0.24 * u * k)} H${n(x + 0.13 * u * k)} L${n(x + 0.1 * u * k)} ${n(y)} H${n(x - 0.1 * u * k)}Z" fill="${pot}"/><rect x="${n(x - 0.15 * u * k)}" y="${n(y - 0.27 * u * k)}" width="${a(0.3)}" height="${a(0.05)}" rx="${a(0.015)}" fill="#D9804F"/>` +
      `<path d="M${n(x)} ${n(y - 0.27 * u * k)} C${n(x - 0.16 * u * k)} ${n(y - 0.45 * u * k)} ${n(x - 0.3 * u * k)} ${n(y - 0.38 * u * k)} ${n(x - 0.32 * u * k)} ${n(y - 0.56 * u * k)} M${n(x)} ${n(y - 0.27 * u * k)} C${n(x + 0.12 * u * k)} ${n(y - 0.5 * u * k)} ${n(x + 0.26 * u * k)} ${n(y - 0.46 * u * k)} ${n(x + 0.28 * u * k)} ${n(y - 0.64 * u * k)} M${n(x)} ${n(y - 0.27 * u * k)} V${n(y - 0.7 * u * k)}" stroke="#4F8A5B" stroke-width="${a(0.034)}" fill="none" stroke-linecap="round"/>` +
      `<ellipse cx="${n(x - 0.32 * u * k)}" cy="${n(y - 0.56 * u * k)}" rx="${a(0.08)}" ry="${a(0.045)}" fill="#5F9C69" transform="rotate(-30 ${n(x - 0.32 * u * k)} ${n(y - 0.56 * u * k)})"/><ellipse cx="${n(x + 0.28 * u * k)}" cy="${n(y - 0.64 * u * k)}" rx="${a(0.08)}" ry="${a(0.045)}" fill="#5F9C69" transform="rotate(35 ${n(x + 0.28 * u * k)} ${n(y - 0.64 * u * k)})"/><ellipse cx="${n(x)}" cy="${n(y - 0.72 * u * k)}" rx="${a(0.045)}" ry="${a(0.08)}" fill="#5F9C69"/>`;
  }
  // un petit paysage (photo ou tableau) : ciel, soleil, collines
  const paysage = (x, y, w, h, ciel) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${ciel || '#9FD0E6'}"/><circle cx="${n(x + w * 0.68)}" cy="${n(y + h * 0.34)}" r="${n(Math.min(w, h) * 0.13)}" fill="#FFE7A8"/>` +
    `<path d="M${n(x)} ${n(y + h)} L${n(x + w * 0.36)} ${n(y + h * 0.5)} L${n(x + w * 0.56)} ${n(y + h * 0.72)} L${n(x + w * 0.72)} ${n(y + h * 0.58)} L${n(x + w)} ${n(y + h)}Z" fill="#5C8F6B"/>`;
  // un cadre accroché au mur (avec ou sans ficelle)
  const cadreMur = (x, y, w, h, u, dedans, ficelle, angle) => `<g${angle ? ` transform="rotate(${angle} ${n(x + w / 2)} ${n(y + h / 2)})"` : ''}>` +
    (ficelle ? `<path d="M${n(x + w / 2)} ${n(y - 0.16 * u)} L${n(x + 0.1 * u)} ${n(y)} M${n(x + w / 2)} ${n(y - 0.16 * u)} L${n(x + w - 0.1 * u)} ${n(y)}" stroke="#7A472B" stroke-width="${n(0.015 * u)}"/><circle cx="${n(x + w / 2)}" cy="${n(y - 0.16 * u)}" r="${n(0.02 * u)}" fill="#7A472B"/>` : '') +
    `<rect x="${n(x + 0.025 * u)}" y="${n(y + 0.03 * u)}" width="${n(w)}" height="${n(h)}" rx="${n(0.03 * u)}" fill="#6E3F22" fill-opacity="0.18"/><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(0.03 * u)}" fill="#C98F58"/>` +
    dedans(x + 0.045 * u, y + 0.045 * u, w - 0.09 * u, h - 0.09 * u) + '</g>';
  const fondCreme = (x, y, w, h) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="#FFF4DA"/>`;
  // une fenêtre de nuit (lune, étoiles, neige) ou de jour (ciel, nuages)
  function fenetre(x, y, w, h, u, jour, g) {
    const t = 0.07 * u;
    let s = `<rect x="${n(x + 0.03 * u)}" y="${n(y + 0.04 * u)}" width="${n(w)}" height="${n(h)}" rx="${n(0.05 * u)}" fill="#7A4A2E" fill-opacity="0.25"/><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(0.05 * u)}" fill="#8E5634"/>`;
    s += `<rect x="${n(x + t)}" y="${n(y + t)}" width="${n(w - 2 * t)}" height="${n(h - 2 * t)}" rx="${n(0.03 * u)}" fill="url(#${jour ? 'jour' : 'nuit'})"/>`;
    if (jour) {
      s += `<g fill="#FFFFFF" fill-opacity="0.9"><ellipse cx="${n(x + w * 0.36)}" cy="${n(y + h * 0.3)}" rx="${n(0.16 * u)}" ry="${n(0.06 * u)}"/><circle cx="${n(x + w * 0.3)}" cy="${n(y + h * 0.27)}" r="${n(0.07 * u)}"/><circle cx="${n(x + w * 0.4)}" cy="${n(y + h * 0.26)}" r="${n(0.09 * u)}"/></g>`;
      s += `<path d="M${n(x + t)} ${n(y + h - t)} L${n(x + w * 0.4)} ${n(y + h * 0.68)} L${n(x + w * 0.62)} ${n(y + h * 0.82)} L${n(x + w - t)} ${n(y + h * 0.72)} V${n(y + h - t)}Z" fill="#8CC08F"/>`;
    } else {
      const lx = x + w * 0.66, ly = y + t + Math.min(0.32 * u, h * 0.22);
      s += `<circle cx="${n(lx)}" cy="${n(ly)}" r="${n(0.13 * u)}" fill="#FFF1C2"/><circle cx="${n(lx + 0.06 * u)}" cy="${n(ly - 0.04 * u)}" r="${n(0.11 * u)}" fill="#29305F"/>`;
      for (let i = 0; i < Math.round(h / u * 9); i++) {
        const xx = x + t + g() * (w - 2 * t), yy = y + t + g() * (h - 2 * t - 0.1 * u);
        s += i % 3 ? `<circle cx="${n(xx)}" cy="${n(yy)}" r="${n(0.012 * u + g() * 0.012 * u)}" fill="#FFFFFF" fill-opacity="0.85"/>` : eclat(xx, yy, 0.035 * u, '#FFF6D8', 0.9);
      }
      s += `<path d="M${n(x + t)} ${n(y + h - t)} Q${n(x + w * 0.3)} ${n(y + h - t - 0.12 * u)} ${n(x + w * 0.55)} ${n(y + h - t - 0.06 * u)} T${n(x + w - t)} ${n(y + h - t - 0.08 * u)} V${n(y + h - t)}Z" fill="#F4F7FF"/>`;
    }
    s += `<path d="M${n(x + w / 2)} ${n(y + t)}V${n(y + h - t)}M${n(x + t)} ${n(y + h * 0.46)}H${n(x + w - t)}" stroke="#8E5634" stroke-width="${n(0.055 * u)}"/>`;
    s += `<rect x="${n(x - 0.06 * u)}" y="${n(y + h - 0.01 * u)}" width="${n(w + 0.12 * u)}" height="${n(0.07 * u)}" rx="${n(0.02 * u)}" fill="#A86B42"/><rect x="${n(x - 0.06 * u)}" y="${n(y + h - 0.01 * u)}" width="${n(w + 0.12 * u)}" height="${n(0.018 * u)}" fill="#C98F5C"/>`;
    return s;
  }
  // une cantonnière festonnée au-dessus d'une fenêtre
  function cantonniere(x, y, w, u, col) {
    const nb = Math.max(3, Math.round((w + 0.16 * u) / (0.2 * u))), pw = (w + 0.16 * u) / nb, vy = y - 0.04 * u;
    let d = '';
    for (let i = 0; i < nb; i++) d += ` a${n(pw / 2)} ${n(0.1 * u)} 0 0 1 ${n(-pw)} 0`;
    return `<rect x="${n(x - 0.12 * u)}" y="${n(vy - 0.2 * u)}" width="${n(w + 0.24 * u)}" height="${n(0.04 * u)}" rx="${n(0.02 * u)}" fill="#7A472B"/>` +
      `<path d="M${n(x - 0.08 * u)} ${n(vy - 0.17 * u)} H${n(x + w + 0.08 * u)} V${n(vy)}${d}Z" fill="${col || '#B8505A'}"/>` +
      `<path d="M${n(x - 0.08 * u)} ${n(vy - 0.13 * u)} H${n(x + w + 0.08 * u)}" stroke="#F2C9A0" stroke-width="${n(0.02 * u)}" stroke-dasharray="${n(0.04 * u)} ${n(0.04 * u)}"/>`;
  }
  // une étagère qui file hors du cadre (x0 → x1), avec son ombre et une équerre
  const etagere = (x0, x1, y, u) => `<rect x="${n(x0 + 0.03 * u)}" y="${n(y + 0.06 * u)}" width="${n(x1 - x0)}" height="${n(0.05 * u)}" fill="#7A4A2E" fill-opacity="0.16"/>` +
    `<rect x="${n(x0)}" y="${n(y)}" width="${n(x1 - x0)}" height="${n(0.06 * u)}" fill="#8E5634"/><rect x="${n(x0)}" y="${n(y)}" width="${n(x1 - x0)}" height="${n(0.018 * u)}" fill="#B07040"/>` +
    `<path d="M${n(x0 + 0.14 * u)} ${n(y + 0.06 * u)} l${n(0.09 * u)} ${n(0.2 * u)} h${n(0.04 * u)} l${n(-0.05 * u)} ${n(-0.2 * u)}Z" fill="#7A472B"/><path d="M${n(x1 - 0.14 * u)} ${n(y + 0.06 * u)} l${n(-0.09 * u)} ${n(0.2 * u)} h${n(-0.04 * u)} l${n(0.05 * u)} ${n(-0.2 * u)}Z" fill="#7A472B"/>`;
  const DEFS = `<defs><linearGradient id="nuit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#232A5A"/><stop offset="0.65" stop-color="#3A3D78"/><stop offset="1" stop-color="#5E4C8C"/></linearGradient>` +
    `<linearGradient id="jour" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FB8E8"/><stop offset="1" stop-color="#D3ECF7"/></linearGradient>` +
    `<linearGradient id="bois" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BE7E4F"/><stop offset="1" stop-color="#7A4728"/></linearGradient>` +
    `<radialGradient id="halo" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#FFF6DE" stop-opacity="0.95"/><stop offset="0.6" stop-color="#FFF6DE" stop-opacity="0.35"/><stop offset="1" stop-color="#FFF6DE" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="lueur" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#FFD98A" stop-opacity="0.75"/><stop offset="1" stop-color="#FFD98A" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="pied" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6E3F22" stop-opacity="0"/><stop offset="1" stop-color="#6E3F22" stop-opacity="0.14"/></linearGradient></defs>`;
  // une table en bois, de y jusqu'en bas, avec l'ombre douce au pied du mur et le fil du bois
  function table(W, H, y, u) {
    let s = `<rect x="0" y="${n(y - 0.22 * u)}" width="${n(W)}" height="${n(0.22 * u)}" fill="url(#pied)"/><rect x="0" y="${n(y)}" width="${n(W)}" height="${n(H - y)}" fill="url(#bois)"/><rect x="0" y="${n(y)}" width="${n(W)}" height="${n(0.045 * u)}" fill="#D49A6A"/>`;
    for (let i = 0, yy = y + 0.16 * u; yy < H; i++, yy += 0.22 * u) {
      const x = ((i * 0.37) % 1) * W - 0.2 * W;
      s += `<path d="M${n(x)} ${n(yy)} q${n(0.5 * u)} ${n(0.07 * u)} ${n(1.2 * u)} ${n(0.02 * u)} M${n(x + 1.9 * u)} ${n(yy + 0.05 * u)} q${n(0.6 * u)} ${n(0.06 * u)} ${n(1.4 * u)} 0" stroke="#6E3F22" stroke-width="${n(0.016 * u)}" fill="none" stroke-opacity="0.4"/>`;
    }
    return s;
  }
  // un papier peint à petits losanges ou à fleurettes, à l'échelle des objets
  function mur(W, H, u, haut, bas, motif) {
    const m = 0.3 * u;
    let s = `<defs><linearGradient id="mur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${haut}"/><stop offset="1" stop-color="${bas}"/></linearGradient>`;
    if (motif === 'fleurs') {
      const a = 0.42 * u, r = a * 0.075;
      s += `<pattern id="motif" width="${n(a)}" height="${n(a)}" patternUnits="userSpaceOnUse"><g fill="#E7AE80"><circle cx="${n(a / 4)}" cy="${n(a / 4)}" r="${n(r)}"/><circle cx="${n(a * 3 / 4)}" cy="${n(a * 3 / 4)}" r="${n(r)}"/></g>` +
        `<g fill="#F7DCC0">${[[1, 1], [3, 3]].map(([i, j]) => [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => `<circle cx="${n(a * i / 4 + dx * r * 1.55)}" cy="${n(a * j / 4 + dy * r * 1.55)}" r="${n(r * 0.55)}"/>`).join('')).join('')}</g></pattern>`;
    } else if (motif === 'pois') {
      s += `<pattern id="motif" width="${n(m)}" height="${n(m * 1.6)}" patternUnits="userSpaceOnUse"><g fill="#A6CFC5" fill-opacity="0.8"><circle cx="${n(m / 2)}" cy="${n(m * 0.4)}" r="${n(m * 0.065)}"/><circle cx="0" cy="${n(m * 1.2)}" r="${n(m * 0.065)}"/><circle cx="${n(m)}" cy="${n(m * 1.2)}" r="${n(m * 0.065)}"/></g></pattern>`;
    } else {
      s += `<pattern id="motif" width="${n(m)}" height="${n(m * 1.6)}" patternUnits="userSpaceOnUse"><g fill="#E6A87E" fill-opacity="0.5">${[[m / 2, m * 0.3], [0, m * 1.1], [m, m * 1.1]].map(([x, y]) => `<path d="M${n(x)} ${n(y)}l${n(m * 0.07)} ${n(m * 0.1)}l${n(-m * 0.07)} ${n(m * 0.1)}l${n(-m * 0.07)} ${n(-m * 0.1)}Z"/>`).join('')}</g></pattern>`;
    }
    return s + `</defs><rect width="${n(W)}" height="${n(H)}" fill="url(#mur)"/><rect width="${n(W)}" height="${n(H)}" fill="url(#motif)"/>`;
  }

  // ================================================================ Moment : on trinque
  function moment(f, z, st) {
    const W = f.w, H = f.h, haute = st === 'plein' || st === 'secrete';
    let u = 0.27 * W;
    const cx = W / 2, pied = { cadre: 0.34, holo: 0.3, plein: 0.04, secrete: 0 }[st];
    let base = z.y1 - pied * u;
    const besoin = haute ? 2.55 : 2.35;
    if (base - z.y0 < besoin * u) { u = (z.y1 - z.y0) / (besoin + pied); base = z.y1 - pied * u; }
    const dos = base - 0.2 * u, gauche = cx - 1.18 * u, droite = cx + 1.18 * u, g = hasard(7);
    let s = DEFS + mur(W, H, u, '#F8E3C8', '#EFC196', 'losanges');
    s += `<ellipse cx="${n(cx)}" cy="${n(base - 0.95 * u)}" rx="${n(1.9 * u)}" ry="${n(1.6 * u)}" fill="url(#halo)"/>`;
    // la fenêtre de nuit, à gauche
    {
      let fw = (haute ? 1.0 : 0.82) * u;
      const bas = dos - 0.24 * u, haut = Math.max(z.y0 + (haute ? 0.62 : st === 'holo' ? 0.52 : 0.5) * u, bas - (haute ? 2.25 : 1.4) * u);
      let fx = gauche + 0.22 * u - fw;
      if (fx < 0.14 * u) { fw -= 0.14 * u - fx; fx = 0.14 * u; }
      s += fenetre(fx, haut, fw, bas - haut, u, false, g);
      if (haute) s += cantonniere(fx, haut, fw, u);
    }
    // l'étagère, à droite : un cadre-photo, une plante ; un tableau au-dessus sur les cartes hautes
    {
      const ey = base - ({ cadre: 1.08, holo: 1.12, plein: 1.32, secrete: 1.22 }[st]) * u, ex = droite - 0.12 * u;
      if (haute) {
        const qw = 0.62 * u, qh = 0.46 * u, qx = Math.min(ex + 0.1 * u, W - 0.18 * u - qw);
        if (qx > droite - 0.3 * u) s += cadreMur(qx, ey - 1.0 * u, qw, qh, u, paysage, true);
      }
      s += etagere(ex, W + 0.2 * u, ey, u);
      const cw = 0.4 * u, ch = 0.5 * u, cxp = ex + 0.24 * u;
      s += cadreMur(cxp, ey - ch, cw, ch, u, (x, y, w, h) => fondCreme(x, y, w, h) + coeur(x + w / 2, y + h / 2 + 0.02 * u, 0.2 * u, '#E36E5B'), false, -4);
      const px = cxp + cw + 0.3 * u;
      if (px + 0.3 * u < W - 0.02 * u) s += plante(px, ey, u);
    }
    // les lumières ; sur les cartes hautes, une lampe au-dessus de la table où la guirlande s'accroche
    if (st === 'cadre') s += guirlande(-0.1 * W, z.y0 + 0.08 * u, 1.1 * W, z.y0 + 0.08 * u, 0.2 * u, u);
    if (st === 'holo') s += guirlande(-0.1 * W, z.y0 - 0.5 * u, 1.1 * W, z.y0 - 0.5 * u, 0.16 * u, u, true) + guirlande(-0.1 * W, z.y0 + 0.04 * u, 1.1 * W, z.y0 + 0.04 * u, 0.2 * u, u);
    if (haute) {
      const lb = base - 2.12 * u, lh = 0.34 * u, lw = 0.62 * u, accroche = st === 'plein' ? z.y0 + 0.16 * u : z.y0 + 0.02 * u, bord = z.y0 - (st === 'plein' ? 0.02 : 0.12) * u;
      s += `<path d="M${n(cx - 1.2 * u)} ${n(base - 0.2 * u)} L${n(cx - lw * 0.42)} ${n(lb)} H${n(cx + lw * 0.42)} L${n(cx + 1.2 * u)} ${n(base - 0.2 * u)}Z" fill="#FFF1C9" fill-opacity="0.22"/>`;
      s += `<path d="M${n(cx)} -2 V${n(lb - lh)}" stroke="#4A3524" stroke-width="${n(0.02 * u)}"/><circle cx="${n(cx)}" cy="${n(lb)}" r="${n(0.36 * u)}" fill="url(#lueur)"/>`;
      s += `<path d="M${n(cx - 0.07 * u)} ${n(lb - lh)} H${n(cx + 0.07 * u)} L${n(cx + lw / 2)} ${n(lb)} H${n(cx - lw / 2)}Z" fill="#2F6E6A"/><path d="M${n(cx - 0.07 * u)} ${n(lb - lh)} H${n(cx)} L${n(cx - lw * 0.12)} ${n(lb)} H${n(cx - lw / 2)}Z" fill="#FFFFFF" fill-opacity="0.12"/>`;
      s += `<rect x="${n(cx - lw / 2 - 0.01 * u)}" y="${n(lb - 0.03 * u)}" width="${n(lw + 0.02 * u)}" height="${n(0.04 * u)}" rx="${n(0.02 * u)}" fill="#E8C46A"/><ellipse cx="${n(cx)}" cy="${n(lb + 0.03 * u)}" rx="${n(0.1 * u)}" ry="${n(0.06 * u)}" fill="#FFF4C9"/>`;
      s += guirlande(-0.1 * W, bord, cx, accroche, 0.12 * u, u, st === 'secrete') + guirlande(cx, accroche, 1.1 * W, bord, 0.12 * u, u, st === 'secrete', 3) + `<circle cx="${n(cx)}" cy="${n(accroche)}" r="${n(0.025 * u)}" fill="#5A4632"/>`;
      if (st === 'plein') s += guirlande(-0.1 * W, z.y0 - 0.48 * u, 1.1 * W, z.y0 - 0.48 * u, 0.14 * u, u, true);
    }
    s += table(W, H, dos, u);
    // une bougie dans un pot, au fond à droite
    {
      const bx = droite + 0.42 * u, by = dos + 0.1 * u;
      if (bx + 0.16 * u < W - 0.06 * u) {
        s += `<circle cx="${n(bx)}" cy="${n(by - 0.34 * u)}" r="${n(0.42 * u)}" fill="url(#lueur)"/><rect x="${n(bx - 0.13 * u)}" y="${n(by - 0.32 * u)}" width="${n(0.26 * u)}" height="${n(0.32 * u)}" rx="${n(0.05 * u)}" fill="#FFFFFF" fill-opacity="0.35"/><rect x="${n(bx - 0.09 * u)}" y="${n(by - 0.22 * u)}" width="${n(0.18 * u)}" height="${n(0.2 * u)}" rx="${n(0.02 * u)}" fill="#FCEBD0"/>`;
        s += `<path d="M${n(bx)} ${n(by - 0.38 * u)} q${n(0.05 * u)} ${n(0.08 * u)} 0 ${n(0.14 * u)} q${n(-0.05 * u)} ${n(-0.06 * u)} 0 ${n(-0.14 * u)}Z" fill="#FFB347"/><rect x="${n(bx - 0.13 * u)}" y="${n(by - 0.32 * u)}" width="${n(0.26 * u)}" height="${n(0.04 * u)}" rx="${n(0.02 * u)}" fill="#FFFFFF" fill-opacity="0.5"/>`;
      }
    }
    // les deux tasses
    const tasse = (x, angle, corps, fonce, motif, cote) => {
      const w = 0.82 * u, r = 0.15 * u, x0 = -w / 2, x1 = w / 2, ax = cote * (w / 2 - 0.02 * u);
      let t = `<ellipse cx="${n(x)}" cy="${n(base + 0.02 * u)}" rx="${n(0.52 * u)}" ry="${n(0.07 * u)}" fill="#5A3018" fill-opacity="0.32"/><g transform="translate(${n(x)} ${n(base)}) rotate(${angle})">`;
      t += `<path d="M${n(ax)} ${n(-0.8 * u)} C${n(ax + cote * 0.36 * u)} ${n(-0.8 * u)} ${n(ax + cote * 0.36 * u)} ${n(-0.32 * u)} ${n(ax)} ${n(-0.32 * u)}" stroke="${fonce}" stroke-width="${n(0.11 * u)}" fill="none" stroke-linecap="round"/>`;
      t += `<path d="M${n(x0)} ${n(-u)} H${n(x1)} V${n(-r)} Q${n(x1)} 0 ${n(x1 - r)} 0 H${n(x0 + r)} Q${n(x0)} 0 ${n(x0)} ${n(-r)}Z" fill="${corps}"/>`;
      t += `<path d="M${n(x1 - 0.13 * u)} ${n(-u)} H${n(x1)} V${n(-r)} Q${n(x1)} 0 ${n(x1 - r)} 0 H${n(x1 - 0.13 * u)}Z" fill="#000000" fill-opacity="0.09"/><path d="M${n(x0 + 0.05 * u)} ${n(-0.94 * u)} V${n(-0.2 * u)}" stroke="#FFFFFF" stroke-opacity="0.28" stroke-width="${n(0.05 * u)}" stroke-linecap="round"/>`;
      t += `<ellipse cx="0" cy="${n(-u)}" rx="${n(w / 2)}" ry="${n(0.1 * u)}" fill="${fonce}"/><ellipse cx="0" cy="${n(-u + 0.012 * u)}" rx="${n(w / 2 - 0.06 * u)}" ry="${n(0.068 * u)}" fill="#6B3E24"/><ellipse cx="0" cy="${n(-u + 0.02 * u)}" rx="${n(w / 2 - 0.12 * u)}" ry="${n(0.042 * u)}" fill="#9A5F3A"/>`;
      t += `<rect x="${n(-0.15 * u)}" y="${n(-u - 0.04 * u)}" width="${n(0.12 * u)}" height="${n(0.08 * u)}" rx="${n(0.02 * u)}" fill="#FFF4F0" transform="rotate(-12 ${n(-0.09 * u)} ${n(-u)})"/><rect x="${n(0.04 * u)}" y="${n(-u - 0.035 * u)}" width="${n(0.11 * u)}" height="${n(0.075 * u)}" rx="${n(0.02 * u)}" fill="#FFE1EA" transform="rotate(10 ${n(0.09 * u)} ${n(-u)})"/>`;
      return t + motif() + '</g>';
    };
    s += tasse(cx - 0.43 * u, -9, '#3F8F8A', '#2F6E6A', () => coeur(0, -0.5 * u, 0.3 * u, '#FFFFFF', 0.88), -1);
    s += tasse(cx + 0.43 * u, 9, '#E36E5B', '#B8503F', () => [[-0.24, -0.72], [0.02, -0.8], [0.22, -0.62], [-0.12, -0.46], [0.14, -0.32], [-0.26, -0.24]].map(([a, b]) => `<circle cx="${n(a * u)}" cy="${n(b * u)}" r="${n(0.042 * u)}" fill="#FFFFFF" fill-opacity="0.82"/>`).join(''), 1);
    // le « tchin », la vapeur, les cœurs, quelques confettis
    const ty = base - 1.1 * u;
    for (let a = -152; a <= -28; a += 31) { const r = a * Math.PI / 180; s += `<path d="M${n(cx + 0.2 * u * Math.cos(r))} ${n(ty + 0.2 * u * Math.sin(r))}L${n(cx + 0.38 * u * Math.cos(r))} ${n(ty + 0.38 * u * Math.sin(r))}" stroke="#F2B53C" stroke-width="${n(0.045 * u)}" stroke-linecap="round"/>`; }
    [-1, 1].forEach(k => { s += `<path d="M${n(cx + k * 0.66 * u)} ${n(base - 1.12 * u)} c${n(k * -0.12 * u)} ${n(-0.14 * u)} ${n(k * 0.12 * u)} ${n(-0.24 * u)} 0 ${n(-0.4 * u)}" stroke="#FFFFFF" stroke-width="${n(0.045 * u)}" fill="none" stroke-linecap="round" stroke-opacity="0.85"/>`; });
    s += coeur(cx, base - 1.62 * u, 0.36 * u, '#E36E5B') + coeur(cx - 0.4 * u, base - 1.78 * u, 0.19 * u, '#F29A88') + coeur(cx + 0.38 * u, base - 1.86 * u, 0.21 * u, '#F2B53C');
    const g2 = hasard(11), cols = ['#F2C94C', '#4FA3A0', '#E36E5B', '#A98BC9'];
    for (let i = 0; i < 14; i++) {
      const a = Math.PI * (1.05 + g2() * 0.9), d = (0.62 + g2() * 0.75) * u, x = cx + Math.cos(a) * d * 1.25, y = ty + Math.sin(a) * d * 0.8;
      s += i % 2 ? `<rect x="${n(x)}" y="${n(y)}" width="${n(0.06 * u)}" height="${n(0.03 * u)}" rx="${n(0.008 * u)}" fill="${cols[i % 4]}" transform="rotate(${Math.round(g2() * 180)} ${n(x)} ${n(y)})"/>` : `<circle cx="${n(x)}" cy="${n(y)}" r="${n(0.018 * u + g2() * 0.014 * u)}" fill="${cols[i % 4]}"/>`;
    }
    s += eclat(cx - 1.05 * u, base - 1.55 * u, 0.06 * u) + eclat(cx + 1.0 * u, base - 1.32 * u, 0.05 * u);
    // devant : l'assiette de biscuits
    const ax = Math.max(cx - 1.5 * u, 0.5 * u), ay = base + 0.16 * u;
    if (ay + 0.12 * u < (st === 'plein' ? H : z.y1 + 0.3 * u)) {
      s += `<ellipse cx="${n(ax)}" cy="${n(ay + 0.02 * u)}" rx="${n(0.42 * u)}" ry="${n(0.09 * u)}" fill="#5A3018" fill-opacity="0.25"/><ellipse cx="${n(ax)}" cy="${n(ay)}" rx="${n(0.4 * u)}" ry="${n(0.085 * u)}" fill="#F4EEE2"/><ellipse cx="${n(ax)}" cy="${n(ay - 0.01 * u)}" rx="${n(0.31 * u)}" ry="${n(0.06 * u)}" fill="#FFFFFF"/>`;
      for (const [dx, dy] of [[-0.14, -0.07], [0.13, -0.06], [0, -0.13]]) {
        const bx = ax + dx * u, by = ay + dy * u;
        s += `<circle cx="${n(bx)}" cy="${n(by)}" r="${n(0.11 * u)}" fill="#D9A06E"/><circle cx="${n(bx - 0.03 * u)}" cy="${n(by - 0.02 * u)}" r="${n(0.018 * u)}" fill="#6E3F22"/><circle cx="${n(bx + 0.035 * u)}" cy="${n(by + 0.015 * u)}" r="${n(0.016 * u)}" fill="#6E3F22"/><circle cx="${n(bx + 0.005 * u)}" cy="${n(by - 0.05 * u)}" r="${n(0.013 * u)}" fill="#6E3F22"/>`;
      }
    }
    return doc(W, H, s);
  }

  // ================================================================ Personnage : quelqu'un de cher (et sa tarte)
  function personnage(f, z, st) {
    const W = f.w, H = f.h, haute = st === 'plein' || st === 'secrete';
    // le personnage remplit la partie visible (le chignon en haut, la tarte en bas), avec un peu d'air
    const u = Math.min(0.28 * W, (z.y1 - z.y0) / 3.15), cx = W / 2;
    const marge = { cadre: 0.1, holo: 0.08, plein: 0.02, secrete: -0.08 }[st];
    const menton = z.y1 - marge * u - 1.16 * u;
    const g = hasard(5);
    let s = DEFS + mur(W, H, u, '#F6D3AE', '#EFBE92', 'fleurs');
    s += `<defs><radialGradient id="jourDoux" cx="0.78" cy="0.25" r="0.7"><stop offset="0" stop-color="#FFF6E2" stop-opacity="0.9"/><stop offset="1" stop-color="#FFF6E2" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="tarte" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9A957"/><stop offset="1" stop-color="#B9702E"/></linearGradient></defs><rect width="${n(W)}" height="${n(H)}" fill="url(#jourDoux)"/>`;
    // la fenêtre aux rideaux rouges, à droite de la tête
    {
      const fw = (haute ? 1.0 : 0.86) * u, fx = Math.min(cx + 0.92 * u, W - fw - 0.3 * u);
      const fh = haute ? 1.5 * u : Math.min(1.2 * u, menton - 0.2 * u - (z.y0 + 0.25 * u));
      const fy = haute ? menton - 1.75 * u : menton - 0.2 * u - fh;
      if (fh > 0.5 * u) {
        s += fenetre(fx, fy, fw, fh, u, true, g);
        // rideaux et tringle
        s += `<rect x="${n(fx - 0.26 * u)}" y="${n(fy - 0.1 * u)}" width="${n(fw + 0.52 * u)}" height="${n(0.045 * u)}" rx="${n(0.02 * u)}" fill="#7A472B"/>`;
        s += `<path d="M${n(fx - 0.04 * u)} ${n(fy - 0.08 * u)} Q${n(fx + 0.16 * u)} ${n(fy + fh * 0.45)} ${n(fx + 0.02 * u)} ${n(fy + fh + 0.04 * u)} L${n(fx - 0.2 * u)} ${n(fy + fh + 0.04 * u)} Q${n(fx - 0.06 * u)} ${n(fy + fh * 0.45)} ${n(fx - 0.24 * u)} ${n(fy - 0.08 * u)}Z" fill="#B8505A"/>`;
        s += `<path d="M${n(fx + fw + 0.04 * u)} ${n(fy - 0.08 * u)} Q${n(fx + fw - 0.16 * u)} ${n(fy + fh * 0.45)} ${n(fx + fw - 0.02 * u)} ${n(fy + fh + 0.04 * u)} L${n(fx + fw + 0.2 * u)} ${n(fy + fh + 0.04 * u)} Q${n(fx + fw + 0.06 * u)} ${n(fy + fh * 0.45)} ${n(fx + fw + 0.24 * u)} ${n(fy - 0.08 * u)}Z" fill="#B8505A"/>`;
        // un géranium sur le rebord
        s += plante(fx + fw * 0.5, fy + fh + 0.02 * u, u, 0.55, '#C1683F') + [[-0.09, -0.36], [0.07, -0.4], [0, -0.3]].map(([a, b]) => `<circle cx="${n(fx + fw * 0.5 + a * u)}" cy="${n(fy + fh + b * u)}" r="${n(0.04 * u)}" fill="#E36E5B"/>`).join('');
      }
    }
    // à gauche : des cadres au mur ; sur les cartes hautes, une étagère de bocaux et une horloge
    {
      const gx = cx - 0.9 * u;   // bord droit de la zone de gauche
      if (haute) {
        const ey = menton + 0.05 * u;
        s += etagere(-0.2 * u, gx + 0.05 * u, ey, u);
        [['#E9A957', 0.36], ['#C9543A', 0.3], ['#8CC08F', 0.26]].forEach(([c, h], i) => {
          const bx = gx - 0.32 * u - i * 0.3 * u;
          if (bx < 0.12 * u) return;
          s += `<rect x="${n(bx - 0.11 * u)}" y="${n(ey - h * u)}" width="${n(0.22 * u)}" height="${n(h * u)}" rx="${n(0.04 * u)}" fill="#FFFFFF" fill-opacity="0.55"/><rect x="${n(bx - 0.09 * u)}" y="${n(ey - h * u * 0.7)}" width="${n(0.18 * u)}" height="${n(h * u * 0.66)}" rx="${n(0.03 * u)}" fill="${c}"/><rect x="${n(bx - 0.12 * u)}" y="${n(ey - h * u - 0.05 * u)}" width="${n(0.24 * u)}" height="${n(0.06 * u)}" rx="${n(0.015 * u)}" fill="#C98F58"/>`;
        });
        // l'horloge
        const hx = gx - 0.55 * u, hy = menton - 1.25 * u, hr = 0.3 * u;
        if (hx - hr > 0.1 * u) {
          s += `<circle cx="${n(hx + 0.02 * u)}" cy="${n(hy + 0.03 * u)}" r="${n(hr)}" fill="#6E3F22" fill-opacity="0.18"/><circle cx="${n(hx)}" cy="${n(hy)}" r="${n(hr)}" fill="#C98F58"/><circle cx="${n(hx)}" cy="${n(hy)}" r="${n(hr * 0.82)}" fill="#FFF8EC"/>`;
          for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; s += `<circle cx="${n(hx + Math.cos(a) * hr * 0.66)}" cy="${n(hy + Math.sin(a) * hr * 0.66)}" r="${n(i % 3 ? 0.012 * u : 0.022 * u)}" fill="#6E3F22"/>`; }
          s += `<path d="M${n(hx)} ${n(hy)} L${n(hx + hr * 0.38)} ${n(hy - hr * 0.22)} M${n(hx)} ${n(hy)} L${n(hx - hr * 0.08)} ${n(hy - hr * 0.55)}" stroke="#4A2E22" stroke-width="${n(0.03 * u)}" stroke-linecap="round"/><circle cx="${n(hx)}" cy="${n(hy)}" r="${n(0.025 * u)}" fill="#C9543A"/>`;
        }
        s += cadreMur(gx - 0.62 * u, menton - 0.75 * u, 0.42 * u, 0.5 * u, u, (x, y, w, h) => fondCreme(x, y, w, h) + coeur(x + w / 2, y + h / 2 + 0.02 * u, 0.2 * u, '#E98C86'), false, 3);
      } else {
        const fw = 0.46 * u, fh = 0.56 * u, fx = Math.max(0.16 * u, gx - 0.5 * u - fw), fy = menton - 0.95 * u;
        if (fy > z.y0 + 0.12 * u) s += cadreMur(fx, fy, fw, fh, u, (x, y, w, h) => fondCreme(x, y, w, h) + coeur(x + w / 2, y + h / 2 + 0.02 * u, 0.22 * u, '#E98C86'), false, -3);
        const rx = fx + fw * 0.5, ry = fy + fh + 0.38 * u;
        if (ry + 0.2 * u < z.y1 - 0.4 * u) s += `<circle cx="${n(rx + 0.02 * u)}" cy="${n(ry + 0.03 * u)}" r="${n(0.17 * u)}" fill="#6E3F22" fill-opacity="0.18"/><circle cx="${n(rx)}" cy="${n(ry)}" r="${n(0.17 * u)}" fill="#C98F58"/><circle cx="${n(rx)}" cy="${n(ry)}" r="${n(0.13 * u)}" fill="#FFF4DA"/><circle cx="${n(rx)}" cy="${n(ry)}" r="${n(0.07 * u)}" fill="#F2B53C"/>`;
      }
    }
    // le personnage
    const X = v => n(cx + v * u), Y = v => n(menton + v * u), L = v => n(v * u);
    s += `<ellipse cx="${n(cx)}" cy="${Y(-0.45)}" rx="${L(1.5)}" ry="${L(1.2)}" fill="url(#halo)"/>`;
    s += `<path d="M${X(-1.08)} ${n(H + 4)} V${Y(1.0)} Q${X(-1.02)} ${Y(0.3)} ${X(0)} ${Y(0.14)} Q${X(1.02)} ${Y(0.3)} ${X(1.08)} ${Y(1.0)} V${n(H + 4)}Z" fill="#3E7E7A"/>`;
    s += `<path d="M${X(-0.26)} ${Y(0.18)} L${X(0)} ${Y(0.74)} L${X(0.26)} ${Y(0.18)} Q${X(0)} ${Y(0.26)} ${X(-0.26)} ${Y(0.18)}Z" fill="#F6EAD6"/><path d="M${X(0)} ${Y(0.3)} V${n(H + 4)}" stroke="#2F625F" stroke-width="${L(0.025)}"/>`;
    s += [0.52, 0.8, 1.08, 1.36].map(v => `<circle cx="${X(0.07)}" cy="${Y(v)}" r="${L(0.028)}" fill="#E8C46A"/>`).join('');
    s += `<rect x="${X(-0.13)}" y="${Y(-0.12)}" width="${L(0.26)}" height="${L(0.36)}" rx="${L(0.11)}" fill="#E9B48F"/>`;
    s += `<ellipse cx="${X(-0.47)}" cy="${Y(-0.47)}" rx="${L(0.08)}" ry="${L(0.12)}" fill="#E9B48F"/><ellipse cx="${X(0.47)}" cy="${Y(-0.47)}" rx="${L(0.08)}" ry="${L(0.12)}" fill="#E9B48F"/>`;
    s += `<ellipse cx="${X(0)}" cy="${Y(-0.52)}" rx="${L(0.46)}" ry="${L(0.53)}" fill="#F1C3A0"/>`;
    s += `<path d="M${X(-0.47)} ${Y(-0.56)} Q${X(-0.5)} ${Y(-1.1)} ${X(0)} ${Y(-1.12)} Q${X(0.5)} ${Y(-1.1)} ${X(0.47)} ${Y(-0.56)} Q${X(0.43)} ${Y(-0.86)} ${X(0.22)} ${Y(-0.92)} Q${X(0)} ${Y(-0.8)} ${X(-0.3)} ${Y(-0.9)} Q${X(-0.43)} ${Y(-0.82)} ${X(-0.47)} ${Y(-0.56)}Z" fill="#C9C6CF"/>`;
    s += `<circle cx="${X(0)}" cy="${Y(-1.2)}" r="${L(0.22)}" fill="#BDB9C4"/><path d="M${X(-0.13)} ${Y(-1.24)} Q${X(0)} ${Y(-1.33)} ${X(0.13)} ${Y(-1.24)}" stroke="#A7A2B0" stroke-width="${L(0.028)}" fill="none" stroke-linecap="round"/>`;
    s += `<path d="M${X(-0.32)} ${Y(-0.72)} Q${X(-0.2)} ${Y(-0.77)} ${X(-0.08)} ${Y(-0.72)} M${X(0.08)} ${Y(-0.72)} Q${X(0.2)} ${Y(-0.77)} ${X(0.32)} ${Y(-0.72)}" stroke="#A7A2B0" stroke-width="${L(0.026)}" fill="none" stroke-linecap="round"/>`;
    s += `<g fill="none" stroke="#6A3E2A" stroke-width="${L(0.026)}"><circle cx="${X(-0.19)}" cy="${Y(-0.5)}" r="${L(0.145)}"/><circle cx="${X(0.19)}" cy="${Y(-0.5)}" r="${L(0.145)}"/><path d="M${X(-0.045)} ${Y(-0.52)} Q${X(0)} ${Y(-0.56)} ${X(0.045)} ${Y(-0.52)}"/></g>`;
    s += `<path d="M${X(-0.26)} ${Y(-0.49)} Q${X(-0.19)} ${Y(-0.55)} ${X(-0.12)} ${Y(-0.49)} M${X(0.12)} ${Y(-0.49)} Q${X(0.19)} ${Y(-0.55)} ${X(0.26)} ${Y(-0.49)}" stroke="#4A2E22" stroke-width="${L(0.024)}" fill="none" stroke-linecap="round"/>`;
    s += `<circle cx="${X(-0.3)}" cy="${Y(-0.3)}" r="${L(0.085)}" fill="#E98C86" fill-opacity="0.45"/><circle cx="${X(0.3)}" cy="${Y(-0.3)}" r="${L(0.085)}" fill="#E98C86" fill-opacity="0.45"/>`;
    s += `<path d="M${X(-0.16)} ${Y(-0.24)} Q${X(0)} ${Y(-0.1)} ${X(0.16)} ${Y(-0.24)}" stroke="#8A3B32" stroke-width="${L(0.03)}" fill="none" stroke-linecap="round"/>`;
    // les bras et la tarte, tenue à hauteur de poitrine
    s += `<path d="M${X(-0.86)} ${Y(0.42)} Q${X(-1.0)} ${Y(0.84)} ${X(-0.7)} ${Y(1.0)}" stroke="#3E7E7A" stroke-width="${L(0.24)}" fill="none" stroke-linecap="round"/><path d="M${X(0.86)} ${Y(0.42)} Q${X(1.0)} ${Y(0.84)} ${X(0.7)} ${Y(1.0)}" stroke="#3E7E7A" stroke-width="${L(0.24)}" fill="none" stroke-linecap="round"/>`;
    s += `<ellipse cx="${X(0)}" cy="${Y(1.03)}" rx="${L(0.8)}" ry="${L(0.17)}" fill="#D9D4CC"/><ellipse cx="${X(0)}" cy="${Y(0.98)}" rx="${L(0.69)}" ry="${L(0.135)}" fill="url(#tarte)"/>`;
    s += `<g stroke="#F7D49A" stroke-width="${L(0.036)}" stroke-linecap="round"><path d="M${X(-0.5)} ${Y(0.93)} L${X(0.52)} ${Y(1.03)}"/><path d="M${X(-0.42)} ${Y(1.05)} L${X(0.4)} ${Y(0.91)}"/><path d="M${X(0)} ${Y(0.86)} L${X(0)} ${Y(1.1)}"/></g>`;
    s += `<ellipse cx="${X(-0.74)}" cy="${Y(1.03)}" rx="${L(0.16)}" ry="${L(0.11)}" fill="#F1C3A0"/><ellipse cx="${X(0.74)}" cy="${Y(1.03)}" rx="${L(0.16)}" ry="${L(0.11)}" fill="#F1C3A0"/>`;
    [-1, 1].forEach(k => { s += `<path d="M${X(k * 0.3)} ${Y(0.84)} c${L(-0.07)} ${L(-0.12)} ${L(0.07)} ${L(-0.2)} 0 ${L(-0.34)}" stroke="#FFFFFF" stroke-width="${L(0.035)}" fill="none" stroke-linecap="round" stroke-opacity="0.75"/>`; });
    s += coeur(cx - 0.78 * u, menton - 0.86 * u, 0.2 * u, '#E36E5B') + coeur(cx + 0.74 * u, menton - 1.02 * u, 0.16 * u, '#F2B53C') + eclat(cx - 0.62 * u, menton - 1.3 * u, 0.06 * u) + eclat(cx + 0.66 * u, menton - 0.52 * u, 0.045 * u);
    return doc(W, H, s);
  }

  // ================================================================ Objet : l'appareil photo instantané
  function objet(f, z, st) {
    const W = f.w, H = f.h, haute = st === 'plein' || st === 'secrete';
    const u = Math.min(0.3 * W, (z.y1 - z.y0) / 3.2), cx = W / 2, pied = { cadre: 0.32, holo: 0.3, plein: 0.06, secrete: 0 }[st];
    const base = z.y1 - pied * u, dos = base - 0.22 * u, g = hasard(9);
    let s = DEFS + mur(W, H, u, '#D6ECE6', '#B5D9CF', 'pois');
    s += `<defs><linearGradient id="verre" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5D7FB0"/><stop offset="0.5" stop-color="#25335A"/><stop offset="1" stop-color="#0F1730"/></linearGradient></defs>`;
    s += `<ellipse cx="${n(cx)}" cy="${n(base - 0.75 * u)}" rx="${n(1.8 * u)}" ry="${n(1.3 * u)}" fill="url(#halo)"/>`;
    // des photos accrochées à un fil (pinces orange)
    const photo = (x, y, w, a, pince) => {
      const h = w * 1.18;
      let p = `<g transform="rotate(${a} ${n(x + w / 2)} ${n(y + h / 2)})"><rect x="${n(x + 0.02 * u)}" y="${n(y + 0.03 * u)}" width="${n(w)}" height="${n(h)}" rx="${n(0.02 * u)}" fill="#000000" fill-opacity="0.13"/><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(0.02 * u)}" fill="#FFFDF8"/>`;
      p += paysage(x + w * 0.08, y + w * 0.08, w * 0.84, w * 0.84, '#8CC3EA');
      if (pince) p += `<rect x="${n(x + w / 2 - 0.04 * u)}" y="${n(y - 0.07 * u)}" width="${n(0.08 * u)}" height="${n(0.13 * u)}" rx="${n(0.015 * u)}" fill="#E5873B"/>`;
      return p + '</g>';
    };
    const fil = (y, creux, nb, w) => {
      let t = `<path d="M${n(-0.1 * W)} ${n(y)} Q${n(W / 2)} ${n(y + creux * 2)} ${n(1.1 * W)} ${n(y)}" stroke="#5A4632" stroke-width="${n(0.016 * u)}" fill="none"/>`;
      for (let i = 0; i < nb; i++) {
        const tt = (i + 0.5) / nb, x = -0.1 * W + tt * 1.2 * W, yy = y + 4 * tt * (1 - tt) * creux;
        t += photo(x - w / 2, yy + 0.02 * u, w, [-7, 5, -3, 8, -6][i % 5], true);
      }
      return t;
    };
    if (st === 'cadre') s += fil(z.y0 + 0.12 * u, 0.12 * u, 5, 0.42 * u);
    if (st === 'holo') s += fil(z.y0 + 0.1 * u, 0.12 * u, 5, 0.42 * u);
    if (haute) {
      s += fil(z.y0 - (st === 'plein' ? 0.12 : 0.2) * u, 0.12 * u, 5, 0.42 * u);
      // un pêle-mêle en liège à droite, une lampe d'architecte à gauche
      const px = cx + 1.0 * u, py = Math.max(z.y0 + 0.72 * u, base - 2.5 * u), pw = Math.min(1.1 * u, W - px - 0.18 * u), ph = 0.95 * u;
      if (pw > 0.7 * u) {
        s += `<rect x="${n(px + 0.03 * u)}" y="${n(py + 0.04 * u)}" width="${n(pw)}" height="${n(ph)}" rx="${n(0.04 * u)}" fill="#6E3F22" fill-opacity="0.18"/><rect x="${n(px)}" y="${n(py)}" width="${n(pw)}" height="${n(ph)}" rx="${n(0.04 * u)}" fill="#A86B42"/><rect x="${n(px + 0.05 * u)}" y="${n(py + 0.05 * u)}" width="${n(pw - 0.1 * u)}" height="${n(ph - 0.1 * u)}" fill="#D9A877"/>`;
        s += photo(px + 0.12 * u, py + 0.14 * u, 0.32 * u, -6) + `<rect x="${n(px + pw - 0.48 * u)}" y="${n(py + 0.18 * u)}" width="${n(0.34 * u)}" height="${n(0.3 * u)}" fill="#FFF3A8" transform="rotate(5 ${n(px + pw - 0.31 * u)} ${n(py + 0.33 * u)})"/>` + coeur(px + pw - 0.31 * u, py + 0.34 * u, 0.14 * u, '#E36E5B');
        s += `<rect x="${n(px + 0.3 * u)}" y="${n(py + 0.58 * u)}" width="${n(0.42 * u)}" height="${n(0.24 * u)}" fill="#FFFFFF" transform="rotate(-3 ${n(px + 0.51 * u)} ${n(py + 0.7 * u)})"/><path d="M${n(px + 0.36 * u)} ${n(py + 0.66 * u)} h${n(0.3 * u)} M${n(px + 0.36 * u)} ${n(py + 0.72 * u)} h${n(0.24 * u)}" stroke="#9AA3AD" stroke-width="${n(0.015 * u)}"/>`;
        [[0.28, 0.16], [pw / u - 0.31, 0.2], [0.51, 0.6]].forEach(([a, b]) => { s += `<circle cx="${n(px + a * u)}" cy="${n(py + b * u)}" r="${n(0.025 * u)}" fill="#E36E5B"/>`; });
      }
      // lampe d'architecte posée sur la table, à gauche
      const lx = Math.max(cx - 1.95 * u, 0.4 * u);
      s += `<circle cx="${n(lx + 0.38 * u)}" cy="${n(dos - 1.05 * u)}" r="${n(0.5 * u)}" fill="url(#lueur)"/>`;
    }
    s += table(W, H, dos, u);
    // une plante sur la table, à gauche (cadre, holo) ; une lampe d'architecte (cartes hautes)
    if (haute) {
      const lx = Math.max(cx - 1.95 * u, 0.4 * u), by = dos + 0.08 * u;
      s += `<ellipse cx="${n(lx)}" cy="${n(by)}" rx="${n(0.22 * u)}" ry="${n(0.05 * u)}" fill="#3B3F4A"/><path d="M${n(lx)} ${n(by - 0.02 * u)} L${n(lx - 0.12 * u)} ${n(by - 0.72 * u)} L${n(lx + 0.24 * u)} ${n(by - 1.12 * u)}" stroke="#3B3F4A" stroke-width="${n(0.045 * u)}" fill="none" stroke-linejoin="round"/>`;
      s += `<circle cx="${n(lx - 0.12 * u)}" cy="${n(by - 0.72 * u)}" r="${n(0.035 * u)}" fill="#E5873B"/><path d="M${n(lx + 0.12 * u)} ${n(by - 1.24 * u)} L${n(lx + 0.4 * u)} ${n(by - 1.02 * u)} L${n(lx + 0.3 * u)} ${n(by - 0.88 * u)} L${n(lx + 0.04 * u)} ${n(by - 1.08 * u)}Z" fill="#E5873B"/><ellipse cx="${n(lx + 0.36 * u)}" cy="${n(by - 0.95 * u)}" rx="${n(0.07 * u)}" ry="${n(0.035 * u)}" fill="#FFF4C9" transform="rotate(38 ${n(lx + 0.36 * u)} ${n(by - 0.95 * u)})"/>`;
    } else {
      const px = Math.max(cx - 1.55 * u, 0.36 * u);
      s += plante(px, dos + 0.06 * u, u, 0.85);
    }
    // l'appareil (centré)
    const X = v => n(cx + v * u), Y = v => n(base + v * u), L = v => n(v * u);
    s += `<ellipse cx="${n(cx)}" cy="${Y(0.02)}" rx="${L(1.05)}" ry="${L(0.08)}" fill="#5A3018" fill-opacity="0.28"/>`;
    s += `<path d="M${X(-0.95)} ${Y(-1.1)} Q${X(-0.95)} ${Y(-1.25)} ${X(-0.8)} ${Y(-1.25)} H${X(0.8)} Q${X(0.95)} ${Y(-1.25)} ${X(0.95)} ${Y(-1.1)} V${Y(-0.1)} Q${X(0.95)} ${Y(0)} ${X(0.85)} ${Y(0)} H${X(-0.85)} Q${X(-0.95)} ${Y(0)} ${X(-0.95)} ${Y(-0.1)}Z" fill="#F4EEE2"/>`;
    s += `<path d="M${X(-0.95)} ${Y(-1.1)} Q${X(-0.95)} ${Y(-1.25)} ${X(-0.8)} ${Y(-1.25)} H${X(0.8)} Q${X(0.95)} ${Y(-1.25)} ${X(0.95)} ${Y(-1.1)} V${Y(-0.88)} H${X(-0.95)}Z" fill="#3B3F4A"/>`;
    s += `<rect x="${X(-0.95)}" y="${Y(-0.88)}" width="${L(1.9)}" height="${L(0.085)}" fill="#E36E5B"/><rect x="${X(-0.95)}" y="${Y(-0.795)}" width="${L(1.9)}" height="${L(0.06)}" fill="#F2B53C"/>`;
    s += `<path d="M${X(-0.95)} ${Y(-0.12)} H${X(0.95)} V${Y(-0.1)} Q${X(0.95)} ${Y(0)} ${X(0.85)} ${Y(0)} H${X(-0.85)} Q${X(-0.95)} ${Y(0)} ${X(-0.95)} ${Y(-0.1)}Z" fill="#E2D8C6"/>`;
    s += `<rect x="${X(-0.82)}" y="${Y(-1.17)}" width="${L(0.46)}" height="${L(0.24)}" rx="${L(0.035)}" fill="#E8EDF2"/>` + [0, 1, 2, 3, 4, 5].map(i => `<path d="M${X(-0.78 + i * 0.075)} ${Y(-1.13)} V${Y(-0.97)}" stroke="#C9D2DC" stroke-width="${L(0.014)}"/>`).join('');
    s += `<rect x="${X(0.5)}" y="${Y(-1.16)}" width="${L(0.32)}" height="${L(0.21)}" rx="${L(0.04)}" fill="#1C1F27"/><rect x="${X(0.54)}" y="${Y(-1.12)}" width="${L(0.24)}" height="${L(0.13)}" rx="${L(0.03)}" fill="#4C6A92"/><rect x="${X(0.57)}" y="${Y(-1.1)}" width="${L(0.07)}" height="${L(0.04)}" rx="${L(0.015)}" fill="#FFFFFF" fill-opacity="0.55"/>`;
    s += `<circle cx="${X(0.78)}" cy="${Y(-0.45)}" r="${L(0.09)}" fill="#C9543A"/><circle cx="${X(0.78)}" cy="${Y(-0.465)}" r="${L(0.09)}" fill="#F08A76"/>`;
    s += `<circle cx="${X(0)}" cy="${Y(-0.6)}" r="${L(0.56)}" fill="#2A2D35"/><circle cx="${X(0)}" cy="${Y(-0.6)}" r="${L(0.49)}" fill="#4A4F5C"/><circle cx="${X(0)}" cy="${Y(-0.6)}" r="${L(0.41)}" fill="#1B1E25"/><circle cx="${X(0)}" cy="${Y(-0.6)}" r="${L(0.33)}" fill="url(#verre)"/><circle cx="${X(0)}" cy="${Y(-0.6)}" r="${L(0.15)}" fill="#0B1022"/>`;
    s += `<ellipse cx="${X(-0.13)}" cy="${Y(-0.74)}" rx="${L(0.1)}" ry="${L(0.06)}" fill="#FFFFFF" fill-opacity="0.55" transform="rotate(-35 ${X(-0.13)} ${Y(-0.74)})"/><circle cx="${X(0.12)}" cy="${Y(-0.46)}" r="${L(0.03)}" fill="#FFFFFF" fill-opacity="0.35"/>`;
    s += [...Array(12)].map((_, i) => { const a = i * Math.PI / 6; return `<circle cx="${n(cx + Math.cos(a) * 0.45 * u)}" cy="${n(base - 0.6 * u + Math.sin(a) * 0.45 * u)}" r="${L(0.013)}" fill="#6A7080"/>`; }).join('');
    // l'éclair du flash
    for (let a = -165; a <= -95; a += 23) { const r = a * Math.PI / 180, fx0 = cx - 0.59 * u, fy0 = base - 1.2 * u; s += `<path d="M${n(fx0 + 0.3 * u * Math.cos(r))} ${n(fy0 + 0.3 * u * Math.sin(r))}L${n(fx0 + 0.48 * u * Math.cos(r))} ${n(fy0 + 0.48 * u * Math.sin(r))}" stroke="#F2B53C" stroke-width="${L(0.04)}" stroke-linecap="round"/>`; }
    // la photo qui vient de sortir, posée devant, et deux autres sur la table
    s += `<g transform="rotate(-4 ${X(0.05)} ${Y(0.18)})"><rect x="${X(-0.26)}" y="${Y(0.04)}" width="${L(0.56)}" height="${L(0.3)}" fill="#000000" fill-opacity="0.12"/><rect x="${X(-0.28)}" y="${Y(0.02)}" width="${L(0.56)}" height="${L(0.3)}" fill="#FFFDF8"/>${paysage(cx - 0.24 * u, base + 0.05 * u, 0.48 * u, 0.22 * u, '#8CC3EA')}</g>`;
    if (st !== 'secrete') s += `<g transform="rotate(12 ${X(1.35)} ${Y(0.12)})"><rect x="${X(1.18)}" y="${Y(-0.08)}" width="${L(0.36)}" height="${L(0.42)}" rx="${L(0.02)}" fill="#FFFDF8"/>${paysage(cx + 1.21 * u, base - 0.05 * u, 0.3 * u, 0.3 * u, '#F6C28B')}</g>`;
    s += coeur(cx - 1.12 * u, base - 1.55 * u, 0.2 * u, '#E36E5B') + coeur(cx + (haute ? 1.5 : 1.15) * u, base - (haute ? 1.2 : 1.42) * u, 0.24 * u, '#F2B53C') + eclat(cx + 0.95 * u, base - 1.85 * u, 0.07 * u) + eclat(cx - 0.7 * u, base - 1.75 * u, 0.05 * u);
    return doc(W, H, s);
  }

  // ================================================================ Lieu : le café du coin
  // Photo encadrée : la devanture de près ; Holo : toute la façade ; cartes hautes : la maison dans sa rue
  // (le ciel, un arbre, un réverbère), comme une vue d'ensemble.
  function lieu(f, z, st) {
    const W = f.w, H = f.h, haute = st === 'plein' || st === 'secrete';
    const u = { cadre: 0.28, holo: 0.235, plein: 0.2, secrete: 0.2 }[st] * W, cx = W / 2;
    const pied = { cadre: 0.42, holo: 0.4, plein: 0.2, secrete: 0.1 }[st];
    const base = z.y1 - pied * u;
    let s = DEFS + `<defs><linearGradient id="ciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7DB7E6"/><stop offset="1" stop-color="#D2EBF6"/></linearGradient>` +
      `<linearGradient id="vitrine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7A8"/><stop offset="1" stop-color="#F3B366"/></linearGradient>` +
      `<linearGradient id="sol" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CFC6BB"/><stop offset="1" stop-color="#A89E92"/></linearGradient>` +
      `<pattern id="brique" width="${n(0.5 * u)}" height="${n(0.28 * u)}" patternUnits="userSpaceOnUse"><rect width="${n(0.5 * u)}" height="${n(0.28 * u)}" fill="#E8CDA3"/><rect x="${n(0.02 * u)}" y="${n(0.03 * u)}" width="${n(0.22 * u)}" height="${n(0.085 * u)}" rx="${n(0.012 * u)}" fill="#DDB98A"/><rect x="${n(0.27 * u)}" y="${n(0.17 * u)}" width="${n(0.22 * u)}" height="${n(0.085 * u)}" rx="${n(0.012 * u)}" fill="#DDB98A"/></pattern></defs>`;
    s += `<rect width="${n(W)}" height="${n(H)}" fill="url(#ciel)"/>`;
    const toit = base - 3.55 * u;
    const nuage = (x, y, k) => `<g fill="#FFFFFF" fill-opacity="0.92"><ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(0.42 * u * k)}" ry="${n(0.15 * u * k)}"/><circle cx="${n(x - 0.14 * u * k)}" cy="${n(y - 0.1 * u * k)}" r="${n(0.16 * u * k)}"/><circle cx="${n(x + 0.13 * u * k)}" cy="${n(y - 0.13 * u * k)}" r="${n(0.2 * u * k)}"/></g>`;
    if (haute) s += nuage(W * 0.2, Math.max(z.y0 + 0.35 * u, toit - 0.55 * u), 1.1) + nuage(W * 0.82, Math.max(z.y0 + 0.2 * u, toit - 0.95 * u), 0.85);
    else if (toit - 0.3 * u > z.y0) s += nuage(W * 0.2, (z.y0 + toit) / 2, 0.8) + nuage(W * 0.8, (z.y0 + toit) / 2 - 0.1 * u, 0.65);
    // la façade : pleine largeur de près, avec du ciel autour quand on la voit de loin
    const fx0 = st === 'cadre' ? -0.1 * u : haute ? 0.09 * W : Math.min(0.06 * W, 0.2 * u), fx1 = W - fx0;
    // cartes hautes : une maison voisine, plus basse, de chaque côté
    if (haute) {
      [[-0.2 * u, fx0 + 0.02 * u, '#C9D6C2'], [fx1 - 0.02 * u, W + 0.2 * u, '#E9C3B0']].forEach(([a, b, c]) => {
        const hy = base - 2.4 * u;
        s += `<rect x="${n(a)}" y="${n(hy)}" width="${n(b - a)}" height="${n(base - hy)}" fill="${c}"/><rect x="${n(a)}" y="${n(hy - 0.12 * u)}" width="${n(b - a)}" height="${n(0.12 * u)}" fill="#9A4C3A"/>`;
        for (let y = hy + 0.35 * u; y < base - 0.8 * u; y += 0.9 * u) s += `<rect x="${n((a + b) / 2 - 0.15 * u)}" y="${n(y)}" width="${n(0.3 * u)}" height="${n(0.45 * u)}" fill="#5F7FA8" stroke="#FFF4DA" stroke-width="${n(0.04 * u)}"/>`;
      });
    }
    s += `<path d="M${n(fx0 - 0.15 * u)} ${n(toit + 0.32 * u)} L${n(cx)} ${n(toit)} L${n(fx1 + 0.15 * u)} ${n(toit + 0.32 * u)}Z" fill="#B8604A"/><path d="M${n(fx0 - 0.15 * u)} ${n(toit + 0.32 * u)} L${n(cx)} ${n(toit)} L${n(fx1 + 0.15 * u)} ${n(toit + 0.32 * u)}" stroke="#9A4C3A" stroke-width="${n(0.04 * u)}" fill="none"/>`;
    if (haute) s += `<rect x="${n(cx + 0.9 * u)}" y="${n(toit - 0.1 * u)}" width="${n(0.24 * u)}" height="${n(0.42 * u)}" fill="#9A4C3A"/><rect x="${n(cx + 0.86 * u)}" y="${n(toit - 0.14 * u)}" width="${n(0.32 * u)}" height="${n(0.07 * u)}" fill="#7E3C2E"/>`;
    s += `<rect x="${n(fx0)}" y="${n(toit + 0.3 * u)}" width="${n(fx1 - fx0)}" height="${n(base - toit - 0.3 * u)}" fill="url(#brique)"/><rect x="${n(fx0)}" y="${n(toit + 0.3 * u)}" width="${n(fx1 - fx0)}" height="${n(0.12 * u)}" fill="#C98F58"/>`;
    // l'étage : des fenêtres à volets et jardinières
    const ey = base - 2.95 * u, ew = 0.62 * u, eh = 0.66 * u;
    [-1.25, 0, 1.25].forEach(k => {
      const x = cx + k * u - ew / 2;
      if (x - 0.2 * u < fx0 + 0.05 * u || x + ew + 0.2 * u > fx1 - 0.05 * u) return;
      s += `<rect x="${n(x - 0.2 * u)}" y="${n(ey)}" width="${n(0.17 * u)}" height="${n(eh)}" fill="#4FA3A0"/><rect x="${n(x + ew + 0.03 * u)}" y="${n(ey)}" width="${n(0.17 * u)}" height="${n(eh)}" fill="#4FA3A0"/>`;
      s += `<rect x="${n(x)}" y="${n(ey)}" width="${n(ew)}" height="${n(eh)}" fill="#FFF4DA"/><rect x="${n(x + 0.04 * u)}" y="${n(ey + 0.04 * u)}" width="${n(ew - 0.08 * u)}" height="${n(eh - 0.08 * u)}" fill="#5F7FA8"/><path d="M${n(x + ew / 2)} ${n(ey + 0.04 * u)}V${n(ey + eh - 0.04 * u)}M${n(x + 0.04 * u)} ${n(ey + eh * 0.48)}H${n(x + ew - 0.04 * u)}" stroke="#FFF4DA" stroke-width="${n(0.035 * u)}"/><rect x="${n(x + 0.07 * u)}" y="${n(ey + 0.08 * u)}" width="${n(0.16 * u)}" height="${n(0.06 * u)}" rx="${n(0.02 * u)}" fill="#FFFFFF" fill-opacity="0.45"/>`;
      s += `<rect x="${n(x - 0.06 * u)}" y="${n(ey + eh)}" width="${n(ew + 0.12 * u)}" height="${n(0.1 * u)}" rx="${n(0.02 * u)}" fill="#8E5634"/>` + [0, 1, 2, 3, 4].map(i => `<circle cx="${n(x + 0.02 * u + i * (ew - 0.04 * u) / 4)}" cy="${n(ey + eh - 0.01 * u)}" r="${n(0.06 * u)}" fill="${['#E36E5B', '#F2B53C', '#F29A88', '#E36E5B', '#F2B53C'][i]}"/>`).join('');
    });
    // le store rayé et ses festons, avec une guirlande
    const sy = base - 1.95 * u, sh = 0.42 * u, a0 = Math.max(fx0, -0.3 * u), a1 = Math.min(fx1, W + 0.3 * u);
    const nb = Math.max(7, Math.round((a1 - a0) / (0.4 * u)) | 1), pw = (a1 - a0 + 0.3 * u) / nb, sx0 = a0 - 0.15 * u;
    s += `<path d="M${n(a0 + 0.1 * u)} ${n(sy)} H${n(a1 - 0.1 * u)} L${n(a1 + 0.15 * u)} ${n(sy + sh)} H${n(a0 - 0.15 * u)}Z" fill="#E36E5B"/>`;
    for (let i = 0; i < nb; i += 2) {
      const a = a0 + 0.1 * u + i * (a1 - a0 - 0.2 * u) / nb, b = a0 + 0.1 * u + (i + 1) * (a1 - a0 - 0.2 * u) / nb;
      s += `<path d="M${n(a)} ${n(sy)} H${n(b)} L${n(sx0 + (i + 1) * pw)} ${n(sy + sh)} H${n(sx0 + i * pw)}Z" fill="#FFF4DA"/>`;
    }
    for (let i = 0; i < nb; i++) s += `<path d="M${n(sx0 + i * pw)} ${n(sy + sh)} a${n(pw / 2)} ${n(0.13 * u)} 0 0 0 ${n(pw)} 0Z" fill="${i % 2 ? '#E36E5B' : '#FFF4DA'}"/>`;
    s += `<rect x="${n(a0)}" y="${n(sy + sh)}" width="${n(a1 - a0)}" height="${n(0.05 * u)}" fill="#000000" fill-opacity="0.08"/>`;
    s += guirlande(a0, sy + sh + 0.18 * u, a1, sy + sh + 0.18 * u, 0.05 * u, u * 0.8, false, 1);
    // la vitrine (comptoir, tasses, cloche à gâteau, plante) et la porte, centrées sous le store
    const vw = 2.15 * u, dw = 0.95 * u, gap = 0.22 * u, vx = cx - (vw + gap + dw) / 2, vy = sy + sh + 0.34 * u, vh = base - 0.12 * u - vy;
    s += `<rect x="${n(vx)}" y="${n(vy)}" width="${n(vw)}" height="${n(vh)}" rx="${n(0.03 * u)}" fill="#6E3F22"/><rect x="${n(vx + 0.06 * u)}" y="${n(vy + 0.06 * u)}" width="${n(vw - 0.12 * u)}" height="${n(vh - 0.12 * u)}" rx="${n(0.02 * u)}" fill="url(#vitrine)"/>`;
    const cy0 = vy + vh - 0.3 * u;
    s += `<rect x="${n(vx + 0.1 * u)}" y="${n(cy0)}" width="${n(vw - 0.2 * u)}" height="${n(0.24 * u)}" fill="#B9784A"/><rect x="${n(vx + 0.1 * u)}" y="${n(cy0)}" width="${n(vw - 0.2 * u)}" height="${n(0.035 * u)}" fill="#D9A06E"/>`;
    [0.28, 0.52, 0.76].forEach(a => { const x = vx + a * u; s += `<path d="M${n(x - 0.09 * u)} ${n(cy0 - 0.12 * u)} H${n(x + 0.09 * u)} V${n(cy0 - 0.04 * u)} Q${n(x + 0.09 * u)} ${n(cy0)} ${n(x + 0.05 * u)} ${n(cy0)} H${n(x - 0.05 * u)} Q${n(x - 0.09 * u)} ${n(cy0)} ${n(x - 0.09 * u)} ${n(cy0 - 0.04 * u)}Z" fill="#FFFFFF"/><path d="M${n(x + 0.09 * u)} ${n(cy0 - 0.1 * u)} a${n(0.035 * u)} ${n(0.035 * u)} 0 0 1 0 ${n(0.07 * u)}" stroke="#FFFFFF" stroke-width="${n(0.02 * u)}" fill="none"/>`; });
    { const x = vx + 1.3 * u; s += `<path d="M${n(x - 0.2 * u)} ${n(cy0)} V${n(cy0 - 0.18 * u)} a${n(0.2 * u)} ${n(0.2 * u)} 0 0 1 ${n(0.4 * u)} 0 V${n(cy0)}Z" fill="#FFFFFF" fill-opacity="0.5"/><path d="M${n(x - 0.14 * u)} ${n(cy0)} V${n(cy0 - 0.09 * u)} H${n(x + 0.14 * u)} V${n(cy0)}Z" fill="#E7A2B4"/><circle cx="${n(x)}" cy="${n(cy0 - 0.4 * u)}" r="${n(0.03 * u)}" fill="#FFFFFF" fill-opacity="0.8"/>`; }
    s += plante(vx + vw - 0.32 * u, cy0, u, 0.5);
    s += `<path d="M${n(vx + 0.2 * u)} ${n(vy + 0.3 * u)} l${n(0.09 * u)} ${n(-0.09 * u)} M${n(vx + 0.34 * u)} ${n(vy + 0.31 * u)} l${n(0.15 * u)} ${n(-0.15 * u)}" stroke="#FFFFFF" stroke-width="${n(0.035 * u)}" stroke-linecap="round" stroke-opacity="0.6"/>`;
    const px = vx + vw + gap, py = sy + sh + 0.2 * u, r0 = 0.24 * u;
    s += `<rect x="${n(px)}" y="${n(py)}" width="${n(dw)}" height="${n(base - py)}" rx="${n(0.03 * u)}" fill="#6E3F22"/><rect x="${n(px + 0.07 * u)}" y="${n(py + 0.07 * u)}" width="${n(dw - 0.14 * u)}" height="${n(base - py - 0.07 * u)}" rx="${n(0.02 * u)}" fill="#3F8F8A"/>`;
    s += `<circle cx="${n(px + dw / 2)}" cy="${n(py + 0.42 * u)}" r="${n(r0)}" fill="url(#vitrine)"/><path d="M${n(px + dw / 2)} ${n(py + 0.42 * u - r0)}v${n(2 * r0)}M${n(px + dw / 2 - r0)} ${n(py + 0.42 * u)}h${n(2 * r0)}" stroke="#3F8F8A" stroke-width="${n(0.03 * u)}"/><circle cx="${n(px + dw - 0.17 * u)}" cy="${n(py + 0.95 * u)}" r="${n(0.04 * u)}" fill="#F2B53C"/>`;
    // le trottoir, la terrasse, les pots de fleurs
    s += `<rect x="0" y="${n(base)}" width="${n(W)}" height="${n(H - base)}" fill="url(#sol)"/>` + [...Array(9)].map((_, i) => `<path d="M${n(i * 0.17 * W)} ${n(base)} L${n(i * 0.17 * W - 0.5 * u)} ${n(H)}" stroke="#9E9488" stroke-width="${n(0.012 * u)}"/>`).join('') + [0.45, 1.1, 1.9, 2.9].map(k => `<path d="M0 ${n(base + k * u)} H${n(W)}" stroke="#9E9488" stroke-width="${n(0.012 * u)}"/>`).join('');
    const tx = vx + vw * 0.55, ty = base + 0.34 * u;
    s += `<ellipse cx="${n(tx)}" cy="${n(ty + 0.02 * u)}" rx="${n(0.42 * u)}" ry="${n(0.06 * u)}" fill="#5A4632" fill-opacity="0.22"/><path d="M${n(tx)} ${n(ty - 0.28 * u)} V${n(ty)} M${n(tx - 0.14 * u)} ${n(ty)} H${n(tx + 0.14 * u)}" stroke="#3B3F4A" stroke-width="${n(0.035 * u)}"/><ellipse cx="${n(tx)}" cy="${n(ty - 0.3 * u)}" rx="${n(0.36 * u)}" ry="${n(0.065 * u)}" fill="#F4EEE2"/>`;
    s += `<path d="M${n(tx - 0.08 * u)} ${n(ty - 0.42 * u)} H${n(tx + 0.08 * u)} V${n(ty - 0.36 * u)} Q${n(tx + 0.08 * u)} ${n(ty - 0.32 * u)} ${n(tx + 0.04 * u)} ${n(ty - 0.32 * u)} H${n(tx - 0.04 * u)} Q${n(tx - 0.08 * u)} ${n(ty - 0.32 * u)} ${n(tx - 0.08 * u)} ${n(ty - 0.36 * u)}Z" fill="#E36E5B"/><path d="M${n(tx - 0.02 * u)} ${n(ty - 0.48 * u)} c${n(-0.03 * u)} ${n(-0.05 * u)} ${n(0.03 * u)} ${n(-0.07 * u)} 0 ${n(-0.12 * u)}" stroke="#FFFFFF" stroke-width="${n(0.018 * u)}" fill="none" stroke-linecap="round"/>`;
    [-1, 1].forEach(k => { const x = tx + k * 0.62 * u; s += `<path d="M${n(x)} ${n(ty)} V${n(ty - 0.36 * u)} M${n(x)} ${n(ty - 0.2 * u)} H${n(x - k * 0.2 * u)} V${n(ty)}" stroke="#3B3F4A" stroke-width="${n(0.03 * u)}" fill="none"/><path d="M${n(x + k * 0.02 * u)} ${n(ty - 0.62 * u)} V${n(ty - 0.2 * u)}" stroke="#3B3F4A" stroke-width="${n(0.03 * u)}"/>`; });
    const pot = x => `<path d="M${n(x - 0.16 * u)} ${n(base + 0.04 * u)} H${n(x + 0.16 * u)} L${n(x + 0.12 * u)} ${n(base + 0.34 * u)} H${n(x - 0.12 * u)}Z" fill="#C1683F"/><circle cx="${n(x)}" cy="${n(base - 0.12 * u)}" r="${n(0.2 * u)}" fill="#4F8A5B"/><circle cx="${n(x - 0.12 * u)}" cy="${n(base - 0.02 * u)}" r="${n(0.13 * u)}" fill="#5F9C69"/><circle cx="${n(x + 0.11 * u)}" cy="${n(base - 0.03 * u)}" r="${n(0.14 * u)}" fill="#5F9C69"/>` +
      [[-0.08, -0.2], [0.07, -0.24], [0.12, -0.06], [-0.04, -0.04]].map(([a, b]) => `<circle cx="${n(x + a * u)}" cy="${n(base + b * u)}" r="${n(0.035 * u)}" fill="#F29A88"/>`).join('');
    [vx - 0.3 * u, px + dw + 0.3 * u].forEach(x => { if (x > 0.2 * u && x < W - 0.2 * u) s += pot(x); });
    if (haute) {
      // un arbre à droite, devant la maison voisine ; un réverbère à gauche, déjà allumé
      const ax = W - 0.08 * u, ay = base + 0.3 * u;
      s += `<rect x="${n(ax - 0.07 * u)}" y="${n(ay - 1.6 * u)}" width="${n(0.14 * u)}" height="${n(1.6 * u)}" fill="#7A4A2E"/>`;
      [[0, -2.1, 0.55, '#4F8A5B'], [-0.38, -1.78, 0.4, '#5F9C69'], [0.36, -1.82, 0.42, '#5F9C69'], [0.04, -2.42, 0.38, '#6FAE75']].forEach(([dx, dy, r, c]) => { s += `<circle cx="${n(ax + dx * u)}" cy="${n(ay + dy * u)}" r="${n(r * u)}" fill="${c}"/>`; });
      s += `<ellipse cx="${n(ax)}" cy="${n(ay)}" rx="${n(0.4 * u)}" ry="${n(0.06 * u)}" fill="#5A4632" fill-opacity="0.2"/>`;
      const rx = Math.max(0.26 * u, fx0 - 0.14 * u), ry = base + 0.55 * u;
      s += `<circle cx="${n(rx)}" cy="${n(ry - 2.25 * u)}" r="${n(0.4 * u)}" fill="url(#lueur)"/><rect x="${n(rx - 0.035 * u)}" y="${n(ry - 2.15 * u)}" width="${n(0.07 * u)}" height="${n(2.15 * u)}" fill="#2F3A45"/><rect x="${n(rx - 0.09 * u)}" y="${n(ry - 0.12 * u)}" width="${n(0.18 * u)}" height="${n(0.12 * u)}" rx="${n(0.02 * u)}" fill="#2F3A45"/>`;
      s += `<path d="M${n(rx - 0.13 * u)} ${n(ry - 2.15 * u)} H${n(rx + 0.13 * u)} L${n(rx + 0.09 * u)} ${n(ry - 2.47 * u)} H${n(rx - 0.09 * u)}Z" fill="#FFE7A8" stroke="#2F3A45" stroke-width="${n(0.03 * u)}"/><path d="M${n(rx - 0.14 * u)} ${n(ry - 2.47 * u)} H${n(rx + 0.14 * u)} L${n(rx)} ${n(ry - 2.6 * u)}Z" fill="#2F3A45"/>`;
      // deux oiseaux dans le ciel
      [[W * 0.62, toit - 0.35 * u], [W * 0.68, toit - 0.5 * u]].forEach(([x, y]) => { if (y > z.y0) s += `<path d="M${n(x)} ${n(y)} q${n(0.06 * u)} ${n(-0.06 * u)} ${n(0.12 * u)} 0 q${n(0.06 * u)} ${n(-0.06 * u)} ${n(0.12 * u)} 0" stroke="#4A5A70" stroke-width="${n(0.025 * u)}" fill="none" stroke-linecap="round"/>`; });
    }
    return doc(W, H, s);
  }

  // ================================================================ Panorama : le lac au coucher du soleil
  // n cartes côte à côte (2 ou 3), séparées de ecart unités ; z = la partie visible d'une carte (en unités de carte)
  function panorama(nb, ecart, z) {
    const W = nb * 504 + (nb - 1) * ecart, H = 704, u = 120;
    const pas = 504 + ecart, centre = i => i * pas + 252;
    const horizon = z.y0 + (z.y1 - z.y0) * 0.72;
    // trois cartes : le couple au milieu ; deux cartes : le couple sur la première, le soleil sur la seconde
    const xCouple = nb === 3 ? centre(1) - 0.35 * u : centre(0) + 0.55 * u;
    const xSoleil = nb === 3 ? centre(1) + 1.0 * u : centre(1) - 0.2 * u;
    const g = hasard(17);
    let s = `<defs><linearGradient id="ciel" x1="0" y1="0" x2="0" y2="${n(horizon)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#25285E"/><stop offset="0.5" stop-color="#6B4A86"/><stop offset="0.82" stop-color="#E07C6A"/><stop offset="1" stop-color="#F8C77E"/></linearGradient>` +
      `<linearGradient id="lac" x1="0" y1="${n(horizon)}" x2="0" y2="${H}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#F0B27A"/><stop offset="0.3" stop-color="#B9708A"/><stop offset="1" stop-color="#3A3566"/></linearGradient>` +
      `<radialGradient id="soleil" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#FFE3A3" stop-opacity="0.95"/><stop offset="1" stop-color="#FFE3A3" stop-opacity="0"/></radialGradient></defs>`;
    s += `<rect width="${W}" height="${H}" fill="url(#ciel)"/>`;
    for (let i = 0; i < Math.round(W / 14); i++) s += `<circle cx="${n(g() * W)}" cy="${n(g() * (horizon - 1.4 * u))}" r="${n(1 + g() * 1.8)}" fill="#FFF6E0" fill-opacity="${n(0.35 + g() * 0.55)}"/>`;
    s += `<circle cx="${n(xSoleil)}" cy="${n(horizon - 0.2 * u)}" r="${n(2.6 * u)}" fill="url(#soleil)"/><circle cx="${n(xSoleil)}" cy="${n(horizon - 0.12 * u)}" r="${n(0.52 * u)}" fill="#FFE7A8"/>`;
    // oiseaux, au-dessus de la première carte
    [[centre(0) - 0.6 * u, horizon - 2.0 * u], [centre(0) - 0.15 * u, horizon - 2.25 * u], [centre(0) + 0.15 * u, horizon - 1.85 * u]].forEach(([x, y]) => { s += `<path d="M${n(x)} ${n(y)} q${n(0.1 * u)} ${n(-0.09 * u)} ${n(0.2 * u)} 0 q${n(0.1 * u)} ${n(-0.09 * u)} ${n(0.2 * u)} 0" stroke="#3A2E5C" stroke-width="${n(0.035 * u)}" fill="none" stroke-linecap="round"/>`; });
    // montagnes, en trois plans (une ligne de crête irrégulière)
    const crete = (hMax, hMin, pasX, seed, col) => {
      const r = hasard(seed); let d = `M0 ${n(horizon + 2)}`;
      for (let x = 0; x <= W + pasX; x += pasX) d += ` L${n(x)} ${n(horizon - hMin - r() * (hMax - hMin))}`;
      return `<path d="${d} L${n(W + pasX)} ${n(horizon + 2)}Z" fill="${col}"/>`;
    };
    s += crete(1.55 * u, 0.7 * u, 1.45 * u, 3, '#8B5C8F') + crete(1.0 * u, 0.4 * u, 1.1 * u, 5, '#6B4A82') + crete(0.45 * u, 0.15 * u, 1.35 * u, 9, '#4F3B70');
    // le lac et le reflet du soleil
    s += `<rect x="0" y="${n(horizon)}" width="${W}" height="${n(H - horizon)}" fill="url(#lac)"/>`;
    for (let i = 0; i < 80; i++) {
      const y = horizon + 0.08 * u + g() * (H - horizon - 0.1 * u), lg = (0.25 + g() * 0.9) * u, x = xSoleil + (g() - 0.5) * (0.8 * u + (y - horizon) * 1.3);
      s += `<rect x="${n(x - lg / 2)}" y="${n(y)}" width="${n(lg)}" height="${n(0.03 * u)}" rx="${n(0.015 * u)}" fill="#FFE3A3" fill-opacity="${n(0.2 + g() * 0.45)}"/>`;
    }
    // rives boisées aux deux bouts
    const sapin = (x, y, h) => { const w = h * 0.42; return `<path d="M${n(x)} ${n(y - h)} L${n(x + w * 0.55)} ${n(y - h * 0.55)} H${n(x + w * 0.35)} L${n(x + w)} ${n(y - h * 0.1)} H${n(x - w)} L${n(x - w * 0.35)} ${n(y - h * 0.55)} H${n(x - w * 0.55)}Z" fill="#1E1A3A"/><rect x="${n(x - 0.06 * u)}" y="${n(y - h * 0.12)}" width="${n(0.12 * u)}" height="${n(h * 0.14)}" fill="#1E1A3A"/>`; };
    const rive = (x0, x1, sens) => {
      let r = `<path d="M${n(x0)} ${n(horizon - 0.05 * u)} H${n(x1)} Q${n(x1 + sens * 0.5 * u)} ${n(horizon + 0.25 * u)} ${n(x1 + sens * 0.2 * u)} ${n(horizon + 0.55 * u)} Q${n(x1 - sens * 0.3 * u)} ${n(horizon + 1.0 * u)} ${n(x1 - sens * 0.1 * u)} ${H} H${n(x0)}Z" fill="#2A2347"/>`;
      const nbS = Math.max(3, Math.round(Math.abs(x1 - x0) / (0.42 * u)));
      for (let i = 0; i < nbS; i++) { const t = (i + 0.5) / nbS; r += sapin(x0 + (x1 - x0) * t, horizon + 0.15 * u, (1.05 + 0.35 * Math.sin(i * 2.3 + 1) + (1 - t) * 0.45) * u); }
      return r;
    };
    s += rive(-24, centre(0) - 1.25 * u, 1) + rive(W + 24, centre(nb - 1) + 1.1 * u, -1);
    // le ponton, le couple assis, une lanterne
    const py = horizon + 0.42 * u, x0 = xCouple - 1.6 * u, x1 = xCouple + 0.85 * u;
    s += `<rect x="${n(x0)}" y="${n(py)}" width="${n(x1 - x0)}" height="${n(0.1 * u)}" fill="#2A2347"/>` + [0.1, 0.42, 0.74, 0.97].map(t => `<rect x="${n(x0 + t * (x1 - x0) - 0.05 * u)}" y="${n(py + 0.08 * u)}" width="${n(0.1 * u)}" height="${n(0.55 * u)}" fill="#2A2347"/>`).join('');
    s += `<path d="M${n(x0)} ${n(py + 0.1 * u)} H${n(x1)}" stroke="#FFE3A3" stroke-width="${n(0.02 * u)}" stroke-opacity="0.35"/>`;
    [[-0.2, 1], [0.2, 0.94]].forEach(([dx, k]) => {
      const x = xCouple + dx * u;
      s += `<circle cx="${n(x)}" cy="${n(py - 0.62 * u * k)}" r="${n(0.15 * u * k)}" fill="#2A2347"/><path d="M${n(x - 0.18 * u * k)} ${n(py)} Q${n(x - 0.2 * u * k)} ${n(py - 0.45 * u * k)} ${n(x)} ${n(py - 0.47 * u * k)} Q${n(x + 0.2 * u * k)} ${n(py - 0.45 * u * k)} ${n(x + 0.18 * u * k)} ${n(py)}Z" fill="#2A2347"/><path d="M${n(x - 0.05 * u)} ${n(py + 0.05 * u)} l${n(-0.03 * u)} ${n(0.26 * u)} M${n(x + 0.06 * u)} ${n(py + 0.05 * u)} l${n(0.03 * u)} ${n(0.25 * u)}" stroke="#2A2347" stroke-width="${n(0.07 * u)}" stroke-linecap="round"/>`;
    });
    s += `<path d="M${n(xCouple - 0.08 * u)} ${n(py - 0.3 * u)} Q${n(xCouple)} ${n(py - 0.36 * u)} ${n(xCouple + 0.08 * u)} ${n(py - 0.3 * u)}" stroke="#2A2347" stroke-width="${n(0.06 * u)}" fill="none" stroke-linecap="round"/>`;
    s += coeur(xCouple, py - 1.05 * u, 0.16 * u, '#FF9AB0', 0.9);
    const lx = xCouple + 0.62 * u;
    s += `<circle cx="${n(lx)}" cy="${n(py - 0.16 * u)}" r="${n(0.3 * u)}" fill="#FFD98A" fill-opacity="0.22"/><rect x="${n(lx - 0.09 * u)}" y="${n(py - 0.3 * u)}" width="${n(0.18 * u)}" height="${n(0.28 * u)}" rx="${n(0.03 * u)}" fill="#2A2347"/><rect x="${n(lx - 0.055 * u)}" y="${n(py - 0.25 * u)}" width="${n(0.11 * u)}" height="${n(0.18 * u)}" rx="${n(0.02 * u)}" fill="#FFD98A"/>`;
    // des lucioles au-dessus de l'eau
    for (let i = 0; i < nb * 6; i++) s += `<circle cx="${n(g() * W)}" cy="${n(horizon - 0.2 * u - g() * 1.0 * u)}" r="${n(0.025 * u)}" fill="#FFE9A8" fill-opacity="0.9"/>`;
    return { svg: doc(W, H, s), w: W, h: H };
  }

  return { moment, personnage, objet, lieu, panorama };
})();
// ================= Panoramas =================
// Les cartes d'un panorama (2 ou 3) partagent une photo en largeur. Elles se suivent, dans l'ordre,
// sur une seule ligne du classeur et de la feuille imprimée : 3 cartes = une ligne entière (poches
// 1-2-3, 4-5-6 ou 7-8-9) ; 2 cartes = jamais à cheval sur deux lignes.
const panoDe = c => (c && c.panorama && c.panorama.groupe && c.panorama.total > 1 ? c.panorama : null);
function ordrePanoramas(ids) {
  const pano = id => panoDe(S.cartes[id]);
  const groupes = {};
  ids.forEach(id => { const p = pano(id); if (p) (groupes[p.groupe] = groupes[p.groupe] || []).push(id); });
  for (const g in groupes) groupes[g].sort((a, b) => pano(a).part - pano(b).part);
  const reste = ids.slice(), out = []; let ok = true;
  while (reste.length) {
    const id = reste[0], p = pano(id);
    if (!p) { out.push(reste.shift()); continue; }
    const bloc = groupes[p.groupe];
    bloc.forEach(x => reste.splice(reste.indexOf(x), 1));
    const n = bloc.length, bon = c => (n >= 3 ? c === 0 : c !== 2);
    // d'abord, on complète la ligne avec les cartes simples qui suivent
    while (!bon(out.length % 3)) { const s = reste.findIndex(x => !pano(x)); if (s < 0) break; out.push(reste.splice(s, 1)[0]); }
    if (!bon(out.length % 3)) {
      // sinon, le panorama recule au début de la ligne, devant les cartes simples
      const recul = n >= 3 ? out.length % 3 : 1, avant = out.slice(out.length - recul);
      if (avant.every(x => !pano(x))) { out.splice(out.length - recul, recul); out.push(...bloc, ...avant); continue; }
      ok = false;
    }
    out.push(...bloc);
  }
  return { ids: out, ok };
}
// Remet chaque panorama en ordre (numéros de morceau, nombre de cartes) puis replace les cartes.
function placerPanoramas(serie) {
  if (!serie) return true;
  const groupes = {};
  serie.cartes.forEach(id => { const c = S.cartes[id], p = c && c.panorama; if (p && c.categorie === 'citation') { c.panorama = null; return; } if (p && p.groupe) (groupes[p.groupe] = groupes[p.groupe] || []).push(c); });
  for (const g in groupes) {
    const l = groupes[g].sort((a, b) => (a.panorama.part || 0) - (b.panorama.part || 0));
    if (l.length < 2) { l.forEach(c => { c.panorama = null; }); continue; }
    l.forEach((c, i) => { c.panorama = { groupe: g, part: i, total: l.length }; });
  }
  const r = ordrePanoramas(serie.cartes.filter(id => S.cartes[id]));
  serie.cartes = r.ids;
  return r.ok;
}
const membresPano = c => { const p = panoDe(c); if (!p) return []; const s = serieDe(c.id); return s ? cartesDe(s).filter(x => x.panorama && x.panorama.groupe === p.groupe) : []; };
// La photo (et son cadrage) est la même pour toutes les cartes du panorama.
function propagerImage(c) { membresPano(c).forEach(m => { if (m !== c) m.image = c.image; }); }
function creerPanorama(c, n) {
  const serie = serieCourante(); if (!serie || !c || c.categorie === 'theme' || c.categorie === 'citation') return;
  const g = 'pa' + uid();
  const rar = c.rarete;
  c.panorama = { groupe: g, part: 0, total: n };
  let apres = c.id;
  for (let i = 1; i < n; i++) {
    const m = nouvelleCarte(c.categorie);
    Object.assign(m, { theme: c.theme, rarete: rar, image: c.image, nom: (c.nom || 'Panorama') + ' ' + (i + 1), panorama: { groupe: g, part: i, total: n } });
    if (m.categorie === 'moment') m.capacites = [{ cout: [c.theme || 'quotidien'], nom: 'Nouvelle capacité', valeur: '', texte: '' }, { cout: [], nom: '', valeur: '', texte: '' }];
    S.cartes[m.id] = m; serie.cartes.splice(serie.cartes.indexOf(apres) + 1, 0, m.id); apres = m.id;
  }
  if (!placerPanoramas(serie)) toast('Pas assez de cartes pour aligner ce panorama sur une ligne : ajoute une carte ou déplace-le.');
  else toast(`Panorama créé : ${n} cartes côte à côte, sur une ligne du classeur.`);
}
function defairePanorama(c) {
  const p = panoDe(c); if (!p) return;
  membresPano(c).forEach(m => { m.panorama = null; });
  placerPanoramas(serieCourante());
}
// Déplacer une carte de panorama : tout le panorama bouge d'une ligne.
function deplacerPanorama(c, sens) {
  const serie = serieCourante(), membres = membresPano(c).map(m => m.id); if (!serie || !membres.length) return false;
  const l = serie.cartes.filter(id => !membres.includes(id));
  const debut = serie.cartes.indexOf(membres[0]);
  const cible = Math.max(0, Math.min(l.length, debut + sens * 3));
  l.splice(cible, 0, ...membres);
  serie.cartes = l; placerPanoramas(serie);
  return true;
}

// ================= Cartes d'exemple (aperçus des modèles) =================
// Les dessins sont dans 24-exemples.js : un par type de carte, et un paysage en largeur pour le panorama.
const EXEMPLES = {
  moment: { nom: 'Un beau moment', ps: '90', theme: 'grand-moment', infos: 'Le jour J · chez nous', petitePhrase: 'Celui-là, on le garde.',
    capacites: [{ cout: ['grand-moment'], nom: 'Fou rire', valeur: '30', texte: 'Tout le monde rit, même le chat.' }, { cout: [], nom: '', valeur: '', texte: '' }] },
  personnage: { nom: 'Quelqu’un de cher', effet1: 'Arrive toujours avec un gâteau.', effet2: '' },
  objet: { nom: 'Un objet culte', effet1: 'Ne se prête jamais vraiment.', effet2: '' },
  lieu: { nom: 'Un lieu à nous', effet1: 'Tant que ce lieu est en jeu, le temps s’arrête.', effet2: '' },
  citation: { nom: 'La phrase du mois', citation: { phrase: 'On reste encore cinq minutes ?', auteur: 'Toi', contexte: '' } },
  theme: {}
};
// Le panorama d'exemple : 3 cartes (ou 2) qui partagent le même paysage, dessiné pour leur format.
const PANO_EXEMPLE = [{ nom: 'Le lac', infos: 'Un soir d’été' }, { nom: 'Nous deux', infos: 'Le ponton' }, { nom: 'Le coucher', infos: 'Jusqu’à la nuit' }];
// Le style de mise en page de chaque rareté, pour les dessins d'exemple (24-exemples.js).
const STYLE_EXEMPLE = { commune: 'cadre', 'peu-commune': 'cadre', rare: 'cadre', holo: 'holo', 'full-art': 'plein', secrete: 'secrete' };
const cacheExemples = new Map();
const imageExemple = (svg, w, h) => ({ id: 'exemple', data: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), w, h, zoom: 1, ox: 0, oy: 0, filtre: '' });
// Le dessin d'exemple d'une carte : on mesure sa mise en page (la fenêtre de la photo et sa partie
// visible), puis on dessine la scène pour cette place-là. Un panorama partage un seul paysage.
function dessinExemple(c) {
  const r = M.renderCard(Object.assign({}, c, { image: null, tampon: null, promo: false }), { p: 'mx_' }), f = r.fen, l = r.libre;
  if (!f || !l) return null;
  if (c.panorama) {
    const nb = c.panorama.total, cle = ['pano', nb, Math.round(l.y), Math.round(l.h)].join('|');
    if (!cacheExemples.has(cle)) { const p = SCENES_EXEMPLE.panorama(nb, M.PANO_ECART, { y0: l.y, y1: l.y + l.h }); cacheExemples.set(cle, imageExemple(p.svg, p.w, p.h)); }
    return cacheExemples.get(cle);
  }
  const st = STYLE_EXEMPLE[c.rarete] || 'cadre', faire = SCENES_EXEMPLE[c.categorie];
  if (!faire) return null;
  const z = { x0: l.x - f.x, y0: l.y - f.y, x1: l.x + l.w - f.x, y1: l.y + l.h - f.y };
  const cle = [c.categorie, st, f.w, f.h, z.y0, z.y1].map(v => typeof v === 'number' ? Math.round(v) : v).join('|');
  if (!cacheExemples.has(cle)) cacheExemples.set(cle, imageExemple(faire(f, z, st), f.w, f.h));
  return cacheExemples.get(cle);
}
function carteExempleDe(cat, rarete, extra) {
  const c = nouvelleCarte(cat);
  const pano = extra && extra.panorama;
  Object.assign(c, EXEMPLES[cat] || {}, { id: 'ex-' + cat }, cat === 'theme' ? { theme: 'grand-moment' } : { rarete: rarete || 'commune' }, pano ? PANO_EXEMPLE[pano.part] || {} : {}, extra || {});
  if (cat !== 'theme' && cat !== 'citation') c.image = dessinExemple(c);
  return c;
}
const svgExemple = (c, p, numero) => { const r = M.renderCard(c, { p, numero: numero || 'EXEMPLE · 001/009', mois: new Date().getMonth() + 1 }); return arrondir(p, r.svg, r.fen); };

// ================= Atelier : la rareté choisie en voyant la carte =================
const RAR_COURTS = { commune: 'Commune', 'peu-commune': 'Peu commune', rare: 'Rare', holo: 'Holo', 'full-art': 'Full art', secrete: 'Secrète' };
function blocRaretes(card) {
  return `<div class="champ"><span>Rareté — touche une carte pour l’essayer</span><div class="galerie-rar" id="galRar">${M.RARETES.map(r => `<button type="button" data-rar="${r.id}" class="${card.rarete === r.id ? 'on' : ''}"><span class="vig"></span><span class="nom">${RAR_COURTS[r.id] || r.nom}</span></button>`).join('')}</div></div>`;
}
let galJeton = 0;
async function remplirGalerie(card) {
  const el = $('#galRar'); if (!el) return;
  const j = ++galJeton;
  for (const b of el.querySelectorAll('button[data-rar]')) {
    const c = Object.assign({}, card, { rarete: b.dataset.rar });
    const svg = await svgVignette(c);
    if (j !== galJeton) return;
    b.querySelector('.vig').innerHTML = svg;
  }
  const on = el.querySelector('button.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
}
// Finitions : tampon et panorama (l'effet, lui, dépend seulement de la rareté).
function blocFinitions(card) {
  const cat = card.categorie, pl = pleine(card), pano = panoDe(card);
  let h = '<fieldset><legend>Finitions</legend>';
  const t = card.tampon || {};
  h += `<div class="ligne">${champ('Tampon', 'tampon.modele', { type: 'select', options: [['', 'Aucun']].concat(M.TAMPONS.map(m => [m.id, m.nom]), [['perso', 'Le mien…']]) })}${t.modele ? champ('Encre', 'tampon.encre', { type: 'select', options: [['', 'Celle du modèle']].concat(Object.keys(M.ENCRES).map(k => [k, k[0].toUpperCase() + k.slice(1)])) }) : ''}</div>`;
  if (t.modele === 'perso') {
    h += `<div class="ligne">${champ('Forme', 'tampon.forme', { type: 'select', options: [['rond', 'Rond (cachet de la poste)'], ['coeur', 'Cœur'], ['rect', 'Rectangle']] })}</div>`;
    h += `<div class="ligne">${champ('Texte principal', 'tampon.centre', { ph: 'Ex. 1 AN' })}${champ('Petite ligne', 'tampon.sous', { ph: 'Ex. ENSEMBLE' })}</div>`;
    if ((t.forme || 'rond') === 'rond') h += `<div class="ligne">${champ('Texte du haut', 'tampon.haut', { ph: 'Ex. MÉMODEX · NOËL' })}${champ('Texte du bas', 'tampon.bas', { ph: 'Ex. ★ 2026 ★' })}</div>`;
    h += '<div class="petit">{annee}, {mois} et {jour} se remplacent tout seuls.</div>';
  }
  if (t.modele) {
    // place, taille et angle : on le glisse sur l'aperçu ; les curseurs règlent taille et angle
    h += `<div class="ligne reglages-tampon"><label class="champ"><span>Taille du tampon</span><input type="range" id="tamponTaille" min="${TAMPON_ECHELLE[0]}" max="${TAMPON_ECHELLE[1]}" step="0.01" value="${t.echelle != null ? t.echelle : 1.12}"></label><label class="champ"><span>Angle</span><input type="range" id="tamponAngle" min="${TAMPON_ANGLE[0]}" max="${TAMPON_ANGLE[1]}" step="1" value="${t.angle != null ? t.angle : -14}"></label></div>`;
    h += `<div class="ligne"><button type="button" class="btn" id="tamponAuto"${tamponModifie(t) ? '' : ' disabled'}>Placement auto</button><span class="petit" style="align-self:center">Glisse le tampon sur l’aperçu pour le placer où tu veux.</span></div>`;
  }
  if (cat !== 'theme' && cat !== 'citation') {
    if (pano) h += `<div class="pano-etat"><b>Panorama · carte ${pano.part + 1} sur ${pano.total}</b><span class="petit">La photo et son cadrage sont partagés par les ${pano.total} cartes, rangées côte à côte sur une ligne du classeur.</span><button type="button" class="btn" data-pano="0">Défaire le panorama</button></div>`;
  }
  return h + '</fieldset>';
}
$('#form').addEventListener('input', e => {
  const id = e.target.id; if (id !== 'tamponTaille' && id !== 'tamponAngle') return;
  const card = carteCourante(); if (!card || !card.tampon) return;
  if (id === 'tamponTaille') card.tampon.echelle = +e.target.value; else card.tampon.angle = +e.target.value;
  const au = $('#tamponAuto'); if (au) au.disabled = false;
  majApercu(); sauver();
});
$('#form').addEventListener('click', e => {
  const card = carteCourante(); if (!card) return;
  if (e.target.closest('#tamponAuto') && card.tampon) { delete card.tampon.pos; delete card.tampon.echelle; delete card.tampon.angle; rendreForm(); majApercu(); sauver(); return; }
  const r = e.target.closest('[data-rar]');
  if (r) { card.rarete = r.dataset.rar; rendreForm(); majApercu(); sauver(); return; }
  const pa = e.target.closest('[data-pano]');
  if (pa) {
    const n = +pa.dataset.pano;
    if (n) creerPanorama(card, n); else defairePanorama(card);
    majSousBarre(); rendreForm(); majApercu(); sauver();
  }
});

// ================= Nouvelle carte : choisir en voyant =================
// 1. le type ; 2. la rareté (ou, pour une carte thème, le thème) ; 3. pour un panorama, 2 ou 3
// cartes, en voyant les cartes côte à côte dans la rareté choisie.
const NV = { cat: 'moment', rar: 'commune', pano: 3, theme: '' };
const NV_TYPES = [['moment', 'Moment'], ['personnage', 'Personnage'], ['objet', 'Objet'], ['lieu', 'Lieu'], ['citation', 'Citation'], ['panorama', 'Panorama'], ['theme', 'Carte thème']];
const cartePanoExemple = (rar, part, total) => carteExempleDe('moment', rar, { panorama: { groupe: 'ex' + total, part, total } });
function rendreNouvelle() {
  const pano = NV.cat === 'panorama', theme = NV.cat === 'theme', cat = pano ? 'moment' : NV.cat;
  $('#nvTypes').innerHTML = NV_TYPES.map(([k, l]) => {
    const c = k === 'panorama' ? cartePanoExemple('full-art', 1, 3) : carteExempleDe(k, k === 'theme' ? null : 'commune');
    return `<button type="button" class="nv-tuile${NV.cat === k ? ' on' : ''}" data-nvcat="${k}">${svgExemple(c, 'nvt' + k + '_')}<span>${l}</span></button>`;
  }).join('');
  $('#nvRarBloc').hidden = theme;
  $('#nvThemeBloc').hidden = !theme;
  $('#nvPanoBloc').hidden = !pano;
  if (theme) {
    if (!M.TH[NV.theme]) NV.theme = M.THEMES[0].id;
    $('#nvThemes').innerHTML = M.THEMES.map(t => `<button type="button" class="nv-tuile${NV.theme === t.id ? ' on' : ''}" data-nvtheme="${t.id}">${svgExemple(carteExempleDe('theme', null, { theme: t.id }), 'nvth' + t.id + '_')}<span>${esc(t.nom)}</span></button>`).join('');
  } else {
    $('#nvRaretes').innerHTML = M.RARETES.map(r => {
      const c = pano ? cartePanoExemple(r.id, 1, 3) : carteExempleDe(cat, r.id);
      return `<button type="button" class="nv-tuile${NV.rar === r.id ? ' on' : ''}" data-nvrar="${r.id}">${svgExemple(c, 'nvr' + r.id + '_')}<span>${RAR_COURTS[r.id] || r.nom}</span></button>`;
    }).join('');
    if (pano) rendrePanosNv();
  }
  majBoutonNv();
}
// Les deux panoramas possibles, cartes côte à côte, dans la rareté choisie.
function rendrePanosNv() {
  $('#nvPanos').innerHTML = [2, 3].map(n => {
    const cartes = Array.from({ length: n }, (_, i) => svgExemple(cartePanoExemple(NV.rar, i, n), `nvp${n}${i}_`)).join('');
    return `<button type="button" class="nv-tuile nv-pano${NV.pano === n ? ' on' : ''}" data-nvn="${n}"><span class="nv-rangee">${cartes}</span><span>${n} cartes côte à côte</span></button>`;
  }).join('');
}
function majBoutonNv() {
  $('#nvAjouter').textContent = NV.cat === 'theme' ? `Ajouter la carte thème ${(M.TH[NV.theme] || M.THEMES[0]).nom}` : NV.cat === 'panorama' ? `Ajouter les ${NV.pano} cartes` : 'Ajouter cette carte';
}
function ouvrirNouvelle() {
  if (!serieCourante()) return;
  rendreNouvelle();
  $('#dlgNouvelle').showModal();
  const on = $('#nvTypes .on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
}
$('#dlgNouvelle').addEventListener('click', e => {
  const t = e.target.closest('[data-nvcat]'); if (t) { NV.cat = t.dataset.nvcat; if (NV.cat === 'panorama' && ['commune', 'peu-commune'].includes(NV.rar)) NV.rar = 'full-art'; rendreNouvelle(); return; }
  const r = e.target.closest('[data-nvrar]');
  if (r) { NV.rar = r.dataset.nvrar; $$('#nvRaretes .nv-tuile').forEach(b => b.classList.toggle('on', b === r)); if (NV.cat === 'panorama') rendrePanosNv(); return; }
  const th = e.target.closest('[data-nvtheme]');
  if (th) { NV.theme = th.dataset.nvtheme; $$('#nvThemes .nv-tuile').forEach(b => b.classList.toggle('on', b === th)); majBoutonNv(); return; }
  const n = e.target.closest('[data-nvn]'); if (n) { NV.pano = +n.dataset.nvn; $$('#nvPanos .nv-tuile').forEach(b => b.classList.toggle('on', b === n)); majBoutonNv(); return; }
  if (e.target === $('#dlgNouvelle')) $('#dlgNouvelle').close();
});
$('#nvAnnuler').addEventListener('click', () => $('#dlgNouvelle').close());
$('#nvAjouter').addEventListener('click', () => {
  const serie = serieCourante(); if (!serie) return;
  const pano = NV.cat === 'panorama', cat = pano ? 'moment' : NV.cat;
  const c = nouvelleCarte(cat);
  if (cat !== 'theme') c.rarete = NV.rar; else c.theme = M.TH[NV.theme] ? NV.theme : M.THEMES[0].id;
  S.cartes[c.id] = c; serie.cartes.push(c.id); S.courant.carte = c.id;
  if (pano) creerPanorama(c, NV.pano || 3); else placerPanoramas(serie);
  $('#dlgNouvelle').close();
  vue = 'recto'; majVue(); majSousBarre(); rendreForm(); majApercu(); sauver();
  if (estMobile()) ongletAtelier('carte');
});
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
// Sur téléphone et tablette, l'impression du navigateur ajoute ses marges et ses en-têtes : les pages A4
// bord à bord débordent et se coupent. On y fabrique donc un vrai PDF A4 (300 dpi), à imprimer ou à envoyer.
const ECRAN_TACTILE = matchMedia('(hover: none) and (pointer: coarse)').matches;
const PDF_L = 2480, PDF_H = 3508; // A4 à 300 dpi
function dessinerSvg(svg, cv, parUrl) {
  const doc = svg.replace(/^<svg([^>]*)>/, (m, a) => `<svg${a.replace(/ (width|height)="[^"]*"/g, '')} width="${cv.width}" height="${cv.height}"><style>${FONT_CSS}</style>`);
  const blob = new Blob([doc], { type: 'image/svg+xml' });
  const url = parUrl ? URL.createObjectURL(blob) : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(doc);
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = async () => {
      try {
        if (img.decode) await img.decode().catch(() => {});
        const g = cv.getContext('2d');
        // Deux passes : Safari charge parfois les polices de l'image juste après le premier dessin.
        for (const ms of [0, 250]) { await attendre(ms); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height); }
        res();
      } catch (e) { rej(e); } finally { if (parUrl) URL.revokeObjectURL(url); }
    };
    img.onerror = () => { if (parUrl) URL.revokeObjectURL(url); rej(new Error('page illisible')); };
    img.src = url;
  });
}
const enJpeg = cv => new Promise((res, rej) => { try { cv.toBlob(b => (b ? res(b) : rej(new Error('jpeg'))), 'image/jpeg', 0.92); } catch (e) { rej(e); } });
async function pageJpeg(svg, cv) {
  try { await dessinerSvg(svg, cv, true); return await enJpeg(cv); }
  catch (e) { await dessinerSvg(svg, cv, false); return enJpeg(cv); } // si Safari refuse l'image en blob
}
// Un PDF minimal : une image JPEG pleine page par feuille A4.
async function fairePdf(jpegs) {
  const enc = new TextEncoder(), parts = [], offs = [];
  let pos = 0;
  const ecrire = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); pos += b.byteLength; };
  const objet = (n, corps) => { offs[n] = pos; ecrire(`${n} 0 obj\n`); corps(); ecrire('\nendobj\n'); };
  const W = 595.28, H = 841.89, n = jpegs.length, total = 3 + n * 3;
  ecrire('%PDF-1.4\n%\u00e2\u00e3\n');
  objet(1, () => ecrire('<< /Type /Catalog /Pages 2 0 R >>'));
  objet(2, () => ecrire(`<< /Type /Pages /Count ${n} /Kids [${jpegs.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`));
  for (let i = 0; i < n; i++) {
    const k = 3 + i * 3, data = new Uint8Array(await jpegs[i].arrayBuffer()), dessin = `q ${W} 0 0 ${H} 0 0 cm /I Do Q`;
    objet(k, () => ecrire(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /I ${k + 1} 0 R >> >> /Contents ${k + 2} 0 R >>`));
    objet(k + 1, () => { ecrire(`<< /Type /XObject /Subtype /Image /Width ${PDF_L} /Height ${PDF_H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.byteLength} >>\nstream\n`); ecrire(data); ecrire('\nendstream'); });
    objet(k + 2, () => ecrire(`<< /Length ${dessin.length} >>\nstream\n${dessin}\nendstream`));
  }
  const xref = pos;
  let t = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let k = 1; k < total; k++) t += String(offs[k]).padStart(10, '0') + ' 00000 n \n';
  ecrire(`${t}trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
async function creerPdf(pages, nom) {
  const cv = document.createElement('canvas'); cv.width = PDF_L; cv.height = PDF_H;
  const jpegs = [];
  try {
    for (let i = 0; i < pages.length; i++) {
      toast(`Préparation du PDF… page ${i + 1} sur ${pages.length}`, null, null, 60000);
      jpegs.push(await pageJpeg(pages[i], cv));
    }
  } finally { cv.width = cv.height = 0; }
  const fichier = new File([await fairePdf(jpegs)], nom.replace(/[\\/:*?"<>|]/g, '-') + '.pdf', { type: 'application/pdf' });
  const ouvrir = async () => {
    if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
      try { await navigator.share({ files: [fichier], title: nom }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    telecharger(fichier, fichier.name);
  };
  toast('PDF prêt. Imprime-le à 100 %, recto verso sur le bord long.', 'Ouvrir', ouvrir, 120000);
}
// Envoie des pages à l'imprimante (ou en PDF sur téléphone), une fois toutes les images prêtes.
async function lancerImpression(pages, nom) {
  if (ECRAN_TACTILE) {
    try { await creerPdf(pages, nom || 'Mémodex'); return; }
    catch (e) { console.warn('PDF', e); }
  }
  toast(CONSEIL_IMPRESSION, null, null, 15000);
  $('#print-root').innerHTML = pages.map(p => `<div class="page">${p}</div>`).join('');
  const imgs = [...$('#print-root').querySelectorAll('image')];
  await Promise.all(imgs.map(im => new Promise(res => { const i = new Image(); i.onload = i.onerror = res; i.src = im.getAttribute('href'); })))
    .then(() => attendre(250)).then(() => window.print());
}
window.addEventListener('afterprint', () => { $('#print-root').innerHTML = ''; });
const CONSEIL_IMPRESSION = 'Impression : échelle 100 %, marges « Aucune », recto verso sur le bord long.';
// Un seul bouton : toute la collection, rectos puis versos (9 cartes par page), puis son booster.
async function imprimer() {
  const serie = serieCourante(); if (!serie) return;
  const cards = cartesDe(serie);
  if (!cards.length) { toast('Ajoute des cartes à la collection avant de l’imprimer.'); return; }
  const btn = $('#btnImprimer'); btn.disabled = true;
  try {
    await chargerImages(cartesUtiles(serie));
    const dec = { x: +S.reglages.decX || 0, y: +S.reglages.decY || 0 };
    const pages = [];
    for (let i = 0; i < cards.length; i += 9) {
      const lot = cards.slice(i, i + 9);
      pages.push(pageCartes(lot, false, dec, 'r' + i + '_'));
      pages.push(pageCartes(lot, true, dec, 'v' + i + '_'));
    }
    pages.push(M.boosterPage([boosterCfg(serie), null], 'pb'));
    await lancerImpression(pages, 'Mémodex – ' + nomDe(serie));
  } finally { btn.disabled = false; }
}
$('#btnImprimer').addEventListener('click', imprimer);
// La page de test d'alignement (dans les réglages).
function imprimerTest() {
  const dec = { x: +S.reglages.decX || 0, y: +S.reglages.decY || 0 };
  lancerImpression(pagesTest(dec), 'Mémodex – test d’alignement');
}

// ================= Fichiers =================
function telecharger(blob, nom) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
// ================= Nouvelle collection / réglages de la collection =================
// Mensuelle : le mois, l'année et la date de création ; tout le reste se fait seul.
// Personnalisée, et rien de plus : le nom du booster (c'est aussi le nom de la collection), son
// sous-titre, la date de création (pour ranger les collections), le logo (un dessin ou une
// image ; le même au centre du booster et en bas des cartes) et le nom sur les cartes, devant
// les numéros (obligatoire).
// Un brouillon est modifié pendant qu'on remplit le formulaire ; l'aperçu (le booster et une
// vraie carte, avec une loupe sur son pied) suit en direct. Rien n'est enregistré avant
// « Créer » ou « Enregistrer ».
const DC = { k: null, b: null, dateAuto: false, imgEx: null };
const prefixeAuto = nom => String(nom || '').toUpperCase().slice(0, 16);
function remplirSymboles() {
  const y = DC.b.symbole || {};
  const groupes = [['dessins', 'Dessins'], ['mois', 'Mois'], ['themes', 'Thèmes']];
  $('#dcSymboles').innerHTML = groupes.map(([g, nom]) => `<div class="groupe">${nom}</div>` + M.SYMBOLES.filter(s => s.groupe === g).map(s => `<button type="button" data-sym="${s.id}" class="${!y.image && y.id === s.id ? 'on' : ''}" title="${esc(s.nom)}" aria-label="${esc(s.nom)}">${svgSymbole(s, 28)}</button>`).join('')).join('') +
    `<div class="groupe">Ton image (dans un cercle)</div><button type="button" data-sym="__image" class="importer${y.image ? ' on' : ''}" title="Importer ta propre image" aria-label="Importer ta propre image">${y.image ? svgSymbole({ image: y.image }, 30) : '+'}</button>`;
}
// La carte montrée dans l'aperçu : une vraie carte de la collection, sinon un exemple.
function carteExemple(s) {
  const toutes = cartesDe(s);
  const c = toutes.find(x => x.categorie !== 'theme' && !x.promo && !['full-art'].concat(M.RARETES_PLEINES).includes(x.rarete) && !x.panorama && (x.categorie !== 'moment' || x.stade === 'base'));
  const pref = prefixeDe(s);
  if (c) {
    const carte = Object.assign({}, c, { image: c.image ? Object.assign({}, c.image, { data: DC.imgEx }) : null });
    return { carte, num: M.numeros(toutes, pref, promos())[c.id] || `${pref} · 001/001` };
  }
  const carte = nouvelleCarte('moment');
  Object.assign(carte, { nom: 'Un beau moment', theme: 'grand-moment', petitePhrase: '', infos: '' });
  return { carte, num: `${pref} · 001/001` };
}
function ouvrirCollection(k) {
  DC.k = k && S.series[k] ? k : null; DC.imgEx = null;
  if (DC.k) {
    DC.b = clone(S.series[DC.k]); normaliserCollection(DC.b);
    DC.dateAuto = DC.b.type === 'mensuelle' && DC.b.date === `${DC.b.annee}-${pad2(DC.b.mois)}-01`;
    if (DC.b.type === 'perso' && !(DC.b.prefixe || '').trim()) DC.b.prefixe = prefixeAuto(DC.b.nom);
  } else {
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
  const secret = !DC.k && Partage.possible();
  $('#dcSecret').hidden = !secret;
  if (secret) $('#dcSecret').textContent = `🔒 Elle restera secrète : ${Partage.autre() || 'ton ou ta partenaire'} ne verra qu’un booster gris, sans rien dessus, jusqu’à ce que tu indiques sur l’étagère que tu l’as offerte.`;
  $('#dcMois').innerHTML = NOMS_MOIS.map((n, i) => `<option value="${i + 1}">${n}</option>`).join('');
  // L'image de la carte d'exemple, en petit.
  const ex = DC.k && carteExemple(S.series[DC.k]).carte;
  if (ex && ex.image && ex.image.id) mini(ex.image.id).then(u => { DC.imgEx = u; majApercuCollection(); });
  remplirFormCollection();
  $('#dlgCollection').showModal();
  $('.dc-form').scrollTop = 0;
  $('#dcErreur').textContent = '';
}
function remplirFormCollection() {
  const b = DC.b;
  $$('#dcType button').forEach(x => x.classList.toggle('on', x.dataset.type === b.type));
  $('#dcMensuelle').hidden = b.type !== 'mensuelle'; $('#dcPerso').hidden = b.type === 'mensuelle';
  $('#dcMois').value = b.mois || 1; $('#dcAnnee').value = b.annee || new Date().getFullYear();
  $('#dcNom').value = b.nom || '';
  $('#dcSous').value = (b.booster && b.booster.sousTitre) || '';
  $('#dcPrefixe').value = b.prefixe || '';
  $('#dcDate').value = $('#dcDateM').value = b.date || aujourdhui();
  $('#dcDateMAuto').checked = DC.dateAuto; $('#dcDateM').disabled = DC.dateAuto;
  remplirSymboles(); majApercuCollection();
}
let rafDC = false;
function majApercuCollection() {
  if (rafDC) return; rafDC = true;
  requestAnimationFrame(() => {
    rafDC = false;
    const s = Object.assign({}, DC.b, { cartes: DC.k && S.series[DC.k] ? S.series[DC.k].cartes : [] });
    $('#dcBooster').innerHTML = M.boosterFace(boosterCfg(s), 'dcb');
    const { carte, num } = carteExemple(s), sym = symboleDe(s);
    const ctx = p => ({ p, numero: num, symbole: sym, mois: s.mois, vignette: carte.categorie === 'moment' && carte.stade !== 'base' ? { image: null, nom: '' } : undefined });
    $('#dcCarte').innerHTML = arrondir('dcc', M.renderCard(carte, ctx('dcc')).svg);
    // La loupe, posée sur le pied de la carte : le logo et le nom devant les numéros.
    const tw = M.width(num, M.fnt('N', 800, 12)), droite = 449;
    const x0 = droite - tw - 24, x1 = droite + 4, cx = (x0 + x1) / 2, cy = 666, R = Math.max(44, (x1 - x0) / 2 + 9);
    $('#dcVerre').innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(cx - R).toFixed(1)} ${(cy - R).toFixed(1)} ${(2 * R).toFixed(1)} ${(2 * R).toFixed(1)}"><rect x="-100" y="-100" width="704" height="904" fill="#24315C"/><defs><clipPath id="dcvcoin"><rect width="504" height="704" rx="32"/></clipPath></defs><g clip-path="url(#dcvcoin)">${M.renderCard(carte, ctx('dcv')).svg}</g></svg>`;
    const zone = $('.dc-carte-zone'), sc = (zone.clientWidth || 160) / 504, lo = $('.dc-loupe'), d = lo.offsetWidth || 132;
    lo.style.left = (cx * sc - d / 2).toFixed(1) + 'px'; lo.style.top = (cy * sc - d / 2).toFixed(1) + 'px';
    lo.style.right = lo.style.bottom = 'auto';
  });
}
// La partie de l'aperçu qui correspond au champ survolé ou en cours de saisie est mise en avant.
let zoneSurvol = null, zoneFocus = null;
function majCible() {
  const z = zoneSurvol || zoneFocus, ap = $('#dcApercu');
  ap.classList.toggle('cible-cartes', z === 'cartes'); ap.classList.toggle('cible-booster', z === 'booster'); ap.classList.toggle('cible-tout', z === 'tout');
  $('#dcLegende').textContent = z === 'cartes' ? 'En bas de chaque carte (à la loupe)' : z === 'booster' ? 'L’avant du booster' : z === 'tout' ? 'Au centre du booster et en bas des cartes' : 'Aperçu en direct';
}
$$('#dlgCollection [data-zone]').forEach(el => {
  el.addEventListener('pointerenter', () => { zoneSurvol = el.dataset.zone; majCible(); });
  el.addEventListener('pointerleave', () => { zoneSurvol = null; majCible(); });
  el.addEventListener('focusin', () => { zoneFocus = el.dataset.zone; majCible(); });
  el.addEventListener('focusout', () => { zoneFocus = null; majCible(); });
});
function majDateAuto() {
  if (!DC.dateAuto) return;
  DC.b.date = DC.b.type === 'mensuelle' ? `${DC.b.annee}-${pad2(DC.b.mois)}-01` : aujourdhui();
  $('#dcDate').value = $('#dcDateM').value = DC.b.date;
}
$('#dcType').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || DC.k) return;
  DC.b.type = b.dataset.type; DC.dateAuto = true; majDateAuto(); remplirFormCollection();
  if (DC.b.type === 'perso') $('#dcNom').focus();
});
$('#dcMois').addEventListener('change', e => { DC.b.mois = +e.target.value; majDateAuto(); majApercuCollection(); });
$('#dcAnnee').addEventListener('input', e => { if (+e.target.value > 1999) { DC.b.annee = +e.target.value; majDateAuto(); majApercuCollection(); } });
['#dcDate', '#dcDateM'].forEach(sel => $(sel).addEventListener('input', e => {
  if (!e.target.value) return;
  DC.b.date = e.target.value; DC.dateAuto = false; majApercuCollection();
}));
$('#dcDateMAuto').addEventListener('change', e => {
  DC.dateAuto = e.target.checked; $('#dcDateM').disabled = DC.dateAuto;
  if (DC.dateAuto) majDateAuto(); else $('#dcDateM').focus();
  majApercuCollection();
});
$('#dcNom').addEventListener('input', e => { DC.b.nom = e.target.value; majApercuCollection(); });
$('#dcSous').addEventListener('input', e => { DC.b.booster.sousTitre = e.target.value; majApercuCollection(); });
$('#dcPrefixe').addEventListener('input', e => { DC.b.prefixe = e.target.value; majApercuCollection(); });
$('#dcSymboles').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sym === '__image') { $('#dcSymFichier').click(); return; }
  DC.b.symbole = { id: b.dataset.sym }; remplirSymboles(); majApercuCollection();
  const n = $(`#dcSymboles [data-sym="${b.dataset.sym}"]`); if (n) n.focus();
});
// Le logo importé : assez grand pour le centre du booster imprimé ; en PNG s'il peut avoir de la transparence.
$('#dcSymFichier').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const png = /png|gif|webp/.test(f.type);
  const d = await lireFichierImage(f), r = d && await reduire(d, png ? 400 : 512, png ? 'image/png' : 'image/jpeg');
  if (!r) { alert('Cette image n’a pas pu être lue. Essaie un PNG ou un JPEG.'); return; }
  DC.b.symbole = { image: r }; remplirSymboles(); majApercuCollection();
});
$('#dcAnnuler').addEventListener('click', () => $('#dlgCollection').close());
$('#dcSupprimer').addEventListener('click', () => { const k = DC.k; $('#dlgCollection').close(); supprimerCollection(k); });
$('#dcValider').addEventListener('click', () => {
  const b = DC.b;
  b.nom = (b.nom || '').trim();
  if (b.type === 'perso') {
    b.prefixe = (b.prefixe || '').trim(); b.booster.sousTitre = (b.booster.sousTitre || '').trim();
    b.booster.titre = ''; b.booster.image = null;
    if (!b.nom) { $('#dcErreur').textContent = 'Donne un nom au booster.'; $('#dcNom').focus(); return; }
    if (!b.prefixe) { $('#dcErreur').textContent = 'Indique le nom sur les cartes, devant les numéros (par exemple ROME).'; $('#dcPrefixe').focus(); return; }
  } else {
    b.annee = +b.annee; b.mois = +b.mois;
    const autre = collectionDuMois(b.annee, b.mois, DC.k);
    if (autre) {
      $('#dcErreur').innerHTML = `La collection ${esc(nomDe(S.series[autre]))} existe déjà. <button class="lien" type="button" id="dcOuvrirAutre">L’ouvrir</button>`;
      $('#dcOuvrirAutre').addEventListener('click', () => { $('#dlgCollection').close(); location.hash = '#/atelier/' + encodeURIComponent(autre); });
      return;
    }
    // Une collection du mois n'a rien à régler : on repart des réglages automatiques.
    if (!DC.k) Object.assign(b, { nom: '', prefixe: '', symbole: { id: 'coeur' }, booster: { titre: '', sousTitre: '', image: null } });
  }
  if (!b.date) b.date = b.type === 'mensuelle' ? `${b.annee}-${pad2(b.mois)}-01` : aujourdhui();
  if (DC.k && S.series[DC.k]) {
    b.cartes = S.series[DC.k].cartes; normaliserCollection(b); S.series[DC.k] = b;
    $('#dlgCollection').close(); sauver(); rendreTout(); toast('Collection enregistrée');
  } else {
    const k = nouvelleCle(b.type, b.annee, b.mois);
    b.cartes = []; normaliserCollection(b);
    if (Partage.possible()) { const m = Partage.moi(); b.prepa = true; b.auteur = m ? { id: m.id, nom: m.nom } : { id: 'appareil:' + Partage.appareil(), nom: '' }; }
    S.series[k] = b;
    $('#dlgCollection').close(); sauver();
    location.hash = '#/atelier/' + encodeURIComponent(k);
  }
});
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
  fermerLoupe(true);
  if ((r.v === 'atelier' || r.v === 'booster') && !estVisible(S.series[r.a])) { location.hash = '#/'; return; }
  if (r.v === 'atelier') {
    if (!S.series[r.a]) { location.hash = '#/'; return; }
    if (S.courant.serie !== r.a) { S.courant.serie = r.a; S.courant.carte = S.series[r.a].cartes[0] || null; vue = 'recto'; sauver(); }
    if (!S.cartes[S.courant.carte] || !S.series[r.a].cartes.includes(S.courant.carte)) S.courant.carte = S.series[r.a].cartes[0] || null;
  }
  const avant = document.body.dataset.vue, apres = r.v === 'booster' ? 'etagere' : r.v;
  if (avant === 'etagere' && apres !== 'etagere') ET.scroll = $('#vEtagere').scrollTop;
  routeCourante = r;
  document.body.dataset.vue = apres;
  if (apres === 'classeur' && avant !== 'classeur' && !CL.anim) CL.ouvrir = true;
  if (apres === 'atelier' && avant !== 'atelier') { document.body.dataset.at = ongletVoulu || 'cartes'; ongletVoulu = null; }
  $$('.onglets a').forEach(a => a.classList.toggle('on', a.dataset.vue === apres));
  if (r.v === 'atelier') await chargerImages(cartesUtiles(serieCourante()));
  rendreVue();
  if (avant !== 'etagere' && apres === 'etagere' && ET.scroll != null) $('#vEtagere').scrollTop = ET.scroll;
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
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (document.body.dataset.vue === 'etagere') rendreEtagere(); if (!$('#ouverture').hidden && O.etat !== 'fini') tailleOuverture(); }, 150); });
// Le classeur suit la place disponible (fenêtre redimensionnée, bandeau qui apparaît ou disparaît).
let resizeCL = null;
new ResizeObserver(() => {
  const l = $('#clLivre');
  if (!l.clientWidth || l.clientWidth + 'x' + l.clientHeight === CL.taille) return;
  clearTimeout(resizeCL);
  resizeCL = setTimeout(() => { if (document.body.dataset.vue === 'classeur' && !CL.anim && tailleLivre() !== CL.taille) afficherDouble(); }, 120);
}).observe($('#clLivre'));

// ================= Étagère : une armoire =================
// Les boosters sont rangés du plus ancien au plus récent, de gauche à droite puis rayon par
// rayon, sans séparation par mois ni par année. Un rayon plein en fait apparaître un autre.
// À l'ouverture, on voit les plus récents (en bas). Une seule case « + Nouvelle collection »,
// après le dernier booster.
const ET = { sig: '', scroll: null, premier: true };
// Booster en préparation chez l'autre : gris, sans rien qui trahisse son contenu.
const SYM_MYSTERE = { c: '#ECE6D8', k: '#6E675A', d: 'M7.7 9.1C7.7 6.3 9.6 4.5 12.2 4.5c2.6 0 4.4 1.7 4.4 4 0 1.8-1 2.8-2.3 3.7-1.1.8-1.5 1.3-1.5 2.6v.8H9.9v-1c0-2 .8-3.1 2.2-4.1.9-.7 1.5-1.2 1.5-2.2 0-1-.7-1.6-1.6-1.6-1.1 0-1.7.8-1.8 2.3z M12.1 17.1a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6z' };
const svgMystere = () => M.boosterFace({ entete: 'Booster en préparation', grand: 'Surprise', petit: 'Bientôt', bandeau: 'En préparation', embleme: 'symbole', symbole: SYM_MYSTERE, image: null, libelle: '', legende: 'raretes' }, prefixe());
function rendreEtagere() {
  const keys = ordreCollections(), mob = estMobile();
  const vis = keys.filter(k => estVisible(S.series[k])), caches = keys.length - vis.length;
  const nC = vis.reduce((n, k) => n + S.series[k].cartes.length, 0);
  $('#etagereSous').textContent = keys.length ? `${vis.length} collection${vis.length > 1 ? 's' : ''} · ${nC} carte${nC > 1 ? 's' : ''}${caches ? ` · ${caches} en préparation` : ''}` : 'L’étagère est vide : crée ta première collection.';
  const zone = $('.etagere-zone'), larg = Math.min(zone.clientWidth || 900, 1360) - (mob ? 16 : 36);
  const g = mob ? 18 : 30, cote = mob ? 14 : 22;
  let n, w;
  if (mob) { n = 2; w = Math.max(100, Math.min(150, Math.floor((larg - 2 * cote - 3 * g) / 2))); }
  else { w = 148; n = Math.max(2, Math.floor((larg - 2 * cote - g) / (w + g))); }
  const etatDe = s => (!s.prepa ? '' : estAMoi(s) ? 'M' : 'X');
  const sig = [n, w, mob, keys.map(k => k + ':' + etatDe(S.series[k]) + S.series[k].cartes.length + JSON.stringify(boosterCfg(S.series[k]))).join('|')].join('#');
  const v = $('#vEtagere');
  if (sig !== ET.sig || !$('#armoire').firstChild) {
    ET.sig = sig;
    const cases = keys.map(k => {
      const s = S.series[k], c = s.cartes.length, nom = esc(nomDe(s)), ek = esc(k);
      if (!estVisible(s)) {
        const qui = s.auteur && s.auteur.nom;
        return { html: `<div class="emplacement"><button type="button" class="etagere-booster mystere" data-k="${ek}" data-act="mystere" aria-label="Booster en préparation" title="${qui ? esc(qui) + ' prépare ce booster' : 'Booster en préparation'}">${svgMystere()}</button></div>`, plaque: '<div class="plaque prepa">En préparation</div>' };
      }
      const prepa = s.prepa ? `<button type="button" class="offert" data-k="${ek}" data-act="offrir" title="Tu l’as offert ? Il deviendra visible pour vous deux.">✓ Je l’ai offert</button>` : '';
      return { html: `<div class="emplacement"><button type="button" class="etagere-booster${s.prepa ? ' brouillon' : ''}" data-k="${ek}" data-act="ouvrir" aria-label="Ouvrir le booster ${nom}" title="${nom} · ${c} carte${c > 1 ? 's' : ''}${s.prepa ? ' · en préparation' : ''}">${svgBooster(s)}${s.prepa ? '<span class="ruban-prepa">En préparation</span>' : ''}</button><button type="button" class="crayon desktop" data-k="${ek}" data-act="modifier" title="Modifier la collection" aria-label="Modifier ${nom}">✎</button>${prepa}</div>`, plaque: `<div class="plaque${s.prepa ? ' brouillon' : ''}" title="${nom}${s.prepa ? ' · en préparation' : ''}">${s.prepa ? '✎ ' : ''}${nom}</div>` };
    });
    cases.push({ html: '<div class="emplacement nouvelle"><button type="button" class="etagere-booster" data-act="nouvelle"><b>+</b>Nouvelle collection</button></div>', plaque: '<div></div>' });
    const nbR = Math.max(2, Math.ceil(cases.length / n));
    let h = '';
    for (let r = 0; r < nbR; r++) {
      const lot = cases.slice(r * n, r * n + n);
      h += `<div class="rayon"><div class="emplacements">${lot.map(x => x.html).join('')}</div><div class="planche">${lot.map(x => x.plaque).join('')}</div></div>`;
    }
    const garde = v.scrollTop;
    $('#armoire').innerHTML = `<div class="armoire" style="--n:${n};--w:${w}px;--g:${g}px"><div class="armoire-corniche"></div><div class="armoire-corps"><div class="armoire-cote"></div><div class="armoire-interieur">${h}</div><div class="armoire-cote"></div></div><div class="armoire-socle"></div></div>`;
    v.scrollTop = garde;
  }
  // À l'ouverture de l'appli : on descend jusqu'au rayon des boosters les plus récents.
  if (ET.premier && keys.length) {
    ET.premier = false;
    const der = $$('#armoire .etagere-booster[data-k]').pop(), r = der && der.closest('.rayon');
    if (r) { const d = r.getBoundingClientRect().bottom - v.getBoundingClientRect().bottom + 40; if (d > 0) v.scrollTop += d; }
  }
}
$('#armoire').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const k = b.dataset.k, s = k && S.series[k];
  if (b.dataset.act === 'ouvrir') { O.source = b; location.hash = '#/booster/' + encodeURIComponent(k); }
  else if (b.dataset.act === 'modifier') location.hash = '#/atelier/' + encodeURIComponent(k);
  else if (b.dataset.act === 'nouvelle') ouvrirCollection(null);
  else if (b.dataset.act === 'offrir' && s && s.prepa && estAMoi(s)) ouvrirOffrir(k);
  else if (b.dataset.act === 'mystere' && s) toast(s.auteur && s.auteur.nom ? `${s.auteur.nom} prépare ce booster : il apparaîtra dès qu’il aura été offert.` : 'Ce booster est en préparation : il apparaîtra dès qu’il aura été offert.');
});
// « Je l'ai offert » : sans retour possible, donc une case à cocher pour confirmer.
let ofK = null;
function ouvrirOffrir(k) {
  ofK = k; $('#ofTitre').textContent = `Tu as offert « ${nomDe(S.series[k])} » ?`;
  $('#ofOui').checked = false; $('#ofValider').disabled = true;
  $('#dlgOffrir').showModal(); $('#ofAnnuler').focus();
}
$('#ofOui').addEventListener('change', e => { $('#ofValider').disabled = !e.target.checked; });
$('#ofAnnuler').addEventListener('click', () => $('#dlgOffrir').close());
$('#ofValider').addEventListener('click', () => {
  const k = ofK, s = S.series[k];
  if (!s || !s.prepa || !estAMoi(s) || !$('#ofOui').checked) return;
  s.prepa = false; s.offert = aujourdhui();
  $('#dlgOffrir').close(); sauver(); rendreTout();
  const b = $(`#armoire .etagere-booster[data-k="${CSS.escape(k)}"]`);
  if (b) { const r = b.getBoundingClientRect(); eclats(r.left + r.width / 2, r.top + r.height / 2, { n: 44, etoiles: true, couleurs: ['#FFE7A8', '#E8C46A', '#FFFFFF', '#FFF6D6'], portee: 170, duree: 1300 }); }
  toast(`« ${nomDe(s)} » est maintenant visible pour vous deux.`);
});

// ================= Ouvrir un booster =================
// Le booster vole de l'étagère au centre de l'écran, le plus grand possible mais entier.
// Les cartes sont déjà dedans, à leur taille finale. Au toucher : il frissonne, une ligne de
// lumière traverse le haut, la bande se déchire, puis le booster descend et sort de l'écran :
// les cartes restent à leur place. Chaque toucher retourne la carte du dessus, puis la fait
// partir : la suivante est dessous. Plus la carte est rare, plus la révélation est belle.
const O = { k: null, cartes: [], i: 0, etat: 'ferme', jeton: 0, occupe: false, fermeture: false, source: null, cfg: null, p: '' };
const NIVEAU = { '': 0, 'peu-commune': 1, rare: 1, holo: 2, 'full-art': 3, secrete: 4 };
// Le booster entier tient à l'écran, centré sur l'écran : sous le titre, au-dessus du texte de la
// barre du bas (le haut de cette barre est une marge vide), avec un peu de place pour flotter.
// Le booster prend toute la place libre entre le titre et le bas de l'écran (il y est centré), en
// gardant de l'air autour : 24 px sous le titre, 20 px sur les côtés (les cartes à une trentaine de
// pixels des bords), et il passe sous le bouton fermer s'il est assez large pour l'atteindre. Sur un
// téléphone en hauteur, c'est la largeur qui le limite.
function tailleOuverture() {
  const ov = $('#ouverture'), sc = $('#oScene'); if (!sc || !ov.clientHeight) return;
  const r = ov.getBoundingClientRect(), f = $('#oFermer').getBoundingClientRect();
  const bas = Math.round($('#ouverture .o-bas').getBoundingClientRect().top - r.top - 4), W = ov.clientWidth - 40;
  const taille = haut => Math.max(220, Math.floor(Math.min(bas - haut, W * 118 / 72)));
  let haut = Math.round($('#oTitre').getBoundingClientRect().bottom - r.top + 24), ph = taille(haut);
  if (r.width / 2 + ph * 36 / 118 > f.left - r.left - 6) { haut = Math.max(haut, Math.round(f.bottom - r.top + 16)); ph = taille(haut); }
  ov.style.setProperty('--o-haut', haut + 'px'); ov.style.setProperty('--o-bas', Math.max(0, r.height - bas) + 'px');
  sc.style.setProperty('--ph', ph + 'px');
}
async function ouvrirBooster(k) {
  const s = S.series[k]; if (!s || !estVisible(s)) { location.hash = '#/'; return; }
  const ov = $('#ouverture');
  if (!ov.hidden && O.k === k && !O.fermeture) return;
  const j = ++O.jeton;
  Object.assign(O, { k, cartes: cartesDe(s), i: 0, etat: 'ferme', occupe: false, fermeture: false });
  ov.classList.remove('fini');
  $('#oTitre').innerHTML = `${svgSymbole(symboleDe(s), 22)}<span>${esc(nomDe(s))}</span>`;
  document.body.classList.add('sans-defilement');
  montrerPlein(ov);
  tailleOuverture();
  O.cfg = boosterCfg(s); O.p = prefixe();
  // D'abord le booster entier, seul : il est dessiné (invisible) avant de s'envoler. Ses deux
  // morceaux pour la déchirure et les cartes du dessus de la pile se préparent ensuite,
  // pendant qu'il flotte.
  $('#oScene').innerHTML = `<div class="o-stage prepare" id="oStage"><div class="o-table" id="oTable"><div class="o-rayons" id="oRayons"></div></div>` +
    `<div class="o-paquet" id="oPaquet" role="button" tabindex="0" aria-label="Ouvrir le booster"><div class="o-bloc" id="oBloc"><div class="o-ombre"></div><div class="o-entier">${M.boosterFace(O.cfg, O.p + 'e')}</div></div><div class="o-ligne">${M.boosterTrait(graineDe(k))}</div></div></div>`;
  $('#oAide').innerHTML = `<span>${O.cartes.length ? 'Touche le booster pour l’ouvrir' : 'Ce booster est encore vide.'}</span>`;
  $('#oActions').innerHTML = O.cartes.length ? '' : '<button class="btn primaire desktop" type="button" data-act="atelier">Ajouter des cartes</button>';
  const src = O.source && O.source.isConnected && O.source.dataset.k === k ? O.source : null;
  O.source = null;
  $$('#armoire .etagere-booster.parti').forEach(x => x.classList.remove('parti'));
  const surEtagere = src || $(`#armoire .etagere-booster[data-k="${CSS.escape(k)}"]`);
  if (surEtagere) surEtagere.classList.add('parti');
  const stage = $('#oStage');
  await apresRendu();
  if (j !== O.jeton) return;
  if (src && visibleA(src.getBoundingClientRect())) {
    const vol = await voler(svgBooster(s), versRect(src.getBoundingClientRect()), versRect($('#oPaquet').getBoundingClientRect()), false, false, 'booster');
    if (j === O.jeton) stage.classList.remove('prepare');
    await apresRendu(); vol.remove();
    if (j !== O.jeton) return;
  } else {
    stage.classList.remove('prepare');
    await stage.animate([{ transform: 'translateY(30px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' }).finished.catch(() => {});
    if (j !== O.jeton) return;
  }
  stage.classList.add('flotte');
  preparerSuite(j);
}
// Les deux morceaux du booster (pour la déchirure), dessinés à l'avance et invisibles.
function morceaux() {
  const paquet = $('#oPaquet'); if (!paquet || paquet.querySelector('.o-haut')) return;
  // les deux morceaux suivent la même déchirure que le booster gardé dans le classeur
  const g = graineDe(O.k);
  $('#oBloc').insertAdjacentHTML('beforeend', `<div class="o-corps attente">${M.boosterMorceau(O.cfg, O.p + 'c', g, 'corps')}</div>`);
  paquet.insertAdjacentHTML('beforeend', `<div class="o-haut attente">${M.boosterMorceau(O.cfg, O.p + 'h', g, 'haut')}</div>`);
}
async function preparerSuite(j) {
  await attendre(80); if (j !== O.jeton || O.etat !== 'ferme') return;
  morceaux();
  for (let n = 0; n < Math.min(PILE + 1, O.cartes.length); n++) { await attendre(60); if (j !== O.jeton || O.etat !== 'ferme') return; ajouterCouche(n); }
}
async function fermerOuverture(parRoute) {
  const ov = $('#ouverture');
  if (ov.hidden || O.fermeture) return;
  O.fermeture = true;
  const j = ++O.jeton, k = O.k, avecPaquet = O.etat === 'ferme' && $('#oPaquet');
  O.etat = 'ferme'; O.occupe = false;
  if (!parRoute && location.hash.startsWith('#/booster')) location.hash = '#/';
  let cible = null;
  if (avecPaquet) { await attendre(40); cible = $(`#armoire .etagere-booster[data-k="${CSS.escape(k)}"]`); }
  if (cible && visibleA(cible.getBoundingClientRect())) {
    // Le booster encore fermé retourne à sa place sur l'étagère.
    const grand = versRect($('#oPaquet').getBoundingClientRect()), petit = versRect(cible.getBoundingClientRect());
    $('#oStage').style.visibility = 'hidden'; cible.classList.add('parti');
    const s = S.series[k], fondu = cacherPlein(ov);
    const vol = s ? await voler(svgBooster(s), petit, grand, true, false, 'booster') : null;
    cible.classList.remove('parti'); if (vol) vol.remove();
    await fondu;
  } else await cacherPlein(ov);
  O.fermeture = false;
  if (j !== O.jeton) return;   // un autre booster s'ouvre déjà
  $$('#armoire .etagere-booster.parti').forEach(x => x.classList.remove('parti'));
  ov.hidden = true; ov.classList.remove('visible');
  $('#oScene').innerHTML = '';
  if ($('#loupe').hidden) document.body.classList.remove('sans-defilement');
}
const coucheDessus = () => $$('#oTable .o-carte').find(x => +x.dataset.n === O.i && !x.classList.contains('partie'));
const c3Dessus = () => { if (O.etat === 'cartes') { const el = coucheDessus(); return el && el.querySelector('.c3'); } return null; };
async function dechirer() {
  if (O.etat !== 'ferme' || O.occupe || O.fermeture || !O.cartes.length || !$('#oPaquet')) return;
  O.occupe = true; O.etat = 'ouverture';
  morceaux();
  for (let n = 0; n < Math.min(PILE + 1, O.cartes.length); n++) ajouterCouche(n);
  const j = O.jeton, stage = $('#oStage'), paquet = $('#oPaquet'), bloc = $('#oBloc');
  const haut = paquet.querySelector('.o-haut'), corps = paquet.querySelector('.o-corps'), entier = paquet.querySelector('.o-entier'), ligne = paquet.querySelector('.o-ligne');
  $('#oAide').textContent = '';
  stage.style.animationPlayState = 'paused';   // le booster s'arrête là où il flotte : les cartes ne bougeront plus
  paquet.classList.add('tremble');
  // 1. Un trait de lumière suit la déchirure, de gauche à droite.
  const traits = [...ligne.querySelectorAll('path')].map(t => t.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: 560, easing: 'cubic-bezier(.55,0,.3,1)', fill: 'forwards' }));
  await traits[traits.length - 1].finished;
  if (j !== O.jeton) return;
  paquet.classList.remove('tremble');
  // 2. La bande du haut se déchire (les deux morceaux étaient déjà dessinés) et s'envole.
  haut.classList.remove('attente'); corps.classList.remove('attente'); entier.style.opacity = '0';
  const rh = haut.getBoundingClientRect();
  eclats(rh.left + rh.width / 2, rh.top + rh.height * 0.125, { n: 28, portee: rh.width * 0.9, plat: true, chute: 20, couleurs: ['#FFF6D6', '#E8C46A', '#FFFFFF'], duree: 850 });
  haut.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(18%,-14%) rotate(14deg)', opacity: 1, offset: 0.45 }, { transform: 'translate(46%,-31%) rotate(34deg)', opacity: 0 }], { duration: 700, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' });
  ligne.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: 'forwards' });
  await attendre(220);
  if (j !== O.jeton) return;
  // 3. Le booster descend et sort de l'écran ; les cartes restent à leur place.
  const bas = innerHeight - bloc.getBoundingClientRect().top + 30;
  await bloc.animate([{ transform: 'none' }, { transform: `translateY(${bas.toFixed(0)}px) rotate(2.5deg)` }], { duration: 820, easing: 'cubic-bezier(.45,0,.7,.2)', fill: 'forwards' }).finished;
  if (j !== O.jeton) return;
  paquet.remove();
  O.etat = 'cartes'; O.occupe = false;
  $('#oActions').innerHTML = '<button class="btn" type="button" data-act="tout">Tout voir</button>';
  majAideOuverture(false);
}
// La pile montre PILE cartes (la première et trois dos derrière, qui dépassent un peu en bas). Une carte de plus attend,
// cachée exactement sous la dernière : quand une carte part, la pile reste entière tant qu'il en reste.
// data-i : la place dans la pile (0 à 3) ; --z : l'ordre, du dessus vers le dessous.
const PILE = 4;
function placerCouche(el) { const d = +el.dataset.n - O.i; el.dataset.i = Math.min(PILE - 1, d); el.style.setProperty('--z', d); }
function ajouterCouche(n) {
  const c = O.cartes[n], t = $('#oTable'); if (!c || !t || t.querySelector(`.o-carte[data-n="${n}"]`)) return;
  const r = rareteFx(c), el = document.createElement('div');
  el.className = 'o-carte'; el.dataset.n = n; el.dataset.r = r;
  placerCouche(el);
  el.innerHTML = `<div class="o-lueur"><i></i></div><div class="c3" data-r="${r}"${promoFx(c) ? ' data-promo="1"' : ''} data-fen="${fenDe(c)}"><div class="c3-in"><div class="o-flip"><div class="face dos"><div class="c3-svg">${svgVerso()}</div></div><div class="face recto"><div class="c3-svg"><div class="chargement"></div></div>${couchesFx(r, promoFx(c))}</div></div></div></div>`;
  t.appendChild(el);
  svgVignette(c).then(svg => { const f = el.querySelector('.recto .c3-svg'); if (f) f.innerHTML = svg; });
}
function majAideOuverture(retournee) {
  const n = O.cartes.length, c = O.cartes[O.i]; if (!c) return;
  if (!retournee) { $('#oAide').innerHTML = `<span>Carte ${O.i + 1} sur ${n}</span><span class="l2">touche pour la retourner</span>`; return; }
  const nom = [c.rarete && M.RAR[c.rarete] ? M.RAR[c.rarete].nom : '', c.promo ? 'Promo' : ''].filter(Boolean).join(' · ');
  $('#oAide').innerHTML = `<span>${esc(titreCarte(c))}${nom ? ` · <b>${esc(nom)}</b>` : ''}</span><span class="l2">${O.i + 1} sur ${n} · touche pour continuer</span>`;
}
function flash() { const f = document.createElement('div'); f.className = 'o-flash'; document.body.appendChild(f); f.animate([{ opacity: 0 }, { opacity: 0.95, offset: 0.2 }, { opacity: 0 }], { duration: 1000, easing: 'ease-out' }).finished.then(() => f.remove()); }
async function retourner(el) {
  O.occupe = true;
  const j = O.jeton, c = O.cartes[O.i], r = rareteFx(c), niv = NIVEAU[r] || 0;
  const flip = el.querySelector('.o-flip'), c3 = el.querySelector('.c3');
  // Le suspense : la carte s'illumine (et tremble pour une carte secrète) avant de se retourner.
  if (niv >= 3) {
    el.classList.add('dore');
    if (niv === 4) { el.classList.add('tremble'); $('#oAide').innerHTML = '<b>Oh…</b>'; await attendre(1200); el.classList.remove('tremble'); }
    else await attendre(520);
  } else if (niv === 2) { el.classList.add('lueur'); await attendre(260); }
  if (j !== O.jeton) return;
  relacher(c3);
  el.classList.add('retourne'); el.classList.remove('dore', 'lueur');
  const duree = niv >= 3 ? 860 : 640;
  if (niv === 4) setTimeout(() => { if (j === O.jeton) flash(); }, duree * 0.38);
  const a = flip.animate([{ transform: 'rotateY(0deg)' }, { transform: 'translateZ(70px) rotateY(90deg)', offset: 0.45 }, { transform: 'rotateY(180deg)' }], { duration: duree, easing: 'cubic-bezier(.3,.6,.25,1)', fill: 'forwards' });
  try { await a.finished; } catch (e) { return; }
  el.classList.add('retournee'); a.cancel(); el.classList.remove('retourne');
  if (j !== O.jeton) return;
  reveler(el, r, niv);
  majAideOuverture(true);
  O.occupe = false;
}
// L'apparition d'une carte spéciale : halo, rayons et étincelles ne durent qu'un
// instant ; ensuite, il ne reste que la carte et ses reflets.
let revele = 0;
function reveler(el, r, niv) {
  const c3 = el.querySelector('.c3');
  if (!r) return;
  c3.classList.add('vivant');
  const jeton = ++revele, puis = (ms, f) => setTimeout(() => { if (revele === jeton) f(); }, ms);
  el.classList.add('brille');
  puis(niv >= 3 ? 1150 : 800, () => el.classList.remove('brille'));
  if (!niv) return;
  const box = $('#oTable').getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2, w = box.width;
  const ray = $('#oRayons');
  puis(niv >= 3 ? 1500 : 1150, () => ray.classList.remove('on'));
  el.animate([{ scale: 1 }, { scale: 1 + 0.025 * niv }, { scale: 1 }], { duration: 520, easing: 'ease-out' });
  if (r === 'peu-commune') eclats(x, y, { n: 12, couleurs: ['#FFFFFF', '#E9EDF2', '#C3CCD7'], portee: w * 0.65, duree: 850 });
  else if (r === 'rare') eclats(x, y, { n: 18, couleurs: ['#FFF3C4', '#E8C46A', '#FFFFFF'], portee: w * 0.8, duree: 950 });
  else if (r === 'holo') { ray.className = 'o-rayons argent on'; eclats(x, y, { n: 36, couleurs: ['#FF6EC4', '#FFCF6B', '#7DFFCF', '#6AAEFF', '#C48DFF', '#FFFFFF'], portee: w * 1.05, duree: 1200 }); }
  else if (r === 'full-art') { ray.className = 'o-rayons argent on'; eclats(x, y, { n: 46, etoiles: true, couleurs: ['#FFD1E6', '#FFF3C9', '#D3F2FF', '#E6DAFF', '#FFFFFF'], portee: w * 1.15, duree: 1300 }); }
  else if (r === 'secrete') {
    ray.className = 'o-rayons on';
    eclats(x, y, { n: 80, etoiles: true, taille: 7, couleurs: ['#FF7AB6', '#FFD36E', '#7CE0A8', '#6EC1FF', '#B98CFF', '#FFFFFF'], portee: w * 1.6, duree: 1600, etale: 250 });
    setTimeout(() => eclats(x, y, { n: 40, etoiles: true, taille: 8, couleurs: ['#FFFFFF', '#FFE7F4', '#E8F6FF'], portee: w * 1.1, duree: 1400 }), 420);
  }
}
async function avancer() {
  if (O.occupe || O.fermeture) return;
  if (O.etat === 'ferme') { dechirer(); return; }
  if (O.etat !== 'cartes') return;
  const el = coucheDessus(); if (!el) return;
  if (!el.classList.contains('retournee')) { await retourner(el); return; }
  // La carte part sur le côté ; la suivante est déjà dessous.
  O.occupe = true;
  const j = O.jeton;
  relacher(el.querySelector('.c3'));
  el.classList.add('partie'); el.style.zIndex = 30;
  $('#oRayons').className = 'o-rayons';
  el.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(-72vw,-4vh) rotate(-16deg)', opacity: 0 }], { duration: 560, easing: 'cubic-bezier(.5,0,.75,.3)', fill: 'forwards' }).finished.then(() => el.remove(), () => el.remove());
  O.i++;
  if (O.i >= O.cartes.length) { await attendre(380); O.occupe = false; recap(); return; }
  $$('#oTable .o-carte:not(.partie)').forEach(placerCouche);
  majAideOuverture(false);
  // La carte qui attendait sous la pile prend la dernière place ; une autre vient attendre sous elle,
  // après le mouvement (elle est cachée : rien ne se voit, et le mouvement reste fluide).
  const n = O.i + PILE;
  setTimeout(() => { if (j === O.jeton && O.etat === 'cartes') ajouterCouche(n); }, 620);
  await attendre(240);
  O.occupe = false;
}
async function recap() {
  O.etat = 'fini'; O.occupe = false;
  $('#ouverture').classList.add('fini');
  const n = O.cartes.length, j = O.jeton;
  // Les morceaux d'un panorama restent ensemble, dans l'ordre, sur une même rangée.
  const vus = new Set(), suite = [];
  O.cartes.forEach(c => {
    const p = panoDe(c); if (!p) { suite.push(c); return; }
    if (vus.has(p.groupe)) return; vus.add(p.groupe);
    suite.push(...O.cartes.filter(x => (panoDe(x) || {}).groupe === p.groupe).sort((a, b) => panoDe(a).part - panoDe(b).part));
  });
  const mob = estMobile(), gap = mob ? 12 : 22, maxPano = Math.max(0, ...suite.map(c => (panoDe(c) || {}).total || 0));
  // Avec un panorama, rangées de 3 (ou 6) comme dans le classeur : l'ordre de la collection y est déjà calé.
  const cols = maxPano ? (!mob && n > 9 ? 6 : 3) : Math.ceil(n / Math.ceil(n / (mob ? 3 : 5)));
  const cases = [];
  suite.forEach(c => { const p = panoDe(c); if (p && p.part === 0 && (cases.length % cols) + p.total > cols) while (cases.length % cols) cases.push(null); cases.push(c); });
  const rangs = Math.ceil(cases.length / cols);
  O.recapIds = suite.map(c => c.id);
  $('#oScene').innerHTML = `<div class="o-recap" id="oRecap">${cases.map(c => c ? htmlCarte(c, '', { vivant: true, attrs: ' role="button" tabindex="0"' }) : '<div class="o-vide" aria-hidden="true"></div>').join('')}</div>`;
  $('#oAide').innerHTML = `${n} carte${n > 1 ? 's' : ''} dans ce booster`;
  const prepa = S.series[O.k] && S.series[O.k].prepa;
  $('#oActions').innerHTML = '<button class="btn" type="button" data-act="etagere">Retour à l’étagère</button>' + (prepa ? '' : '<button class="btn" type="button" data-act="classeur">Voir dans le classeur</button>') + '<button class="btn primaire" type="button" data-act="atelier">Modifier la collection</button>';
  // Des cartes aussi grandes que possible, en rangées équilibrées (6 cartes : 2 rangées de 3).
  const sc = $('#oScene');
  const larg = Math.floor(Math.max(mob ? 90 : 120, Math.min(mob ? 160 : 250, (sc.clientWidth - 48 - (cols - 1) * gap) / cols, ((sc.clientHeight - 90 - (rangs - 1) * gap) / rangs) * 504 / 704)));
  $('#oRecap').style.gridTemplateColumns = `repeat(${cols},${larg}px)`;
  const items = $$('#oRecap .c3');
  items.forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(46px) scale(.86) rotate(-4deg)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: i * 60, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
  for (const el of items) {
    const c = S.cartes[el.dataset.id]; if (!c) continue;
    const svg = await svgVignette(c);
    if (j !== O.jeton) return;
    el.querySelector('.c3-svg').innerHTML = svg;
  }
}
$('#oScene').addEventListener('click', e => {
  const m = e.target.closest('#oRecap .c3');
  if (m) { ouvrirLoupe(m.dataset.id, O.recapIds || O.cartes.map(c => c.id), m, { trouver: id => $(`#oRecap .c3[data-id="${CSS.escape(id)}"]`) }); return; }
  if (O.etat !== 'fini') avancer();
});
brancherRelief($('#oScene'), c3Dessus, 16);
brancherSurvol($('#oScene'), 14, '#oRecap .c3');
$('#oActions').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'tout') { O.jeton++; recap(); }
  else if (a === 'etagere') fermerOuverture();
  else if (a === 'classeur') location.hash = '#/classeur/' + encodeURIComponent(O.k);
  else if (a === 'atelier') location.hash = '#/atelier/' + encodeURIComponent(O.k);
});
$('#oFermer').addEventListener('click', () => fermerOuverture());

// ================= Classeur =================
// Un vrai classeur à cartes. Les collections dans l'ordre de leur date ; chacune commence par
// un intercalaire en carton, puis ses cartes sur des feuilles plastique de 9 poches, dans
// l'ordre de la collection. La taille suit la place disponible ; les pages tournent pour de
// vrai. À l'arrivée, le classeur est fermé, puis sa couverture s'ouvre.
const CL = { pages: [], i: 0, cible: null, anim: false, ouvrir: false, taille: '' };
function pagesClasseur() {
  const pages = [];
  collectionsOffertes().forEach(k => {
    const l = cartesDe(S.series[k]);
    pages.push({ t: 'garde', k });
    for (let i = 0; i < l.length; i += 9) pages.push({ t: 'cartes', k, ids: l.slice(i, i + 9).map(c => c.id) });
  });
  return pages;
}
const parDouble = () => (!estMobile() && $('#clLivre').clientWidth >= 900 ? 2 : 1);
// Une feuille mesure 3,6 × 4,65 largeurs de carte : la bande perforée, 3 × 3 poches, les soudures.
const RP = 3.6 / 4.65;
function tailleClasseur(n) {
  const livre = $('#clLivre'), mob = estMobile(), cs = getComputedStyle(livre);
  // la hauteur utile : sans les marges intérieures (dont la barre d'accueil de l'iPhone) ni les boutons du téléphone
  const W = livre.clientWidth - (mob ? 16 : 2 * (50 + 16) + 20), H = livre.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (mob ? 54 : 0);
  const kRw = n === 2 ? 0.085 : 0.06, kCp = 0.055;
  const pw = Math.max(130, Math.floor(Math.min(W / (n + kRw + n * kCp), H / (1 / RP + 2 * kCp))));
  const r = $('#clReliure').style;
  r.setProperty('--pw', pw + 'px'); r.setProperty('--rw', Math.round(pw * kRw) + 'px');
  r.setProperty('--cp', Math.round(Math.min(32, Math.max(10, pw * kCp))) + 'px');
}
// Le dessin d'une feuille plastique, en millièmes de largeur de carte : la bande perforée et ses
// 3 trous renforcés, les soudures entre les 9 poches, le bord. Le CSS place les poches aux mêmes mesures.
function dessinFeuille(gauche) {
  const W = 3600, H = 4650, S = 260, T = 70, g = 45, w = 1045, h = 1466;
  const gx = gauche ? 70 : S + g, X = x => (gauche ? W - x : x);
  let poches = '';
  for (let l = 0; l < 3; l++) for (let c = 0; c < 3; c++) poches += `M${gx + c * (w + g)} ${T + l * (h + g)}h${w}v${h}h${-w}z`;
  const trous = [0.13, 0.5, 0.87].map(t => [X(S / 2), Math.round(H * t)]);
  const cercle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  const soudures = (gauche ? `M0 ${T}H${W - S}V${H}H0z` : `M${S} ${T}H${W}V${H}H${S}z`) + poches;
  const bande = (gauche ? `M${W - S} 0H${W}V${H}H${W - S}z` : `M0 0H${S}V${H}H0z`) + trous.map(([x, y]) => cercle(x, y, 52)).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">` +
    `<rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="40" fill="#E8EFF9" fill-opacity=".06"/>` +
    `<path d="${soudures}" fill="#FFFFFF" fill-opacity=".12" fill-rule="evenodd"/>` +
    `<path d="${poches}" fill="none" stroke="#FFFFFF" stroke-opacity=".24" stroke-width="7"/>` +
    `<path d="${bande}" fill="#FFFFFF" fill-opacity=".2" fill-rule="evenodd"/>` +
    `<path d="M${X(S)} 0V${H}" stroke="#FFFFFF" stroke-opacity=".32" stroke-width="7"/>` +
    trous.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="52" fill="#060A1C" fill-opacity=".32"/><circle cx="${x}" cy="${y}" r="68" fill="none" stroke="#FFFFFF" stroke-opacity=".34" stroke-width="28"/><path d="M${x - 46} ${y - 14}a48 48 0 0 1 92 0" fill="none" stroke="#000000" stroke-opacity=".35" stroke-width="10"/>`).join('') +
    `<rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="40" fill="none" stroke="#FFFFFF" stroke-opacity=".5" stroke-width="8"/>` +
    '</svg>';
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
document.documentElement.style.setProperty('--feuille-d', dessinFeuille(false));
document.documentElement.style.setProperty('--feuille-g', dessinFeuille(true));
function rendreClasseur(cible) {
  CL.pages = pagesClasseur();
  $('#clAller').innerHTML = '<option value="">Aller à une collection…</option>' + collectionsOffertes().map(k => `<option value="${esc(k)}">${esc(nomDe(S.series[k]))}</option>`).join('');
  if (cible && cible !== CL.cible && S.series[cible] && !S.series[cible].prepa) CL.i = Math.max(0, CL.pages.findIndex(p => p.k === cible));
  CL.cible = cible || null;
  if (CL.anim) return;
  afficherDouble();
  if (CL.ouvrir) { CL.ouvrir = false; ouvrirClasseur(); }
}
const MECA = '<div class="cl-meca"><i></i><i></i></div><div class="cl-anneau a1"></div><div class="cl-anneau a2"></div><div class="cl-anneau a3"></div>';
const TROUS = '<i class="trou"></i><i class="trou"></i><i class="trou"></i>';
// L'épaisseur des feuilles posées dessous (0 à 3), visible sur le bord extérieur.
const pile = (i, cote) => Math.max(0, Math.min(3, cote === 'gauche' ? i : CL.pages.length - 1 - i));
function feuilleHtml(i, cote, ids) {
  const p = pile(i, cote);
  return `<div class="cl-page feuille ${cote}${p ? ' pile' + p : ''}"><div class="poches">${Array.from({ length: 9 }, (_, j) => { const c = ids && S.cartes[ids[j]]; return `<div class="poche">${c ? htmlCarte(c, '', { vivant: true, attrs: ` role="button" tabindex="0" aria-label="${esc(titreCarte(c))}"` }) : ''}<div class="plastique"></div></div>`; }).join('')}</div><div class="bande"><span class="marque">MÉMODEX</span>${ids ? `<span class="cl-num">${i + 1}</span>` : ''}</div></div>`;
}
function pageHtml(i, cote) {
  const pg = CL.pages[i], s = pg && S.series[pg.k];
  if (!s) return feuilleHtml(i, cote, null);
  if (pg.t === 'cartes') return feuilleHtml(i, cote, pg.ids);
  const n = s.cartes.length, p = pile(i, cote), rang = Math.max(0, collectionsOffertes().indexOf(pg.k));
  return `<div class="cl-page garde ${cote}${p ? ' pile' + p : ''}">${TROUS}<div class="onglet" style="--ot:${6 + (rang % 6) * 14.5}%">${svgSymbole(symboleDe(s), 20)}</div><div class="cl-garde-booster">${svgBoosterOuvert(s, pg.k)}</div><h2>${svgSymbole(symboleDe(s), 22)}<span>${esc(nomDe(s))}</span></h2><p>${esc(dateLisible(dateDe(s)))} · ${n} carte${n > 1 ? 's' : ''}</p><div class="cl-num">${i + 1}</div></div>`;
}
// Les deux plats et le dos ; sur une seule page, le dos et le plat de droite.
const plats = (g, d) => (g == null ? '' : `<div class="cl-plat gauche">${g}</div>`) + `<div class="cl-dos">${MECA}</div><div class="cl-plat droite">${d}</div>`;
const htmlDouble = (i, n) => (n === 1 ? plats(null, pageHtml(i, 'droite')) : plats(pageHtml(i, 'gauche'), pageHtml(i + 1, 'droite')));
const tailleLivre = () => { const l = $('#clLivre'); return l.clientWidth + 'x' + l.clientHeight; };
function afficherDouble() {
  const n = parDouble(), el = $('#clDouble');
  tailleClasseur(n);
  CL.taille = tailleLivre();
  el.classList.toggle('une', n === 1);
  if (!CL.pages.length) {
    el.innerHTML = plats(n === 2 ? feuilleHtml(-1, 'gauche', null) : null, `<div class="cl-page garde droite">${TROUS}<h2>Le classeur est vide</h2><p>Les cartes de vos collections viendront se ranger ici.</p></div>`);
    $('#clPrec').disabled = $('#clSuiv').disabled = true; $('#clPage').textContent = ''; return;
  }
  CL.i = Math.max(0, Math.min(CL.i - (CL.i % n), CL.pages.length - 1));
  CL.i -= CL.i % n;
  el.innerHTML = htmlDouble(CL.i, n);
  majNavClasseur(n);
  remplirPochettes(el);
  precharger(n);
}
function majNavClasseur(n) {
  $('#clPrec').disabled = CL.i <= 0; $('#clSuiv').disabled = CL.i + n >= CL.pages.length;
  const fin = Math.min(CL.pages.length, CL.i + n);
  $('#clPage').textContent = fin > CL.i + 1 ? `Pages ${CL.i + 1} et ${fin} sur ${CL.pages.length}` : `Page ${CL.i + 1} sur ${CL.pages.length}`;
}
// Dessine les cartes des poches encore vides. « peu à peu » : quelques cartes par image,
// pour qu'une page qui tourne reste fluide (la page découverte d'abord, le verso ensuite).
async function remplirPochettes(racine, peuAPeu) {
  let k = 0;
  for (const c3 of racine.querySelectorAll('.cl-plat .poche>.c3[data-id], .ff.verso .poche>.c3[data-id], .ff.recto .poche>.c3[data-id]')) {
    const v = c3.querySelector('.c3-svg'); if (v.firstChild) continue;
    const c = S.cartes[c3.dataset.id]; if (!c) continue;
    const svg = await svgVignette(c);
    if (v.isConnected && !v.firstChild) v.innerHTML = svg;
    if (peuAPeu && ++k % 3 === 0) await new Promise(r => requestAnimationFrame(r));
  }
}
// Prépare les dessins des pages voisines, pour qu'elles s'affichent tout de suite.
function precharger(n) {
  const ids = [];
  for (let i = Math.max(0, CL.i - n); i < Math.min(CL.pages.length, CL.i + 2 * n); i++) if (CL.pages[i].ids) ids.push(...CL.pages[i].ids);
  // tout de suite (pendant que le classeur s'ouvre), une carte à la fois
  (async () => { for (const id of ids) if (S.cartes[id]) { await new Promise(r => setTimeout(r)); await svgVignette(S.cartes[id], 'pre_'); } })();
}
// La couverture : cuir cousu, titre doré à chaud, coins en métal.
function couvHtml() {
  const ks = collectionsOffertes(), nb = ks.reduce((t, k) => t + S.series[k].cartes.length, 0);
  const m = Partage.moi(), a = Partage.autre(), prenom = x => String(x || '').trim().split(/\s+/)[0];
  const noms = m && m.nom && a ? `${prenom(m.nom)} & ${prenom(a)}` : '';
  return '<div class="couv-cadre"><svg class="couv-embleme" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21.5" fill="none" stroke="#E8C46A" stroke-width="2"/><circle cx="24" cy="24" r="18" fill="none" stroke="#E8C46A" stroke-width=".8" stroke-opacity=".7"/><rect x="14.5" y="12.5" width="14.5" height="20.5" rx="2.2" fill="#E8C46A" fill-opacity=".45" transform="rotate(-13 21.7 22.7)"/><rect x="18.5" y="14" width="14.5" height="20.5" rx="2.2" fill="#F2D68A" transform="rotate(8 25.7 24.2)"/><path d="M25.7 18.6l1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5z" fill="#26325F"/></svg>' +
    `<div class="couv-titre">MÉMODEX</div><div class="couv-sous">Classeur de souvenirs</div>${noms ? `<div class="couv-noms">${esc(noms)}</div>` : ''}</div>` +
    `<div class="couv-bas">${ks.length} collection${ks.length > 1 ? 's' : ''} · ${nb} carte${nb > 1 ? 's' : ''}</div><i class="couv-coin h"></i><i class="couv-coin b"></i>`;
}
// Une courbe d'animation (comme cubic-bezier en CSS) : t de 0 à 1 → progression.
function courbe(x1, y1, x2, y2) {
  const b = (p1, p2, t) => 3 * p1 * t * (1 - t) * (1 - t) + 3 * p2 * t * t * (1 - t) + t * t * t;
  return x => { let lo = 0, hi = 1; for (let k = 0; k < 26; k++) { const m = (lo + hi) / 2; if (b(x1, x2, m) < x) lo = m; else hi = m; } return b(y1, y2, (lo + hi) / 2); };
}
// Sur deux pages, le plat de gauche est d'abord replié sur celui de droite (on voit son dos :
// la couverture), puis il s'ouvre autour du dos. Sur une page, la couverture s'ouvre vers la gauche.
const OUVERTURE = [.5, .04, .22, 1];
function ouvrirClasseur() {
  const dbl = $('#clDouble'), droite = dbl.querySelector('.cl-plat.droite');
  if (!droite || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const plat = dbl.querySelector('.cl-plat.gauche'), couv = document.createElement('div');
  couv.className = 'cl-couv' + (plat ? '' : ' seule');
  couv.innerHTML = couvHtml();
  CL.anim = true;
  dbl.classList.add('ferme', 'ouvre');
  dbl.style.perspective = '2000px';
  const B = plat ? plat.offsetWidth : 0;
  if (plat) { plat.appendChild(couv); plat.style.transform = 'rotateY(180deg)'; dbl.style.transform = `translateX(${-B / 2}px)`; }
  else dbl.appendChild(couv);
  const ombre = plat ? dbl.animate([{ left: B + 'px' }, { left: B + 'px' }], { duration: 1, fill: 'forwards', pseudoElement: '::before' }) : null;
  (async () => {
    await attendre(420);
    const duree = plat ? 1150 : 950, o = { duration: duree, easing: `cubic-bezier(${OUVERTURE.join(',')})`, fill: 'forwards' };
    const anims = [];
    if (plat) {
      const page = plat.querySelector(':scope>.cl-page'), rw = dbl.querySelector('.cl-dos').offsetWidth;
      anims.push(plat.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], o));
      anims.push(dbl.animate([{ transform: `translateX(${-B / 2}px)` }, { transform: 'translateX(0px)' }], o));
      // L'ombre suit le plat : elle ne s'étend à gauche que quand il redescend de ce côté.
      // Le plat passe alors sous le dos, pour que les anneaux restent par-dessus.
      const e = courbe(...OUVERTURE), N = 24, kOmbre = [], kPlat = [];
      for (let k = 0; k <= N; k++) {
        const a = Math.PI * (1 - e(k / N)), x = a > Math.PI / 2 ? B : Math.max(0, (B + rw / 2) * (1 - Math.cos(a)));
        kOmbre.push({ offset: k / N, left: Math.min(B, x) + 'px' });
        kPlat.push({ offset: k / N, zIndex: a > Math.PI / 2 ? 8 : 2 });
      }
      const lin = { duration: duree, easing: 'linear', fill: 'forwards' };
      anims.push(dbl.animate(kOmbre, Object.assign({ pseudoElement: '::before' }, lin)));
      anims.push(plat.animate(kPlat, lin));
      // les anneaux apparaissent quand le plat redescend à gauche
      const tMoitie = (() => { for (let k = 1; k <= 100; k++) if (e(k / 100) >= 0.5) return k / 100; return 0.5; })();
      dbl.querySelectorAll('.cl-dos>*').forEach(x => anims.push(x.animate([{ opacity: 0 }, { opacity: 1 }], { delay: duree * tMoitie, duration: 380, easing: 'ease-out', fill: 'both' })));
      anims.push(couv.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(.6)' }], { duration: duree * 0.5, easing: 'ease-in', fill: 'forwards' }));
      if (page) anims.push(page.animate([{ filter: 'brightness(.62)' }, { filter: 'brightness(1)' }], { delay: duree * 0.5, duration: duree * 0.5, easing: 'ease-out', fill: 'backwards' }));
    } else {
      anims.push(couv.animate([{ transform: 'rotateY(0deg)', filter: 'brightness(1)' }, { transform: 'rotateY(-180deg)', filter: 'brightness(.55)' }], o));
      dbl.querySelectorAll('.cl-dos>*').forEach(x => anims.push(x.animate([{ opacity: 0 }, { opacity: 1 }], { delay: duree * 0.3, duration: 380, easing: 'ease-out', fill: 'both' })));
    }
    try { await anims[0].finished; } catch (e) { /* rien */ }
    if (plat) plat.style.transform = '';
    dbl.style.transform = ''; dbl.style.perspective = '';
    anims.forEach(a => a.cancel()); if (ombre) ombre.cancel();
    dbl.classList.remove('ouvre', 'ferme'); couv.remove();
    CL.anim = false;
    if (document.body.dataset.vue === 'classeur' && tailleLivre() !== CL.taille) afficherDouble();
  })();
}
// Tourner une feuille. On garde les pages déjà dessinées : la page qui tourne passe dans la
// feuille, la page qu'elle découvre et celle de son verso sont les seules à dessiner.
const pageNeuve = (i, cote) => { const t = document.createElement('template'); t.innerHTML = pageHtml(i, cote); return t.content.firstElementChild; };
async function tourner(d) {
  const n = parDouble(), base = CL.i - (CL.i % n), ni = base + d * n;
  if (CL.anim || ni < 0 || ni >= CL.pages.length) return;
  fermerLoupe(true);
  if (base !== CL.i || !$('#clDouble .cl-plat.droite>.cl-page')) { CL.i = base; afficherDouble(); }
  CL.anim = true;
  const dbl = $('#clDouble'), page = cote => dbl.querySelector(`.cl-plat.${cote}>.cl-page`);
  let recto, verso, coteDevant;
  if (n === 2) {
    coteDevant = d > 0 ? 'droite' : 'gauche';
    recto = page(coteDevant);
    verso = pageNeuve(d > 0 ? ni : ni + 1, d > 0 ? 'gauche' : 'droite');
  } else {
    coteDevant = 'droite';
    recto = d > 0 ? page('droite') : pageNeuve(ni, 'droite');
    verso = pageNeuve(-1, 'gauche');
  }
  const r0 = dbl.getBoundingClientRect(), rp = page(coteDevant).getBoundingClientRect();
  // ce que la feuille découvre en tournant
  if (n === 2) recto.replaceWith(pageNeuve(d > 0 ? ni + 1 : ni, coteDevant));
  else if (d > 0) recto.replaceWith(pageNeuve(ni, 'droite'));
  const f = document.createElement('div');
  f.className = 'cl-feuille';
  f.innerHTML = '<div class="ff recto"></div><div class="ff verso"></div>';
  f.firstChild.appendChild(recto); f.lastChild.appendChild(verso);
  Object.assign(f.style, { left: (rp.left - r0.left) + 'px', top: (rp.top - r0.top) + 'px', width: rp.width + 'px', height: rp.height + 'px', transformOrigin: n === 2 && d < 0 ? 'calc(100% + var(--rw) / 2) 50%' : 'calc(var(--rw) / -2) 50%' });
  dbl.appendChild(f);
  remplirPochettes(dbl);
  const debut = n === 1 && d < 0 ? -180 : 0, fin = n === 2 && d < 0 ? 180 : (n === 1 && d < 0 ? 0 : -180);
  const duree = matchMedia('(prefers-reduced-motion: reduce)').matches ? 10 : 720;
  const opts = { duration: duree, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'forwards' };
  const kf = [{ transform: `rotateY(${debut}deg)` }, { transform: `rotateY(${fin}deg)` }];
  if (n === 1) { kf[0].opacity = d > 0 ? 1 : 0; kf.splice(1, 0, { transform: `rotateY(${(debut + fin) / 2}deg)`, opacity: 1 }); kf[2].opacity = d > 0 ? 0 : 1; }
  const a = f.animate(kf, opts);
  f.firstChild.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(.72)' }], opts);
  f.lastChild.animate([{ filter: 'brightness(.72)' }, { filter: 'brightness(1)' }], opts);
  try { await a.finished; } catch (e) { /* rien */ }
  // La feuille est posée : sa page rejoint le plat où elle est arrivée.
  if (n === 2) page(d > 0 ? 'gauche' : 'droite').replaceWith(verso);
  else if (d < 0) page('droite').replaceWith(recto);
  f.remove();
  CL.i = ni; CL.anim = false;
  if (tailleLivre() !== CL.taille) afficherDouble(); else { majNavClasseur(n); precharger(n); }
}
$('#clPrec').addEventListener('click', () => tourner(-1));
$('#clSuiv').addEventListener('click', () => tourner(1));
$('#clAller').addEventListener('change', e => { const k = e.target.value; if (!k) return; CL.i = Math.max(0, CL.pages.findIndex(p => p.k === k)); afficherDouble(); e.target.value = ''; });
const dansPochette = id => $(`#clDouble .cl-plat>.cl-page .poche>.c3[data-id="${CSS.escape(id)}"]`);
// La carte glisse vers le haut hors de sa poche (la partie encore dedans reste sous le
// plastique), puis elle vient en grand.
const SORTIE = -54;
$('#clDouble').addEventListener('click', async e => {
  const c3 = e.target.closest('.poche>.c3[data-id]'); if (!c3 || CL.anim || c3.classList.contains('sortie')) return;
  const depart = getComputedStyle(c3).transform;
  const a = c3.animate([{ transform: depart === 'none' ? 'translateY(0)' : depart }, { transform: `translateY(${SORTIE}%)` }], { duration: 300, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'forwards' });
  try { await a.finished; } catch (err) { return; }
  ouvrirLoupe(c3.dataset.id, CL.pages.flatMap(p => p.ids || []), c3, { poche: true, trouver: dansPochette });
});
brancherSurvol($('#clDouble'), 0);   // derrière le plastique, les cartes ne bougent pas ; seule leur brillance suit la souris
(function () {
  let x0 = null; const el = $('#clLivre');
  el.addEventListener('pointerdown', e => { x0 = e.pointerType === 'mouse' ? null : e.clientX; });
  el.addEventListener('pointerup', e => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 60) tourner(dx < 0 ? 1 : -1); });
})();

// ================= Toutes les cartes =================
// Regroupées par collection, avec une recherche et des filtres. Une carte touchée s'agrandit
// depuis sa place, et y revient quand on la referme.
const TC = { copier: null, obs: null, vis: null, liste: [] };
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
  TC.copier = r.a === 'copier' && S.series[r.b] && estVisible(S.series[r.b]) ? r.b : null;
  $('#tcCopier').hidden = !TC.copier;
  if (TC.copier) $('#tcCopierTxt').textContent = `Choisis la carte à copier dans « ${nomDe(S.series[TC.copier])} ».`;
  const co = $('#tcCollection'), v = co.value;
  co.innerHTML = '<option value="">Toutes les collections</option>' + collectionsOffertes().map(k => `<option value="${esc(k)}">${esc(nomDe(S.series[k]))}</option>`).join('');
  co.value = S.series[v] && !S.series[v].prepa ? v : '';
  filtrer();
}
function filtrer() {
  const q = sansAccents($('#tcRecherche').value.trim()), type = $('#tcType').value, th = $('#tcTheme').value, ra = $('#tcRarete').value, co = $('#tcCollection').value;
  ['#tcType', '#tcTheme', '#tcRarete', '#tcCollection'].forEach(s => $(s).classList.toggle('actif', !!$(s).value));
  const mots = q ? q.split(/\s+/) : [], groupes = [];
  let total = 0;
  collectionsOffertes().forEach(k => {
    if (co && co !== k) return;
    const s = S.series[k], num = numerosDe(s), l = [];
    cartesDe(s).forEach(c => {
      if (type && c.categorie !== type) return;
      if (th && !((c.categorie === 'moment' || c.categorie === 'theme') && c.theme === th)) return;
      if (ra === 'promo' ? !c.promo : (ra && c.rarete !== ra)) return;
      if (mots.length) { const t = texteCarte(c); if (!mots.every(m => t.includes(m))) return; }
      l.push({ c, num: num[c.id] || '' });
    });
    if (l.length) { groupes.push({ k, l }); total += l.length; }
  });
  TC.liste = groupes.flatMap(g => g.l.map(x => x.c.id));
  $('#tcCompte').textContent = `${total} carte${total > 1 ? 's' : ''}`;
  if (TC.obs) TC.obs.disconnect();
  if (TC.vis) TC.vis.disconnect();
  const meta = (c, num) => [num ? num.split(' · ').pop() : '', c.promo ? 'Promo' : (c.rarete && M.RAR[c.rarete] ? M.RAR[c.rarete].nom : '')].filter(Boolean).join(' · ');
  $('#tcContenu').innerHTML = total ? groupes.map(({ k, l }) => {
    const s = S.series[k], n = s.cartes.length;
    return `<section class="tc-groupe"><h2>${svgSymbole(symboleDe(s), 24)}<span>${esc(nomDe(s))}</span><small>${l.length < n ? `${l.length} sur ${n} cartes` : `${n} carte${n > 1 ? 's' : ''}`} · ${esc(dateLisible(dateDe(s)))}</small></h2><div class="tc-grille">` +
      l.map(({ c, num }) => `<div class="tc-carte" role="button" tabindex="0" data-id="${c.id}">${htmlCarte(c, '')}<div class="tc-nom">${esc(titreCarte(c))}</div><div class="tc-meta">${esc(meta(c, num))}</div></div>`).join('') + '</div></section>';
  }).join('') : `<div class="tc-vide">${toutesCartes().length ? 'Aucune carte ne correspond à ta recherche.' : 'Aucune carte pour l’instant.'}</div>`;
  // Les dessins arrivent quand les cartes approchent de l'écran ; seules les cartes visibles miroitent.
  TC.obs = new IntersectionObserver(entrees => entrees.forEach(en => {
    if (!en.isIntersecting) return;
    TC.obs.unobserve(en.target);
    const c = S.cartes[en.target.dataset.id];
    if (c) svgVignette(c).then(svg => { const v = en.target.querySelector('.c3-svg'); if (v) v.innerHTML = svg; });
  }), { root: $('#vCartes'), rootMargin: '500px' });
  TC.vis = new IntersectionObserver(entrees => entrees.forEach(en => { const c3 = en.target.querySelector('.c3'); if (c3) c3.classList.toggle('vivant', en.isIntersecting); }), { root: $('#vCartes') });
  $$('#tcContenu .tc-carte').forEach(b => { TC.obs.observe(b); TC.vis.observe(b); });
}
let filtreT = null;
['#tcType', '#tcTheme', '#tcRarete', '#tcCollection'].forEach(s => $(s).addEventListener('input', filtrer));
$('#tcRecherche').addEventListener('input', () => { clearTimeout(filtreT); filtreT = setTimeout(filtrer, 120); });
const dansGrille = id => $(`#tcContenu .c3[data-id="${CSS.escape(id)}"]`);
$('#tcContenu').addEventListener('click', e => {
  const b = e.target.closest('.tc-carte'); if (!b) return;
  if (TC.copier) {
    const k = TC.copier, id = copierCarte(b.dataset.id, k);
    if (id) { S.courant.serie = k; S.courant.carte = id; location.hash = '#/atelier/' + encodeURIComponent(k); toast(`Carte copiée dans « ${nomDe(S.series[k])} »`); }
    return;
  }
  ouvrirLoupe(b.dataset.id, TC.liste, b.querySelector('.c3'), { trouver: dansGrille });
});
brancherSurvol($('#tcContenu'), 14);
$('#tcCopierAnnuler').addEventListener('click', () => { location.hash = TC.copier ? '#/atelier/' + encodeURIComponent(TC.copier) : '#/cartes'; });

// ================= Loupe : une carte en grand =================
// La carte arrive depuis sa place (elle sort de sa pochette dans le classeur) et y retourne
// quand on ferme. Elle garde le même relief et les mêmes brillances que partout.
const L = { liste: [], i: 0, trouver: null, poche: false, jeton: 0 };
const c3Loupe = () => { const l = $$('#lCarte .c3:not(.part)'); return l[l.length - 1] || null; };
function marquerSortie(id) {
  $$('.c3.sortie').forEach(x => { x.classList.remove('sortie'); if (x.parentElement.classList.contains('poche')) x.getAnimations().forEach(a => a.cancel()); });
  const src = L.trouver && L.trouver(id); if (src) { relacher(src); src.classList.add('sortie'); }
}
function majInfoLoupe() {
  const id = L.liste[L.i], c = S.cartes[id]; if (!c) return;
  const s = serieDe(id), num = s ? (numerosDe(s)[id] || '') : '';
  $('#lInfo').innerHTML = `<b>${esc(titreCarte(c))}</b><span>${s ? svgSymbole(symboleDe(s), 15) + ' ' + esc(nomDe(s)) : ''}${num ? ' · ' + esc(num.split(' · ').pop()) : ''}</span>${L.liste.length > 1 ? `<span style="opacity:.7;font-size:12.5px">${L.i + 1} / ${L.liste.length}</span>` : ''}`;
  $('#lPrec').disabled = L.i <= 0; $('#lSuiv').disabled = L.i >= L.liste.length - 1;
}
async function ouvrirLoupe(id, liste, srcEl, o) {
  o = o || {};
  const c = S.cartes[id]; if (!c) return;
  L.liste = liste && liste.includes(id) ? liste.slice() : [id]; L.i = L.liste.indexOf(id);
  L.trouver = o.trouver || null; L.poche = !!o.poche;
  const j = ++L.jeton, lp = $('#loupe'), lc = $('#lCarte');
  lc.innerHTML = htmlCarte(c, '', { vivant: true });
  majInfoLoupe();
  document.body.classList.add('sans-defilement');
  montrerPlein(lp);
  const copie = srcEl ? copieDessin(srcEl.querySelector('.c3-svg')) : '';
  const svgP = svgVignette(c);
  if (copie && visibleA(srcEl.getBoundingClientRect())) {
    const petit = versRect(srcEl.getBoundingClientRect()), grand = versRect(lc.getBoundingClientRect());
    lc.classList.add('cache');
    marquerSortie(id);
    const vol = await voler(copie, petit, grand, false, false);
    const svg = await svgP;
    if (j === L.jeton) { lc.querySelector('.c3-svg').innerHTML = svg; lc.classList.remove('cache'); }
    await apresRendu(); vol.remove();
  } else {
    marquerSortie(id);
    const svg = await svgP;
    if (j === L.jeton) lc.querySelector('.c3-svg').innerHTML = svg;
  }
}
async function fermerLoupe(immediat) {
  const lp = $('#loupe'); if (lp.hidden) return;
  const j = ++L.jeton, lc = $('#lCarte'), c3 = c3Loupe();
  const src = !immediat && L.trouver && L.trouver(L.liste[L.i]);
  if (src && c3 && visibleA(src.getBoundingClientRect())) {
    const copie = copieDessin(c3.querySelector('.c3-svg')), grand = versRect(lc.getBoundingClientRect());
    let petit = versRect(src.getBoundingClientRect());
    if (L.poche) {
      // La carte revient au-dessus de sa poche, puis redescend dedans, sous le plastique.
      const m = new DOMMatrix(getComputedStyle(src).transform);
      petit = { left: petit.left - m.m41, top: petit.top - m.m42 + petit.height * SORTIE / 100, width: petit.width, height: petit.height };
    }
    // la copie part avec l'inclinaison qu'a la carte à cet instant (souris, doigt ou téléphone), sans à-coup
    const inn = c3.querySelector('.c3-in'), m3 = inn ? getComputedStyle(inn).transform : 'none';
    const incl = m3 && m3 !== 'none' ? `perspective(1100px) ${m3}` : '';
    lc.classList.add('cache');
    const fondu = cacherPlein(lp);
    const vol = await voler(copie, petit, grand, true, false, 'carte', incl);
    if (L.poche) {
      const descente = src.animate([{ transform: `translateY(${SORTIE}%)` }, { transform: 'translateY(0)' }], { duration: 380, easing: 'cubic-bezier(.3,.6,.3,1)' });
      src.getAnimations().filter(a => a !== descente).forEach(a => a.cancel());
    }
    src.classList.remove('sortie');
    await apresRendu(); vol.remove();
    await fondu;
  } else if (immediat) { lp.classList.remove('visible'); lp.hidden = true; }
  else await cacherPlein(lp);
  if (j !== L.jeton) return;
  lp.hidden = true; lp.classList.remove('visible');
  $$('.c3.sortie').forEach(x => x.classList.remove('sortie'));
  lc.innerHTML = ''; lc.classList.remove('cache');
  if ($('#ouverture').hidden) document.body.classList.remove('sans-defilement');
}
async function loupeAller(d) {
  const n = L.i + d; if (n < 0 || n >= L.liste.length) return;
  L.i = n;
  const j = ++L.jeton, id = L.liste[n], c = S.cartes[id]; if (!c) return;
  majInfoLoupe(); marquerSortie(id);
  const svg = await svgVignette(c);
  if (j !== L.jeton) return;
  const lc = $('#lCarte'), ancien = c3Loupe();
  lc.insertAdjacentHTML('beforeend', htmlCarte(c, svg, { vivant: true }));
  const nouveau = c3Loupe();
  if (ancien) { ancien.classList.add('part'); relacher(ancien); ancien.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-d * 70}px) rotate(${-d * 5}deg) scale(.94)`, opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).finished.then(() => ancien.remove(), () => ancien.remove()); }
  nouveau.animate([{ transform: `translateX(${d * 70}px) rotate(${d * 5}deg) scale(.94)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' });
}
$('#lPrec').addEventListener('click', () => loupeAller(-1));
$('#lSuiv').addEventListener('click', () => loupeAller(1));
$('#lFermer').addEventListener('click', () => fermerLoupe());
$('#loupe').addEventListener('click', e => { if (e.target === $('#loupe') || e.target.classList.contains('l-zone')) fermerLoupe(); });
brancherRelief($('#loupe'), c3Loupe, 18);
// Au téléphone : la carte en grand suit le gyroscope (la loupe d'abord, puis le booster).
Gyro.brancher(() => ($('#loupe').hidden ? null : c3Loupe()), 26);
Gyro.brancher(() => ($('#ouverture').hidden || O.occupe ? null : c3Dessus()), 24);
(function () {
  let x0 = null;
  $('#loupe').addEventListener('pointerdown', e => { x0 = e.clientX; });
  $('#loupe').addEventListener('pointerup', e => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 70 && e.pointerType !== 'mouse') loupeAller(dx < 0 ? 1 : -1); });
})();
$('#lModifier').addEventListener('click', () => {
  const id = L.liste[L.i], k = cleDe(id); if (!k) return;
  S.courant.serie = k; S.courant.carte = id; vue = 'recto'; ongletVoulu = 'carte';
  fermerLoupe(true); fermerOuverture(true);
  if (location.hash === '#/atelier/' + encodeURIComponent(k)) route(); else location.hash = '#/atelier/' + encodeURIComponent(k);
});
$('#lCopier').addEventListener('click', () => ouvrirCopier(L.liste[L.i]));

// ---- Copier une carte dans une collection ----
let cpId = null;
function ouvrirCopier(id) {
  cpId = id; const sienne = cleDe(id);
  $('#cpListe').innerHTML = collectionsVisibles().reverse().map(k => { const s = S.series[k], n = s.cartes.length; return `<button type="button" data-k="${esc(k)}">${svgSymbole(symboleDe(s), 22)}<span>${esc(nomDe(s))}${k === sienne ? ' (la sienne)' : ''}</span><small>${n} carte${n > 1 ? 's' : ''}</small></button>`; }).join('');
  $('#dlgCopier').showModal();
}
$('#cpListe').addEventListener('click', e => {
  const b = e.target.closest('[data-k]'); if (!b) return;
  const k = b.dataset.k, id = copierCarte(cpId, k);
  $('#dlgCopier').close();
  if (id) toast(`Carte copiée dans « ${nomDe(S.series[k])} »`, 'Ouvrir', () => { S.courant.serie = k; S.courant.carte = id; ongletVoulu = 'carte'; fermerLoupe(true); location.hash = '#/atelier/' + encodeURIComponent(k); });
  if (document.body.dataset.vue !== 'classeur' && document.body.dataset.vue !== 'cartes') rendreVue();
});
$('#cpAnnuler').addEventListener('click', () => $('#dlgCopier').close());

// ---- Clavier ----
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
  if (!$('#loupe').hidden) {
    if (e.key === 'Escape') fermerLoupe(); else if (e.key === 'ArrowRight') loupeAller(1); else if (e.key === 'ArrowLeft') loupeAller(-1);
    return;
  }
  if (!$('#ouverture').hidden) {
    if (e.key === 'Escape') fermerOuverture();
    else if ([' ', 'Enter', 'ArrowRight'].includes(e.key) && !(e.target.closest && e.target.closest('#oActions'))) { e.preventDefault(); if (O.etat !== 'fini') avancer(); }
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
$('#mTest').addEventListener('click', () => { $('#dlgMenu').close(); imprimerTest(); });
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
      migrer(S); toutesCartes().forEach(completer); for (const k in S.series) placerPanoramas(S.series[k]); normaliserImages(true); minis.clear();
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
      let n = 0, deja = 0, premiere = null;
      Object.keys(E.series).sort((a, b) => dateDe(E.series[a]).localeCompare(dateDe(E.series[b]))).forEach(k => {
        const src = E.series[k];
        let dk = src.type === 'mensuelle' ? collectionDuMois(src.annee, src.mois) : (S.series[k] ? k : null);
        if (!dk) { dk = src.type === 'mensuelle' ? nouvelleCle('mensuelle', src.annee, src.mois) : (k === 'themes' ? 'themes' : 'p' + uid()); S.series[dk] = Object.assign({}, src, { cartes: [] }); normaliserCollection(S.series[dk]); }
        const dest = S.series[dk];
        // Une carte thème déjà présente dans la collection n'est pas ajoutée une deuxième fois.
        const themes = new Set(cartesDe(dest).filter(c => c.categorie === 'theme').map(c => c.theme));
        src.cartes.forEach(old => {
          const c = E.cartes[old]; if (!c) return;
          if (c.categorie === 'theme') { if (themes.has(c.theme)) { deja++; return; } themes.add(c.theme); }
          const id = nouv[old]; c.id = id; if (c.evolueDe && nouv[c.evolueDe]) c.evolueDe = nouv[c.evolueDe];
          completer(c); S.cartes[id] = c; dest.cartes.push(id); n++;
          if (!premiere) premiere = dk;
        });
      });
      normaliserImages(false);
      sauver(); $('#dlgMenu').close(); rendreTout();
      alert((n ? n + (n > 1 ? ' cartes ajoutées.' : ' carte ajoutée.') : 'Aucune carte ajoutée.') + (deja ? ` ${deja} carte${deja > 1 ? 's' : ''} thème déjà présente${deja > 1 ? 's' : ''}.` : ''));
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
  const nomsVus = new Set();          // les prénoms vus dans les fichiers des autres appareils
  function fusionner(R) {
    if (R.nom && R.nom !== 'moi') nomsVus.add(R.nom);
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
      let k = S.courant.serie && S.series[S.courant.serie] && estVisible(S.series[S.courant.serie]) ? S.courant.serie : collectionsVisibles().pop();
      if (!k) { k = 'p' + uid(); S.series[k] = { type: 'perso', nom: 'Cartes à ranger', symbole: { id: 'cadeau' }, prefixe: 'À RANGER', date: aujourdhui(), booster: { titre: '', sousTitre: '', image: null }, cartes: [] }; }
      S.series[k].cartes.push(...orphelines);
    }
    for (const k in S.series) placerPanoramas(S.series[k]);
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
      pill.hidden = false; pill.classList.add('alerte'); pill.innerHTML = '☁<span class="long"> Se connecter</span>'; pill.title = 'Se connecter à Google pour synchroniser le classeur';
      ban.hidden = false; $('#banniereBtn').hidden = false;
      $('#banniereTxt').textContent = dossier ? 'Connecte-toi avec Google pour synchroniser le classeur partagé.' : 'Connecte-toi avec Google pour retrouver et partager vos cartes.';
      $('#pEtat').textContent = 'Pas connecté à Google Drive pour le moment.';
      $('#pConnecter').hidden = false; $('#pDossier').hidden = true;
    } else {
      ban.hidden = true; pill.hidden = false;
      pill.classList.toggle('alerte', !!erreur);
      pill.innerHTML = '☁<span class="long"> ' + esc(erreur || (dernierOk ? 'À jour' : 'Synchronisation…')) + '</span>';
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
    try {
      const u = await MemodexDrive.utilisateur();
      if (u && u.displayName) meta.nom = u.displayName.split(' ')[0];
      if (u && u.emailAddress) meta.email = u.emailAddress.toLowerCase();
    } catch (e) {}
    if (!meta.nom || meta.nom === 'moi') meta.nom = (prompt('Ton prénom (pour savoir qui a modifié le classeur) :') || '').trim() || 'moi';
    reclamerBrouillons();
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
  // Qui est connecté : son compte Google (adresse e-mail), sinon son prénom.
  function moi() {
    if (!meta) return null;
    const id = meta.email || (meta.nom && meta.nom !== 'moi' ? meta.nom : '');
    return id ? { id, nom: meta.nom && meta.nom !== 'moi' ? meta.nom : '' } : null;
  }
  const appareil = () => (meta ? meta.device : '');
  // Le prénom de l'autre personne du classeur, s'il est connu.
  function autre() {
    const m = meta && meta.nom;
    for (const n of nomsVus) if (n !== m) return n;
    for (const k in S.series) { const a = S.series[k].auteur; if (a && a.nom && a.nom !== m) return a.nom; }
    return '';
  }
  // Une collection créée avant la première connexion appartient à cet appareil :
  // dès que la personne est connue, elle devient la sienne.
  function reclamerBrouillons() {
    const m = moi(); if (!m) return;
    let n = 0;
    for (const k in S.series) { const s = S.series[k]; if (s.auteur && s.auteur.id === 'appareil:' + meta.device) { s.auteur = { id: m.id, nom: m.nom }; n++; } }
    if (n) sauver();
  }
  // Le partage est possible (en ligne, ou dossier branché pour les tests) : les nouvelles collections sont alors en préparation.
  const possible = () => enLigne || !!dossier;
  function apresSauvegarde() { if (!dossier || aConnecter) return; clearTimeout(minuterie); minuterie = setTimeout(() => lancer(false), 1200); }
  const connecte = () => !!dossier && !aConnecter;
  // pour les tests automatiques : brancher un dossier simulé
  window.__memodexPartage = { brancher: async h => { dossier = h; vus = {}; imagesPresentes = null; aConnecter = false; reclamerBrouillons(); return lancer(true); }, synchro: () => lancer(false), nom: n => { meta.nom = n; } };
  return { demarrer, apresSauvegarde, lireImage, connecte, majEtat, moi, appareil, possible, autre };
})();

// ================= Téléphone =================
// Le clavier : sa hauteur (--clavier) garde l'aperçu en petit au-dessus de lui.
if (window.visualViewport) {
  const vv = window.visualViewport;
  const majClavier = () => document.documentElement.style.setProperty('--clavier', Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) + 'px');
  vv.addEventListener('resize', majClavier); vv.addEventListener('scroll', majClavier);
}
// En portrait seulement, quand le navigateur le permet (application installée, plein écran) ;
// sinon, un message demande de tourner le téléphone.
try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(() => {}); } catch (e) { /* rien */ }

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
  for (const k in S.series) placerPanoramas(S.series[k]);   // panoramas remis en ordre (une citation n'en fait plus partie)
  normaliserImages(false);
  await Partage.demarrer();           // d'abord : savoir qui est là (collections en préparation)
  await route();
  $('#etat').textContent = 'Prêt';
  sauver();
  nettoyerImages();
})();
})();

// ================= Nouvelle version =================
// L'application installée sur le téléphone garde parfois l'ancienne version en mémoire. Au lancement
// et à chaque retour dans l'application, on regarde la version en ligne : si elle a changé, on
// recharge (une seule fois par version) avec une adresse neuve, que rien n'a encore gardé.
(() => {
  const meta = document.querySelector('meta[name="memodex-version"]');
  if (!meta || location.protocol === 'file:' || !window.fetch) return;
  const ici = meta.content;
  let enCours = false;
  async function verifier() {
    if (enCours) return; enCours = true;
    try {
      const r = await fetch(location.pathname + '?verif=' + Date.now(), { cache: 'no-store' });
      const m = r.ok && /<meta name="memodex-version" content="([^"]+)"/.exec(await r.text());
      if (m && m[1] !== ici && sessionStorage.getItem('memodex-maj') !== m[1]) {
        sessionStorage.setItem('memodex-maj', m[1]);
        location.replace(location.pathname + '?v=' + m[1] + location.hash);
      }
    } catch (e) { /* hors ligne : on garde la version présente */ }
    enCours = false;
  }
  verifier();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifier(); });
})();
