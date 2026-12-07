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
  return { svg: body, vb, warn: r.warn, fen: r.fen };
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
// Partout (booster, toutes les cartes, loupe, atelier), une carte a du relief : elle s'incline
// sous la souris ou le doigt, avec un très léger reflet de carton. L'effet dépend seulement de la
// rareté, il n'y a rien à choisir : peu commune (argent brossé sur la bordure), rare (éclat doré,
// bordure pailletée d'or), holo (la photo devient holographique), full art (nacre et gravure),
// secrète (faisceau de prisme et étoiles). À l'impression, rien : un film se pose ensuite.
const RARETES_FX = ['peu-commune', 'rare', 'holo', 'full-art', 'secrete'];
const rareteFx = c => (!c || c.categorie === 'theme' || !RARETES_FX.includes(c.rarete) ? '' : c.rarete);
// le type de mise en page : m = moment, a = atout, t = carte thème
const fenDe = c => (!c ? '' : c.categorie === 'moment' ? 'm' : c.categorie === 'theme' ? 't' : 'a');
const ETOILES_SVG = (() => {
  let s = '', g = 11;
  const alea = () => { g = (g * 9301 + 49297) % 233280; return g / 233280; };
  for (let i = 0; i < 16; i++) {
    const x = +(6 + alea() * 88).toFixed(1), y = +(5 + alea() * 130).toFixed(1), r = +(1.4 + alea() * 2.6).toFixed(1), d = (alea() * 2.8).toFixed(2);
    s += `<path d="M${x} ${f2(y - r)}Q${x} ${y} ${f2(x + r)} ${y}Q${x} ${y} ${x} ${f2(y + r)}Q${x} ${y} ${f2(x - r)} ${y}Q${x} ${y} ${x} ${f2(y - r)}z" style="animation-delay:-${d}s"/>`;
  }
  return `<svg class="c3-etoiles" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`;
  function f2(n) { return Math.round(n * 10) / 10; }
})();
function couchesFx(r) {
  if (!r) return '<div class="c3-fx c3-cadre c3-cc"><div class="c3-carton"></div></div>';   // carte simple : un léger reflet de carton
  let h = '<div class="c3-fx c3-cadre c3-cf"><div class="c3-foil"></div></div>';
  h += '<div class="c3-fx c3-cadre c3-cp"><div class="c3-pail"></div></div>';   // paillettes, stries ou gravure : chaque rareté a les siennes
  if (r === 'secrete') h += ETOILES_SVG;
  return h;
}
// Une carte vivante. svg peut être vide : il sera mis plus tard dans .c3-svg.
function htmlCarte(c, svg, o) {
  o = o || {};
  const r = o.r != null ? o.r : rareteFx(c);
  return `<div class="c3${o.vivant ? ' vivant' : ''}${o.cls ? ' ' + o.cls : ''}" data-r="${r}" data-fen="${fenDe(c)}"${c ? ` data-id="${esc(c.id)}"` : ''}${o.attrs || ''}><div class="c3-in"><div class="c3-svg">${svg || ''}</div>${couchesFx(r)}</div></div>`;
}
// Change la rareté affichée d'une carte vivante (atelier).
function majFx(el, r, c) {
  if (c !== undefined) el.dataset.fen = fenDe(c);
  if (el.dataset.r === r) return;
  el.dataset.r = r;
  const inn = el.querySelector('.c3-in');
  inn.querySelectorAll(':scope>.c3-fx,:scope>.c3-etoiles').forEach(x => x.remove());
  inn.insertAdjacentHTML('beforeend', couchesFx(r));
  el._couches = null;
}
const borne = v => Math.min(1, Math.max(0, v));
function incliner(el, x, y, force) {
  if (!el) return;
  force = force || 12;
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
// Le calque de lumière, agrandi, balaie la carte d'un bord à l'autre comme sous la souris ; les
// paillettes restent fixes et brillent plus quand la carte penche.
// (% du calque agrandi ; toujours une marge, pour que son bord n'entre jamais dans la carte)
const BALAYAGE = { 'peu-commune': 24, rare: 24, holo: 14, 'full-art': 24, secrete: 24, '': 18 };
const couchesDe = el => el._couches || (el._couches = { lum: [...el.querySelectorAll('.c3-foil,.c3-carton')], pail: el.querySelector('.c3-cp') });
function inclinerVite(el, x, y, force) {
  const inn = el && el.querySelector('.c3-in'); if (!inn) return;
  force = force || 12;
  if (!el.classList.contains('gyro')) { el.classList.add('gyro', 'actif'); el.style.setProperty('--o', '1'); el._couches = null; }
  inn.style.transform = `rotateY(${((x - 0.5) * force).toFixed(2)}deg) rotateX(${((0.5 - y) * force * 0.85).toFixed(2)}deg) scale(var(--sc,1))`;
  const a = BALAYAGE[el.dataset.r || ''] || 20, c = couchesDe(el);
  const t = `${((0.5 - x) * 2 * a).toFixed(2)}% ${((0.5 - y) * 2 * a).toFixed(2)}%`;
  for (const f of c.lum) f.style.translate = t;
  if (c.pail) c.pail.style.opacity = (0.3 + 0.6 * Math.min(1, Math.hypot(x - 0.5, y - 0.5) * 2.6)).toFixed(3);
}
function lacherVite(el) {
  if (!el || !el.classList.contains('gyro')) return;
  const inn = el.querySelector('.c3-in'); if (inn) inn.style.transform = '';
  const c = couchesDe(el);
  for (const f of c.lum) f.style.translate = '';
  if (c.pail) c.pail.style.opacity = '';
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
// Relief d'une grande carte (loupe, booster) : à la souris quand elle passe dessus,
// au doigt quand on glisse dessus. Un simple toucher reste un clic.
function brancherRelief(zone, trouver, force) {
  let doigt = null;
  const pres = (c, e) => { const r = c.getBoundingClientRect(), m = r.width * 0.18; return e.clientX > r.left - m && e.clientX < r.right + m && e.clientY > r.top - m && e.clientY < r.bottom + m; };
  zone.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { doigt = trouver(); if (doigt) { Gyro.doigt(true); versPointeur(doigt, e, force); } } });
  zone.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') { if (doigt) versPointeur(doigt, e, force); return; }
    const c = trouver(); if (!c) return;
    if (pres(c, e)) versPointeur(c, e, force); else relacher(c);
  });
  const fin = e => { if (e.pointerType !== 'mouse' && doigt) { relacher(doigt); doigt = null; Gyro.doigt(false); } };
  zone.addEventListener('pointerup', fin); zone.addEventListener('pointercancel', fin);
  zone.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') relacher(trouver()); });
}

// ================= Gyroscope (téléphone) =================
// Sur téléphone, pas de souris : c'est en inclinant le téléphone qu'on incline la carte en grand
// (loupe, booster, aperçu agrandi) et qu'on fait bouger ses reflets, comme si on tenait la carte.
// Le « tout droit » est la façon dont le téléphone est tenu quand la carte apparaît ; il suit
// ensuite doucement la main. Sur iPhone, l'autorisation est demandée une fois, au premier toucher.
const Gyro = (() => {
  const dispo = matchMedia('(hover: none) and (pointer: coarse)').matches && 'DeviceOrientationEvent' in window;
  const sources = [];               // [trouver, force], dans l'ordre de priorité
  let ecoute = false, refus = false, cible = null, force = 12, base = null, vide = 0, doigt = false;
  let voulu = null, actuel = null, boucle = 0, prec = 0;
  const borneG = v => Math.max(-0.5, Math.min(0.5, v));
  function trouverCible() { for (const [t, f] of sources) { const el = t(); if (el && el.isConnected) return [el, f]; } return null; }
  // Chaque mesure donne seulement la position voulue ; la carte la rejoint en douceur, image par image.
  function surOrientation(e) {
    if (e.beta == null || e.gamma == null) return;
    const c = doigt ? null : trouverCible();
    if (!c) { if (cible && !doigt) lacherVite(cible); cible = null; if (++vide > 150) arreter(); return; }
    vide = 0;
    const b = e.beta, g = e.gamma;
    if (c[0] !== cible) { if (cible) lacherVite(cible); cible = c[0]; force = c[1]; base = null; actuel = null; }
    // au premier relevé, ou après un saut (téléphone presque vertical), on repart de là ;
    // ensuite, le « tout droit » suit très doucement la façon de tenir le téléphone
    if (!base || Math.abs(g - base.g) > 70 || Math.abs(b - base.b) > 70) base = { b, g };
    base.b += (b - base.b) * 0.005; base.g += (g - base.g) * 0.005;
    voulu = { x: 0.5 + borneG((g - base.g) / 40), y: 0.5 + borneG((b - base.b) / 40) };
    if (!boucle) { prec = 0; boucle = requestAnimationFrame(animer); }
  }
  function animer(t) {
    boucle = 0;
    if (!cible || !voulu || !cible.isConnected) return;
    const dt = prec ? Math.min(50, t - prec) : 16; prec = t;
    const k = 1 - Math.exp(-dt / 70);
    if (!actuel) actuel = { x: 0.5, y: 0.5 };
    actuel.x += (voulu.x - actuel.x) * k; actuel.y += (voulu.y - actuel.y) * k;
    inclinerVite(cible, actuel.x, actuel.y, force);
    if (Math.abs(voulu.x - actuel.x) + Math.abs(voulu.y - actuel.y) > 0.0006) boucle = requestAnimationFrame(animer);
  }
  function lancer() { if (ecoute) return; ecoute = true; vide = 0; base = null; window.addEventListener('deviceorientation', surOrientation); }
  function arreter() { if (!ecoute) return; ecoute = false; window.removeEventListener('deviceorientation', surOrientation); if (cible) lacherVite(cible); cible = null; voulu = actuel = null; }
  function demander() {
    if (!dispo || refus) return;
    const D = window.DeviceOrientationEvent;
    if (typeof D.requestPermission === 'function') D.requestPermission().then(r => { if (r === 'granted') lancer(); else refus = true; }).catch(() => {});
    else lancer();
  }
  // Un toucher sur un booster ou une carte : c'est le moment de demander (il faut un geste).
  if (dispo) document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.etagere-booster,.poche,.tc-carte,#ouverture,#loupe,#apercu')) demander(); }, true);
  return { dispo, demander, brancher: (trouver, f) => sources.push([trouver, f]), doigt: v => { doigt = v; if (v) { cible = null; actuel = null; } } };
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
// d'abord de sa pochette par le haut (aller), ou y redescend à la fin (retour).
async function voler(html, petit, grand, retour, poche, genre) {
  const el = document.createElement('div');
  el.className = 'vole ' + (genre || 'carte'); el.innerHTML = html;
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
  const a = el.animate(kf, { duration: poche ? 720 : (genre === 'booster' ? 620 : 520), easing: poche ? 'linear' : 'cubic-bezier(.22,.7,.2,1)', fill: 'forwards' });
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

// Effet Holo : il brille sur la photo seulement. La place de la photo vient du dessin de la carte
// (attribut data-photo du svg) ; on la recopie en variables CSS sur la carte vivante.
function poserFenetre(svg) {
  const c3 = svg.closest('.c3'); if (!c3) return;
  const v = (svg.getAttribute('data-photo') || '').split(' ').map(Number), st = c3.style;
  if (v.length !== 4 || v.some(n => !isFinite(n))) { ['--fw', '--fh', '--fpx', '--fpy'].forEach(k => st.removeProperty(k)); return; }
  const vb = (svg.getAttribute('viewBox') || '0 0 504 704').split(/[\s,]+/).map(Number);
  const W = vb[2] || 504, H = vb[3] || 704, fw = v[2] / W, fh = v[3] / H, fx = (v[0] - (vb[0] || 0)) / W, fy = (v[1] - (vb[1] || 0)) / H;
  st.setProperty('--fw', (fw * 100).toFixed(2) + '%');
  st.setProperty('--fh', (fh * 100).toFixed(2) + '%');
  st.setProperty('--fpx', (fw < 0.999 ? fx / (1 - fw) * 100 : 0).toFixed(2) + '%');
  st.setProperty('--fpy', (fh < 0.999 ? fy / (1 - fh) * 100 : 0).toFixed(2) + '%');
}
new MutationObserver(ms => {
  for (const m of ms) for (const n of m.addedNodes) {
    if (n.nodeType !== 1) continue;
    if (n.matches('svg[data-photo]')) poserFenetre(n);
    else if (n.firstElementChild) n.querySelectorAll('svg[data-photo]').forEach(poserFenetre);
  }
}).observe(document.documentElement, { childList: true, subtree: true });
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
  majFx(ap, vue === 'recto' ? rareteFx(card) : '', card);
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
      majFx(c3, rareteFx(c));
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
// La photo (ou la phrase d'une citation) s'agrandit d'elle-même jusqu'au texte : plus de case à cocher.
function caseAgrandir() { return ''; }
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
  Gyro.brancher(() => (ap.classList.contains('grand') ? ap : null), 10);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && ap.classList.contains('grand')) { e.preventDefault(); reduire(); } });
  window.addEventListener('hashchange', () => { if (ap.classList.contains('grand')) reduire(); else majMiniApercu(); });
})();

// ================= Images d'exemple (« Nouvelle carte ») =================
// Des dessins originaux (style plat), un par type de carte, plus grands qu'une photo de carte :
// « cadre » (et « plein ») est la zone importante, que cadrerExemple place dans la partie visible
// de chaque mise en page. Généré par illus_exemples.py : ne pas modifier à la main.
const IMGS_EXEMPLE = (() => {
  const img = (svg, w, h, focus) => ({ img: { id: 'exemple', data: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), w, h, zoom: 1, ox: 0, oy: 0, filtre: '' }, cadre: focus.cadre || null, plein: focus.plein || focus.cadre || null });
  return {
    moment: img("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1200 1720\" width=\"1200\" height=\"1720\"><defs><linearGradient id=\"mur\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#F7DDBD\"/><stop offset=\"1\" stop-color=\"#F0C29A\"/></linearGradient><linearGradient id=\"bois\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#B9784A\"/><stop offset=\"1\" stop-color=\"#7E4A2B\"/></linearGradient><radialGradient id=\"halo\" cx=\"0.5\" cy=\"0.5\" r=\"0.5\"><stop offset=\"0\" stop-color=\"#FFF4D6\" stop-opacity=\"0.95\"/><stop offset=\"1\" stop-color=\"#FFF4D6\" stop-opacity=\"0\"/></radialGradient><pattern id=\"los\" width=\"90\" height=\"160\" patternUnits=\"userSpaceOnUse\"><g fill=\"#E9AE84\" fill-opacity=\"0.55\"><path d=\"M45 31L52 40L45 49L38 40Z\"/><path d=\"M0 111L7 120L0 129L-7 120Z\"/><path d=\"M90 111L97 120L90 129L83 120Z\"/></g></pattern></defs><rect width=\"1200\" height=\"1720\" fill=\"url(#mur)\"/><rect width=\"1200\" height=\"1720\" fill=\"url(#los)\"/><g transform=\"translate(0 -40)\"><rect x=\"70\" y=\"420\" width=\"300\" height=\"400\" rx=\"16\" fill=\"#8E5634\"/><rect x=\"88\" y=\"438\" width=\"264\" height=\"364\" rx=\"9\" fill=\"#2C3566\"/><path d=\"M220 438V802M88 620H352\" stroke=\"#8E5634\" stroke-width=\"14\"/><circle cx=\"300\" cy=\"500\" r=\"32\" fill=\"#FFF1C2\"/><circle cx=\"315\" cy=\"489\" r=\"27\" fill=\"#2C3566\"/><circle cx=\"198\" cy=\"756\" r=\"3.1\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"298\" cy=\"638\" r=\"2.7\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"100\" cy=\"499\" r=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"207\" cy=\"486\" r=\"3.6\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"222\" cy=\"744\" r=\"2.0\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"252\" cy=\"720\" r=\"2.9\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"148\" cy=\"559\" r=\"2.3\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"266\" cy=\"756\" r=\"3.7\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"210\" cy=\"759\" r=\"3.3\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"334\" cy=\"711\" r=\"2.1\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"242\" cy=\"761\" r=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"289\" cy=\"702\" r=\"3.7\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"328\" cy=\"682\" r=\"3.7\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"213\" cy=\"496\" r=\"2.1\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"299\" cy=\"639\" r=\"2.3\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"191\" cy=\"558\" r=\"2.9\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"241\" cy=\"748\" r=\"2.4\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"305\" cy=\"656\" r=\"2.0\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"236\" cy=\"776\" r=\"2.6\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"139\" cy=\"556\" r=\"2.7\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"118\" cy=\"490\" r=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><circle cx=\"277\" cy=\"725\" r=\"3.4\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/><rect x=\"840\" y=\"760\" width=\"300\" height=\"18\" rx=\"4\" fill=\"#8E5634\"/><path d=\"M870 778 l12 30 h10 l-6 -30Z M1110 778 l-12 30 h-10 l6 -30Z\" fill=\"#7A472B\"/><rect x=\"870\" y=\"610\" width=\"130\" height=\"150\" rx=\"8\" fill=\"#FFF4DA\" stroke=\"#C98F58\" stroke-width=\"10\"/><path d=\"M935 718.8C890.2 690 896.6 651.6 915.8 651.6C928.6 651.6 935 661.2 935 667.6C935 661.2 941.4 651.6 954.2 651.6C973.4 651.6 979.8 690 935 718.8Z\" fill=\"#E36E5B\" fill-opacity=\"1\"/><path d=\"M1036.1 707.3 H1093.9 L1087.1 760 H1042.9Z\" fill=\"#C1683F\"/><rect x=\"1032.7\" y=\"700.5\" width=\"64.6\" height=\"12\" rx=\"4\" fill=\"#C1683F\"/><path d=\"M1065 700.5 C1031.0 658.0 1005.5 675.0 1000.4 632.5 M1065 700.5 C1090.5 649.5 1119.4 658.0 1124.5 617.2 M1065 700.5 V607.0\" stroke=\"#4F8A5B\" stroke-width=\"7.6499999999999995\" fill=\"none\" stroke-linecap=\"round\"/><ellipse cx=\"1000.4\" cy=\"632.5\" rx=\"17.0\" ry=\"9.35\" fill=\"#5F9C69\" transform=\"rotate(-30 1000.4 632.5)\"/><ellipse cx=\"1124.5\" cy=\"617.2\" rx=\"17.0\" ry=\"9.35\" fill=\"#5F9C69\" transform=\"rotate(35 1124.5 617.2)\"/><ellipse cx=\"1065\" cy=\"601.9\" rx=\"10.2\" ry=\"17.0\" fill=\"#5F9C69\"/><path d=\"M-20 90 Q600.0 230 1220 90\" stroke=\"#5A4632\" stroke-width=\"3\" fill=\"none\"/><circle cx=\"19\" cy=\"116\" r=\"29\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"16\" y=\"97\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"19\" cy=\"116\" rx=\"9.0\" ry=\"12\" fill=\"#F2C94C\"/><ellipse cx=\"16\" cy=\"112\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"96\" cy=\"132\" r=\"29\" fill=\"#E36E5B\" fill-opacity=\"0.18\"/><rect x=\"93\" y=\"113\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"96\" cy=\"132\" rx=\"9.0\" ry=\"12\" fill=\"#E36E5B\"/><ellipse cx=\"93\" cy=\"128\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"174\" cy=\"145\" r=\"29\" fill=\"#4FA3A0\" fill-opacity=\"0.18\"/><rect x=\"171\" y=\"126\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"174\" cy=\"145\" rx=\"9.0\" ry=\"12\" fill=\"#4FA3A0\"/><ellipse cx=\"171\" cy=\"141\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"251\" cy=\"156\" r=\"29\" fill=\"#A98BC9\" fill-opacity=\"0.18\"/><rect x=\"248\" y=\"137\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"251\" cy=\"156\" rx=\"9.0\" ry=\"12\" fill=\"#A98BC9\"/><ellipse cx=\"248\" cy=\"152\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"329\" cy=\"165\" r=\"29\" fill=\"#E5873B\" fill-opacity=\"0.18\"/><rect x=\"326\" y=\"146\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"329\" cy=\"165\" rx=\"9.0\" ry=\"12\" fill=\"#E5873B\"/><ellipse cx=\"326\" cy=\"161\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"406\" cy=\"171\" r=\"29\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"403\" y=\"152\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"406\" cy=\"171\" rx=\"9.0\" ry=\"12\" fill=\"#F2C94C\"/><ellipse cx=\"403\" cy=\"167\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"484\" cy=\"176\" r=\"29\" fill=\"#E36E5B\" fill-opacity=\"0.18\"/><rect x=\"481\" y=\"157\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"484\" cy=\"176\" rx=\"9.0\" ry=\"12\" fill=\"#E36E5B\"/><ellipse cx=\"481\" cy=\"172\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"561\" cy=\"178\" r=\"29\" fill=\"#4FA3A0\" fill-opacity=\"0.18\"/><rect x=\"558\" y=\"159\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"561\" cy=\"178\" rx=\"9.0\" ry=\"12\" fill=\"#4FA3A0\"/><ellipse cx=\"558\" cy=\"174\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"639\" cy=\"178\" r=\"29\" fill=\"#A98BC9\" fill-opacity=\"0.18\"/><rect x=\"636\" y=\"159\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"639\" cy=\"178\" rx=\"9.0\" ry=\"12\" fill=\"#A98BC9\"/><ellipse cx=\"636\" cy=\"174\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"716\" cy=\"176\" r=\"29\" fill=\"#E5873B\" fill-opacity=\"0.18\"/><rect x=\"713\" y=\"157\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"716\" cy=\"176\" rx=\"9.0\" ry=\"12\" fill=\"#E5873B\"/><ellipse cx=\"713\" cy=\"172\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"794\" cy=\"171\" r=\"29\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"791\" y=\"152\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"794\" cy=\"171\" rx=\"9.0\" ry=\"12\" fill=\"#F2C94C\"/><ellipse cx=\"791\" cy=\"167\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"871\" cy=\"165\" r=\"29\" fill=\"#E36E5B\" fill-opacity=\"0.18\"/><rect x=\"868\" y=\"146\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"871\" cy=\"165\" rx=\"9.0\" ry=\"12\" fill=\"#E36E5B\"/><ellipse cx=\"868\" cy=\"161\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"949\" cy=\"156\" r=\"29\" fill=\"#4FA3A0\" fill-opacity=\"0.18\"/><rect x=\"946\" y=\"137\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"949\" cy=\"156\" rx=\"9.0\" ry=\"12\" fill=\"#4FA3A0\"/><ellipse cx=\"946\" cy=\"152\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"1026\" cy=\"145\" r=\"29\" fill=\"#A98BC9\" fill-opacity=\"0.18\"/><rect x=\"1023\" y=\"126\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"1026\" cy=\"145\" rx=\"9.0\" ry=\"12\" fill=\"#A98BC9\"/><ellipse cx=\"1023\" cy=\"141\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"1104\" cy=\"132\" r=\"29\" fill=\"#E5873B\" fill-opacity=\"0.18\"/><rect x=\"1101\" y=\"113\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"1104\" cy=\"132\" rx=\"9.0\" ry=\"12\" fill=\"#E5873B\"/><ellipse cx=\"1101\" cy=\"128\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"1181\" cy=\"116\" r=\"29\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"1178\" y=\"97\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"1181\" cy=\"116\" rx=\"9.0\" ry=\"12\" fill=\"#F2C94C\"/><ellipse cx=\"1178\" cy=\"112\" rx=\"2.6\" ry=\"4.2\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><path d=\"M-20 280 Q600.0 390 1220 280\" stroke=\"#5A4632\" stroke-width=\"3\" fill=\"none\"/><circle cx=\"24\" cy=\"304\" r=\"24\" fill=\"#4FA3A0\" fill-opacity=\"0.18\"/><rect x=\"21\" y=\"287\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"24\" cy=\"304\" rx=\"7.5\" ry=\"10\" fill=\"#4FA3A0\"/><ellipse cx=\"22\" cy=\"300\" rx=\"2.2\" ry=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"113\" cy=\"317\" r=\"24\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"110\" y=\"300\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"113\" cy=\"317\" rx=\"7.5\" ry=\"10\" fill=\"#F2C94C\"/><ellipse cx=\"110\" cy=\"313\" rx=\"2.2\" ry=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"201\" cy=\"328\" r=\"24\" fill=\"#E36E5B\" fill-opacity=\"0.18\"/><rect x=\"198\" y=\"311\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"201\" cy=\"328\" rx=\"7.5\" ry=\"10\" fill=\"#E36E5B\"/><ellipse cx=\"199\" cy=\"324\" rx=\"2.2\" ry=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"290\" cy=\"337\" r=\"24\" fill=\"#E5873B\" fill-opacity=\"0.18\"/><rect x=\"287\" y=\"320\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"290\" cy=\"337\" rx=\"7.5\" ry=\"10\" fill=\"#E5873B\"/><ellipse cx=\"288\" cy=\"333\" rx=\"2.2\" ry=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"379\" cy=\"344\" r=\"24\" fill=\"#A98BC9\" fill-opacity=\"0.18\"/><rect x=\"376\" y=\"327\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"379\" cy=\"344\" rx=\"7.5\" ry=\"10\" fill=\"#A98BC9\"/><ellipse cx=\"376\" cy=\"340\" rx=\"2.2\" ry=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"467\" cy=\"348\" r=\"24\" fill=\"#4FA3A0\" fill-opacity=\"0.18\"/><rect x=\"464\" y=\"331\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"467\" cy=\"348\" rx=\"7.5\" ry=\"10\" fill=\"#4FA3A0\"/><ellipse cx=\"465\" cy=\"344\" rx=\"2.2\" ry=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"556\" cy=\"351\" r=\"24\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"553\" y=\"334\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"556\" cy=\"351\" rx=\"7.5\" ry=\"10\" fill=\"#F2C94C\"/><ellipse cx=\"553\" cy=\"347\" rx=\"2.2\" ry=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"644\" cy=\"351\" r=\"24\" fill=\"#E36E5B\" fill-opacity=\"0.18\"/><rect x=\"641\" y=\"334\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"644\" cy=\"351\" rx=\"7.5\" ry=\"10\" fill=\"#E36E5B\"/><ellipse cx=\"642\" cy=\"347\" rx=\"2.2\" ry=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"733\" cy=\"348\" r=\"24\" fill=\"#E5873B\" fill-opacity=\"0.18\"/><rect x=\"730\" y=\"331\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"733\" cy=\"348\" rx=\"7.5\" ry=\"10\" fill=\"#E5873B\"/><ellipse cx=\"730\" cy=\"344\" rx=\"2.2\" ry=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"821\" cy=\"344\" r=\"24\" fill=\"#A98BC9\" fill-opacity=\"0.18\"/><rect x=\"818\" y=\"327\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"821\" cy=\"344\" rx=\"7.5\" ry=\"10\" fill=\"#A98BC9\"/><ellipse cx=\"819\" cy=\"340\" rx=\"2.2\" ry=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"910\" cy=\"337\" r=\"24\" fill=\"#4FA3A0\" fill-opacity=\"0.18\"/><rect x=\"907\" y=\"320\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"910\" cy=\"337\" rx=\"7.5\" ry=\"10\" fill=\"#4FA3A0\"/><ellipse cx=\"908\" cy=\"333\" rx=\"2.2\" ry=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"999\" cy=\"328\" r=\"24\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"996\" y=\"311\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"999\" cy=\"328\" rx=\"7.5\" ry=\"10\" fill=\"#F2C94C\"/><ellipse cx=\"996\" cy=\"324\" rx=\"2.2\" ry=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"1087\" cy=\"317\" r=\"24\" fill=\"#E36E5B\" fill-opacity=\"0.18\"/><rect x=\"1084\" y=\"300\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"1087\" cy=\"317\" rx=\"7.5\" ry=\"10\" fill=\"#E36E5B\"/><ellipse cx=\"1085\" cy=\"313\" rx=\"2.2\" ry=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"1176\" cy=\"304\" r=\"24\" fill=\"#E5873B\" fill-opacity=\"0.18\"/><rect x=\"1173\" y=\"287\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"1176\" cy=\"304\" rx=\"7.5\" ry=\"10\" fill=\"#E5873B\"/><ellipse cx=\"1173\" cy=\"300\" rx=\"2.2\" ry=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><rect x=\"0\" y=\"1010\" width=\"1200\" height=\"750\" fill=\"url(#bois)\"/><rect x=\"0\" y=\"1010\" width=\"1200\" height=\"16\" fill=\"#CF9466\"/><path d=\"M60 1080 Q130 1114 230 1094\" stroke=\"#6E3F22\" stroke-width=\"5\" fill=\"none\" stroke-opacity=\"0.45\"/><path d=\"M420 1150 Q490 1184 590 1164\" stroke=\"#6E3F22\" stroke-width=\"5\" fill=\"none\" stroke-opacity=\"0.45\"/><path d=\"M820 1090 Q890 1124 990 1104\" stroke=\"#6E3F22\" stroke-width=\"5\" fill=\"none\" stroke-opacity=\"0.45\"/><path d=\"M150 1260 Q220 1294 320 1274\" stroke=\"#6E3F22\" stroke-width=\"5\" fill=\"none\" stroke-opacity=\"0.45\"/><path d=\"M700 1320 Q770 1354 870 1334\" stroke=\"#6E3F22\" stroke-width=\"5\" fill=\"none\" stroke-opacity=\"0.45\"/><path d=\"M980 1230 Q1050 1264 1150 1244\" stroke=\"#6E3F22\" stroke-width=\"5\" fill=\"none\" stroke-opacity=\"0.45\"/><path d=\"M300 1420 Q370 1454 470 1434\" stroke=\"#6E3F22\" stroke-width=\"5\" fill=\"none\" stroke-opacity=\"0.45\"/><path d=\"M860 1480 Q930 1514 1030 1494\" stroke=\"#6E3F22\" stroke-width=\"5\" fill=\"none\" stroke-opacity=\"0.45\"/><path d=\"M100 1580 Q170 1614 270 1594\" stroke=\"#6E3F22\" stroke-width=\"5\" fill=\"none\" stroke-opacity=\"0.45\"/><path d=\"M560 1640 Q630 1674 730 1654\" stroke=\"#6E3F22\" stroke-width=\"5\" fill=\"none\" stroke-opacity=\"0.45\"/><ellipse cx=\"230\" cy=\"1150\" rx=\"150\" ry=\"34\" fill=\"#F4EEE2\"/><ellipse cx=\"230\" cy=\"1146\" rx=\"118\" ry=\"24\" fill=\"#FFFFFF\"/><circle cx=\"185\" cy=\"1130\" r=\"30\" fill=\"#D9A06E\"/><circle cx=\"177\" cy=\"1124\" r=\"5\" fill=\"#6E3F22\"/><circle cx=\"194\" cy=\"1134\" r=\"4.5\" fill=\"#6E3F22\"/><circle cx=\"187\" cy=\"1118\" r=\"3.5\" fill=\"#6E3F22\"/><circle cx=\"262\" cy=\"1134\" r=\"30\" fill=\"#D9A06E\"/><circle cx=\"254\" cy=\"1128\" r=\"5\" fill=\"#6E3F22\"/><circle cx=\"271\" cy=\"1138\" r=\"4.5\" fill=\"#6E3F22\"/><circle cx=\"264\" cy=\"1122\" r=\"3.5\" fill=\"#6E3F22\"/><circle cx=\"225\" cy=\"1112\" r=\"30\" fill=\"#D9A06E\"/><circle cx=\"217\" cy=\"1106\" r=\"5\" fill=\"#6E3F22\"/><circle cx=\"234\" cy=\"1116\" r=\"4.5\" fill=\"#6E3F22\"/><circle cx=\"227\" cy=\"1100\" r=\"3.5\" fill=\"#6E3F22\"/><circle cx=\"600\" cy=\"800\" r=\"420\" fill=\"url(#halo)\"/><rect x=\"590\" y=\"734\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#F2C94C\" transform=\"rotate(21 590 734)\"/><circle cx=\"539\" cy=\"704\" r=\"7.5\" fill=\"#4FA3A0\"/><circle cx=\"697\" cy=\"650\" r=\"7.1\" fill=\"#E36E5B\"/><rect x=\"770\" y=\"463\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#A98BC9\" transform=\"rotate(90 770 463)\"/><rect x=\"786\" y=\"508\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#F2C94C\" transform=\"rotate(101 786 508)\"/><circle cx=\"250\" cy=\"448\" r=\"7.9\" fill=\"#4FA3A0\"/><rect x=\"190\" y=\"669\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#E36E5B\" transform=\"rotate(172 190 669)\"/><rect x=\"513\" y=\"728\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#A98BC9\" transform=\"rotate(121 513 728)\"/><rect x=\"244\" y=\"972\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#F2C94C\" transform=\"rotate(80 244 972)\"/><circle cx=\"651\" cy=\"605\" r=\"7.1\" fill=\"#4FA3A0\"/><circle cx=\"440\" cy=\"616\" r=\"7.7\" fill=\"#E36E5B\"/><rect x=\"318\" y=\"915\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#A98BC9\" transform=\"rotate(85 318 915)\"/><circle cx=\"711\" cy=\"645\" r=\"6.6\" fill=\"#F2C94C\"/><rect x=\"207\" y=\"545\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#4FA3A0\" transform=\"rotate(81 207 545)\"/><circle cx=\"111\" cy=\"651\" r=\"6.6\" fill=\"#E36E5B\"/><rect x=\"1092\" y=\"602\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#A98BC9\" transform=\"rotate(79 1092 602)\"/><rect x=\"534\" y=\"890\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#F2C94C\" transform=\"rotate(81 534 890)\"/><rect x=\"345\" y=\"553\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#4FA3A0\" transform=\"rotate(134 345 553)\"/><circle cx=\"352\" cy=\"849\" r=\"7.9\" fill=\"#E36E5B\"/><circle cx=\"1061\" cy=\"902\" r=\"6.6\" fill=\"#A98BC9\"/><rect x=\"659\" y=\"433\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#F2C94C\" transform=\"rotate(58 659 433)\"/><circle cx=\"292\" cy=\"640\" r=\"6.9\" fill=\"#4FA3A0\"/><rect x=\"348\" y=\"956\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#E36E5B\" transform=\"rotate(1 348 956)\"/><circle cx=\"693\" cy=\"667\" r=\"8.0\" fill=\"#A98BC9\"/><rect x=\"553\" y=\"908\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#F2C94C\" transform=\"rotate(106 553 908)\"/><rect x=\"195\" y=\"864\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#4FA3A0\" transform=\"rotate(161 195 864)\"/><circle cx=\"86\" cy=\"506\" r=\"6.8\" fill=\"#E36E5B\"/><circle cx=\"773\" cy=\"907\" r=\"7.3\" fill=\"#A98BC9\"/><rect x=\"242\" y=\"441\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#F2C94C\" transform=\"rotate(15 242 441)\"/><rect x=\"640\" y=\"885\" width=\"14\" height=\"7\" rx=\"2\" fill=\"#4FA3A0\" transform=\"rotate(152 640 885)\"/><ellipse cx=\"470\" cy=\"1016\" rx=\"130\" ry=\"18\" fill=\"#6E3F22\" fill-opacity=\"0.35\"/><g transform=\"rotate(-9 470 1010)\"><path d=\"M352 770 C247 770 247 915 352 915\" stroke=\"#2F6E6A\" stroke-width=\"34\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M346 710 H594 V960 Q594 1010 546 1010 H394 Q346 1010 346 960Z\" fill=\"#3F8F8A\"/><path d=\"M346 710 H388 V978 Q368 975 355 960 Q346 946 346 928Z\" fill=\"#FFFFFF\" fill-opacity=\"0.16\"/><ellipse cx=\"470\" cy=\"710\" rx=\"124\" ry=\"31\" fill=\"#2F6E6A\"/><ellipse cx=\"470\" cy=\"714\" rx=\"106\" ry=\"21\" fill=\"#7B4A2E\"/><ellipse cx=\"470\" cy=\"718\" rx=\"88\" ry=\"13\" fill=\"#A36A43\"/><path d=\"M470 886.1C429.4 860 435.2 825.2 452.6 825.2C464.2 825.2 470 833.9 470 839.7C470 833.9 475.8 825.2 487.4 825.2C504.8 825.2 510.6 860 470 886.1Z\" fill=\"#FFFFFF\" fill-opacity=\"0.85\"/></g><ellipse cx=\"730\" cy=\"1016\" rx=\"130\" ry=\"18\" fill=\"#6E3F22\" fill-opacity=\"0.35\"/><g transform=\"rotate(9 730 1010)\"><path d=\"M848 770 C953 770 953 915 848 915\" stroke=\"#B8503F\" stroke-width=\"34\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M606 710 H854 V960 Q854 1010 806 1010 H654 Q606 1010 606 960Z\" fill=\"#E36E5B\"/><path d=\"M606 710 H648 V978 Q628 975 615 960 Q606 946 606 928Z\" fill=\"#FFFFFF\" fill-opacity=\"0.16\"/><ellipse cx=\"730\" cy=\"710\" rx=\"124\" ry=\"31\" fill=\"#B8503F\"/><ellipse cx=\"730\" cy=\"714\" rx=\"106\" ry=\"21\" fill=\"#7B4A2E\"/><ellipse cx=\"730\" cy=\"718\" rx=\"88\" ry=\"13\" fill=\"#A36A43\"/><circle cx=\"664\" cy=\"810\" r=\"10\" fill=\"#FFFFFF\" fill-opacity=\"0.8\"/><circle cx=\"718\" cy=\"792\" r=\"10\" fill=\"#FFFFFF\" fill-opacity=\"0.8\"/><circle cx=\"774\" cy=\"826\" r=\"10\" fill=\"#FFFFFF\" fill-opacity=\"0.8\"/><circle cx=\"692\" cy=\"880\" r=\"10\" fill=\"#FFFFFF\" fill-opacity=\"0.8\"/><circle cx=\"758\" cy=\"908\" r=\"10\" fill=\"#FFFFFF\" fill-opacity=\"0.8\"/><circle cx=\"808\" cy=\"862\" r=\"10\" fill=\"#FFFFFF\" fill-opacity=\"0.8\"/></g><path d=\"M550 636L506 611\" stroke=\"#F2B53C\" stroke-width=\"11\" stroke-linecap=\"round\"/><path d=\"M568 617L540 575\" stroke=\"#F2B53C\" stroke-width=\"11\" stroke-linecap=\"round\"/><path d=\"M592 608L585 558\" stroke=\"#F2B53C\" stroke-width=\"11\" stroke-linecap=\"round\"/><path d=\"M618 610L633 562\" stroke=\"#F2B53C\" stroke-width=\"11\" stroke-linecap=\"round\"/><path d=\"M640 623L675 587\" stroke=\"#F2B53C\" stroke-width=\"11\" stroke-linecap=\"round\"/><path d=\"M440 640 C405 590 478 562 444 512\" stroke=\"#FFFFFF\" stroke-width=\"13\" fill=\"none\" stroke-linecap=\"round\" stroke-opacity=\"0.85\"/><path d=\"M760 640 C795 590 722 562 756 512\" stroke=\"#FFFFFF\" stroke-width=\"13\" fill=\"none\" stroke-linecap=\"round\" stroke-opacity=\"0.85\"/><path d=\"M600 556C544 520 552 472 576 472C592 472 600 484 600 492C600 484 608 472 624 472C648 472 656 520 600 556Z\" fill=\"#E36E5B\" fill-opacity=\"1\"/><path d=\"M510 489.8C479.2 470 483.6 443.6 496.8 443.6C505.6 443.6 510 450.2 510 454.6C510 450.2 514.4 443.6 523.2 443.6C536.4 443.6 540.8 470 510 489.8Z\" fill=\"#F29A88\" fill-opacity=\"1\"/><path d=\"M692 477.6C658.4 456 663.2 427.2 677.6 427.2C687.2 427.2 692 434.4 692 439.2C692 434.4 696.8 427.2 706.4 427.2C720.8 427.2 725.6 456 692 477.6Z\" fill=\"#F2B53C\" fill-opacity=\"1\"/></g></svg>", 1200, 1720, {"cadre": [260, 400, 680, 600]}),
    personnage: img("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1200 1720\" width=\"1200\" height=\"1720\"><defs><pattern id=\"pap\" width=\"120\" height=\"120\" patternUnits=\"userSpaceOnUse\"><rect width=\"120\" height=\"120\" fill=\"#F2C9A0\"/><g fill=\"#E7AE80\"><circle cx=\"30\" cy=\"30\" r=\"9\"/><circle cx=\"90\" cy=\"90\" r=\"9\"/></g><g fill=\"#F7DCC0\"><circle cx=\"30\" cy=\"16\" r=\"5\"/><circle cx=\"44\" cy=\"30\" r=\"5\"/><circle cx=\"30\" cy=\"44\" r=\"5\"/><circle cx=\"16\" cy=\"30\" r=\"5\"/><circle cx=\"90\" cy=\"76\" r=\"5\"/><circle cx=\"104\" cy=\"90\" r=\"5\"/><circle cx=\"90\" cy=\"104\" r=\"5\"/><circle cx=\"76\" cy=\"90\" r=\"5\"/></g></pattern><radialGradient id=\"lum\" cx=\".7\" cy=\".3\" r=\".7\"><stop offset=\"0\" stop-color=\"#FFF6E2\" stop-opacity=\".85\"/><stop offset=\"1\" stop-color=\"#FFF6E2\" stop-opacity=\"0\"/></radialGradient><linearGradient id=\"tarte\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#E9A957\"/><stop offset=\"1\" stop-color=\"#B9702E\"/></linearGradient></defs><rect width=\"1200\" height=\"1720\" fill=\"url(#pap)\"/><rect width=\"1200\" height=\"1720\" fill=\"url(#lum)\"/><g transform=\"translate(0 -150)\"><rect x=\"780\" y=\"300\" width=\"300\" height=\"380\" rx=\"16\" fill=\"#FDF3DC\" stroke=\"#C98A5A\" stroke-width=\"16\"/><path d=\"M930 300V680M780 490H1080\" stroke=\"#C98A5A\" stroke-width=\"11\"/><path d=\"M825 345 l46 0\" stroke=\"#FFFFFF\" stroke-width=\"11\" stroke-linecap=\"round\" opacity=\".7\"/><path d=\"M758 288 Q826 460 780 700 L734 700 Q780 460 712 288 Z\" fill=\"#B8505A\"/><path d=\"M1102 288 Q1034 460 1080 700 L1126 700 Q1080 460 1148 288 Z\" fill=\"#B8505A\"/><rect x=\"660\" y=\"276\" width=\"510\" height=\"22\" rx=\"8\" fill=\"#8E5634\"/><rect x=\"96\" y=\"390\" width=\"170\" height=\"210\" rx=\"10\" fill=\"#FFF4DA\" stroke=\"#C98F58\" stroke-width=\"12\"/><path d=\"M181 530.6C133.4 500 140.2 459.2 160.6 459.2C174.2 459.2 181 469.4 181 476.2C181 469.4 187.8 459.2 201.4 459.2C221.8 459.2 228.6 500 181 530.6Z\" fill=\"#E98C86\" fill-opacity=\"1\"/><rect x=\"120\" y=\"660\" width=\"120\" height=\"96\" rx=\"8\" fill=\"#FFF4DA\" stroke=\"#C98F58\" stroke-width=\"10\"/><circle cx=\"180\" cy=\"708\" r=\"22\" fill=\"#F2B53C\"/><g transform=\"translate(150 240)\"><path d=\"M150 1260 Q160 900 450 860 Q740 900 750 1260 Z\" fill=\"#3E7E7A\"/><rect x=\"150\" y=\"1250\" width=\"600\" height=\"400\" fill=\"#3E7E7A\"/><path d=\"M380 880 L450 1060 L520 880 Q450 900 380 880 Z\" fill=\"#F6EAD6\"/><path d=\"M450 900 L450 1640\" stroke=\"#2F625F\" stroke-width=\"8\"/><rect x=\"405\" y=\"760\" width=\"90\" height=\"120\" rx=\"40\" fill=\"#E9B48F\"/><ellipse cx=\"450\" cy=\"600\" rx=\"190\" ry=\"215\" fill=\"#F1C3A0\"/><ellipse cx=\"262\" cy=\"625\" rx=\"30\" ry=\"44\" fill=\"#E9B48F\"/><ellipse cx=\"638\" cy=\"625\" rx=\"30\" ry=\"44\" fill=\"#E9B48F\"/><path d=\"M262 590 Q250 380 450 370 Q650 380 638 590 Q620 470 540 450 Q450 500 330 455 Q280 500 262 590 Z\" fill=\"#C9C6CF\"/><circle cx=\"450\" cy=\"345\" r=\"88\" fill=\"#BDB9C4\"/><path d=\"M395 330 Q450 290 505 330\" stroke=\"#A7A2B0\" stroke-width=\"10\" fill=\"none\"/><g fill=\"none\" stroke=\"#6A3E2A\" stroke-width=\"10\"><circle cx=\"372\" cy=\"610\" r=\"58\"/><circle cx=\"528\" cy=\"610\" r=\"58\"/><path d=\"M430 605 Q450 592 470 605\"/></g><path d=\"M345 612 Q372 590 399 612M501 612 Q528 590 555 612\" stroke=\"#4A2E22\" stroke-width=\"9\" fill=\"none\" stroke-linecap=\"round\"/><circle cx=\"330\" cy=\"690\" r=\"34\" fill=\"#E98C86\" opacity=\".45\"/><circle cx=\"570\" cy=\"690\" r=\"34\" fill=\"#E98C86\" opacity=\".45\"/><path d=\"M385 715 Q450 775 515 715\" stroke=\"#8A3B32\" stroke-width=\"12\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M320 520 Q370 500 410 520M490 520 Q530 500 580 520\" stroke=\"#A7A2B0\" stroke-width=\"9\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M190 1180 Q170 1040 236 948\" stroke=\"#3E7E7A\" stroke-width=\"74\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M710 1180 Q730 1040 664 948\" stroke=\"#3E7E7A\" stroke-width=\"74\" fill=\"none\" stroke-linecap=\"round\"/><ellipse cx=\"450\" cy=\"950\" rx=\"270\" ry=\"66\" fill=\"#D9D4CC\"/><ellipse cx=\"450\" cy=\"934\" rx=\"236\" ry=\"54\" fill=\"url(#tarte)\"/><g stroke=\"#F7D49A\" stroke-width=\"13\" stroke-linecap=\"round\"><path d=\"M290 918 L610 950\"/><path d=\"M322 956 L580 908\"/><path d=\"M450 886 L450 980\"/></g><ellipse cx=\"212\" cy=\"958\" rx=\"58\" ry=\"42\" fill=\"#F1C3A0\"/><ellipse cx=\"688\" cy=\"958\" rx=\"58\" ry=\"42\" fill=\"#F1C3A0\"/></g><path d=\"M330 885.2C290.8 860 296.4 826.4 313.2 826.4C324.4 826.4 330 834.8 330 840.4C330 834.8 335.6 826.4 346.8 826.4C363.6 826.4 369.2 860 330 885.2Z\" fill=\"#E36E5B\" fill-opacity=\"1\"/><path d=\"M880 849.8C849.2 830 853.6 803.6 866.8 803.6C875.6 803.6 880 810.2 880 814.6C880 810.2 884.4 803.6 893.2 803.6C906.4 803.6 910.8 830 880 849.8Z\" fill=\"#F2B53C\" fill-opacity=\"1\"/><path d=\"M400 448Q400 470 422 470Q400 470 400 492Q400 470 378 470Q400 470 400 448Z\" fill=\"#FFFFFF\" fill-opacity=\"1\"/><path d=\"M820 744Q820 760 836 760Q820 760 820 776Q820 760 804 760Q820 760 820 744Z\" fill=\"#FFFFFF\" fill-opacity=\"1\"/></g></svg>", 1200, 1720, {"cadre": [270, 320, 660, 760], "plein": [290, 320, 620, 760]}),
    objet: img("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1200 1720\" width=\"1200\" height=\"1720\"><defs><linearGradient id=\"fond\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#D3E9E3\"/><stop offset=\"1\" stop-color=\"#B3D8CF\"/></linearGradient><linearGradient id=\"table\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#F3D9A8\"/><stop offset=\"1\" stop-color=\"#DDB06E\"/></linearGradient><linearGradient id=\"verre\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#5D7FB0\"/><stop offset=\"0.5\" stop-color=\"#25335A\"/><stop offset=\"1\" stop-color=\"#0F1730\"/></linearGradient><linearGradient id=\"ciel\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#7FB8E8\"/><stop offset=\"1\" stop-color=\"#F7C98B\"/></linearGradient><radialGradient id=\"halo\" cx=\"0.5\" cy=\"0.5\" r=\"0.5\"><stop offset=\"0\" stop-color=\"#FFFFFF\" stop-opacity=\"0.75\"/><stop offset=\"1\" stop-color=\"#FFFFFF\" stop-opacity=\"0\"/></radialGradient><pattern id=\"pois\" width=\"90\" height=\"160\" patternUnits=\"userSpaceOnUse\"><g fill=\"#A6CFC5\" fill-opacity=\"0.8\"><circle cx=\"45\" cy=\"40\" r=\"6\"/><circle cx=\"0\" cy=\"120\" r=\"6\"/><circle cx=\"90\" cy=\"120\" r=\"6\"/></g></pattern></defs><rect width=\"1200\" height=\"1720\" fill=\"url(#fond)\"/><rect width=\"1200\" height=\"1720\" fill=\"url(#pois)\"/><g transform=\"translate(0 -80)\"><path d=\"M-10 330 Q600 470 1210 330\" stroke=\"#5A4632\" stroke-width=\"4\" fill=\"none\"/><g transform=\"rotate(-8 185.0 408.0)\"><rect x=\"124\" y=\"336\" width=\"130\" height=\"156.0\" rx=\"5\" fill=\"#000000\" fill-opacity=\"0.14\"/><rect x=\"120\" y=\"330\" width=\"130\" height=\"156.0\" rx=\"5\" fill=\"#FFFDF8\"/><rect x=\"131\" y=\"341\" width=\"108\" height=\"108\" fill=\"url(#ciel)\"/><circle cx=\"205.8\" cy=\"376.8\" r=\"15.6\" fill=\"#FFE9A8\"/><path d=\"M131 449 L169.4 397.6 L198.0 423.6 L217.5 408.0 L239 449Z\" fill=\"#5C7F6B\"/><rect x=\"175.0\" y=\"316\" width=\"20\" height=\"30\" rx=\"3\" fill=\"#E5873B\"/></g><g transform=\"rotate(5 445.0 458.0)\"><rect x=\"384\" y=\"386\" width=\"130\" height=\"156.0\" rx=\"5\" fill=\"#000000\" fill-opacity=\"0.14\"/><rect x=\"380\" y=\"380\" width=\"130\" height=\"156.0\" rx=\"5\" fill=\"#FFFDF8\"/><rect x=\"391\" y=\"391\" width=\"108\" height=\"108\" fill=\"url(#ciel)\"/><circle cx=\"465.8\" cy=\"426.8\" r=\"15.6\" fill=\"#FFE9A8\"/><path d=\"M391 499 L429.4 447.6 L458.0 473.6 L477.5 458.0 L499 499Z\" fill=\"#5C7F6B\"/><rect x=\"435.0\" y=\"366\" width=\"20\" height=\"30\" rx=\"3\" fill=\"#E5873B\"/></g><g transform=\"rotate(-4 755.0 458.0)\"><rect x=\"694\" y=\"386\" width=\"130\" height=\"156.0\" rx=\"5\" fill=\"#000000\" fill-opacity=\"0.14\"/><rect x=\"690\" y=\"380\" width=\"130\" height=\"156.0\" rx=\"5\" fill=\"#FFFDF8\"/><rect x=\"701\" y=\"391\" width=\"108\" height=\"108\" fill=\"url(#ciel)\"/><circle cx=\"775.8\" cy=\"426.8\" r=\"15.6\" fill=\"#FFE9A8\"/><path d=\"M701 499 L739.4 447.6 L768.0 473.6 L787.5 458.0 L809 499Z\" fill=\"#5C7F6B\"/><rect x=\"745.0\" y=\"366\" width=\"20\" height=\"30\" rx=\"3\" fill=\"#E5873B\"/></g><g transform=\"rotate(7 1015.0 413.0)\"><rect x=\"954\" y=\"341\" width=\"130\" height=\"156.0\" rx=\"5\" fill=\"#000000\" fill-opacity=\"0.14\"/><rect x=\"950\" y=\"335\" width=\"130\" height=\"156.0\" rx=\"5\" fill=\"#FFFDF8\"/><rect x=\"961\" y=\"346\" width=\"108\" height=\"108\" fill=\"url(#ciel)\"/><circle cx=\"1035.8\" cy=\"381.8\" r=\"15.6\" fill=\"#FFE9A8\"/><path d=\"M961 454 L999.4 402.6 L1028.0 428.6 L1047.5 413.0 L1069 454Z\" fill=\"#5C7F6B\"/><rect x=\"1005.0\" y=\"321\" width=\"20\" height=\"30\" rx=\"3\" fill=\"#E5873B\"/></g><rect x=\"0\" y=\"1030\" width=\"1200\" height=\"770\" fill=\"url(#table)\"/><rect x=\"0\" y=\"1030\" width=\"1200\" height=\"14\" fill=\"#F8E6C3\"/><circle cx=\"600\" cy=\"840\" r=\"400\" fill=\"url(#halo)\"/><g transform=\"rotate(-14 155.0 1212.0)\"><rect x=\"74\" y=\"1116\" width=\"170\" height=\"204.0\" rx=\"5\" fill=\"#000000\" fill-opacity=\"0.14\"/><rect x=\"70\" y=\"1110\" width=\"170\" height=\"204.0\" rx=\"5\" fill=\"#FFFDF8\"/><rect x=\"81\" y=\"1121\" width=\"148\" height=\"148\" fill=\"url(#ciel)\"/><circle cx=\"182.2\" cy=\"1171.2\" r=\"20.4\" fill=\"#FFE9A8\"/><path d=\"M81 1269 L134.6 1198.4 L172.0 1232.4 L197.5 1212.0 L229 1269Z\" fill=\"#5C7F6B\"/></g><g transform=\"rotate(11 1035.0 1222.0)\"><rect x=\"954\" y=\"1126\" width=\"170\" height=\"204.0\" rx=\"5\" fill=\"#000000\" fill-opacity=\"0.14\"/><rect x=\"950\" y=\"1120\" width=\"170\" height=\"204.0\" rx=\"5\" fill=\"#FFFDF8\"/><rect x=\"961\" y=\"1131\" width=\"148\" height=\"148\" fill=\"url(#ciel)\"/><circle cx=\"1062.2\" cy=\"1181.2\" r=\"20.4\" fill=\"#FFE9A8\"/><path d=\"M961 1279 L1014.6 1208.4 L1052.0 1242.4 L1077.5 1222.0 L1109 1279Z\" fill=\"#5C7F6B\"/></g><g transform=\"rotate(8 335.0 1360.0)\"><rect x=\"264\" y=\"1276\" width=\"150\" height=\"180.0\" rx=\"5\" fill=\"#000000\" fill-opacity=\"0.14\"/><rect x=\"260\" y=\"1270\" width=\"150\" height=\"180.0\" rx=\"5\" fill=\"#FFFDF8\"/><rect x=\"271\" y=\"1281\" width=\"128\" height=\"128\" fill=\"url(#ciel)\"/><circle cx=\"359.0\" cy=\"1324.0\" r=\"18.0\" fill=\"#FFE9A8\"/><path d=\"M271 1409 L317.0 1348.0 L350.0 1378.0 L372.5 1360.0 L399 1409Z\" fill=\"#5C7F6B\"/></g><ellipse cx=\"600\" cy=\"1040\" rx=\"290\" ry=\"24\" fill=\"#5C4A2E\" fill-opacity=\"0.25\"/><path d=\"M340 700 Q340 660 380 660 H820 Q860 660 860 700 V1005 Q860 1035 830 1035 H370 Q340 1035 340 1005Z\" fill=\"#F4EEE2\"/><path d=\"M340 700 Q340 660 380 660 H820 Q860 660 860 700 V795 H340Z\" fill=\"#3B3F4A\"/><rect x=\"340\" y=\"795\" width=\"520\" height=\"24\" fill=\"#E36E5B\"/><rect x=\"340\" y=\"819\" width=\"520\" height=\"17\" fill=\"#F2B53C\"/><path d=\"M340 975 H860 V1005 Q860 1035 830 1035 H370 Q340 1035 340 1005Z\" fill=\"#E2D8C6\"/><rect x=\"375\" y=\"686\" width=\"126\" height=\"74\" rx=\"10\" fill=\"#E8EDF2\"/><path d=\"M386 697 V749\" stroke=\"#C9D2DC\" stroke-width=\"3\"/><path d=\"M399 697 V749\" stroke=\"#C9D2DC\" stroke-width=\"3\"/><path d=\"M412 697 V749\" stroke=\"#C9D2DC\" stroke-width=\"3\"/><path d=\"M425 697 V749\" stroke=\"#C9D2DC\" stroke-width=\"3\"/><path d=\"M438 697 V749\" stroke=\"#C9D2DC\" stroke-width=\"3\"/><path d=\"M451 697 V749\" stroke=\"#C9D2DC\" stroke-width=\"3\"/><path d=\"M464 697 V749\" stroke=\"#C9D2DC\" stroke-width=\"3\"/><path d=\"M477 697 V749\" stroke=\"#C9D2DC\" stroke-width=\"3\"/><path d=\"M490 697 V749\" stroke=\"#C9D2DC\" stroke-width=\"3\"/><rect x=\"736\" y=\"688\" width=\"88\" height=\"58\" rx=\"12\" fill=\"#1C1F27\"/><rect x=\"748\" y=\"698\" width=\"64\" height=\"38\" rx=\"8\" fill=\"#4C6A92\"/><rect x=\"756\" y=\"704\" width=\"19\" height=\"11\" rx=\"4\" fill=\"#FFFFFF\" fill-opacity=\"0.55\"/><circle cx=\"814\" cy=\"880\" r=\"25\" fill=\"#E36E5B\"/><circle cx=\"814\" cy=\"876\" r=\"25\" fill=\"#F08A76\"/><circle cx=\"600\" cy=\"848\" r=\"156\" fill=\"#2A2D35\"/><circle cx=\"600\" cy=\"848\" r=\"137\" fill=\"#4A4F5C\"/><circle cx=\"600\" cy=\"848\" r=\"114\" fill=\"#1B1E25\"/><circle cx=\"600\" cy=\"848\" r=\"92\" fill=\"url(#verre)\"/><circle cx=\"600\" cy=\"848\" r=\"42\" fill=\"#0B1022\"/><ellipse cx=\"564\" cy=\"810\" rx=\"27\" ry=\"17\" fill=\"#FFFFFF\" fill-opacity=\"0.55\" transform=\"rotate(-35 564 810)\"/><circle cx=\"632\" cy=\"888\" r=\"8\" fill=\"#FFFFFF\" fill-opacity=\"0.35\"/><circle cx=\"726\" cy=\"848\" r=\"3.6\" fill=\"#6A7080\"/><circle cx=\"709\" cy=\"911\" r=\"3.6\" fill=\"#6A7080\"/><circle cx=\"663\" cy=\"957\" r=\"3.6\" fill=\"#6A7080\"/><circle cx=\"600\" cy=\"974\" r=\"3.6\" fill=\"#6A7080\"/><circle cx=\"537\" cy=\"957\" r=\"3.6\" fill=\"#6A7080\"/><circle cx=\"491\" cy=\"911\" r=\"3.6\" fill=\"#6A7080\"/><circle cx=\"474\" cy=\"848\" r=\"3.6\" fill=\"#6A7080\"/><circle cx=\"491\" cy=\"785\" r=\"3.6\" fill=\"#6A7080\"/><circle cx=\"537\" cy=\"739\" r=\"3.6\" fill=\"#6A7080\"/><circle cx=\"600\" cy=\"722\" r=\"3.6\" fill=\"#6A7080\"/><circle cx=\"663\" cy=\"739\" r=\"3.6\" fill=\"#6A7080\"/><circle cx=\"709\" cy=\"785\" r=\"3.6\" fill=\"#6A7080\"/><rect x=\"484\" y=\"1026\" width=\"232\" height=\"10\" rx=\"4\" fill=\"#2A2D35\"/><rect x=\"504\" y=\"1032\" width=\"192\" height=\"150\" fill=\"#FFFDF8\"/><rect x=\"518\" y=\"1046\" width=\"164\" height=\"122\" fill=\"url(#ciel)\"/><circle cx=\"632\" cy=\"1080\" r=\"16\" fill=\"#FFE9A8\"/><path d=\"M518 1168 L568 1108 L608 1142 L638 1120 L682 1168Z\" fill=\"#5C7F6B\"/><path d=\"M330 625.2C290.8 600 296.4 566.4 313.2 566.4C324.4 566.4 330 574.8 330 580.4C330 574.8 335.6 566.4 346.8 566.4C363.6 566.4 369.2 600 330 625.2Z\" fill=\"#E36E5B\" fill-opacity=\"1\"/><path d=\"M880 620.6C832.4 590 839.2 549.2 859.6 549.2C873.2 549.2 880 559.4 880 566.2C880 559.4 886.8 549.2 900.4 549.2C920.8 549.2 927.6 590 880 620.6Z\" fill=\"#F2B53C\" fill-opacity=\"1\"/><path d=\"M780 538C752 520 756 496 768 496C776 496 780 502 780 506C780 502 784 496 792 496C804 496 808 520 780 538Z\" fill=\"#E36E5B\" fill-opacity=\"0.8\"/><path d=\"M250 682Q250 700 268 700Q250 700 250 718Q250 700 232 700Q250 700 250 682Z\" fill=\"#FFFFFF\" fill-opacity=\"1\"/><path d=\"M950 702Q950 720 968 720Q950 720 950 738Q950 720 932 720Q950 720 950 702Z\" fill=\"#FFFFFF\" fill-opacity=\"1\"/><path d=\"M470 542Q470 560 488 560Q470 560 470 578Q470 560 452 560Q470 560 470 542Z\" fill=\"#FFFFFF\" fill-opacity=\"1\"/></g></svg>", 1200, 1720, {"cadre": [300, 420, 600, 560]}),
    lieu: img("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1200 1720\" width=\"1200\" height=\"1720\"><defs><linearGradient id=\"ciel\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#86BFEA\"/><stop offset=\"1\" stop-color=\"#D7ECF7\"/></linearGradient><linearGradient id=\"vitre\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#FFE7A8\"/><stop offset=\"1\" stop-color=\"#F6B867\"/></linearGradient><linearGradient id=\"sol\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#CFC6BB\"/><stop offset=\"1\" stop-color=\"#A89E92\"/></linearGradient><pattern id=\"brique\" width=\"120\" height=\"68\" patternUnits=\"userSpaceOnUse\"><rect width=\"120\" height=\"68\" fill=\"#E7CBA0\"/><rect x=\"6\" y=\"8\" width=\"56\" height=\"20\" rx=\"3\" fill=\"#DDB98A\"/><rect x=\"66\" y=\"42\" width=\"56\" height=\"20\" rx=\"3\" fill=\"#DDB98A\"/><rect x=\"-54\" y=\"42\" width=\"56\" height=\"20\" rx=\"3\" fill=\"#DDB98A\"/></pattern></defs><rect width=\"1200\" height=\"1720\" fill=\"url(#ciel)\"/><g fill=\"#FFFFFF\" fill-opacity=\"0.9\"><ellipse cx=\"200\" cy=\"120\" rx=\"104.50000000000001\" ry=\"39.6\"/><circle cx=\"164.8\" cy=\"93.6\" r=\"41.800000000000004\"/><circle cx=\"233.0\" cy=\"87.0\" r=\"50.6\"/></g><g fill=\"#FFFFFF\" fill-opacity=\"0.9\"><ellipse cx=\"930\" cy=\"170\" rx=\"85.5\" ry=\"32.4\"/><circle cx=\"901.2\" cy=\"148.4\" r=\"34.2\"/><circle cx=\"957.0\" cy=\"143.0\" r=\"41.4\"/></g><path d=\"M40 300 L600 230 L1160 300Z\" fill=\"#B8604A\"/><rect x=\"60\" y=\"296\" width=\"1080\" height=\"890\" fill=\"url(#brique)\"/><rect x=\"60\" y=\"296\" width=\"1080\" height=\"34\" fill=\"#C98F58\"/><rect x=\"146\" y=\"380\" width=\"38\" height=\"170\" fill=\"#4FA3A0\"/><rect x=\"356\" y=\"380\" width=\"38\" height=\"170\" fill=\"#4FA3A0\"/><rect x=\"186\" y=\"380\" width=\"168\" height=\"170\" fill=\"#FFF4DA\"/><rect x=\"196\" y=\"390\" width=\"148\" height=\"150\" fill=\"#5F7FA8\"/><path d=\"M270 390V540M196 465H344\" stroke=\"#FFF4DA\" stroke-width=\"9\"/><rect x=\"206\" y=\"400\" width=\"40\" height=\"16\" rx=\"6\" fill=\"#FFFFFF\" fill-opacity=\"0.45\"/><rect x=\"174\" y=\"550\" width=\"192\" height=\"26\" rx=\"5\" fill=\"#8E5634\"/><circle cx=\"192\" cy=\"547\" r=\"15\" fill=\"#E36E5B\"/><circle cx=\"224\" cy=\"547\" r=\"15\" fill=\"#F2B53C\"/><circle cx=\"256\" cy=\"547\" r=\"15\" fill=\"#E36E5B\"/><circle cx=\"288\" cy=\"547\" r=\"15\" fill=\"#F29A88\"/><circle cx=\"320\" cy=\"547\" r=\"15\" fill=\"#F2B53C\"/><circle cx=\"352\" cy=\"547\" r=\"15\" fill=\"#E36E5B\"/><rect x=\"476\" y=\"380\" width=\"38\" height=\"170\" fill=\"#4FA3A0\"/><rect x=\"686\" y=\"380\" width=\"38\" height=\"170\" fill=\"#4FA3A0\"/><rect x=\"516\" y=\"380\" width=\"168\" height=\"170\" fill=\"#FFF4DA\"/><rect x=\"526\" y=\"390\" width=\"148\" height=\"150\" fill=\"#5F7FA8\"/><path d=\"M600 390V540M526 465H674\" stroke=\"#FFF4DA\" stroke-width=\"9\"/><rect x=\"536\" y=\"400\" width=\"40\" height=\"16\" rx=\"6\" fill=\"#FFFFFF\" fill-opacity=\"0.45\"/><rect x=\"504\" y=\"550\" width=\"192\" height=\"26\" rx=\"5\" fill=\"#8E5634\"/><circle cx=\"522\" cy=\"547\" r=\"15\" fill=\"#E36E5B\"/><circle cx=\"554\" cy=\"547\" r=\"15\" fill=\"#F2B53C\"/><circle cx=\"586\" cy=\"547\" r=\"15\" fill=\"#E36E5B\"/><circle cx=\"618\" cy=\"547\" r=\"15\" fill=\"#F29A88\"/><circle cx=\"650\" cy=\"547\" r=\"15\" fill=\"#F2B53C\"/><circle cx=\"682\" cy=\"547\" r=\"15\" fill=\"#E36E5B\"/><rect x=\"806\" y=\"380\" width=\"38\" height=\"170\" fill=\"#4FA3A0\"/><rect x=\"1016\" y=\"380\" width=\"38\" height=\"170\" fill=\"#4FA3A0\"/><rect x=\"846\" y=\"380\" width=\"168\" height=\"170\" fill=\"#FFF4DA\"/><rect x=\"856\" y=\"390\" width=\"148\" height=\"150\" fill=\"#5F7FA8\"/><path d=\"M930 390V540M856 465H1004\" stroke=\"#FFF4DA\" stroke-width=\"9\"/><rect x=\"866\" y=\"400\" width=\"40\" height=\"16\" rx=\"6\" fill=\"#FFFFFF\" fill-opacity=\"0.45\"/><rect x=\"834\" y=\"550\" width=\"192\" height=\"26\" rx=\"5\" fill=\"#8E5634\"/><circle cx=\"852\" cy=\"547\" r=\"15\" fill=\"#E36E5B\"/><circle cx=\"884\" cy=\"547\" r=\"15\" fill=\"#F2B53C\"/><circle cx=\"916\" cy=\"547\" r=\"15\" fill=\"#E36E5B\"/><circle cx=\"948\" cy=\"547\" r=\"15\" fill=\"#F29A88\"/><circle cx=\"980\" cy=\"547\" r=\"15\" fill=\"#F2B53C\"/><circle cx=\"1012\" cy=\"547\" r=\"15\" fill=\"#E36E5B\"/><path d=\"M80 640 H1120 L1160 740 H40Z\" fill=\"#E36E5B\"/><path d=\"M80 640 H132 L137 740 H85Z\" fill=\"#FFF4DA\"/><path d=\"M184 640 H236 L249 740 H197Z\" fill=\"#FFF4DA\"/><path d=\"M288 640 H340 L361 740 H309Z\" fill=\"#FFF4DA\"/><path d=\"M392 640 H444 L473 740 H421Z\" fill=\"#FFF4DA\"/><path d=\"M496 640 H548 L585 740 H533Z\" fill=\"#FFF4DA\"/><path d=\"M600 640 H652 L697 740 H645Z\" fill=\"#FFF4DA\"/><path d=\"M704 640 H756 L809 740 H757Z\" fill=\"#FFF4DA\"/><path d=\"M808 640 H860 L921 740 H869Z\" fill=\"#FFF4DA\"/><path d=\"M912 640 H964 L1033 740 H981Z\" fill=\"#FFF4DA\"/><path d=\"M1016 640 H1068 L1145 740 H1093Z\" fill=\"#FFF4DA\"/><path d=\"M40 740 a56 38 0 0 0 112 0Z\" fill=\"#E36E5B\"/><path d=\"M152 740 a56 38 0 0 0 112 0Z\" fill=\"#FFF4DA\"/><path d=\"M264 740 a56 38 0 0 0 112 0Z\" fill=\"#E36E5B\"/><path d=\"M376 740 a56 38 0 0 0 112 0Z\" fill=\"#FFF4DA\"/><path d=\"M488 740 a56 38 0 0 0 112 0Z\" fill=\"#E36E5B\"/><path d=\"M600 740 a56 38 0 0 0 112 0Z\" fill=\"#FFF4DA\"/><path d=\"M712 740 a56 38 0 0 0 112 0Z\" fill=\"#E36E5B\"/><path d=\"M824 740 a56 38 0 0 0 112 0Z\" fill=\"#FFF4DA\"/><path d=\"M936 740 a56 38 0 0 0 112 0Z\" fill=\"#E36E5B\"/><path d=\"M1048 740 a56 38 0 0 0 112 0Z\" fill=\"#FFF4DA\"/><path d=\"M80 790 Q600.0 826 1120 790\" stroke=\"#5A4632\" stroke-width=\"3\" fill=\"none\"/><circle cx=\"109\" cy=\"806\" r=\"19\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"106\" y=\"791\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"109\" cy=\"806\" rx=\"6.0\" ry=\"8\" fill=\"#F2C94C\"/><ellipse cx=\"107\" cy=\"802\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"167\" cy=\"809\" r=\"19\" fill=\"#FFFFFF\" fill-opacity=\"0.18\"/><rect x=\"164\" y=\"794\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"167\" cy=\"809\" rx=\"6.0\" ry=\"8\" fill=\"#FFFFFF\"/><ellipse cx=\"165\" cy=\"805\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"224\" cy=\"813\" r=\"19\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"221\" y=\"798\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"224\" cy=\"813\" rx=\"6.0\" ry=\"8\" fill=\"#F2C94C\"/><ellipse cx=\"222\" cy=\"809\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"282\" cy=\"815\" r=\"19\" fill=\"#E5873B\" fill-opacity=\"0.18\"/><rect x=\"279\" y=\"800\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"282\" cy=\"815\" rx=\"6.0\" ry=\"8\" fill=\"#E5873B\"/><ellipse cx=\"280\" cy=\"811\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"340\" cy=\"818\" r=\"19\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"337\" y=\"802\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"340\" cy=\"818\" rx=\"6.0\" ry=\"8\" fill=\"#F2C94C\"/><ellipse cx=\"338\" cy=\"814\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"398\" cy=\"819\" r=\"19\" fill=\"#FFFFFF\" fill-opacity=\"0.18\"/><rect x=\"395\" y=\"804\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"398\" cy=\"819\" rx=\"6.0\" ry=\"8\" fill=\"#FFFFFF\"/><ellipse cx=\"396\" cy=\"815\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"456\" cy=\"821\" r=\"19\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"453\" y=\"806\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"456\" cy=\"821\" rx=\"6.0\" ry=\"8\" fill=\"#F2C94C\"/><ellipse cx=\"454\" cy=\"817\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"513\" cy=\"821\" r=\"19\" fill=\"#E5873B\" fill-opacity=\"0.18\"/><rect x=\"510\" y=\"806\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"513\" cy=\"821\" rx=\"6.0\" ry=\"8\" fill=\"#E5873B\"/><ellipse cx=\"511\" cy=\"817\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"571\" cy=\"822\" r=\"19\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"568\" y=\"807\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"571\" cy=\"822\" rx=\"6.0\" ry=\"8\" fill=\"#F2C94C\"/><ellipse cx=\"569\" cy=\"818\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"629\" cy=\"822\" r=\"19\" fill=\"#FFFFFF\" fill-opacity=\"0.18\"/><rect x=\"626\" y=\"807\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"629\" cy=\"822\" rx=\"6.0\" ry=\"8\" fill=\"#FFFFFF\"/><ellipse cx=\"627\" cy=\"818\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"687\" cy=\"822\" r=\"19\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"684\" y=\"806\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"687\" cy=\"822\" rx=\"6.0\" ry=\"8\" fill=\"#F2C94C\"/><ellipse cx=\"685\" cy=\"818\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"744\" cy=\"821\" r=\"19\" fill=\"#E5873B\" fill-opacity=\"0.18\"/><rect x=\"741\" y=\"806\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"744\" cy=\"821\" rx=\"6.0\" ry=\"8\" fill=\"#E5873B\"/><ellipse cx=\"742\" cy=\"817\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"802\" cy=\"819\" r=\"19\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"799\" y=\"804\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"802\" cy=\"819\" rx=\"6.0\" ry=\"8\" fill=\"#F2C94C\"/><ellipse cx=\"800\" cy=\"815\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"860\" cy=\"818\" r=\"19\" fill=\"#FFFFFF\" fill-opacity=\"0.18\"/><rect x=\"857\" y=\"802\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"860\" cy=\"818\" rx=\"6.0\" ry=\"8\" fill=\"#FFFFFF\"/><ellipse cx=\"858\" cy=\"814\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"918\" cy=\"815\" r=\"19\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"915\" y=\"800\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"918\" cy=\"815\" rx=\"6.0\" ry=\"8\" fill=\"#F2C94C\"/><ellipse cx=\"916\" cy=\"811\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"976\" cy=\"813\" r=\"19\" fill=\"#E5873B\" fill-opacity=\"0.18\"/><rect x=\"973\" y=\"798\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"976\" cy=\"813\" rx=\"6.0\" ry=\"8\" fill=\"#E5873B\"/><ellipse cx=\"974\" cy=\"809\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"1033\" cy=\"810\" r=\"19\" fill=\"#F2C94C\" fill-opacity=\"0.18\"/><rect x=\"1030\" y=\"794\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"1033\" cy=\"810\" rx=\"6.0\" ry=\"8\" fill=\"#F2C94C\"/><ellipse cx=\"1031\" cy=\"806\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><circle cx=\"1091\" cy=\"806\" r=\"19\" fill=\"#FFFFFF\" fill-opacity=\"0.18\"/><rect x=\"1088\" y=\"791\" width=\"6\" height=\"8\" rx=\"1.5\" fill=\"#5A4632\"/><ellipse cx=\"1091\" cy=\"806\" rx=\"6.0\" ry=\"8\" fill=\"#FFFFFF\"/><ellipse cx=\"1089\" cy=\"802\" rx=\"1.8\" ry=\"2.8\" fill=\"#FFFFFF\" fill-opacity=\"0.6\"/><rect x=\"100\" y=\"820\" width=\"640\" height=\"340\" rx=\"8\" fill=\"#6E3F22\"/><rect x=\"120\" y=\"840\" width=\"600\" height=\"300\" rx=\"5\" fill=\"url(#vitre)\"/><path d=\"M120 975 H720\" stroke=\"#6E3F22\" stroke-width=\"10\"/><rect x=\"138\" y=\"1072\" width=\"564\" height=\"68\" fill=\"#B9784A\"/><rect x=\"138\" y=\"1072\" width=\"564\" height=\"10\" fill=\"#D9A06E\"/><path d=\"M168 1042 H212 V1060 Q212 1072 200 1072 H180 Q168 1072 168 1060Z\" fill=\"#FFFFFF\"/><path d=\"M212 1047 a8 8 0 0 1 0 16\" stroke=\"#FFFFFF\" stroke-width=\"5\" fill=\"none\"/><path d=\"M240 1042 H284 V1060 Q284 1072 272 1072 H252 Q240 1072 240 1060Z\" fill=\"#FFFFFF\"/><path d=\"M284 1047 a8 8 0 0 1 0 16\" stroke=\"#FFFFFF\" stroke-width=\"5\" fill=\"none\"/><path d=\"M312 1042 H356 V1060 Q356 1072 344 1072 H324 Q312 1072 312 1060Z\" fill=\"#FFFFFF\"/><path d=\"M356 1047 a8 8 0 0 1 0 16\" stroke=\"#FFFFFF\" stroke-width=\"5\" fill=\"none\"/><path d=\"M470 1072 V1028 a50 50 0 0 1 100 0 V1072Z\" fill=\"#FFFFFF\" fill-opacity=\"0.5\"/><path d=\"M486 1072 V1050 H554 V1072Z\" fill=\"#E7A2B4\"/><circle cx=\"520\" cy=\"990\" r=\"8\" fill=\"#FFFFFF\" fill-opacity=\"0.8\"/><rect x=\"630\" y=\"1030\" width=\"42\" height=\"42\" rx=\"5\" fill=\"#C1683F\"/><path d=\"M651 1030 C630 990 612 1004 620 976 M651 1030 C668 986 688 996 683 968 M651 1030 V978\" stroke=\"#4F8A5B\" stroke-width=\"8\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M140 900 l22 -22 M178 902 l36 -36 M560 892 l28 -28\" stroke=\"#FFFFFF\" stroke-width=\"8\" stroke-linecap=\"round\" stroke-opacity=\"0.6\"/><rect x=\"800\" y=\"820\" width=\"290\" height=\"366\" rx=\"8\" fill=\"#6E3F22\"/><rect x=\"820\" y=\"840\" width=\"250\" height=\"346\" rx=\"5\" fill=\"#3F8F8A\"/><circle cx=\"945\" cy=\"945\" r=\"64\" fill=\"url(#vitre)\"/><path d=\"M945 881V1009M881 945H1009\" stroke=\"#3F8F8A\" stroke-width=\"7\"/><circle cx=\"1040\" cy=\"1060\" r=\"10\" fill=\"#F2B53C\"/><rect x=\"820\" y=\"1100\" width=\"250\" height=\"16\" fill=\"#2F6E6A\"/><rect x=\"0\" y=\"1186\" width=\"1200\" height=\"534\" fill=\"url(#sol)\"/><path d=\"M100 1186 L-20 1720\" stroke=\"#9E9488\" stroke-width=\"3\"/><path d=\"M270 1186 L150 1720\" stroke=\"#9E9488\" stroke-width=\"3\"/><path d=\"M440 1186 L320 1720\" stroke=\"#9E9488\" stroke-width=\"3\"/><path d=\"M610 1186 L490 1720\" stroke=\"#9E9488\" stroke-width=\"3\"/><path d=\"M780 1186 L660 1720\" stroke=\"#9E9488\" stroke-width=\"3\"/><path d=\"M950 1186 L830 1720\" stroke=\"#9E9488\" stroke-width=\"3\"/><path d=\"M1120 1186 L1000 1720\" stroke=\"#9E9488\" stroke-width=\"3\"/><path d=\"M1290 1186 L1170 1720\" stroke=\"#9E9488\" stroke-width=\"3\"/><path d=\"M0 1300 H1200 M0 1450 H1200 M0 1610 H1200\" stroke=\"#9E9488\" stroke-width=\"3\"/><ellipse cx=\"600\" cy=\"1300\" rx=\"104\" ry=\"15\" fill=\"#5A4632\" fill-opacity=\"0.25\"/><ellipse cx=\"600\" cy=\"1226\" rx=\"90\" ry=\"17\" fill=\"#F4EEE2\"/><path d=\"M600 1232 V1296 M568 1300 H632\" stroke=\"#3B3F4A\" stroke-width=\"9\"/><path d=\"M584 1204 H616 V1218 Q616 1228 606 1228 H594 Q584 1228 584 1218Z\" fill=\"#E36E5B\"/><path d=\"M596 1192 c-7 -12 7 -16 0 -28\" stroke=\"#FFFFFF\" stroke-width=\"5\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M470 1300 V1210 M470 1240 H516 V1300\" stroke=\"#3B3F4A\" stroke-width=\"8\" fill=\"none\"/><path d=\"M474 1150 V1240\" stroke=\"#3B3F4A\" stroke-width=\"8\"/><path d=\"M730 1300 V1210 M730 1240 H684 V1300\" stroke=\"#3B3F4A\" stroke-width=\"8\" fill=\"none\"/><path d=\"M726 1150 V1240\" stroke=\"#3B3F4A\" stroke-width=\"8\"/><path d=\"M38 1196 H122 L112 1286 H48Z\" fill=\"#C1683F\"/><circle cx=\"80\" cy=\"1146\" r=\"56\" fill=\"#4F8A5B\"/><circle cx=\"48\" cy=\"1168\" r=\"34\" fill=\"#5F9C69\"/><circle cx=\"110\" cy=\"1164\" r=\"36\" fill=\"#5F9C69\"/><circle cx=\"56\" cy=\"1124\" r=\"10\" fill=\"#F29A88\"/><circle cx=\"98\" cy=\"1112\" r=\"10\" fill=\"#F29A88\"/><circle cx=\"110\" cy=\"1156\" r=\"10\" fill=\"#F29A88\"/><circle cx=\"70\" cy=\"1162\" r=\"10\" fill=\"#F29A88\"/><path d=\"M1078 1196 H1162 L1152 1286 H1088Z\" fill=\"#C1683F\"/><circle cx=\"1120\" cy=\"1146\" r=\"56\" fill=\"#4F8A5B\"/><circle cx=\"1088\" cy=\"1168\" r=\"34\" fill=\"#5F9C69\"/><circle cx=\"1150\" cy=\"1164\" r=\"36\" fill=\"#5F9C69\"/><circle cx=\"1096\" cy=\"1124\" r=\"10\" fill=\"#F29A88\"/><circle cx=\"1138\" cy=\"1112\" r=\"10\" fill=\"#F29A88\"/><circle cx=\"1150\" cy=\"1156\" r=\"10\" fill=\"#F29A88\"/><circle cx=\"1110\" cy=\"1162\" r=\"10\" fill=\"#F29A88\"/></svg>", 1200, 1720, {"cadre": [70, 610, 1060, 600], "plein": [40, 230, 1120, 960]}),
    panorama: img("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 2400 1080\" width=\"2400\" height=\"1080\"><defs><linearGradient id=\"ciel\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#25285E\"/><stop offset=\".34\" stop-color=\"#6B4A86\"/><stop offset=\".5\" stop-color=\"#E07C6A\"/><stop offset=\".56\" stop-color=\"#F6B66E\"/><stop offset=\".58\" stop-color=\"#FAD58A\"/></linearGradient><linearGradient id=\"lac\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#F0B27A\"/><stop offset=\".3\" stop-color=\"#B9708A\"/><stop offset=\"1\" stop-color=\"#3A3566\"/></linearGradient><radialGradient id=\"halo\" cx=\"0.5\" cy=\"0.5\" r=\"0.5\"><stop offset=\"0\" stop-color=\"#FFE3A3\" stop-opacity=\"0.9\"/><stop offset=\"1\" stop-color=\"#FFE3A3\" stop-opacity=\"0\"/></radialGradient></defs><rect width=\"2400\" height=\"1080\" fill=\"url(#ciel)\"/><circle cx=\"2134\" cy=\"350\" r=\"1.4\" fill=\"#FFF6E0\" fill-opacity=\"0.60\"/><circle cx=\"2174\" cy=\"53\" r=\"2.0\" fill=\"#FFF6E0\" fill-opacity=\"0.65\"/><circle cx=\"1492\" cy=\"88\" r=\"1.5\" fill=\"#FFF6E0\" fill-opacity=\"0.87\"/><circle cx=\"950\" cy=\"69\" r=\"2.3\" fill=\"#FFF6E0\" fill-opacity=\"0.54\"/><circle cx=\"249\" cy=\"275\" r=\"1.9\" fill=\"#FFF6E0\" fill-opacity=\"0.55\"/><circle cx=\"71\" cy=\"333\" r=\"1.6\" fill=\"#FFF6E0\" fill-opacity=\"0.82\"/><circle cx=\"1010\" cy=\"71\" r=\"2.4\" fill=\"#FFF6E0\" fill-opacity=\"0.58\"/><circle cx=\"1701\" cy=\"229\" r=\"1.4\" fill=\"#FFF6E0\" fill-opacity=\"0.49\"/><circle cx=\"961\" cy=\"15\" r=\"3.4\" fill=\"#FFF6E0\" fill-opacity=\"0.58\"/><circle cx=\"1514\" cy=\"227\" r=\"3.2\" fill=\"#FFF6E0\" fill-opacity=\"0.54\"/><circle cx=\"932\" cy=\"169\" r=\"2.1\" fill=\"#FFF6E0\" fill-opacity=\"0.79\"/><circle cx=\"962\" cy=\"148\" r=\"1.7\" fill=\"#FFF6E0\" fill-opacity=\"0.49\"/><circle cx=\"1663\" cy=\"31\" r=\"1.7\" fill=\"#FFF6E0\" fill-opacity=\"0.76\"/><circle cx=\"1940\" cy=\"349\" r=\"3.1\" fill=\"#FFF6E0\" fill-opacity=\"0.81\"/><circle cx=\"1674\" cy=\"224\" r=\"2.3\" fill=\"#FFF6E0\" fill-opacity=\"0.89\"/><circle cx=\"657\" cy=\"117\" r=\"1.6\" fill=\"#FFF6E0\" fill-opacity=\"0.57\"/><circle cx=\"1526\" cy=\"261\" r=\"1.7\" fill=\"#FFF6E0\" fill-opacity=\"0.85\"/><circle cx=\"2297\" cy=\"118\" r=\"2.4\" fill=\"#FFF6E0\" fill-opacity=\"0.60\"/><circle cx=\"95\" cy=\"357\" r=\"2.1\" fill=\"#FFF6E0\" fill-opacity=\"0.81\"/><circle cx=\"1290\" cy=\"159\" r=\"1.4\" fill=\"#FFF6E0\" fill-opacity=\"0.77\"/><circle cx=\"2031\" cy=\"81\" r=\"3.3\" fill=\"#FFF6E0\" fill-opacity=\"0.45\"/><circle cx=\"1577\" cy=\"246\" r=\"2.5\" fill=\"#FFF6E0\" fill-opacity=\"0.81\"/><circle cx=\"432\" cy=\"297\" r=\"1.5\" fill=\"#FFF6E0\" fill-opacity=\"0.89\"/><circle cx=\"76\" cy=\"369\" r=\"2.3\" fill=\"#FFF6E0\" fill-opacity=\"0.79\"/><circle cx=\"1904\" cy=\"36\" r=\"2.2\" fill=\"#FFF6E0\" fill-opacity=\"0.40\"/><circle cx=\"551\" cy=\"167\" r=\"1.2\" fill=\"#FFF6E0\" fill-opacity=\"0.55\"/><circle cx=\"433\" cy=\"93\" r=\"2.8\" fill=\"#FFF6E0\" fill-opacity=\"0.44\"/><circle cx=\"275\" cy=\"361\" r=\"2.5\" fill=\"#FFF6E0\" fill-opacity=\"0.42\"/><circle cx=\"848\" cy=\"22\" r=\"2.1\" fill=\"#FFF6E0\" fill-opacity=\"0.58\"/><circle cx=\"2300\" cy=\"268\" r=\"2.1\" fill=\"#FFF6E0\" fill-opacity=\"0.74\"/><circle cx=\"691\" cy=\"335\" r=\"2.7\" fill=\"#FFF6E0\" fill-opacity=\"0.69\"/><circle cx=\"523\" cy=\"118\" r=\"1.3\" fill=\"#FFF6E0\" fill-opacity=\"0.82\"/><circle cx=\"79\" cy=\"7\" r=\"1.5\" fill=\"#FFF6E0\" fill-opacity=\"0.53\"/><circle cx=\"2351\" cy=\"209\" r=\"2.1\" fill=\"#FFF6E0\" fill-opacity=\"0.56\"/><circle cx=\"1176\" cy=\"325\" r=\"2.3\" fill=\"#FFF6E0\" fill-opacity=\"0.59\"/><circle cx=\"169\" cy=\"323\" r=\"2.5\" fill=\"#FFF6E0\" fill-opacity=\"0.62\"/><circle cx=\"2055\" cy=\"239\" r=\"2.1\" fill=\"#FFF6E0\" fill-opacity=\"0.86\"/><circle cx=\"2006\" cy=\"139\" r=\"2.2\" fill=\"#FFF6E0\" fill-opacity=\"0.73\"/><circle cx=\"1770\" cy=\"329\" r=\"2.3\" fill=\"#FFF6E0\" fill-opacity=\"0.87\"/><circle cx=\"1404\" cy=\"296\" r=\"2.1\" fill=\"#FFF6E0\" fill-opacity=\"0.41\"/><circle cx=\"2215\" cy=\"192\" r=\"2.5\" fill=\"#FFF6E0\" fill-opacity=\"0.57\"/><circle cx=\"1682\" cy=\"278\" r=\"2.2\" fill=\"#FFF6E0\" fill-opacity=\"0.60\"/><circle cx=\"1998\" cy=\"255\" r=\"1.2\" fill=\"#FFF6E0\" fill-opacity=\"0.56\"/><circle cx=\"1001\" cy=\"357\" r=\"2.5\" fill=\"#FFF6E0\" fill-opacity=\"0.45\"/><circle cx=\"1505\" cy=\"45\" r=\"1.5\" fill=\"#FFF6E0\" fill-opacity=\"0.64\"/><circle cx=\"636\" cy=\"369\" r=\"3.2\" fill=\"#FFF6E0\" fill-opacity=\"0.63\"/><circle cx=\"2364\" cy=\"129\" r=\"1.5\" fill=\"#FFF6E0\" fill-opacity=\"0.70\"/><circle cx=\"439\" cy=\"262\" r=\"1.8\" fill=\"#FFF6E0\" fill-opacity=\"0.83\"/><circle cx=\"1318\" cy=\"131\" r=\"2.9\" fill=\"#FFF6E0\" fill-opacity=\"0.46\"/><circle cx=\"706\" cy=\"140\" r=\"3.1\" fill=\"#FFF6E0\" fill-opacity=\"0.66\"/><circle cx=\"84\" cy=\"43\" r=\"2.2\" fill=\"#FFF6E0\" fill-opacity=\"0.50\"/><circle cx=\"845\" cy=\"175\" r=\"1.8\" fill=\"#FFF6E0\" fill-opacity=\"0.89\"/><circle cx=\"25\" cy=\"263\" r=\"2.1\" fill=\"#FFF6E0\" fill-opacity=\"0.65\"/><circle cx=\"2041\" cy=\"21\" r=\"2.0\" fill=\"#FFF6E0\" fill-opacity=\"0.49\"/><circle cx=\"816\" cy=\"373\" r=\"1.4\" fill=\"#FFF6E0\" fill-opacity=\"0.74\"/><circle cx=\"1923\" cy=\"372\" r=\"2.3\" fill=\"#FFF6E0\" fill-opacity=\"0.51\"/><circle cx=\"708\" cy=\"69\" r=\"2.7\" fill=\"#FFF6E0\" fill-opacity=\"0.62\"/><circle cx=\"432\" cy=\"220\" r=\"3.0\" fill=\"#FFF6E0\" fill-opacity=\"0.85\"/><circle cx=\"798\" cy=\"340\" r=\"2.9\" fill=\"#FFF6E0\" fill-opacity=\"0.58\"/><circle cx=\"87\" cy=\"61\" r=\"1.4\" fill=\"#FFF6E0\" fill-opacity=\"0.74\"/><circle cx=\"1292\" cy=\"348\" r=\"1.7\" fill=\"#FFF6E0\" fill-opacity=\"0.55\"/><circle cx=\"650\" cy=\"42\" r=\"3.1\" fill=\"#FFF6E0\" fill-opacity=\"0.68\"/><circle cx=\"1776\" cy=\"250\" r=\"1.7\" fill=\"#FFF6E0\" fill-opacity=\"0.67\"/><circle cx=\"196\" cy=\"250\" r=\"3.2\" fill=\"#FFF6E0\" fill-opacity=\"0.68\"/><circle cx=\"681\" cy=\"109\" r=\"2.3\" fill=\"#FFF6E0\" fill-opacity=\"0.66\"/><circle cx=\"177\" cy=\"129\" r=\"2.9\" fill=\"#FFF6E0\" fill-opacity=\"0.75\"/><circle cx=\"1145\" cy=\"181\" r=\"2.4\" fill=\"#FFF6E0\" fill-opacity=\"0.57\"/><circle cx=\"89\" cy=\"35\" r=\"1.9\" fill=\"#FFF6E0\" fill-opacity=\"0.84\"/><circle cx=\"1689\" cy=\"332\" r=\"2.1\" fill=\"#FFF6E0\" fill-opacity=\"0.81\"/><circle cx=\"939\" cy=\"14\" r=\"3.0\" fill=\"#FFF6E0\" fill-opacity=\"0.55\"/><circle cx=\"475\" cy=\"74\" r=\"1.2\" fill=\"#FFF6E0\" fill-opacity=\"0.55\"/><circle cx=\"712\" cy=\"352\" r=\"2.9\" fill=\"#FFF6E0\" fill-opacity=\"0.68\"/><circle cx=\"1177\" cy=\"1\" r=\"2.1\" fill=\"#FFF6E0\" fill-opacity=\"0.45\"/><circle cx=\"1039\" cy=\"98\" r=\"1.6\" fill=\"#FFF6E0\" fill-opacity=\"0.64\"/><circle cx=\"1247\" cy=\"63\" r=\"2.4\" fill=\"#FFF6E0\" fill-opacity=\"0.71\"/><circle cx=\"1059\" cy=\"16\" r=\"3.3\" fill=\"#FFF6E0\" fill-opacity=\"0.62\"/><circle cx=\"980\" cy=\"362\" r=\"2.5\" fill=\"#FFF6E0\" fill-opacity=\"0.42\"/><circle cx=\"92\" cy=\"97\" r=\"2.0\" fill=\"#FFF6E0\" fill-opacity=\"0.71\"/><circle cx=\"2186\" cy=\"313\" r=\"1.5\" fill=\"#FFF6E0\" fill-opacity=\"0.88\"/><circle cx=\"1900\" cy=\"359\" r=\"3.0\" fill=\"#FFF6E0\" fill-opacity=\"0.75\"/><circle cx=\"1248\" cy=\"328\" r=\"3.3\" fill=\"#FFF6E0\" fill-opacity=\"0.53\"/><circle cx=\"1357\" cy=\"5\" r=\"2.5\" fill=\"#FFF6E0\" fill-opacity=\"0.56\"/><circle cx=\"597\" cy=\"342\" r=\"2.4\" fill=\"#FFF6E0\" fill-opacity=\"0.45\"/><circle cx=\"1516\" cy=\"250\" r=\"3.3\" fill=\"#FFF6E0\" fill-opacity=\"0.50\"/><circle cx=\"173\" cy=\"105\" r=\"1.2\" fill=\"#FFF6E0\" fill-opacity=\"0.50\"/><circle cx=\"1072\" cy=\"183\" r=\"2.3\" fill=\"#FFF6E0\" fill-opacity=\"0.85\"/><circle cx=\"94\" cy=\"115\" r=\"1.3\" fill=\"#FFF6E0\" fill-opacity=\"0.45\"/><circle cx=\"233\" cy=\"106\" r=\"1.3\" fill=\"#FFF6E0\" fill-opacity=\"0.54\"/><circle cx=\"125\" cy=\"138\" r=\"1.8\" fill=\"#FFF6E0\" fill-opacity=\"0.78\"/><circle cx=\"984\" cy=\"177\" r=\"3.0\" fill=\"#FFF6E0\" fill-opacity=\"0.71\"/><circle cx=\"738\" cy=\"262\" r=\"2.1\" fill=\"#FFF6E0\" fill-opacity=\"0.50\"/><circle cx=\"1755\" cy=\"78\" r=\"2.4\" fill=\"#FFF6E0\" fill-opacity=\"0.59\"/><circle cx=\"985\" cy=\"310\" r=\"1.3\" fill=\"#FFF6E0\" fill-opacity=\"0.62\"/><circle cx=\"887\" cy=\"66\" r=\"2.8\" fill=\"#FFF6E0\" fill-opacity=\"0.72\"/><circle cx=\"363\" cy=\"258\" r=\"1.3\" fill=\"#FFF6E0\" fill-opacity=\"0.60\"/><circle cx=\"1697\" cy=\"6\" r=\"2.0\" fill=\"#FFF6E0\" fill-opacity=\"0.52\"/><circle cx=\"2280\" cy=\"152\" r=\"2.7\" fill=\"#FFF6E0\" fill-opacity=\"0.53\"/><circle cx=\"2349\" cy=\"170\" r=\"2.1\" fill=\"#FFF6E0\" fill-opacity=\"0.65\"/><circle cx=\"2320\" cy=\"280\" r=\"2.0\" fill=\"#FFF6E0\" fill-opacity=\"0.73\"/><circle cx=\"1718\" cy=\"13\" r=\"3.2\" fill=\"#FFF6E0\" fill-opacity=\"0.77\"/><circle cx=\"2113\" cy=\"68\" r=\"1.8\" fill=\"#FFF6E0\" fill-opacity=\"0.57\"/><circle cx=\"2054\" cy=\"244\" r=\"3.0\" fill=\"#FFF6E0\" fill-opacity=\"0.58\"/><circle cx=\"800\" cy=\"281\" r=\"1.5\" fill=\"#FFF6E0\" fill-opacity=\"0.77\"/><circle cx=\"1255\" cy=\"205\" r=\"1.8\" fill=\"#FFF6E0\" fill-opacity=\"0.69\"/><circle cx=\"100\" cy=\"151\" r=\"1.9\" fill=\"#FFF6E0\" fill-opacity=\"0.42\"/><circle cx=\"1127\" cy=\"72\" r=\"3.3\" fill=\"#FFF6E0\" fill-opacity=\"0.86\"/><circle cx=\"1374\" cy=\"75\" r=\"1.6\" fill=\"#FFF6E0\" fill-opacity=\"0.85\"/><circle cx=\"456\" cy=\"256\" r=\"2.5\" fill=\"#FFF6E0\" fill-opacity=\"0.57\"/><circle cx=\"1898\" cy=\"17\" r=\"1.4\" fill=\"#FFF6E0\" fill-opacity=\"0.88\"/><circle cx=\"1671\" cy=\"311\" r=\"2.5\" fill=\"#FFF6E0\" fill-opacity=\"0.88\"/><circle cx=\"1320\" cy=\"590\" r=\"330\" fill=\"url(#halo)\"/><circle cx=\"1320\" cy=\"600\" r=\"70\" fill=\"#FFE7A8\"/><path d=\"M660 330 q14 -12 28 0 q14 -12 28 0\" stroke=\"#3A2E5C\" stroke-width=\"5\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M720 300 q14 -12 28 0 q14 -12 28 0\" stroke=\"#3A2E5C\" stroke-width=\"5\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M760 345 q14 -12 28 0 q14 -12 28 0\" stroke=\"#3A2E5C\" stroke-width=\"5\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M1620 280 q14 -12 28 0 q14 -12 28 0\" stroke=\"#3A2E5C\" stroke-width=\"5\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M0 470 L170 410 L340 470 L520 380 L700 470 L860 430 L1050 520 L1180 440 L1340 500 L1520 400 L1700 470 L1880 420 L2080 490 L2240 430 L2400 470 V640 H0Z\" fill=\"#8B5C8F\"/><path d=\"M0 560 L260 470 L520 545 L760 480 L1000 560 L1250 500 L1480 560 L1720 490 L1980 560 L2200 500 L2400 550 V640 H0Z\" fill=\"#6B4A82\"/><path d=\"M0 610 L300 560 L620 610 L900 575 L1200 620 L1500 580 L1820 615 L2120 570 L2400 605 V640 H0Z\" fill=\"#4F3B70\"/><rect x=\"0\" y=\"630\" width=\"2400\" height=\"450\" fill=\"url(#lac)\"/><rect x=\"1483\" y=\"694\" width=\"131\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.56\"/><rect x=\"1332\" y=\"867\" width=\"95\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.55\"/><rect x=\"1116\" y=\"813\" width=\"105\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.26\"/><rect x=\"1581\" y=\"964\" width=\"114\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.30\"/><rect x=\"1578\" y=\"935\" width=\"72\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.60\"/><rect x=\"1701\" y=\"1003\" width=\"71\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.41\"/><rect x=\"1492\" y=\"797\" width=\"91\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.27\"/><rect x=\"1544\" y=\"904\" width=\"70\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.39\"/><rect x=\"1441\" y=\"926\" width=\"45\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.54\"/><rect x=\"1352\" y=\"828\" width=\"145\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.33\"/><rect x=\"1196\" y=\"649\" width=\"51\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.66\"/><rect x=\"1544\" y=\"834\" width=\"109\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.50\"/><rect x=\"1454\" y=\"929\" width=\"114\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.32\"/><rect x=\"1233\" y=\"801\" width=\"94\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.36\"/><rect x=\"1162\" y=\"982\" width=\"102\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.60\"/><rect x=\"1625\" y=\"974\" width=\"78\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.54\"/><rect x=\"1137\" y=\"856\" width=\"39\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.69\"/><rect x=\"1353\" y=\"863\" width=\"103\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.68\"/><rect x=\"1518\" y=\"835\" width=\"118\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.40\"/><rect x=\"1267\" y=\"684\" width=\"87\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.61\"/><rect x=\"1247\" y=\"729\" width=\"74\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.59\"/><rect x=\"1177\" y=\"767\" width=\"74\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.64\"/><rect x=\"1303\" y=\"922\" width=\"76\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.41\"/><rect x=\"1199\" y=\"835\" width=\"93\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.63\"/><rect x=\"1428\" y=\"1023\" width=\"145\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.66\"/><rect x=\"1222\" y=\"680\" width=\"88\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.40\"/><rect x=\"1182\" y=\"673\" width=\"121\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.66\"/><rect x=\"1442\" y=\"716\" width=\"52\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.32\"/><rect x=\"1145\" y=\"973\" width=\"82\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.42\"/><rect x=\"1277\" y=\"877\" width=\"118\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.53\"/><rect x=\"1245\" y=\"859\" width=\"114\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.36\"/><rect x=\"1170\" y=\"915\" width=\"139\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.32\"/><rect x=\"1643\" y=\"941\" width=\"44\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.52\"/><rect x=\"977\" y=\"946\" width=\"52\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.64\"/><rect x=\"1516\" y=\"758\" width=\"97\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.40\"/><rect x=\"1239\" y=\"737\" width=\"99\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.50\"/><rect x=\"1273\" y=\"850\" width=\"65\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.54\"/><rect x=\"1485\" y=\"756\" width=\"38\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.52\"/><rect x=\"1122\" y=\"899\" width=\"123\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.31\"/><rect x=\"1164\" y=\"825\" width=\"114\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.38\"/><rect x=\"1447\" y=\"782\" width=\"41\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.52\"/><rect x=\"1163\" y=\"920\" width=\"76\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.26\"/><rect x=\"1140\" y=\"743\" width=\"39\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.46\"/><rect x=\"1234\" y=\"709\" width=\"66\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.26\"/><rect x=\"1214\" y=\"674\" width=\"37\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.64\"/><rect x=\"1447\" y=\"858\" width=\"39\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.61\"/><rect x=\"1119\" y=\"791\" width=\"74\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.48\"/><rect x=\"1391\" y=\"794\" width=\"88\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.40\"/><rect x=\"1397\" y=\"663\" width=\"74\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.26\"/><rect x=\"1583\" y=\"902\" width=\"143\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.58\"/><rect x=\"1206\" y=\"773\" width=\"67\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.30\"/><rect x=\"1488\" y=\"792\" width=\"105\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.58\"/><rect x=\"1192\" y=\"914\" width=\"115\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.41\"/><rect x=\"1469\" y=\"864\" width=\"55\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.63\"/><rect x=\"1392\" y=\"738\" width=\"92\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.54\"/><rect x=\"1138\" y=\"700\" width=\"69\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.28\"/><rect x=\"1494\" y=\"942\" width=\"132\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.34\"/><rect x=\"1508\" y=\"755\" width=\"114\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.43\"/><rect x=\"1452\" y=\"895\" width=\"86\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.48\"/><rect x=\"1588\" y=\"879\" width=\"138\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.64\"/><rect x=\"1209\" y=\"715\" width=\"132\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.55\"/><rect x=\"930\" y=\"991\" width=\"124\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.42\"/><rect x=\"1642\" y=\"928\" width=\"33\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.47\"/><rect x=\"1186\" y=\"873\" width=\"106\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.31\"/><rect x=\"1387\" y=\"862\" width=\"145\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.39\"/><rect x=\"1328\" y=\"963\" width=\"137\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.58\"/><rect x=\"1424\" y=\"720\" width=\"114\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.45\"/><rect x=\"1167\" y=\"762\" width=\"108\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.69\"/><rect x=\"1168\" y=\"858\" width=\"49\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.37\"/><rect x=\"1185\" y=\"892\" width=\"119\" height=\"4\" rx=\"2\" fill=\"#FFE3A3\" fill-opacity=\"0.37\"/><path d=\"M0 640 H600 L660 700 L640 1080 H0Z\" fill=\"#2A2347\"/><path d=\"M40 400 L109.30000000000001 535.0 H84.1 L166.0 670.0 H-86.0 L-4.099999999999994 535.0 H-29.30000000000001Z\" fill=\"#1E1A3A\"/><rect x=\"32\" y=\"664.0\" width=\"16\" height=\"42\" fill=\"#1E1A3A\"/><path d=\"M150 330 L233.16 492.0 H202.92 L301.2 654.0 H-1.1999999999999886 L97.08000000000001 492.0 H66.84Z\" fill=\"#1E1A3A\"/><rect x=\"142\" y=\"646.8\" width=\"16\" height=\"50\" fill=\"#1E1A3A\"/><path d=\"M260 420 L324.68 546.0 H301.15999999999997 L377.6 672.0 H142.4 L218.84 546.0 H195.32Z\" fill=\"#1E1A3A\"/><rect x=\"252\" y=\"666.4\" width=\"16\" height=\"39\" fill=\"#1E1A3A\"/><path d=\"M350 360 L426.23 508.5 H398.51 L488.6 657.0 H211.4 L301.49 508.5 H273.77Z\" fill=\"#1E1A3A\"/><rect x=\"342\" y=\"650.4\" width=\"16\" height=\"46\" fill=\"#1E1A3A\"/><path d=\"M450 450 L507.75 562.5 H486.75 L555.0 675.0 H345.0 L413.25 562.5 H392.25Z\" fill=\"#1E1A3A\"/><rect x=\"442\" y=\"670.0\" width=\"16\" height=\"35\" fill=\"#1E1A3A\"/><path d=\"M540 510 L583.89 595.5 H567.93 L619.8 681.0 H460.2 L512.07 595.5 H496.11Z\" fill=\"#1E1A3A\"/><rect x=\"532\" y=\"677.2\" width=\"16\" height=\"27\" fill=\"#1E1A3A\"/><path d=\"M2400 640 H1880 L1830 700 L1860 1080 H2400Z\" fill=\"#2A2347\"/><path d=\"M1900 500 L1946.2 590.0 H1929.4 L1984.0 680.0 H1816.0 L1870.6 590.0 H1853.8Z\" fill=\"#1E1A3A\"/><rect x=\"1892\" y=\"676.0\" width=\"16\" height=\"28\" fill=\"#1E1A3A\"/><path d=\"M1990 410 L2056.99 540.5 H2032.63 L2111.8 671.0 H1868.2 L1947.37 540.5 H1923.01Z\" fill=\"#1E1A3A\"/><rect x=\"1982\" y=\"665.2\" width=\"16\" height=\"41\" fill=\"#1E1A3A\"/><path d=\"M2090 340 L2170.85 497.5 H2141.45 L2237.0 655.0 H1943.0 L2038.55 497.5 H2009.15Z\" fill=\"#1E1A3A\"/><rect x=\"2082\" y=\"648.0\" width=\"16\" height=\"49\" fill=\"#1E1A3A\"/><path d=\"M2200 400 L2269.3 535.0 H2244.1 L2326.0 670.0 H2074.0 L2155.9 535.0 H2130.7Z\" fill=\"#1E1A3A\"/><rect x=\"2192\" y=\"664.0\" width=\"16\" height=\"42\" fill=\"#1E1A3A\"/><path d=\"M2310 335 L2393.16 497.0 H2362.92 L2461.2 659.0 H2158.8 L2257.08 497.0 H2226.84Z\" fill=\"#1E1A3A\"/><rect x=\"2302\" y=\"651.8\" width=\"16\" height=\"50\" fill=\"#1E1A3A\"/><path d=\"M2390 440 L2450.06 557.0 H2428.22 L2499.2 674.0 H2280.8 L2351.78 557.0 H2329.94Z\" fill=\"#1E1A3A\"/><rect x=\"2382\" y=\"668.8\" width=\"16\" height=\"36\" fill=\"#1E1A3A\"/><rect x=\"600\" y=\"690\" width=\"420\" height=\"14\" fill=\"#2A2347\"/><rect x=\"630\" y=\"700\" width=\"12\" height=\"70\" fill=\"#2A2347\"/><rect x=\"760\" y=\"700\" width=\"12\" height=\"70\" fill=\"#2A2347\"/><rect x=\"890\" y=\"700\" width=\"12\" height=\"70\" fill=\"#2A2347\"/><rect x=\"1000\" y=\"700\" width=\"12\" height=\"70\" fill=\"#2A2347\"/><path d=\"M600 704 H1020\" stroke=\"#FFE3A3\" stroke-width=\"2\" stroke-opacity=\"0.35\"/><circle cx=\"935\" cy=\"612\" r=\"19\" fill=\"#2A2347\"/><path d=\"M913 692 Q911 630 935 628 Q959 630 957 692Z\" fill=\"#2A2347\"/><circle cx=\"980\" cy=\"614\" r=\"18\" fill=\"#2A2347\"/><path d=\"M959 692 Q957 631 980 629 Q1003 631 1001 692Z\" fill=\"#2A2347\"/><path d=\"M948 650 Q958 642 968 650\" stroke=\"#2A2347\" stroke-width=\"8\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M940 692 l-6 30 M986 692 l8 28\" stroke=\"#2A2347\" stroke-width=\"10\" stroke-linecap=\"round\"/><rect x=\"1046\" y=\"652\" width=\"22\" height=\"34\" rx=\"4\" fill=\"#2A2347\"/><rect x=\"1050\" y=\"658\" width=\"14\" height=\"22\" rx=\"3\" fill=\"#FFD98A\"/><circle cx=\"1057\" cy=\"668\" r=\"34\" fill=\"#FFD98A\" fill-opacity=\"0.2\"/><rect x=\"1020\" y=\"686\" width=\"74\" height=\"10\" fill=\"#2A2347\"/></svg>", 2400, 1080, {}),
  };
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
// La partie de la photo qu'on voit vraiment sur chaque mise en page : la fenêtre entière d'une carte
// à cadre ; sous l'en-tête de verre d'une Holo ; entre l'en-tête et le texte d'une Full art ou d'une
// Secrète (le reste de la photo passe dessous).
function scenePour(card, fen) {
  const r = card.rarete, atout = card.categorie !== 'moment';
  if (r === 'full-art') return atout ? { x: 22, y: 124, w: 460, h: 332 } : { x: 22, y: 92, w: 460, h: 346 };
  if (r === 'secrete') return { x: 22, y: 128, w: 460, h: 326 };
  if (r === 'holo') return atout ? { x: fen.x, y: 118, w: fen.w, h: fen.y + fen.h - 118 } : { x: fen.x, y: 90, w: fen.w, h: fen.y + fen.h - 90 - 26 };
  return fen;
}
// Cadre un dessin d'exemple : sa zone importante (focus) au centre de la scène, aussi grande que possible,
// et le dessin couvre toute la fenêtre de la photo. Renvoie les réglages du moteur (zoom, ox, oy).
function cadrerExemple(ex, fen, scene, plein) {
  const img = ex.img, f = (plein && ex.plein) || ex.cadre;
  if (!f) return { zoom: 1, ox: 0, oy: 0 };
  const base = Math.max(fen.w / img.w, fen.h / img.h);
  const S = Math.max(base, Math.min(scene.w / f[2], scene.h / f[3]));
  let x = scene.x + scene.w / 2 - (f[0] + f[2] / 2) * S, y = scene.y + scene.h / 2 - (f[1] + f[3] / 2) * S;
  x = Math.min(fen.x, Math.max(fen.x + fen.w - img.w * S, x));
  y = Math.min(fen.y, Math.max(fen.y + fen.h - img.h * S, y));
  const iw = img.w * S, ih = img.h * S;
  return { zoom: S / base, ox: (x - (fen.x + fen.w / 2 - iw / 2)) / fen.w, oy: (y - (fen.y + fen.h / 2 - ih / 2)) / fen.h };
}
function carteExempleDe(cat, rarete, extra) {
  const c = nouvelleCarte(cat);
  const pano = extra && extra.panorama, ex = cat === 'theme' || cat === 'citation' ? null : pano ? IMGS_EXEMPLE.panorama : IMGS_EXEMPLE[cat];
  Object.assign(c, EXEMPLES[cat] || {}, { id: 'ex-' + cat, image: ex ? Object.assign({}, ex.img) : null }, cat === 'theme' ? { theme: 'grand-moment' } : { rarete: rarete || 'commune' }, pano ? PANO_EXEMPLE[pano.part] || {} : {}, extra || {});
  // chaque rareté a son cadrage : on mesure la fenêtre de la photo, puis on y place le dessin
  if (ex && !pano && c.image) {
    const fen = M.renderCard(c, { p: 'mx_' }).fen;
    if (fen) Object.assign(c.image, cadrerExemple(ex, fen, scenePour(c, fen), ['full-art', 'secrete'].includes(c.rarete)));
  }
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
    else h += `<div class="champ"><span>Panorama : une photo en largeur sur plusieurs cartes</span><div class="ligne"><button type="button" class="btn" data-pano="2">Sur 2 cartes</button><button type="button" class="btn" data-pano="3">Sur 3 cartes</button></div></div>`;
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
// Le booster entier doit tenir dans la scène (sous le titre), avec un peu de marge pour flotter.
function tailleOuverture() {
  const sc = $('#oScene'); if (!sc || !sc.clientHeight) return;
  const H = sc.clientHeight - 50 - 28, W = sc.clientWidth - 28;
  sc.style.setProperty('--ph', Math.max(220, Math.floor(Math.min(H, W * 118 / 72))) + 'px');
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
  for (let n = 0; n < Math.min(4, O.cartes.length); n++) { await attendre(60); if (j !== O.jeton || O.etat !== 'ferme') return; ajouterCouche(n); }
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
  for (let n = 0; n < Math.min(4, O.cartes.length); n++) ajouterCouche(n);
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
function ajouterCouche(n) {
  const c = O.cartes[n], t = $('#oTable'); if (!c || !t || t.querySelector(`.o-carte[data-n="${n}"]`)) return;
  const r = rareteFx(c), el = document.createElement('div');
  el.className = 'o-carte'; el.dataset.n = n; el.dataset.r = r;
  el.style.setProperty('--i', Math.min(3, n - O.i));
  el.innerHTML = `<div class="o-lueur"></div><div class="c3" data-r="${r}" data-fen="${fenDe(c)}"><div class="c3-in"><div class="o-flip"><div class="face dos"><div class="c3-svg">${svgVerso()}</div></div><div class="face recto"><div class="c3-svg"><div class="chargement"></div></div>${couchesFx(r)}</div></div></div></div>`;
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
  $$('#oTable .o-carte:not(.partie)').forEach(x => x.style.setProperty('--i', Math.min(3, +x.dataset.n - O.i)));
  majAideOuverture(false);
  // La nouvelle carte du fond de la pile arrive après le mouvement, pas pendant.
  const n = O.i + 3;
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
    lc.classList.add('cache');
    const fondu = cacherPlein(lp);
    const vol = await voler(copie, petit, grand, true, false);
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
Gyro.brancher(() => ($('#loupe').hidden ? null : c3Loupe()), 18);
Gyro.brancher(() => ($('#ouverture').hidden || O.occupe ? null : c3Dessus()), 16);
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
