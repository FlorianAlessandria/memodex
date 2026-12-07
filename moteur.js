/* Mémodex — moteur de rendu des cartes.
   Repère : 8 px = 1 mm, origine au coin haut gauche de la carte finie (504 × 704).
   Ce fichier ne dépend de rien : il produit du SVG sous forme de texte. */
'use strict';
(function () {

// ================= Données =================
// Réglages : fournis par donnees.js (généré à partir de src/memodex.mjs, comme spec/tokens.json).
const D = window.MEMODEX_DATA;
const GLYPHS = D.icones, THEMES = D.themes, RARETES = D.raretes, MOIS = D.mois, MOTIF_ALPHA = D.motifs;
const TH = {}; THEMES.forEach((t, i) => { t.index = i; TH[t.id] = t; });
const CATS = Object.assign({ moment: { nom: 'Moment' }, theme: { nom: 'Carte thème', label: 'CARTE THÈME' } }, D.categories);
const RAR = {}; RARETES.forEach(r => { RAR[r.id] = r; });

// ================= Outils =================
const rgbOf = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const tint = (hex, w) => '#' + rgbOf(hex).map(v => Math.round(v + (255 - v) * w).toString(16).padStart(2, '0')).join('');
const shade = (hex, w) => '#' + rgbOf(hex).map(v => Math.round(v * (1 - w)).toString(16).padStart(2, '0')).join('');
const rgba = (hex, a) => { const c = rgbOf(hex); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f1 = n => Math.round(n * 100) / 100;
const pad = (n, l) => String(n).padStart(l, '0');

// ---- Mesure des textes ----
const mctx = (typeof document !== 'undefined') ? document.createElement('canvas').getContext('2d') : null;
const FAM = { F: 'Fredoka', N: 'Nunito' };
function fnt(fam, weight, size, italic, ls) { return { fam, weight, size, italic: !!italic, ls: ls || 0 }; }
function width(text, f) {
  if (!text) return 0;
  mctx.font = `${f.italic ? 'italic ' : ''}${f.weight} ${f.size}px ${FAM[f.fam]}`;
  return mctx.measureText(text).width + (f.ls ? f.ls * (text.length - 1) : 0);
}
const typo = s => s.replace(/ +([?!:;»])/g, '\u00a0$1').replace(/« +/g, '«\u00a0').replace(/— +/g, '—\u00a0')
  .replace(/(\d) +(?=(?:h|min|km|m|kg|g|cm|PS|€|%|ans?|jours?|mois|heures?|marches|fois)(?![\wÀ-ÿ]))/g, '$1\u00a0').replace(/(\d\u00a0?h) +(?=\d)/g, '$1\u00a0');
function wrap(text, f, maxW) {
  const out = [];
  String(text || '').split('\n').forEach(par => {
    const words = typo(par).split(/[^\S\u00a0]+/).filter(Boolean);
    if (!words.length) { out.push(''); return; }
    let line = '';
    words.forEach(w => {
      const test = line ? line + ' ' + w : w;
      if (width(test, f) <= maxW) { line = test; return; }
      if (line) out.push(line);
      if (width(w, f) <= maxW) { line = w; return; }
      let chunk = '';
      for (const ch of w) { if (width(chunk + ch, f) > maxW && chunk) { out.push(chunk); chunk = ch; } else chunk += ch; }
      line = chunk;
    });
    out.push(line);
  });
  return out;
}
function fitLine(text, f, max, min, maxW) {
  for (let s = max; s >= min; s -= 0.5) { const g = Object.assign({}, f, { size: s }); if (width(text, g) <= maxW) return { f: g, ok: true }; }
  return { f: Object.assign({}, f, { size: min }), ok: false };
}
function fitBlock(text, f, max, min, maxW, maxLines, lh, maxH) {
  for (let s = max; s >= min; s -= 0.5) {
    const g = Object.assign({}, f, { size: s });
    const lines = wrap(text, g, maxW);
    if (lines.length <= maxLines && (!maxH || lines.length * s * lh <= maxH)) return { f: g, lines, ok: true };
  }
  const g = Object.assign({}, f, { size: min });
  return { f: g, lines: wrap(text, g, maxW), ok: false };
}
function T(x, y, str, f, fill, o) {
  o = o || {};
  return `<text x="${f1(x)}" y="${f1(y)}" font-family="${FAM[f.fam]}" font-weight="${f.weight}" font-size="${f.size}"${f.italic ? ' font-style="italic"' : ''}${f.ls ? ` letter-spacing="${f.ls}"` : ''}${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.opacity != null ? ` fill-opacity="${o.opacity}"` : ''} fill="${fill}">${esc(str)}</text>`;
}
function TL(x, y, lines, f, fill, lh, o) {
  o = o || {};
  const tsp = lines.map((l, i) => `<tspan x="${f1(x)}" ${i ? `dy="${f1(f.size * lh)}"` : ''}>${esc(l)}</tspan>`).join('');
  return `<text x="${f1(x)}" y="${f1(y)}" font-family="${FAM[f.fam]}" font-weight="${f.weight}" font-size="${f.size}"${f.italic ? ' font-style="italic"' : ''}${o.anchor ? ` text-anchor="${o.anchor}"` : ''} fill="${fill}">${tsp}</text>`;
}

// ================= Pièces graphiques =================
function badge(t, x, y, size) {
  const s = size / 40;
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(s)})"><circle cx="20" cy="21" r="18.5" fill="${t.k}"/><circle cx="20" cy="19.5" r="18.5" fill="${t.k}"/><circle cx="20" cy="19.5" r="16" fill="${t.c}"/><path d="M8.8 15.5A12 12 0 0 1 16 8.2" fill="none" stroke="#FFFFFF" stroke-opacity="0.6" stroke-width="2.6" stroke-linecap="round"/><g transform="translate(8 7.5)"><path d="${GLYPHS[t.glyph]}" fill="${t.k}" transform="translate(0 1.3)"/><path d="${GLYPHS[t.glyph]}" fill="#FFF8EC"/>${t.x ? `<path d="${t.x}" fill="none" stroke="${t.k}" stroke-width="2" stroke-linecap="round"/>` : ''}</g></g>`;
}
function moisSym(m, x, y, size) {
  const s = size / 24;
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(s)})"><path d="${m.d}" fill="${m.k}" fill-opacity="0.35" transform="translate(0 0.8)"/><path d="${m.d}" fill="${m.c}"/>${m.d2 ? `<path d="${m.d2}" fill="${m.c2}"/>` : ''}<path d="${m.x}" fill="none" stroke="${m.k}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}
function rareteSym(r, x, y, size) {
  const s = size / 24;
  let body;
  if (r.id === 'full-art') body = `<rect x="1" y="1" width="22" height="22" rx="5" fill="#3A2E22"/><path d="M12 4.8l2.1 4.3 4.7.7-3.4 3.3.8 4.7L12 15.6l-4.2 2.2.8-4.7-3.4-3.3 4.7-.7z" fill="#F2D68A"/>`;
  else if (r.id === 'holo') body = `<circle cx="12" cy="12" r="11.5" fill="#8E98CF"/><path d="M12 4.8l2.1 4.3 4.7.7-3.4 3.3.8 4.7L12 15.6l-4.2 2.2.8-4.7-3.4-3.3 4.7-.7z" fill="#FFFFFF"/>`;
  else if (r.id === 'secrete') body = `<circle cx="12" cy="12" r="11.5" fill="#D9B864"/><path d="M12 4.8l2.1 4.3 4.7.7-3.4 3.3.8 4.7L12 15.6l-4.2 2.2.8-4.7-3.4-3.3 4.7-.7z" fill="#FFFFFF"/>`;
  else body = `<path d="${GLYPHS[r.glyph]}" fill="#2C241B" transform="${r.glyph === 'dot' ? 'translate(12 12) scale(1.25) translate(-12 -12)' : ''}"/>`;
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(s)})">${body}</g>`;
}
function promoSym(x, y, size) {
  const s = size / 24;
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(s)})"><circle cx="12" cy="12" r="11" fill="#E8C46A"/><path d="M12 5.2l2 4.1 4.5.6-3.3 3.1.8 4.5-4-2.2-4 2.2.8-4.5-3.3-3.1 4.5-.6z" fill="#6A2F45"/></g>`;
}
function bordure(secrete, p) {
  if (secrete) return `<defs><pattern id="${p}semis" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M8 4l1.2 2.8L12 8l-2.8 1.2L8 12l-1.2-2.8L4 8l2.8-1.2z" fill="#FFF6D6" fill-opacity="0.75"/><path d="M26 22l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z" fill="#FFFFFF" fill-opacity="0.6"/><circle cx="28" cy="7" r="1" fill="#FFF6D6" fill-opacity="0.7"/><circle cx="9" cy="28" r="0.8" fill="#FFFFFF" fill-opacity="0.6"/></pattern></defs><rect x="-24" y="-24" width="552" height="752" fill="#E2BE5C"/><rect x="-24" y="-24" width="552" height="752" fill="url(#${p}semis)"/>`;
  return `<defs><pattern id="${p}hach" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="7" fill="#FFFFFF" fill-opacity="0.14"/></pattern></defs><rect x="-24" y="-24" width="552" height="752" fill="#F2D68A"/><rect x="-24" y="-24" width="552" height="752" fill="url(#${p}hach)"/>`;
}
function motifDefs(motif, c, a, id) {
  const f = `fill="${c}" fill-opacity="${a}"`;
  switch (motif) {
    case 'vichy': return `<pattern id="${id}" width="24" height="24" patternUnits="userSpaceOnUse" x="22" y="22"><rect width="12" height="24" ${f}/><rect width="24" height="12" ${f}/></pattern>`;
    case 'confettis': return `<pattern id="${id}" width="26" height="26" patternUnits="userSpaceOnUse" x="22" y="22"><circle cx="6.5" cy="7.8" r="2.5" ${f}/><circle cx="18.2" cy="19.5" r="3.4" fill="#E5A93C" fill-opacity="${f1(a * 0.9)}"/></pattern>`;
    case 'tricot': return `<pattern id="${id}" width="18" height="18" patternUnits="userSpaceOnUse" x="22" y="22"><path d="M0 0H18L9 9Z" ${f}/></pattern>`;
    case 'zigzag': return `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse" x="22" y="22"><path d="M0 0H16V8L8 0L0 8Z" ${f}/></pattern>`;
    case 'pois': return `<pattern id="${id}" width="22" height="22" patternUnits="userSpaceOnUse" x="22" y="22"><circle cx="0" cy="0" r="2.6" ${f}/><circle cx="22" cy="0" r="2.6" ${f}/><circle cx="0" cy="22" r="2.6" ${f}/><circle cx="22" cy="22" r="2.6" ${f}/><circle cx="11" cy="11" r="2.6" ${f}/></pattern>`;
    case 'rayures': return `<pattern id="${id}" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="14" ${f}/></pattern>`;
    case 'quadrillage': return `<pattern id="${id}" width="14" height="14" patternUnits="userSpaceOnUse" x="22" y="22"><path d="M0 0.5H14M0.5 0V14" stroke="${c}" stroke-opacity="${a}" stroke-width="1"/></pattern>`;
    default: return '';
  }
}
let RAYONS = null, CARTE = null;
function motifShapes(motif, c, a, id) {
  if (motif === 'carte') {
    if (!CARTE) { CARTE = ''; for (let r = 11; r < 1100; r += 11) CARTE += `<circle cx="114" cy="814" r="${r}"/>`; }
    return `<g fill="none" stroke="${c}" stroke-opacity="${a}" stroke-width="1.5">${CARTE}</g>`;
  }
  if (motif === 'rayons') {
    if (!RAYONS) { const cx = 252, cy = 748, R = 1200; RAYONS = ''; for (let i = 0; i < 30; i++) { const a0 = (i * 12) * Math.PI / 180, a1 = (i * 12 + 6) * Math.PI / 180; RAYONS += `M${cx} ${cy}L${f1(cx + R * Math.cos(a0))} ${f1(cy + R * Math.sin(a0))}L${f1(cx + R * Math.cos(a1))} ${f1(cy + R * Math.sin(a1))}Z`; } }
    return `<path d="${RAYONS}" fill="${c}" fill-opacity="${a}"/>`;
  }
  return `<rect x="22" y="22" width="460" height="660" fill="url(#${id})"/>`;
}
function fondInterieur(theme, vif, p, contenu) {
  // contenu : remplace le motif (image pleine carte)
  const a = MOTIF_ALPHA[theme.motif][vif ? 1 : 0];
  return `<defs><clipPath id="${p}int"><rect x="22" y="22" width="460" height="660" rx="10"/></clipPath>${contenu ? '' : motifDefs(theme.motif, theme.c, a, p + 'm')}</defs>` +
    `<rect x="20.5" y="23" width="463" height="663" rx="11.5" fill="#785008" fill-opacity="0.28"/>` +
    `<rect x="21.25" y="21.25" width="461.5" height="661.5" rx="10.75" fill="none" stroke="#C9A24C" stroke-width="1.5"/>` +
    `<g clip-path="url(#${p}int)"><rect x="22" y="22" width="460" height="660" fill="${tint(theme.c, 0.85)}"/>${contenu || motifShapes(theme.motif, theme.c, a, p + 'm')}</g>`;
}
const FILTRES = {
  doux: { nom: 'Adouci', svg: '<feColorMatrix type="saturate" values="0.78"/><feComponentTransfer><feFuncR type="linear" slope="0.88" intercept="0.08"/><feFuncG type="linear" slope="0.88" intercept="0.075"/><feFuncB type="linear" slope="0.86" intercept="0.065"/></feComponentTransfer>' },
  chaud: { nom: 'Chaud rétro', svg: '<feColorMatrix type="saturate" values="0.85"/><feColorMatrix type="matrix" values="1.04 0.04 0 0 0.03  0 0.98 0.02 0 0.025  0 0.04 0.82 0 0.03  0 0 0 1 0"/>' },
  sepia: { nom: 'Sépia', svg: '<feColorMatrix type="matrix" values="0.45 0.60 0.14 0 0.04  0.36 0.56 0.13 0 0.03  0.27 0.44 0.12 0 0.02  0 0 0 1 0"/>' },
  nb: { nom: 'Noir et blanc', svg: '<feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope="0.92" intercept="0.05"/><feFuncG type="linear" slope="0.92" intercept="0.05"/><feFuncB type="linear" slope="0.92" intercept="0.05"/></feComponentTransfer>' }
};
function imageDans(img, win, p, theme, opts) {
  opts = opts || {};
  const id = p + (opts.id || 'img');
  if (!img || !img.data) {
    const c = theme ? theme.c : '#BDB3A8';
    const cx = win.x + win.w / 2, cy = win.y + win.h / 2;
    return `<rect x="${win.x}" y="${win.y}" width="${win.w}" height="${win.h}"${win.rx ? ` rx="${win.rx}"` : ''} fill="${tint(c, 0.72)}"/>` +
      (opts.mini ? '' : `<g transform="translate(${cx - 23} ${cy - 40}) scale(1.9)"><path d="${GLYPHS.image}" fill="none" stroke="${shade(c, 0.35)}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g>` +
        T(cx, cy + 30, opts.placeholder || 'Ajoute une image', fnt('N', 700, 16), shade(c, 0.45), { anchor: 'middle' }));
  }
  const zoom = img.zoom || 1;
  const fl = FILTRES[img.filtre] ? `<filter id="${id}f" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">${FILTRES[img.filtre].svg}</filter>` : '';
  const s = Math.max(win.w / img.w, win.h / img.h) * zoom;
  const iw = img.w * s, ih = img.h * s;
  const x = win.x + win.w / 2 - iw / 2 + (img.ox || 0) * win.w;
  const y = win.y + win.h / 2 - ih / 2 + (img.oy || 0) * win.h;
  return `<defs><clipPath id="${id}"><rect x="${win.x}" y="${win.y}" width="${win.w}" height="${win.h}"${win.rx ? ` rx="${win.rx}"` : ''}/></clipPath>${fl}</defs><g clip-path="url(#${id})"><rect x="${win.x}" y="${win.y}" width="${win.w}" height="${win.h}" fill="#FFFFFF"/><image${fl ? ` filter="url(#${id}f)"` : ''} href="${img.data}" x="${f1(x)}" y="${f1(y)}" width="${f1(iw)}" height="${f1(ih)}" preserveAspectRatio="none"/></g>`;
}
function cadre(x, y, w, h, b) {
  b = b || 6;
  const inner = `M${x + b} ${y + b}V${y + h - b}H${x + w - b}V${y + b}Z`;
  return `<path d="M${x - 1.5} ${y + 1.5}H${x + w + 1.5}V${y + h + 4.5}H${x - 1.5}Z ${inner}" fill="#5A3C0A" fill-opacity="0.22" fill-rule="evenodd"/>` +
    `<path d="M${x - 1.5} ${y - 1.5}H${x + w + 1.5}V${y + h + 1.5}H${x - 1.5}Z ${inner}" fill="#A98436" fill-rule="evenodd"/>` +
    `<path d="M${x} ${y}H${x + w}V${y + h}H${x}Z ${inner}" fill="#D8B65E" fill-rule="evenodd"/>` +
    `<rect x="${x + b + 0.75}" y="${y + b + 0.75}" width="${w - 2 * b - 1.5}" height="${h - 2 * b - 1.5}" fill="none" stroke="#F7E3A6" stroke-width="1.5"/>`;
}
function bandeauPromo(box, p) {
  const cx = box.x + box.w - 39, cy = box.y + 31;
  return `<defs><clipPath id="${p}pr"><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}"/></clipPath></defs><g clip-path="url(#${p}pr)"><g transform="translate(${cx} ${cy}) rotate(38)"><rect x="-85" y="-10" width="170" height="26" fill="#2A0E18" fill-opacity="0.3"/><rect x="-85" y="-13" width="170" height="26" fill="#6A2F45"/><path d="M-85 -12.25H85M-85 12.25H85" stroke="#E8C46A" stroke-width="1.5"/>${T(0, 5.2, 'PROMO', fnt('F', 700, 15, false, 3), '#FFE7A8', { anchor: 'middle' })}</g></g>`;
}
function plaqueInfos(text, cx, y, maxW) {
  const r = fitLine(text, fnt('N', 800, 12.5, true), 12.5, 10, maxW - 44);
  const w = Math.min(maxW, width(text, r.f) + 44), x = cx - w / 2, h = 24, n = 10;
  return {
    svg: `<path d="M${f1(x + n)} ${y + 1}H${f1(x + w - n)}L${f1(x + w)} ${y + h / 2 + 1}L${f1(x + w - n)} ${y + h + 1}H${f1(x + n)}L${f1(x)} ${y + h / 2 + 1}Z" fill="#5A3C0A" fill-opacity="0.18"/><path d="M${f1(x + n)} ${y}H${f1(x + w - n)}L${f1(x + w)} ${y + h / 2}L${f1(x + w - n)} ${y + h}H${f1(x + n)}L${f1(x)} ${y + h / 2}Z" fill="#E6C676"/><path d="M${f1(x + n)} ${y + 0.75}H${f1(x + w - n)}" stroke="#F7E3A6" stroke-width="1.5"/><path d="M${f1(x + n)} ${y + h - 0.75}H${f1(x + w - n)}" stroke="#B9944A" stroke-width="1.5"/>` + T(cx, y + 16.3, text, r.f, '#4F3C1F', { anchor: 'middle' }),
    ok: r.ok
  };
}
function plaqueStade(label, x, y) {
  const f = fnt('N', 900, 11.5, false, 0.9);
  const w = width(label, f) + 18, h = 21;
  return { w, svg: `<path d="M${x + 4} ${y + 1.5}H${f1(x + w - 10.5)}A10.5 10.5 0 0 1 ${f1(x + w - 10.5)} ${y + h + 1.5}H${x + 4}A4 4 0 0 1 ${x} ${y + h - 2.5}V${y + 5.5}A4 4 0 0 1 ${x + 4} ${y + 1.5}Z" fill="#785008" fill-opacity="0.25"/><path d="M${x + 4} ${y}H${f1(x + w - 10.5)}A10.5 10.5 0 0 1 ${f1(x + w - 10.5)} ${y + h}H${x + 4}A4 4 0 0 1 ${x} ${y + h - 4}V${y + 4}A4 4 0 0 1 ${x + 4} ${y}Z" fill="#FFF8E6" stroke="#CDB27A" stroke-width="1"/>` + T(x + 8, y + 14.6, label, f, '#5E4A2C') };
}
const ICONS = {
  objet: '<path d="M4 9h16v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="#FFF8EC"/><path d="M3 6.5h18V9H3z" fill="#DDE8DA"/><path d="M12 6.5V21M12 6.5C10 3 6.5 3.5 7 5.5c.3 1 2.5 1 5 1M12 6.5c2-3.5 5.5-3 5-1-.3 1-2.5 1-5 1" stroke="#5E7F5A" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
  lieu: '<path d="M12 2.5a7 7 0 0 0-7 7c0 5 7 12 7 12s7-7 7-12a7 7 0 0 0-7-7z" fill="#FFF8EC"/><circle cx="12" cy="9.5" r="2.6" fill="#9C4A26"/>',
  personnage: '<circle cx="12" cy="8" r="4.2" fill="#FFF8EC"/><path d="M4 20.5c0-4.4 3.6-7.5 8-7.5s8 3.1 8 7.5z" fill="#FFF8EC"/>',
  citation: `<path d="${GLYPHS.quote}" fill="#FFF8EC"/>`
};
function etiquette(label, c, icon, x, y) {
  const f = fnt('N', 900, 12, false, 1.2);
  const left = icon ? 29 : 12, w = left + width(label, f) + 13, h = 24;
  return { w, svg: `<path d="M${x + 4} ${y + 1.5}H${f1(x + w - 12)}A12 12 0 0 1 ${f1(x + w - 12)} ${y + h + 1.5}H${x + 4}A4 4 0 0 1 ${x} ${y + h - 2.5}V${y + 5.5}A4 4 0 0 1 ${x + 4} ${y + 1.5}Z" fill="#000000" fill-opacity="0.22"/><path d="M${x + 4} ${y}H${f1(x + w - 12)}A12 12 0 0 1 ${f1(x + w - 12)} ${y + h}H${x + 4}A4 4 0 0 1 ${x} ${y + h - 4}V${y + 4}A4 4 0 0 1 ${x + 4} ${y}Z" fill="${c}"/>${icon ? `<g transform="translate(${x + 9} ${y + 5}) scale(0.58)">${ICONS[icon]}</g>` : ''}` + T(x + left, y + 16.3, label, f, '#FFF8EC') };
}
function nomTexte(x, y, text, f, ink, rare, theme, anchor) {
  const o = anchor ? { anchor } : {};
  if (rare) return T(x, y + 2, text, f, rgba(theme.k, 0.4), o) + T(x, y - 1, text, f, '#FFFFFF', o) + T(x, y, text, f, ink, o);
  return T(x, y + 1.5, text, f, '#FFFFFF', Object.assign({ opacity: 0.75 }, o)) + T(x, y, text, f, ink, o);
}

// ================= Symboles de collection =================
// Les 12 symboles des mois, les 9 badges des thèmes et des dessins en plus, sur une grille de 24.
// d : forme (couleur c, ombre k) · d2, d3 : détails (c2, c3) · x : traits foncés · h : reflet blanc.
const rond = (cx, cy, r) => `M${f1(cx - r)} ${f1(cy)}a${r} ${r} 0 1 0 ${f1(2 * r)} 0a${r} ${r} 0 1 0 ${f1(-2 * r)} 0z`;
const SYM_PLUS = [
  { id: 'coeur', nom: 'Cœur', c: '#E0607E', k: '#9A3B55', d: 'M12 20.6C6.8 16.6 3 13.5 3 9.3 3 6.6 5.1 4.5 7.7 4.5c1.8 0 3.3 1 4.3 2.5 1-1.5 2.5-2.5 4.3-2.5C18.9 4.5 21 6.6 21 9.3c0 4.2-3.8 7.3-9 11.3z', h: 'M6.4 8.8c.3-1.2 1.2-2 2.3-2.2' },
  { id: 'lune', nom: 'Lune', c: '#F4E3A1', k: '#B08A2E', d: 'M14.6 3.2A8.8 8.8 0 1 0 21 15.4 7.2 7.2 0 0 1 14.6 3.2z', c2: '#F2C94C', d2: 'M19.2 3.4l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z' },
  { id: 'gateau', nom: 'Gâteau', c: '#F2B6C6', k: '#A8556F', d: 'M4 13h16v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z M6.5 9h11v4h-11z', c2: '#E8C46A', d2: 'M11.25 4.6h1.5V9h-1.5z M12 1.4c.9 1.1 1.2 1.8 0 2.7-1.2-.9-.9-1.6 0-2.7z', x: 'M4 16c1.3 1.1 2.7 1.1 4 0s2.7-1.1 4 0 2.7 1.1 4 0 2.7-1.1 4 0 M6.5 11.3c1.1.8 2.2.8 3.3 0s2.2-.8 3.3 0 2.2.8 3.3 0' },
  { id: 'sapin', nom: 'Sapin', c: '#4F8A5B', k: '#2E5E3A', d: 'M12 2.2l5.2 6.3h-2.6l4.2 5.2h-2.8L20.4 19H3.6l4.4-5.3H5.2l4.2-5.2H6.8z', c2: '#8A5A32', d2: 'M10.6 19h2.8v3.2h-2.8z', c3: '#E0604A', d3: rond(9.6, 11.9, 0.95) + rond(14.6, 11.4, 0.95) + rond(8.4, 16.8, 0.95) + rond(12.6, 17.2, 0.95) + rond(16.2, 16.4, 0.95) },
  { id: 'photo', nom: 'Appareil photo', c: '#5C6BC0', k: '#353F8A', d: 'M3 8.6a2 2 0 0 1 2-2h2.5l1.5-2.1h6l1.5 2.1H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', c2: '#E4ECF7', d2: rond(12, 13.2, 4.4), c3: '#353F8A', d3: rond(12, 13.2, 2.3) + 'M17.4 8.3h1.8v1.5h-1.8z', h: 'M10.5 12c.3-.6.8-.9 1.4-1' },
  { id: 'vague', nom: 'Vague', c: '#5BB5C9', k: '#2E7D8F', d: 'M2 12.8c2.5 0 2.5-2.2 5-2.2s2.5 2.2 5 2.2 2.5-2.2 5-2.2 2.5 2.2 5 2.2V20a1.2 1.2 0 0 1-1.2 1.2H3.2A1.2 1.2 0 0 1 2 20z', c2: '#F2C94C', d2: rond(17, 5.6, 3), h: 'M4 16.6c1.6 0 1.6-1 3.2-1s1.6 1 3.2 1 1.6-1 3.2-1 1.6 1 3.2 1 1.6-1 3.2-1' },
  { id: 'montagne', nom: 'Montagne', c: '#8FA3B8', k: '#4E627A', d: 'M1.6 20.2L9 7.4l4.1 6.4 2.5-3.5 6.8 9.9z', c2: '#FFFFFF', d2: 'M9 7.4l2.2 3.4-1.3-.7-.9 1.2-.9-1.2-1.3.7z M15.6 10.3l1.7 2.4-1-.5-.7.9-.7-.9-.9.5z' },
  { id: 'note', nom: 'Musique', c: '#B79BDB', k: '#6E4FA0', d: 'M9.2 5.6l10-2.6v12a2.9 2.9 0 1 1-1.8-2.7V7.5l-6.4 1.7v9a2.9 2.9 0 1 1-1.8-2.7z' },
  { id: 'fleur', nom: 'Fleur', c: '#F29BB6', k: '#A8556F', d: [-90, -18, 54, 126, 198].map(a => rond(12 + 4.4 * Math.cos(a * Math.PI / 180), 10.5 + 4.4 * Math.sin(a * Math.PI / 180), 3.5)).join(''), c2: '#F2C94C', d2: rond(12, 10.5, 2.3), c3: '#6F9E5B', d3: 'M11.4 15.6h1.2v6.2h-1.2z M12 19.8c1.3-2 3.2-2.6 4.6-2.2-.6 1.7-2.6 2.6-4.6 2.2z' },
  { id: 'cadeau', nom: 'Cadeau', c: '#E0604A', k: '#9A3B2E', d: 'M4 10.2h16v9.8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z M3 6.8h18v3.6H3z', c2: '#F2C94C', d2: 'M11 6.8h2V21h-2z M12 6.8c-1.6-3.2-5.2-3.8-5.2-1.6 0 1.3 2.5 1.6 5.2 1.6z M12 6.8c1.6-3.2 5.2-3.8 5.2-1.6 0 1.3-2.5 1.6-5.2 1.6z' },
  { id: 'verre', nom: 'Verre', c: '#E9D9E6', k: '#8A6A80', d: 'M6.8 2.8h10.4l-.5 5.6A4.7 4.7 0 0 1 12 12.6a4.7 4.7 0 0 1-4.7-4.2z M11.2 12.4h1.6v6.4h-1.6z M7.8 18.6h8.4a.9.9 0 0 1 0 1.8H7.8a.9.9 0 0 1 0-1.8z', c2: '#B5394A', d2: 'M7.3 6.2h9.4l-.2 2.1A4.5 4.5 0 0 1 12 12.2a4.5 4.5 0 0 1-4.5-3.9z', h: 'M8.7 4.4l.3 3.2' }
];
const SYMBOLES = [];
SYM_PLUS.forEach(s => SYMBOLES.push(Object.assign({ groupe: 'dessins' }, s)));
MOIS.forEach((m, i) => SYMBOLES.push(Object.assign({}, m, { id: 'm' + pad(i + 1, 2), nom: m.label, groupe: 'mois' })));
// Les 9 thèmes : exactement les badges des boosters et des cartes thème.
THEMES.forEach(t => SYMBOLES.push({ id: 't-' + t.id, nom: t.nom, groupe: 'themes', badge: t.id, c: t.c, k: t.k }));
const SYM = {}; SYMBOLES.forEach(s => { SYM[s.id] = s; });
// Dessine un symbole (de la liste, d'un mois, ou une image importée) dans un carré de « size ».
// Une image importée est toujours dans un cercle, comme au centre du booster.
// p : préfixe des identifiants SVG (une image a besoin d'un cercle de découpe à son nom).
let symN = 0;
function symbole(s, x, y, size, p) {
  if (!s) return '';
  if (s.badge && TH[s.badge]) return badge(TH[s.badge], x, y, size);
  if (s.image) {
    const id = (p || 'sy' + (++symN) + '_') + 'symc', r = size / 2, cx = x + r, cy = y + r;
    return `<defs><clipPath id="${id}"><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}"/></clipPath></defs><image href="${esc(s.image)}" x="${f1(x)}" y="${f1(y)}" width="${f1(size)}" height="${f1(size)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r - size * 0.035)}" fill="none" stroke="#C9A24C" stroke-width="${f1(size * 0.07)}"/>`;
  }
  const d = s.glyph ? GLYPHS[s.glyph] : s.d;
  let b = `<path d="${d}" fill="${s.k}" fill-opacity="0.35" transform="translate(0 0.8)"/><path d="${d}" fill="${s.c}"/>`;
  if (s.d2) b += `<path d="${s.d2}" fill="${s.c2}"/>`;
  if (s.d3) b += `<path d="${s.d3}" fill="${s.c3}"/>`;
  if (s.x) b += `<path d="${s.x}" fill="none" stroke="${s.k}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (s.h) b += `<path d="${s.h}" fill="none" stroke="#FFFFFF" stroke-opacity="0.7" stroke-width="1.4" stroke-linecap="round"/>`;
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(size / 24)})">${b}</g>`;
}

// ================= Numérotation =================
const MOIS_COURT = ['JANV.', 'FÉVR.', 'MARS', 'AVR.', 'MAI', 'JUIN', 'JUIL.', 'AOÛT', 'SEPT.', 'OCT.', 'NOV.', 'DÉC.'];
// Libellé d'une série sur les cartes : le mois et l'année (ex. « NOV. 2026 »).
function libelleSerie(annee, mois) { return MOIS_COURT[mois - 1] + ' ' + annee; }
// cartes : liste ordonnée d'une série ; renvoie { id: texte du numéro }
function numeros(cartes, serie, promos) {
  promos = promos || {};
  const normales = cartes.filter(c => c.categorie !== 'theme' && !c.promo && !RARETES_SECRETES.includes(c.rarete));
  const total = normales.length;
  const res = {};
  let n = 0;
  normales.forEach(c => { n++; res[c.id] = `${serie} · ${pad(n, 3)}/${pad(total, 3)}`; });
  cartes.filter(c => c.categorie !== 'theme' && !c.promo && RARETES_SECRETES.includes(c.rarete)).forEach(c => { n++; res[c.id] = `${serie} · ${pad(n, 3)}/${pad(total, 3)}`; });
  cartes.filter(c => c.promo && c.categorie !== 'theme').forEach(c => { res[c.id] = `PROMO ${pad(promos[c.id] || 1, 2)}`; });
  cartes.filter(c => c.categorie === 'theme').forEach(c => { res[c.id] = `T${pad((TH[c.theme] || THEMES[0]).index + 1, 2)}/09`; });
  return res;
}

// ================= Pied de carte =================
function pied(card, ctx, x0, w, base, theme, ink, o) {
  o = o || {};
  const C = CATS[card.categorie];
  const k = o.marque || (C.atout ? C.fonce : theme.k);
  let s = T(x0, base, 'MÉMODEX', fnt('F', 700, 12, false, 1.7), o.marque || (card.categorie === 'moment' ? shade(theme.k, 0.05) : k));
  const right = x0 + w;
  if (card.categorie === 'theme') return s + T(right, base, 'Hors série · carte bonus', fnt('N', 800, 12), theme.k, { anchor: 'end' });
  const num = ctx.numero || '';
  if (card.promo) {
    const f = fnt('F', 700, 11.5, false, 0.9);
    const tw = width(num, f), pw = tw + 26;
    const rx = right - (card.rarete && RAR[card.rarete] ? largeurRarete(RAR[card.rarete], 13) + 5 : 0) - pw;
    s += `<rect x="${f1(rx)}" y="${base - 12.5}" width="${f1(pw)}" height="17" rx="8.5" fill="#6A2F45"/>` + promoSym(rx + 3, base - 10.5, 13) + T(rx + 20, base - 0.3, num, f, '#FFE7A8');
  } else {
    const f = fnt('N', 800, 12);
    const tw = width(num, f), sw = largeurRarete(RAR[card.rarete], 13) + 5;
    s += T(right - sw, base, num, f, ink, { anchor: 'end' });
    s += symbole(ctx.symbole || MOIS[(ctx.mois || 11) - 1], right - sw - tw - 20, base - 12, 15, ctx.p);
  }
  if (card.rarete && RAR[card.rarete]) s += symboleRarete(RAR[card.rarete], right, base - 11, 13);
  return s;
}

// ================= Zone talent + capacités =================
function zoneCapacites(card, theme, ink, x0, w, top, maxH, divider) {
  const items = [];
  if (card.talent && card.talent.actif) items.push({ type: 'talent', nom: card.talent.nom || '', texte: card.talent.texte || '' });
  (card.capacites || []).forEach(cp => { if (cp && (cp.nom || cp.texte || (cp.cout && cp.cout.length))) items.push({ type: 'cap', nom: cp.nom || '', texte: cp.texte || '', valeur: cp.valeur || '', cout: cp.cout || [] }); });
  if (!items.length) return { svg: '', h: 0, ok: true };
  // La taille du texte descend jusqu'à 10 ; les titres, pastilles et espaces rétrécissent avec elle.
  let best = null;
  for (let s = 16.5; s >= 10; s -= 0.5) {
    const k = Math.max(0.66, Math.min(1, s / 16.5)), lh = s >= 13 ? 1.28 : 1.22, gap = 10 * Math.max(0.6, k);
    const ns = Math.max(14, Math.min(23, 23 * s / 16.5));
    const tf = fnt('N', 500, s), maxL = s >= 13 ? 3 : 4;
    let h = 0, ok = true;
    const lay = items.map((it, i) => {
      const lines = it.texte ? wrap(it.texte, tf, w) : [];
      if (lines.length > maxL) ok = false;
      const head = (it.type === 'talent' ? 26 : 30) * k;
      const ih = head + lines.length * s * lh + (lines.length ? 4 * k : 0) + 8 * k;
      const r = { it, lines, head, ih, y: top + h + (i ? gap : 0) };
      h += ih + (i ? gap : 0);
      return r;
    });
    best = { s, ns, tf, lay, h, k, lh, gap, ok: ok && h <= maxH };
    if (best.ok) break;
  }
  const { s, ns, tf, lay, k, lh, gap } = best;
  let svg = '';
  lay.forEach((L, i) => {
    const it = L.it, y = L.y;
    if (i) svg += `<path d="M${x0} ${f1(y - gap / 2)}H${x0 + w}" stroke="${divider}" stroke-width="2" stroke-dasharray="2 4" stroke-linecap="round"/>`;
    if (it.type === 'talent') {
      const tw = 74 * k, th = 20 * k;
      svg += `<rect x="${x0}" y="${f1(y + 3 * k + 1.5)}" width="${f1(tw)}" height="${f1(th)}" rx="${f1(th / 2)}" fill="#5A1E14" fill-opacity="0.35"/><rect x="${x0}" y="${f1(y + 3 * k)}" width="${f1(tw)}" height="${f1(th)}" rx="${f1(th / 2)}" fill="#9A3B2E"/>` + T(x0 + tw / 2, y + 3 * k + th * 0.7, 'TALENT', fnt('N', 900, Math.max(8.5, 11 * k), false, 0.9 * k), '#FFF8EC', { anchor: 'middle' });
      const r = fitLine(it.nom, fnt('F', 600, ns), ns, 12, w - tw - 12);
      svg += T(x0 + tw + 10, y + 20 * k, it.nom, r.f, theme.talent || '#9A3B2E');
    } else {
      const bs = Math.max(17, 25 * k), pas = bs + 2 * k;
      const n = it.cout.length, cw = Math.max(80 * k, n * pas);
      it.cout.forEach((tid, j) => { const t = TH[tid] || TH.quotidien; svg += badge(t, x0 + j * pas, y + 2 * k, bs); });
      const vf = fnt('F', 700, 26 * Math.max(0.8, k)), vw = width(it.valeur, vf);
      svg += T(x0 + w, y + 24 * k, it.valeur, vf, ink, { anchor: 'end' });
      const nx = x0 + (n ? cw + 10 * k : 0);
      const r = fitLine(it.nom, fnt('F', 600, ns), ns, 12, x0 + w - vw - 10 - nx);
      svg += T(nx, y + 22 * k, it.nom, r.f, ink);
    }
    if (L.lines.length) svg += TL(x0, y + L.head + s * 0.95, L.lines, tf, ink, lh);
  });
  return { svg, h: best.h, ok: best.ok };
}
function stats(card, theme, ink, x0, w, y, divider, withLine) {
  const cols = [x0 + w / 6, x0 + w / 2, x0 + 5 * w / 6];
  const lab = fnt('N', 900, 11, false, 0.77), vf = fnt('F', 600, 17);
  let s = withLine ? `<path d="M${x0} ${y + 0.75}H${x0 + w}" stroke="${divider}" stroke-width="1.5"/>` : '';
  const labels = ['FAIBLESSE', 'RÉSISTANCE', 'RETRAITE'];
  labels.forEach((l, i) => { s += T(cols[i], y + 14, l, lab, theme.k, { anchor: 'middle' }); });
  const valeur = (v, cx) => {
    if (!v || !v.theme) return T(cx, y + 37, '—', vf, ink, { anchor: 'middle' });
    const t = TH[v.theme] || TH.quotidien, tw = width(v.valeur || '', vf), tot = 22 + 4 + tw, sx = cx - tot / 2;
    return badge(t, sx, y + 20, 22) + T(sx + 26, y + 37, v.valeur || '', vf, ink);
  };
  s += valeur(card.faiblesse, cols[0]) + valeur(card.resistance, cols[1]);
  const n = Math.max(0, Math.min(5, +card.retraite || 0));
  if (!n) s += T(cols[2], y + 37, '—', vf, ink, { anchor: 'middle' });
  else { const tot = n * 22 + (n - 1) * 2, sx = cols[2] - tot / 2; for (let i = 0; i < n; i++) s += badge(TH.quotidien, sx + i * 24, y + 20, 22); }
  return s;
}

// ================= Rendu d'une carte =================
// card : données ; ctx : { numero, mois, p (préfixe d'ids), vignette: {image, nom} }
function renderBase(card, ctx) {
  ctx = ctx || {};
  const p = ctx.p || 'c';
  const warn = [];
  const cat = card.categorie || 'moment';
  const theme = TH[card.theme] || THEMES[0];
  const fullArt = (card.rarete === 'full-art' || card.rarete === 'secrete') && cat !== 'theme';
  const rare = card.rarete === 'rare';
  const vif = rare || cat === 'theme' || (cat === 'citation' && fullArt);
  const ink = theme.ink;
  const divider = tint(shade(theme.c, 0.12), 0.25);
  let out = bordureRarete(card, p);

  // ---------- Carte thème ----------
  if (cat === 'theme') {
    out += fondInterieur(theme, true, p, card.reverse ? reverseFond(theme.c, GLYPHS[theme.glyph], p, card.reverse) : null);
    out += etiquette('CARTE THÈME', theme.k, null, 38, 34).svg;
    out += T(466, 51, ctx.numero || '', fnt('N', 900, 12, false, 0.7), theme.k, { anchor: 'end' });
    const nf = fitLine(theme.nom, fnt('F', 700, 46), 46, 28, 420);
    out += T(252, 120.5, theme.nom, nf.f, rgba(theme.k, 0.4), { anchor: 'middle' }) + T(252, 117.5, theme.nom, nf.f, '#FFFFFF', { anchor: 'middle' }) + T(252, 118, theme.nom, nf.f, ink, { anchor: 'middle' });
    out += `<circle cx="252" cy="318" r="180" fill="#FFFFFF" fill-opacity="0.12"/><circle cx="252" cy="318" r="164" fill="#FFFFFF" fill-opacity="0.22"/><circle cx="252" cy="318" r="150" fill="#FFFFFF" fill-opacity="0.45"/>`;
    out += badge(theme, 134, 200, 236);
    const devise = card.devise != null && card.devise !== '' ? card.devise : theme.devise;
    const df = fitBlock('« ' + devise + ' »', fnt('N', 700, 20, true), 20, 15, 400, 2, 1.25);
    if (!df.ok) warn.push('devise');
    const boxH = df.lines.length * df.f.size * 1.25 + 36;
    const by = 624 - boxH;
    out += `<rect x="38.75" y="${f1(by)}" width="426.5" height="${f1(boxH)}" rx="10" fill="#FFFCF6" fill-opacity="0.9" stroke="${rgba(theme.c, 0.5)}" stroke-width="1.5"/>`;
    out += TL(252, by + 12 + df.f.size, df.lines, df.f, ink, 1.25, { anchor: 'middle' });
    out += T(252, by + boxH - 11, theme.contenu, fnt('N', 700, 13), theme.k, { anchor: 'middle' });
    out += pied(card, ctx, 38, 428, 671.5, theme, ink);
    return { svg: out, warn, fen: null };
  }

  // ---------- Moment ----------
  if (cat === 'moment') {
    const evo = card.stade === 'evolution-1' || card.stade === 'evolution-2';
    if (fullArt) out += fondInterieur(theme, false, p, imageDans(card.image, { x: 22, y: 22, w: 460, h: 660 }, p, theme, { placeholder: 'Ajoute une image (pleine carte)', mini: true }));
    else out += fondInterieur(theme, vif, p, card.reverse ? reverseFond(theme.c, GLYPHS[theme.glyph], p, card.reverse) : null);
    // image + cadre
    let extra = 0, bas = 0;
    if (!fullArt && card.imageAuto) {
      const z0 = zoneCapacites(card, theme, ink, 37, 430, 357, 196, divider);
      bas = card.petitePhrase ? 0 : 48;
      extra = Math.max(0, Math.floor(196 - z0.h - (z0.h ? 2 : -4))) + bas;
    }
    const fenM = { x: 43, y: 88, w: 418, h: 238 + extra };
    if (!fullArt) {
      out += imageDans(card.image, fenM, p, theme);
      out += cadre(37, 82, 430, 250 + extra);
      if (card.promo) out += bandeauPromo(fenM, p);
    }
    // en-tête
    const hx0 = fullArt ? 40 : 37, hx1 = fullArt ? 464 : 467;
    const hy = fullArt ? 30 : 29, hh = evo ? 56 : 50;
    if (fullArt && card.promo) out += bandeauPromo({ x: 22, y: 30 + hh, w: 460, h: 560 }, p);
    if (fullArt) out += gravureCadre(shade(theme.c, 0.1), p) + panneauVerre(p, 30, 30, 444, hh, 10, card.image, theme, 0.46);
    const cy = hy + hh / 2;
    out += badge(theme, hx1 - 40, cy - 20, 40);
    const psf = fnt('F', 700, 30), psw = width(card.ps || '', psf);
    const psx = hx1 - 48;
    out += T(psx, cy + 10.5, card.ps || '', psf, '#9A3B2E', { anchor: 'end' }) ;
    const plf = fnt('N', 900, 12.5, false, 0.5), plw = width('PS', plf);
    if (card.ps) out += T(psx - psw - 4 - plw, cy + 10, 'PS', plf, '#9A3B2E');
    const nameRight = psx - psw - (card.ps ? plw + 14 : 6);
    let nx;
    if (evo) {
      const vx = hx0 + (fullArt ? 0 : 0), vy = cy - 22;
      const vimg = ctx.vignette && ctx.vignette.image;
      out += imageDans(vimg, { x: vx + 3, y: vy + 3, w: 52, h: 38 }, p, theme, { id: 'vig', mini: true });
      out += cadre(vx, vy, 58, 44, 3);
      nx = vx + 58 + 9;
      const lab = card.stade === 'evolution-1' ? 'ÉVOLUTION 1' : 'ÉVOLUTION 2';
      const de = (ctx.vignette && ctx.vignette.nom) || card.evolueDeNom || '…';
      const lf = fnt('N', 900, 10.5, false, 0.6), ef = fnt('N', 800, 10.5, true);
      const lw = width(lab + ' · ', lf);
      const er = fitLine('évolue de ' + de, ef, 10.5, 8, nameRight - nx - lw);
      if (!er.ok) warn.push('evolueDe');
      out += T(nx, cy - 8, lab + ' · ', lf, theme.k) + T(nx + lw, cy - 8, 'évolue de ' + de, er.f, theme.k);
      const r = fitLine(card.nom || '', fnt('F', 700, 28), 28, 18, nameRight - nx);
      if (!r.ok) warn.push('nom');
      out += nomTexte(nx, cy + 18, card.nom || '', r.f, ink, rare, theme);
    } else {
      const pl = plaqueStade('BASE', hx0, cy - 11);
      out += pl.svg;
      nx = hx0 + pl.w + 9;
      const r = fitLine(card.nom || '', fnt('F', 600, 31), 31, 20, nameRight - nx);
      if (!r.ok) warn.push('nom');
      out += nomTexte(nx, cy + 11, card.nom || '', r.f, ink, rare, theme);
    }
    if (!fullArt) {
      if (card.infos) { const pi = plaqueInfos(card.infos, 252, 321 + extra, 380); if (!pi.ok) warn.push('infos'); out += pi.svg; }
      const zMax = 196 + bas - extra + 2, zc = zoneCapacites(card, theme, ink, 37, 430, 0, zMax, divider);
      const dz = !card.imageAuto && zc.h ? Math.max(0, Math.floor((zMax - 10 - zc.h) / 2)) : 0;
      const z = zoneCapacites(card, theme, ink, 37, 430, 357 + extra + dz, zMax - dz, divider);
      if (!z.ok) warn.push('capacites');
      out += z.svg;
      out += stats(card, theme, ink, 37, 430, 559 + bas, divider, true);
      if (card.petitePhrase) {
        const r = fitBlock(card.petitePhrase, fnt('N', 500, 14.5, true), 14.5, 11.5, 406, 2, 1.3);
        if (!r.ok) warn.push('petitePhrase');
        out += `<rect x="37.75" y="611.75" width="428.5" height="42.5" rx="4" fill="#FFFCF0" fill-opacity="0.85" stroke="${divider}" stroke-width="1.5"/><rect x="40.5" y="614.5" width="423" height="37" rx="2" fill="none" stroke="${tint(theme.c, 0.6)}" stroke-width="1"/>`;
        const th = r.lines.length * r.f.size * 1.3;
        out += TL(48, 633 - th / 2 + r.f.size * 0.95, r.lines, r.f, ink, 1.3);
      }
      out += pied(card, ctx, 37, 430, 671.5, theme, ink);
    } else {
      // bloc bas
      const x0 = 42, w = 420;
      const z = zoneCapacites(card, theme, ink, x0, w, 0, 210, divider);
      if (!z.ok) warn.push('capacites');
      const pp = card.petitePhrase ? fitBlock(card.petitePhrase, fnt('N', 500, 14, true), 14, 11.5, w, 2, 1.3) : null;
      if (pp && !pp.ok) warn.push('petitePhrase');
      const ppH = pp ? pp.lines.length * pp.f.size * 1.3 + 8 : 0;
      const blockH = 8 + (z.h ? z.h + 6 : 0) + 46 + ppH + 24;
      const top = 674 - blockH;
      out += panneauVerre(p, 30, top, 444, blockH, 10, card.image, theme, 0.5);
      if (z.h) { const zz = zoneCapacites(card, theme, ink, x0, w, top + 8, 210, divider); out += zz.svg; }
      out += stats(card, theme, ink, x0, w, top + 8 + (z.h ? z.h + 6 : 0), divider, !!z.h);
      if (pp) out += `<path d="M${x0} ${f1(674 - 24 - ppH + 1)}H${x0 + w}" stroke="${divider}" stroke-width="1"/>` + TL(x0, 674 - 24 - ppH + 5 + pp.f.size * 0.95, pp.lines, pp.f, ink, 1.3);
      out += pied(card, ctx, x0, w, 674 - 9, theme, ink);
      if (!(card.image && card.image.data) && top - 34 - 92 > 96) out += marqueurImage(theme.c, 252, (92 + top - 34) / 2 - 4);
      var tamponFA = { x: 376, y: Math.max(150, Math.min(220, (92 + top - 34) / 2)) };
      if (card.infos) {
        const f = fitLine(card.infos, fnt('N', 800, 12.5, true), 12.5, 10, 400);
        const tw = width(card.infos, f.f) + 24;
        out += `<rect x="${f1(466 - tw)}" y="${f1(top - 30)}" width="${f1(tw)}" height="22" rx="11" fill="#2E2A3A" fill-opacity="0.72"/>` + T(466 - tw / 2, top - 15, card.infos, f.f, '#FFF3DA', { anchor: 'middle' });
      }
    }
    return { svg: out, warn, fen: fullArt ? { x: 22, y: 22, w: 460, h: 660 } : fenM, tampon: fullArt ? tamponFA : null };
  }

  // ---------- Atouts : objet, lieu, personnage, citation ----------
  return renderAtout(card, ctx, p, out, fullArt, rare, warn);
}

// Icône d'un sous-type d'atout (24 × 24), couleur fg, détails bg
function iconeAtout(cat, fg, bg) {
  if (cat === 'objet') return `<path d="M4 9.5h16v9.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="${fg}"/><path d="M3 6.5h18v3H3z" fill="${fg}"/><path d="M12 6.5V21" stroke="${bg}" stroke-width="2"/><path d="M12 6.5C10 3 6.5 3.5 7 5.5c.3 1 2.5 1 5 1M12 6.5c2-3.5 5.5-3 5-1-.3 1-2.5 1-5 1" stroke="${fg}" stroke-width="1.7" fill="none" stroke-linecap="round"/>`;
  if (cat === 'lieu') return `<path d="M12 2.5a7 7 0 0 0-7 7c0 5 7 12 7 12s7-7 7-12a7 7 0 0 0-7-7z" fill="${fg}"/><circle cx="12" cy="9.5" r="2.7" fill="${bg}"/>`;
  if (cat === 'personnage') return `<circle cx="12" cy="7.8" r="4.3" fill="${fg}"/><path d="M4 20.5c0-4.4 3.6-7.6 8-7.6s8 3.2 8 7.6z" fill="${fg}"/>`;
  return `<path d="${GLYPHS.quote}" fill="${fg}"/>`;
}

function fondAtout(C, vif, p, contenu) {
  const a = vif ? 0.75 : 0.55;
  return `<defs><clipPath id="${p}int"><rect x="22" y="22" width="460" height="660" rx="10"/></clipPath><pattern id="${p}raie" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.2" height="6" fill="#FFFFFF" fill-opacity="${a}"/></pattern><pattern id="${p}raie2" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="1" height="7" fill="#FFFFFF" fill-opacity="0.16"/></pattern></defs>` +
    `<rect x="20.5" y="23" width="463" height="663" rx="11.5" fill="#1E2830" fill-opacity="0.3"/>` +
    `<rect x="21.25" y="21.25" width="461.5" height="661.5" rx="10.75" fill="none" stroke="#8E949C" stroke-width="1.5"/>` +
    `<g clip-path="url(#${p}int)">` + (contenu || `<rect x="22" y="22" width="460" height="660" fill="${vif ? '#DDE2E7' : '#E6E9EC'}"/><rect x="22" y="22" width="460" height="660" fill="url(#${p}raie)"/><path d="M22 470 L482 230 V330 L22 570 Z" fill="#FFFFFF" fill-opacity="0.28"/><path d="M22 600 L482 360 V380 L22 620 Z" fill="#FFFFFF" fill-opacity="0.22"/>`) +
    `</g>`;
}
// Bandeau de couleur du type : posé PAR-DESSUS l'image, qui semble sortir de dessous.
function bandeauAtout(C, p) {
  return `<g clip-path="url(#${p}int)"><path d="M22 22 H482 V104 L22 116 Z" fill="${C.c}"/><path d="M22 22 H482 V104 L22 116 Z" fill="url(#${p}raie2)"/><path d="M22 116 L482 104 V110 L22 122 Z" fill="${C.clair}"/></g>`;
}

function cadreArgent(x, y, w, h) {
  return `<rect x="${x - 1.5}" y="${y + 1.5}" width="${w + 3}" height="${h + 3}" rx="12" fill="#1E2830" fill-opacity="0.25"/><rect x="${x - 1.5}" y="${y - 1.5}" width="${w + 3}" height="${h + 3}" rx="12" fill="#8E949C"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10.5" fill="#D3D8DE"/><path d="M${x + 10} ${y + 1.2}H${x + w - 10}" stroke="#F5F7F9" stroke-width="1.5" stroke-linecap="round"/>`;
}

function renderAtout(card, ctx, p, out, fullArt, rare, warn) {
  const cat = card.categorie, C = CATS[cat], isCit = cat === 'citation';
  const ink = '#262B31', slate = '#4A525B';
  const pleine = fullArt && !isCit;
  // Full art d'une citation : la photo choisie sert de fond (la phrase passe dans un panneau de verre)
  const citPhoto = fullArt && isCit && !!(card.image && card.image.data);
  const img = pleine || citPhoto ? imageDans(card.image, { x: 22, y: 22, w: 460, h: 660 }, p, { c: C.c }, { placeholder: 'Ajoute une image (pleine carte)', mini: true }) : null;
  out += fondAtout(C, rare, p, img || (card.reverse && !isCit ? reverseFond(C.c, `<g>${iconeAtout(cat, C.c, '#FFFFFF')}</g>`, p, card.reverse) : null));
  if (pleine) out += gravureCadre(C.c, p);
  if (pleine && card.promo) out += bandeauPromo({ x: 22, y: 110, w: 460, h: 572 }, p);

  // En-tête dans le bandeau (ajouté après l'image, avec le bandeau)
  let entete = T(40, 46, 'ATOUT', fnt('N', 900, 12.5, false, 3), '#FFFFFF', { opacity: 0.88 });
  const pf = fnt('N', 900, 11.5, false, 1.2), pw = 14 + 6 + width(C.label, pf) + 20;
  entete += `<rect x="${f1(466 - pw)}" y="30.5" width="${f1(pw)}" height="23" rx="11.5" fill="${C.fonce}" fill-opacity="0.35"/><rect x="${f1(466 - pw)}" y="29" width="${f1(pw)}" height="23" rx="11.5" fill="#FFFFFF"/>` +
    `<g transform="translate(${f1(466 - pw + 9)} 33.5) scale(0.6)">${iconeAtout(cat, C.c, '#FFFFFF')}</g>` + T(466 - pw + 29, 45, C.label, pf, C.c);
  const nr = fitLine(card.nom || '', fnt('F', 600, 34), 34, 22, 426);
  if (!nr.ok) warn.push('nom');
  if (rare) entete += T(40, 92, card.nom || '', nr.f, '#E8C46A');
  entete += T(40, 90.5, card.nom || '', nr.f, C.fonce, { opacity: 0.55 }) + T(40, 88, card.nom || '', nr.f, '#FFFFFF');

  // Règle (bas)
  const regleTexte = card.regle != null && card.regle !== '' ? card.regle : C.regle;
  const titreRegle = card.titreRegle && card.titreRegle.trim() ? card.titreRegle.trim().toLocaleUpperCase('fr-FR') : C.titreRegle;
  const rr = fitBlock(regleTexte, fnt('N', 700, 13.5, true), 13.5, 11, 406, 2, 1.25);
  if (!rr.ok) warn.push('regle');
  const regleH = 22 + rr.lines.length * rr.f.size * 1.25 + 6;
  const regleTop = 654 - regleH;
  const panneauBas = regleTop - 8;

  // Texte du panneau (ajusté à la place disponible)
  const citPleine = fullArt && isCit;
  const panneauStd = citPleine ? 452 : 360;
  const tete = [];
  if (cat === 'personnage') tete.push({ type: 'pill', txt: 'APPARITIONS : ' + (card.apparitions || 1) });
  if (isCit && (card.infos || (card.citation && card.citation.auteur))) tete.push({ type: 'cit', date: card.infos || '', auteur: card.citation && card.citation.auteur ? '— ' + card.citation.auteur : '' });
  const teteH = tete.length ? 26 : 0;
  const textes = isCit ? (card.citation && card.citation.contexte ? [['CONTEXTE', card.citation.contexte]] : []) : [[null, card.effet1 || ''], [null, card.effet2 || '']];
  const topMin = pleine || citPhoto ? 140 : panneauStd;
  const maxH = panneauBas - topMin - 30 - teteH;
  let chosen = null;
  for (let s = 18; s >= 13; s -= 0.5) {
    const s2 = Math.max(13, s - 1.5);
    let h = 0; const parts = [];
    textes.forEach(([lab, txt], i) => {
      if (!txt && !lab) return;
      const f = isCit ? fnt('N', 500, s) : (i === 0 ? fnt('N', 600, s) : fnt('N', 500, s2));
      const lines = wrap(txt, f, 398);
      const ph = (lab ? 17 : 0) + lines.length * f.size * 1.32;
      parts.push({ lab, f, lines, y: h, ph });
      h += ph + 10;
    });
    chosen = { parts, h: Math.max(0, h - 10), ok: h - 10 <= maxH };
    if (chosen.ok) break;
  }
  if (!chosen.ok) warn.push(isCit ? 'contexte' : 'effet');
  const besoin = chosen.h + 30 + teteH;
  // Image agrandie (option) : le panneau se réduit au texte, l'image prend la place libérée.
  // citation sans date, ni auteur, ni contexte : pas de panneau vide, la phrase prend la place
  const citVide = isCit && !tete.length && !chosen.parts.length;
  // citation longue : la boîte de la phrase grandit d'elle-même quand le panneau du bas a de la place
  const citLongue = isCit && !fullArt && !card.imageAuto && fitBlock(card.citation && card.citation.phrase || '', fnt('F', 600, 30), 30, 18, 298, 5, 1.18, 190).f.size < 24;
  const extra = !fullArt && (card.imageAuto || citVide || citLongue) ? Math.max(0, Math.floor(panneauBas - panneauStd - (citVide ? -8 : besoin))) : 0;
  const pTop = citVide ? panneauBas : pleine || citPhoto ? Math.max(topMin, panneauBas - besoin) : panneauStd + extra;
  const pH = panneauBas - pTop;

  // Image (ou phrase pour une citation)
  // La fenêtre commence sous le bandeau (y 100) ; sa partie visible commence vers y 112 à 124.
  const fen = { x: 43, y: 100, w: 418, h: 242 + extra };
  const vis = { x: 43, y: 122, w: 418, h: 220 + extra };
  if (isCit && citPhoto) {
    const qr = fitCentre(card.citation && card.citation.phrase || '', fnt('F', 600, 32), 32, 16, 330, 6, 1.18, Math.max(60, pTop - 12 - 136 - 46));
    if (!qr.ok) warn.push('phrase');
    const th = qr.lines.length * qr.f.size * 1.18, hP = th + 46, yP = pTop - 12 - hP;
    out += panneauVerre(p, 37, yP, 430, hP, 10, card.image, { c: C.c }, 0.62, '#FFFFFF');
    const gq = fnt('F', 700, 64);
    out += T(50, yP + 46, '«', gq, C.c, { opacity: 0.28 }) + T(454, yP + hP - 6, '»', gq, C.c, { opacity: 0.28, anchor: 'end' });
    out += TL(252, yP + 23 + qr.f.size * 0.9, qr.lines, qr.f, ink, 1.18, { anchor: 'middle' });
    if (card.promo) out += bandeauPromo({ x: 22, y: 110, w: 460, h: 572 }, p);
  } else if (isCit) {
    const box = citPleine ? { x: 37, y: 136, w: 430, h: citVide ? panneauBas - 152 : 300 } : vis;
    if (!citPleine) {
      out += cadreArgent(37, 94, 430, 254 + extra);
      out += `<defs><pattern id="${p}lig" width="10" height="26" patternUnits="userSpaceOnUse" y="${box.y + 8}"><rect width="10" height="1.5" fill="${C.c}" fill-opacity="0.14"/></pattern></defs><rect x="${fen.x}" y="${fen.y}" width="${fen.w}" height="${fen.h}" rx="6" fill="#FFFDF8"/><rect x="${fen.x}" y="${fen.y}" width="${fen.w}" height="${fen.h}" rx="6" fill="url(#${p}lig)"/>`;
    }
    // guillemets dans les coins, hors de la colonne de texte
    const gf = fnt('F', 700, 96);
    out += T(box.x + 10, box.y + 70, '«', gf, C.c, { opacity: 0.2 }) + T(box.x + box.w - 10, box.y + box.h - 10, '»', gf, C.c, { opacity: 0.2, anchor: 'end' });
    const qmax = citPleine ? 40 : 30 + Math.min(10, extra / 12);
    const qr = fitCentre(card.citation && card.citation.phrase || '', fnt('F', 600, qmax), qmax, 18, box.w - 120, citPleine ? 7 : 5 + Math.floor(extra / 40), 1.18, box.h - 30);
    if (!qr.ok) warn.push('phrase');
    const th = qr.lines.length * qr.f.size * 1.18;
    out += TL(box.x + box.w / 2, box.y + box.h / 2 - th / 2 + qr.f.size * 0.9, qr.lines, qr.f, ink, 1.18, { anchor: 'middle' });
    if (!citPleine) out += `<rect x="${fen.x}" y="${fen.y}" width="${fen.w}" height="${fen.h}" rx="6" fill="none" stroke="#F5F7F9" stroke-width="1.5"/>`;
    if (card.promo) out += bandeauPromo(citPleine ? { x: 22, y: 110, w: 460, h: 572 } : { x: 43, y: 110, w: 418, h: fen.y + fen.h - 110 }, p);
  } else if (!fullArt) {
    out += cadreArgent(37, 94, 430, 254 + extra);
    out += imageDans(card.image, Object.assign({ rx: 6 }, fen), p, { c: C.c });
    out += `<rect x="${fen.x}" y="${fen.y}" width="${fen.w}" height="${fen.h}" rx="6" fill="none" stroke="#F5F7F9" stroke-width="1.5"/>`;
    if (card.promo) out += bandeauPromo({ x: 43, y: 110, w: 418, h: fen.y + fen.h - 110 }, p);
    if (card.infos) {
      const f = fitLine(card.infos, fnt('N', 800, 12, true), 12, 10, 380);
      const tw = width(card.infos, f.f) + 24;
      out += `<rect x="${fen.x + 8}" y="${fen.y + fen.h - 30}" width="${f1(tw)}" height="22" rx="11" fill="#262B31" fill-opacity="0.72"/>` + T(fen.x + 8 + tw / 2, fen.y + fen.h - 14.8, card.infos, f.f, '#FFFFFF', { anchor: 'middle' });
    }
  }

  // Bandeau et en-tête, par-dessus l'image
  out += bandeauAtout(C, p) + entete;

  // Panneau de texte
  const filig = Math.min(4.2, Math.max(0, (pH - 24) / 24));
  if (pH > 0) out += `<defs><clipPath id="${p}pan"><rect x="37" y="${f1(pTop)}" width="430" height="${f1(pH)}" rx="10"/></clipPath></defs>` +
    `<rect x="37" y="${f1(pTop + 1.5)}" width="430" height="${f1(pH)}" rx="10" fill="#1E2830" fill-opacity="0.12"/>` +
    `<g clip-path="url(#${p}pan)">${pleine ? panneauVerre(p, 37, pTop, 430, pH, 10, card.image, { c: C.c }, 0.52, '#FFFFFF') : `<rect x="37" y="${f1(pTop)}" width="430" height="${f1(pH)}" fill="#FFFFFF" fill-opacity="0.95"/>`}<rect x="37" y="${f1(pTop)}" width="430" height="5" fill="${C.c}"/>` +
    (pH > 110 ? `<g transform="translate(${f1(455 - filig * 21)} ${f1(pTop + pH - filig * 24.8)}) scale(${f1(filig)})" opacity="0.07">${iconeAtout(cat, C.c, '#FFFFFF')}</g>` : '') + `</g>` +
    `<rect x="37.75" y="${f1(pTop + 0.75)}" width="428.5" height="${f1(pH - 1.5)}" rx="9.5" fill="none" stroke="${C.clair}" stroke-width="1.5"/>`;
  let y = pTop + 19;
  tete.forEach(t => {
    if (t.type === 'pill') { const f = fnt('N', 900, 11.5, false, 0.8), w = width(t.txt, f) + 20; out += `<rect x="53" y="${f1(y - 4)}" width="${f1(w)}" height="21" rx="10.5" fill="${C.c}" fill-opacity="0.12"/>` + T(63, y + 11, t.txt, f, C.fonce); }
    if (t.type === 'cit') {
      if (t.date) out += T(53, y + 11, t.date, fnt('N', 800, 12.5, true), slate);
      if (t.auteur) { const f = fitLine(t.auteur, fnt('N', 800, 15, true), 15, 11, 240); out += T(451, y + 12, t.auteur, f.f, C.c, { anchor: 'end' }); }
    }
  });
  y += teteH;
  chosen.parts.forEach(pt => {
    let yy = y + pt.y;
    if (pt.lab) { out += T(53, yy + 11, pt.lab, fnt('N', 900, 10.5, false, 1), C.c); yy += 17; }
    out += TL(53, yy + pt.f.size * 0.95, pt.lines, pt.f, ink, 1.32);
  });

  if (pleine && card.infos) {
    const f = fitLine(card.infos, fnt('N', 800, 12.5, true), 12.5, 10, 400), tw = width(card.infos, f.f) + 24;
    out += `<rect x="${f1(467 - tw)}" y="${f1(pTop - 30)}" width="${f1(tw)}" height="22" rx="11" fill="#262B31" fill-opacity="0.72"/>` + T(467 - tw / 2, pTop - 15, card.infos, f.f, '#FFFFFF', { anchor: 'middle' });
  }
  // Bandeau de règle
  out += `<rect x="37" y="${f1(regleTop + 1.5)}" width="430" height="${f1(regleH)}" rx="7" fill="#1E2830" fill-opacity="0.2"/><rect x="37" y="${f1(regleTop)}" width="430" height="${f1(regleH)}" rx="7" fill="${C.fonce}"/>` +
    T(49, regleTop + 15, titreRegle, fitLine(titreRegle, fnt('N', 900, 10.5, false, 1.05), 10.5, 8, 406).f, C.clair) + TL(49, regleTop + 22 + rr.f.size, rr.lines, rr.f, '#FFFFFF', 1.25);

  // Pied
  if (pleine || citPhoto) out += panneauVerre(p, 30, 657, 444, 21, 8, card.image, { c: C.c }, 0.55, '#FFFFFF');
  if (pleine && !(card.image && card.image.data) && pTop - 34 - 124 > 96) out += marqueurImage(C.c, 252, (124 + pTop - 34) / 2 - 4);
  out += pied(card, ctx, 37, 430, 671.5, null, slate);
  const tamponA = isCit ? (citPhoto ? { x: 376, y: 170 } : { x: 388, y: panneauBas - (pH > 0 ? 62 : 70) }) : pleine ? { x: 376, y: Math.max(160, Math.min(220, (124 + pTop - 34) / 2)) } : null;
  return { svg: out, warn, fen: isCit ? (citPhoto ? { x: 22, y: 22, w: 460, h: 660 } : null) : (pleine ? { x: 22, y: 22, w: 460, h: 660 } : fen), tampon: tamponA };
}

// ================= Verso =================
function verso(p) {
  p = p || 'v';
  const half = `<path d="M60 132 H110 V178 H60 L76 155 Z" fill="#B88F33"/><path d="M444 132 H394 V178 H444 L428 155 Z" fill="#B88F33"/><path d="M100 166 L110 178 L110 166 Z" fill="#8A6A22"/><path d="M404 166 L394 178 L394 166 Z" fill="#8A6A22"/><rect x="100" y="114" width="304" height="52" fill="#E8C46A"/><path d="M100 118 H404" stroke="#FFF1C6" stroke-opacity="0.7" stroke-width="2"/><path d="M100 163 H404" stroke="#B88F33" stroke-opacity="0.6" stroke-width="2"/>` + T(252, 156, 'MÉMODEX', fnt('F', 700, 32, false, 4), '#141E3D', { anchor: 'middle', opacity: 0.35 }) + T(252, 154, 'MÉMODEX', fnt('F', 700, 32, false, 4), '#22305A', { anchor: 'middle' }) + T(252, 214, 'COLLECTION DE MOMENTS', fnt('N', 900, 12, false, 5), '#E8C46A', { anchor: 'middle' }) + `<path d="M40 30l2.2 5.6 5.6 2.2-5.6 2.2-2.2 5.6-2.2-5.6-5.6-2.2 5.6-2.2z" fill="#E8C46A"/><path d="M464 30l2.2 5.6 5.6 2.2-5.6 2.2-2.2 5.6-2.2-5.6-5.6-2.2 5.6-2.2z" fill="#E8C46A"/><path d="M220 323l4.4 9.6 10.4 1.2-7.7 7.1 2.1 10.3-9.2-5.2-9.2 5.2 2.1-10.3-7.7-7.1 10.4-1.2z" fill="#FFE7A8"/><circle cx="236" cy="312" r="1.8" fill="#FFE7A8" fill-opacity="0.75"/>`;
  let rings = ''; for (let r = 150; r <= 472; r += 46) rings += `<circle cx="252" cy="352" r="${r}"/>`;
  return `<defs><pattern id="${p}et" width="56" height="64" patternUnits="userSpaceOnUse"><circle cx="8" cy="10" r="1.3" fill="#C9D3F2" fill-opacity="0.45"/><circle cx="48" cy="54" r="1.3" fill="#C9D3F2" fill-opacity="0.45"/><circle cx="36" cy="26" r="0.9" fill="#C9D3F2" fill-opacity="0.4"/><circle cx="20" cy="38" r="0.9" fill="#C9D3F2" fill-opacity="0.4"/><path d="M46 6l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z" fill="#E8C46A" fill-opacity="0.5"/><path d="M10 52l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z" fill="#E8C46A" fill-opacity="0.5"/></pattern><g id="${p}moitie">${half}</g></defs>` +
    `<rect x="-24" y="-24" width="552" height="752" fill="#22305A"/><rect x="-24" y="-24" width="552" height="752" fill="url(#${p}et)"/><g fill="none" stroke="#2A3A6C" stroke-width="16">${rings}</g>` +
    `<rect x="17" y="17" width="470" height="670" rx="17" fill="none" stroke="#D9B864" stroke-width="2.5"/><rect x="24" y="24" width="456" height="656" rx="12" fill="none" stroke="#D9B864" stroke-opacity="0.45" stroke-width="1"/>` +
    `<circle cx="252" cy="352" r="104" fill="#141E3D" fill-opacity="0.35"/><circle cx="252" cy="352" r="96" fill="#D9B864"/><circle cx="252" cy="352" r="99" fill="none" stroke="#D9B864" stroke-width="14" stroke-dasharray="0 25.92" stroke-linecap="round"/><circle cx="252" cy="352" r="88" fill="none" stroke="#F4DD98" stroke-width="2"/><circle cx="252" cy="352" r="80" fill="#22305A"/><circle cx="252" cy="352" r="74" fill="none" stroke="#D9B864" stroke-width="1.5" stroke-dasharray="2 5" stroke-linecap="round"/><path d="M220 336 L284 368" stroke="#E8C46A" stroke-width="1.6" stroke-dasharray="3 4" stroke-linecap="round"/>` +
    `<use href="#${p}moitie"/><use href="#${p}moitie" transform="rotate(180 252 352)"/>`;
}

// ================= Booster (mm) =================
// cfg : { entete, grand, petit, bandeau, embleme: 'symbole' | 'themes', symbole, image, libelle, legende: 'raretes' | 'themes', face }
// p : préfixe des identifiants SVG, pour que plusieurs boosters cohabitent sur une même page.
const DEUX_ETOILES = `<path d="M65.5 58.5 L78.5 65.5" stroke="#E8C46A" stroke-width="0.45" stroke-dasharray="0.9 1.1" stroke-linecap="round"/><g transform="translate(65.5 58.5) scale(0.32) translate(-220 -336)"><path d="M220 323l4.4 9.6 10.4 1.2-7.7 7.1 2.1 10.3-9.2-5.2-9.2 5.2 2.1-10.3-7.7-7.1 10.4-1.2z" fill="#FFE7A8"/></g><g transform="translate(78.5 65.5) scale(0.32) translate(-220 -336)"><path d="M220 323l4.4 9.6 10.4 1.2-7.7 7.1 2.1 10.3-9.2-5.2-9.2 5.2 2.1-10.3-7.7-7.1 10.4-1.2z" fill="#FFE7A8"/></g>`;
function boosterParts(cfg, p) {
  p = p || 'b';
  const grand = String(cfg.grand || '').toUpperCase(), petit = String(cfg.petit || '').toUpperCase();
  const bandeau = String(cfg.bandeau || 'Cartes souvenirs').toUpperCase();
  const themes = cfg.embleme === 'themes';
  const bw = Math.max(34, bandeau.length * 1.75 + 6);
  // Centre du sceau : un peu plus haut quand les 9 badges l'entourent.
  const cy = themes ? 59 : 62, sr = themes ? 0.78 : 1;
  const centre = themes ? DEUX_ETOILES
    : cfg.image ? `<image href="${esc(cfg.image)}" x="57.8" y="47.8" width="28.4" height="28.4" preserveAspectRatio="xMidYMid slice" clip-path="url(#${p}bimg)"/><circle cx="72" cy="62" r="14.2" fill="none" stroke="#F4DD98" stroke-width="0.5"/>`
    : symbole(cfg.symbole, 59.4, 49.4, 25.2);
  const sceau = `<g transform="translate(72 ${cy}) scale(${sr}) translate(-72 -62)"><circle cx="72" cy="62.6" r="19" fill="#141E3D" fill-opacity="0.4"/><circle cx="72" cy="62" r="17.4" fill="#D9B864"/><circle cx="72" cy="62" r="18" fill="none" stroke="#D9B864" stroke-width="2.6" stroke-dasharray="0 5.655" stroke-linecap="round"/><circle cx="72" cy="62" r="15.6" fill="none" stroke="#F4DD98" stroke-width="0.4"/><circle cx="72" cy="62" r="14.2" fill="#22305A"/>${centre}</g>` +
    (themes ? THEMES.map((th, i) => { const a = (-90 + i * 40) * Math.PI / 180; return badge(th, 72 + 21.5 * Math.cos(a) - 2.9, cy + 21.5 * Math.sin(a) - 2.9, 5.8); }).join('') : '');
  const tg = grand ? Math.min(5.6, 62 / (grand.length * 0.74)) : 5.6;
  let rays = '';
  for (let i = 0; i < 24; i++) { const a0 = (i * 15) * Math.PI / 180, a1 = (i * 15 + 6) * Math.PI / 180; rays += `M72 62L${f1(72 + 90 * Math.cos(a0))} ${f1(62 + 90 * Math.sin(a0))}L${f1(72 + 90 * Math.cos(a1))} ${f1(62 + 90 * Math.sin(a1))}Z`; }
  const rbGlyph = (glyph, edge, fg, n) => (n > 1 ? Array.from({ length: n }, (_, i) => `<g transform="translate(${f1(24 - n * 7.2 + i * 14.4)} ${n === 3 ? 17 : 14}) scale(${n === 3 ? 0.58 : 0.66})"><path d="${GLYPHS[glyph]}" fill="${edge}" transform="translate(0 1.4)"/><path d="${GLYPHS[glyph]}" fill="${fg}"/></g>`).join('') : `<g transform="translate(12 11.5)"><path d="${GLYPHS[glyph]}" fill="${edge}" transform="translate(0 1.2)"/><path d="${GLYPHS[glyph]}" fill="${fg}"/></g>`);
  const rb = (id, bg, edge, fg, rx, glyph, spark, n, prisme) => `<g id="${id}"><rect x="2" y="3.5" width="44" height="43" rx="${rx}" fill="${edge}"/><rect x="2" y="2" width="44" height="43" rx="${rx}" fill="${bg}"/>${prisme ? '<path d="M6 34L40 8V16L10 40Z" fill="#FFFFFF" fill-opacity="0.45"/><path d="M14 40L42 20V25L19 42Z" fill="#FFE58A" fill-opacity="0.6"/>' : ''}${rbGlyph(glyph, edge, fg, n || 1)}${spark ? '<path d="M38 6l1.2 2.8L42 10l-2.8 1.2L38 14l-1.2-2.8L34 10l2.8-1.2z" fill="#FFFFFF"/>' : ''}</g>`;
  const t = (x, y, s, fam, w, size, fill, o) => `<text x="${x}" y="${y}" font-family="${fam}" font-weight="${w}" font-size="${size}" fill="${fill}"${o || ''}>${esc(s)}</text>`;
  const mid = ' text-anchor="middle"';
  const dos1 = cfg.legende === 'themes' ? ['Ce booster contient', 'les cartes thème,', 'une par thème.'] : ['Ce booster contient', 'des moments rares,', 'drôles ou importants.'];
  const dos2 = ['Chaque carte se range', 'dans le classeur,', "dans l'ordre du numéro."];
  const g = `<rect x="0" y="0" width="144" height="118" fill="#22305A"/><rect x="0" y="0" width="144" height="118" fill="url(#${p}bst)"/>` +
    `<g clip-path="url(#${p}bfr)"><path d="${rays}" fill="#E8C46A" fill-opacity="0.1"/><g fill="none" stroke="#2A3A6C" stroke-width="3.2"><circle cx="72" cy="62" r="24"/><circle cx="72" cy="62" r="33"/><circle cx="72" cy="62" r="42"/><circle cx="72" cy="62" r="51"/><circle cx="72" cy="62" r="60"/></g></g>` +
    `<rect x="38" y="12" width="68" height="94" rx="3" fill="none" stroke="#D9B864" stroke-width="0.45"/>` +
    `<path d="M40.5 14.5l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5z M103.5 14.5l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5z M40.5 100.5l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5z M103.5 100.5l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5z" fill="#E8C46A"/>` +
    `<path d="M44 20.5 H48 V27 H44 L45.4 23.75 Z" fill="#B88F33"/><path d="M100 20.5 H96 V27 H100 L98.6 23.75 Z" fill="#B88F33"/><rect x="47" y="18.5" width="50" height="7.5" fill="#E8C46A"/><path d="M47 19.1 H97" stroke="#FFF1C6" stroke-opacity="0.7" stroke-width="0.35"/>` +
    t(72, 24.4, 'MÉMODEX', 'Fredoka', 700, 5.2, '#22305A', mid + ' letter-spacing="0.7"') + t(72, 33, String(cfg.entete || 'BOOSTER DE SOUVENIRS').toUpperCase(), 'Nunito', 900, 2.6, '#E8C46A', mid + ' letter-spacing="1.3"') +
    sceau +
    (grand ? t(72, 89, grand, 'Fredoka', 700, f1(tg), '#FFF3DA', mid + ' letter-spacing="0.4"') : '') + (petit ? t(72, 94, petit, 'Nunito', 900, 2.6, '#E8C46A', mid + ' letter-spacing="0.9"') : '') +
    `<rect x="${f1(72 - bw / 2)}" y="97.5" width="${f1(bw)}" height="5.4" rx="2.7" fill="#E8C46A"/>` + t(72, 101.1, bandeau, 'Nunito', 900, 2.4, '#22305A', mid + ' letter-spacing="0.5"') +
    t(18, 36, 'MÉMODEX', 'Fredoka', 700, 3.4, '#E8C46A', mid + ' letter-spacing="0.4"') + `<path d="M10 39 H26" stroke="#D9B864" stroke-opacity="0.6" stroke-width="0.3"/>` +
    dos1.map((l, i) => t(18, 48 + i * 3.6, l, 'Nunito', 700, 2.45, '#FFF3DA', mid)).join('') +
    dos2.map((l, i) => t(18, 62.4 + i * 3.6, l, 'Nunito', 700, 2.45, '#FFF3DA', mid)).join('') +
    t(18, 80, 'À ouvrir avec', 'Nunito', 900, 2.45, '#E8C46A', mid) + t(18, 83.6, 'précaution.', 'Nunito', 900, 2.45, '#E8C46A', mid) +
    t(18, 100, String(cfg.libelle || '').toUpperCase(), 'Nunito', 800, 1.9, '#9FAAD0', mid + ' letter-spacing="0.3"') +
    (cfg.legende === 'themes'
      ? t(126, 34, 'THÈMES', 'Nunito', 900, 2.6, '#E8C46A', mid + ' letter-spacing="0.9"') + `<path d="M118 37 H134" stroke="#D9B864" stroke-opacity="0.6" stroke-width="0.3"/>` +
        THEMES.map((th, i) => badge(th, 112.4, 40.2 + i * 6.3, 4.8) + t(119.4, f1(43.6 + i * 6.3), th.nom, 'Nunito', 700, 2.3, '#FFF3DA')).join('')
      : t(126, 34, 'RARETÉS', 'Nunito', 900, 2.6, '#E8C46A', mid + ' letter-spacing="0.9"') + `<path d="M118 37 H134" stroke="#D9B864" stroke-opacity="0.6" stroke-width="0.3"/>` +
        RARETES.map((r, i) => `<use href="#${p}rb-${r.id}" transform="translate(112.6 ${f1(40.4 + i * 6.3)}) scale(0.1)"/>` + t(118.6, f1(43.6 + i * 6.3), r.id === 'illustration-speciale' ? 'Illus. spéciale' : r.nom, 'Nunito', 700, 2.25, '#FFF3DA')).join('')) +
    t(126, 100, 'COLLECTION DE MOMENTS', 'Nunito', 800, 1.9, '#9FAAD0', mid + ' letter-spacing="0.3"') +
    `<rect x="0" y="0" width="144" height="10" fill="url(#${p}bcr)"/><rect x="0" y="108" width="144" height="10" fill="url(#${p}bcr)"/><path d="M0 10 H144 M0 108 H144" stroke="#8A6A22" stroke-width="0.3"/>` +
    (cfg.face ? '' : `<path d="M144 0 L152 4 V114 L144 118 Z" fill="url(#${p}bha)"/>` + `<text x="148.4" y="59" text-anchor="middle" font-family="Nunito" font-weight="900" font-size="2.4" letter-spacing="0.8" fill="#8C8C8C" transform="rotate(90 148.4 59)">COLLE</text>` +
      `<path d="M0 0 H144 L152 4 V114 L144 118 H0 Z" fill="none" stroke="#1A1A1A" stroke-width="0.3"/>` +
      `<path d="M36 -4 V-1 M108 -4 V-1 M144 -4 V-1 M36 119 V122 M108 119 V122 M144 119 V122" stroke="#1A1A1A" stroke-width="0.3" stroke-dasharray="0.8 0.6"/>`);
  let dents = 'M36 1';
  for (let x = 36; x < 108; x += 2) dents += ` L${x + 1} 0 L${x + 2} 1`;
  dents += ' V117';
  for (let x = 108; x > 36; x -= 2) dents += ` L${x - 1} 118 L${x - 2} 117`;
  dents += ' Z';
  const defs = `<pattern id="${p}bcr" width="1.6" height="10" patternUnits="userSpaceOnUse"><rect width="1.6" height="10" fill="#D9B864"/><rect width="0.55" height="10" fill="#B88F33"/></pattern><pattern id="${p}bha" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="2" fill="#F2F2F2"/><rect width="0.5" height="2" fill="#C8C8C8"/></pattern><pattern id="${p}bst" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="2" cy="3" r="0.28" fill="#C9D3F2" fill-opacity="0.5"/><circle cx="8" cy="8" r="0.22" fill="#C9D3F2" fill-opacity="0.45"/><path d="M9.5 1.5l.25.6.6.25-.6.25-.25.6-.25-.6-.6-.25.6-.25z" fill="#E8C46A" fill-opacity="0.55"/></pattern><clipPath id="${p}bfr"><rect x="36" y="10" width="72" height="98"/></clipPath><clipPath id="${p}bimg"><circle cx="72" cy="62" r="14.2"/></clipPath><clipPath id="${p}dents"><path d="${dents}"/></clipPath><linearGradient id="${p}gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0.3" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.46" stop-color="#FFFFFF" stop-opacity="0.16"/><stop offset="0.56" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>` + RARETES.map(r => rb(p + 'rb-' + r.id, r.bg, r.edge, r.fg, r.rx, r.glyph, r.spark, r.etoiles, r.prisme)).join('');
  const legend = `<g font-family="Nunito" fill="#3A2E22"><text x="16" y="266" font-family="Fredoka" font-weight="600" font-size="3.6">Montage</text>` +
    ['1. Papier conseillé : 120 à 160 g/m² (pas de papier cartonné, il casse au pliage).', '2. Découpe le long du trait plein.', '3. Plie aux trois repères en pointillés, puis colle la languette sous le bord opposé : tu obtiens un tube.', '4. Colle l’intérieur de la bande dorée du bas, glisse les cartes, puis ferme la bande du haut.', '5. Pour l’effet « vrai booster », découpe les bandes dorées aux ciseaux cranteurs.'].map((l, i) => `<text x="16" y="${271.5 + i * 4}" font-weight="700" font-size="2.7">${esc(l)}</text>`).join('') + '</g>' +
    `<g font-family="Nunito" font-weight="800" font-size="2.4" fill="#3A2E22"><path d="M16 291.2 H24" stroke="#1A1A1A" stroke-width="0.3"/><text x="26" y="292">découper</text><path d="M52 291.2 H60" stroke="#1A1A1A" stroke-width="0.3" stroke-dasharray="0.8 0.6"/><text x="62" y="292">repère de pliage</text><rect x="98" y="289.5" width="8" height="3.4" fill="url(#${p}bha)" stroke="#C8C8C8" stroke-width="0.2"/><text x="108" y="292">languette de colle</text><rect x="146" y="289.5" width="8" height="3.4" fill="url(#${p}bcr)"/><text x="156" y="292">bande à coller</text></g>`;
  return { g, defs, legend };
}

// Une feuille A4 avec deux emplacements (haut, bas) : chacun reçoit un booster ou reste vide.
function boosterPage(cfgs, p) {
  p = p || 'bp';
  const parts = cfgs.map((c, i) => (c ? boosterParts(c, `${p}${i}_`) : null));
  const p0 = parts.find(Boolean);
  if (!p0) return '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297" width="210mm" height="297mm"><defs>${parts.map(x => (x ? x.defs : '')).join('')}</defs>` +
    `<text x="16" y="6" font-family="Fredoka" font-weight="600" font-size="3.2" fill="#3A2E22">Mémodex · patron de booster</text><text x="194" y="6" text-anchor="end" font-family="Nunito" font-weight="700" font-size="2.4" fill="#5A4A36">Format fini 72 × 118 mm · 10 cartes max · imprimer à 100 %</text>` +
    parts.map((x, i) => (x ? `<g transform="translate(29 ${11 + i * 126})">${x.g}</g>` : '')).join('') + p0.legend + '</svg>';
}
// L'avant du booster seul, découpé comme un vrai paquet (bords crantés, reflet).
// vb : portion à afficher (par défaut l'avant entier « 36 0 72 118 »).
function boosterFace(cfg, p, vb) {
  p = p || 'bf';
  const x = boosterParts(Object.assign({}, cfg, { face: true }), p);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb || '36 0 72 118'}" preserveAspectRatio="xMidYMid meet"><defs>${x.defs}</defs><g clip-path="url(#${p}dents)">${x.g}<rect x="36" y="0" width="72" height="118" fill="url(#${p}gl)"/></g></svg>`;
}

// La déchirure d'un booster : irrégulière, un peu en biais, avec des dents et quelques accrocs ;
// toujours la même pour une collection (graine). Coordonnées de l'avant du paquet (36…108 × 0…118).
function dechirure(graine) {
  let g = (graine >>> 0) || 7;
  const alea = () => { g = (Math.imul(g, 1664525) + 1013904223) >>> 0; return g / 4294967296; };
  for (let i = 0; i < 4; i++) alea();
  const yG = 12.6 + alea() * 1.6, yD = 13.4 + alea() * 2.2;
  const pts = [[34.5, yG]];
  for (let xx = 36.2 + alea(); xx < 107.6; xx += 0.55 + alea() * 1.7) {
    const t = (xx - 36) / 72;
    let y = yG + (yD - yG) * t + Math.sin(t * 9 + alea()) * 0.55 + (alea() - 0.5) * 1.1;
    if (alea() < 0.12) y += 0.8 + alea() * 1.2;          // un accroc qui descend
    pts.push([xx, y]);
  }
  pts.push([109.5, yD]);
  const chemin = l => l.map(([a, b], i) => (i ? 'L' : 'M') + f1(a) + ' ' + f1(b)).join('');
  return {
    ligne: chemin(pts),
    corps: chemin(pts) + 'L109.5 119L34.5 119Z',
    haut: 'M34.5 -1L109.5 -1' + pts.slice().reverse().map(([a, b]) => 'L' + f1(a) + ' ' + f1(b)).join('') + 'Z',
    // l'arrière du paquet s'est déchiré un peu plus haut : on voit son intérieur argenté
    dos: chemin(pts.map(([a, b]) => [a, b - 1.3 - alea() * 1.5])) + 'L109.5 40L34.5 40Z'
  };
}
// Les deux morceaux d'un booster déchiré (le corps, avec l'intérieur argenté au bord, et la bande
// du haut), chacun avec son bord de papier blanc.
function morceauxBooster(cfg, p, graine) {
  const x = boosterParts(Object.assign({}, cfg, { face: true }), p), d = dechirure(graine);
  const defs = x.defs +
    `<g id="${p}face"><g clip-path="url(#${p}dents)">${x.g}<rect x="36" y="0" width="72" height="118" fill="url(#${p}gl)"/></g></g>` +
    `<clipPath id="${p}corps"><path d="${d.corps}"/></clipPath><clipPath id="${p}haut"><path d="${d.haut}"/></clipPath><clipPath id="${p}cadre"><rect x="36" y="0" width="72" height="118"/></clipPath>` +
    `<linearGradient id="${p}arg" x1="0" y1="0" x2="1" y2="0.18"><stop offset="0" stop-color="#9AA3B0"/><stop offset="0.18" stop-color="#EEF1F5"/><stop offset="0.34" stop-color="#B3BBC6"/><stop offset="0.52" stop-color="#F7F9FB"/><stop offset="0.7" stop-color="#A7AFBB"/><stop offset="0.86" stop-color="#E4E8EE"/><stop offset="1" stop-color="#8E97A4"/></linearGradient>`;
  const bord = clip => `<path d="${d.ligne}" fill="none" stroke="#000" stroke-opacity="0.28" stroke-width="1.1" transform="translate(0 0.7)" clip-path="url(#${p}${clip})"/><path d="${d.ligne}" fill="none" stroke="#FBFCFE" stroke-width="0.85" stroke-linejoin="round" clip-path="url(#${p}${clip})"/>`;
  return {
    defs, ligne: d.ligne,
    corps: `<g clip-path="url(#${p}cadre)"><path d="${d.dos}" fill="url(#${p}arg)"/><path d="${d.dos}" fill="none" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="0.35"/></g><g clip-path="url(#${p}corps)"><use href="#${p}face"/></g>${bord('corps')}`,
    haut: `<g clip-path="url(#${p}haut)"><use href="#${p}face"/></g>${bord('haut')}`
  };
}
// Un booster déjà ouvert, gardé en souvenir (intercalaire du classeur) : le corps légèrement
// penché, et la bande arrachée posée debout à sa droite.
function boosterOuvert(cfg, p, graine) {
  p = p || 'bo';
  const m = morceauxBooster(cfg, p, graine);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 4 122 120" preserveAspectRatio="xMidYMid meet"><defs>${m.defs}</defs>` +
    `<g transform="translate(101 62) rotate(74) translate(-72 -7.5)">${m.haut}</g><g transform="translate(-30 2) rotate(-3.5 72 66)">${m.corps}</g></svg>`;
}
// Un morceau du booster qu'on ouvre ('haut' ou 'corps'), à la taille du paquet entier.
function boosterMorceau(cfg, p, graine, quoi) {
  const m = morceauxBooster(cfg, p, graine);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="36 0 72 118" preserveAspectRatio="xMidYMid meet"><defs>${m.defs}</defs>${quoi === 'haut' ? m.haut : m.corps}</svg>`;
}
// Le trait de lumière qui suit la déchirure, juste avant qu'elle s'ouvre.
function boosterTrait(graine) {
  const l = dechirure(graine).ligne;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="36 0 72 118" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><path d="${l}" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" fill="none" stroke="#FFF1C2" stroke-opacity="0.55" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="${l}" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" fill="none" stroke="#FFFFFF" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

// ================= Raretés et options (décembre 2026) =================
// Bordure par rareté, Full art, Illustration, Illustration spéciale, Gravure, Secrète (prisme),
// options Reverse à motif, Tampon et Panorama. Ce bloc est inséré dans moteur.js par editeur_v2.py.
const PLEINE = { x: 22, y: 22, w: 460, h: 660 };
const RARETES_SECRETES = ['illustration', 'illustration-speciale', 'gravure', 'secrete'];
const RARETES_PLEINES = ['illustration', 'illustration-speciale', 'gravure', 'secrete'];

// --- Gravure : la photo dans une seule matière ---
const LUM = '<feColorMatrix type="matrix" values="0.3 0.59 0.11 0 0  0.3 0.59 0.11 0 0  0.3 0.59 0.11 0 0  0 0 0 1 0"/>';
FILTRES.or = { nom: 'Or', interne: true, svg: LUM + '<feComponentTransfer><feFuncR type="table" tableValues="0.22 0.52 0.83 0.96 1"/><feFuncG type="table" tableValues="0.14 0.37 0.66 0.86 0.97"/><feFuncB type="table" tableValues="0.04 0.12 0.27 0.55 0.84"/></feComponentTransfer>' };
FILTRES.argent = { nom: 'Argent', interne: true, svg: LUM + '<feComponentTransfer><feFuncR type="table" tableValues="0.08 0.32 0.62 0.86 1"/><feFuncG type="table" tableValues="0.09 0.34 0.64 0.88 1"/><feFuncB type="table" tableValues="0.11 0.38 0.69 0.91 1"/></feComponentTransfer>' };
FILTRES.arc = { nom: 'Arc-en-ciel', interne: true, svg: LUM + '<feComponentTransfer><feFuncR type="linear" slope="0.8" intercept="0.2"/><feFuncG type="linear" slope="0.8" intercept="0.2"/><feFuncB type="linear" slope="0.8" intercept="0.2"/></feComponentTransfer>' };
const METAUX = {
  or: { nom: 'Or', lisere: '#C9A24C', filtre: 'or', voile: '#2E2006', texte: '#FBE9B0', accent: '#F2D07A', bord: ['#7A5A18', '#F7E3A2', '#C9A24C', '#FFF6D2', '#8A6A22'], filet: '#F4DD98' },
  argent: { nom: 'Argent', lisere: '#A9B0B8', filtre: 'argent', voile: '#121519', texte: '#F4F6F8', accent: '#D6DCE3', bord: ['#5E6670', '#F2F4F7', '#A9B0B8', '#FFFFFF', '#6B737D'], filet: '#E9EDF2' },
  arc: { nom: 'Arc-en-ciel', lisere: '#D4B8FF', filtre: 'arc', voile: '#251E4A', texte: '#FFFFFF', accent: '#FFE7F4', bord: ['#F7A8C8', '#FFE7A1', '#A8EFC9', '#A8D8FF', '#D4B8FF'], filet: '#FFFFFF', arc: true }
};
const ARC_STOPS = '<stop offset="0" stop-color="#FF7AB6"/><stop offset="0.25" stop-color="#FFD36E"/><stop offset="0.5" stop-color="#7CE0A8"/><stop offset="0.75" stop-color="#6EC1FF"/><stop offset="1" stop-color="#B98CFF"/>';

// --- Petits outils ---
const TS = (x, y, str, f, fill, o) => T(x, y + 2, str, f, 'rgba(0,0,0,0.5)', o) + T(x, y, str, f, fill, o);
function voile(p, id, y0, y1, col, a0, a1) {
  const am = a0 + (a1 - a0) * 0.62;
  return `<defs><linearGradient id="${p}${id}" x1="0" y1="${f1(y0)}" x2="0" y2="${f1(y1)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${col}" stop-opacity="${a0}"/><stop offset="0.55" stop-color="${col}" stop-opacity="${f1(am)}"/><stop offset="1" stop-color="${col}" stop-opacity="${a1}"/></linearGradient></defs>` +
    `<g clip-path="url(#${p}int)"><rect x="22" y="${f1(y0)}" width="460" height="${f1(y1 - y0)}" fill="url(#${p}${id})"/></g>`;
}
function voileBas(p, id, yPlein, col, a) {
  const y0 = Math.max(22, yPlein - 150);
  return `<defs><linearGradient id="${p}${id}" x1="0" y1="${f1(y0)}" x2="0" y2="682" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${col}" stop-opacity="0"/><stop offset="${f1(Math.max(0, yPlein - 60 - y0) / (682 - y0))}" stop-color="${col}" stop-opacity="${f1(a * 0.45)}"/><stop offset="${f1((yPlein - y0) / (682 - y0))}" stop-color="${col}" stop-opacity="${f1(a * 0.82)}"/><stop offset="1" stop-color="${col}" stop-opacity="${a}"/></linearGradient></defs>` +
    `<g clip-path="url(#${p}int)"><rect x="22" y="${f1(y0)}" width="460" height="${f1(682 - y0)}" fill="url(#${p}${id})"/></g>`;
}
const etoile4 = (x, y, k, fill, o) => `<path d="M${f1(x)} ${f1(y - k)}Q${f1(x)} ${f1(y)} ${f1(x + k)} ${f1(y)}Q${f1(x)} ${f1(y)} ${f1(x)} ${f1(y + k)}Q${f1(x)} ${f1(y)} ${f1(x - k)} ${f1(y)}Q${f1(x)} ${f1(y)} ${f1(x)} ${f1(y - k)}Z" fill="${fill}" fill-opacity="${o == null ? 1 : o}"/>`;
const pilule = (x, y, txt, bg, fg, a) => { const f = fnt('N', 900, 11, false, 0.9), w = width(txt, f) + 20; return `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="21" rx="10.5" fill="${bg}" fill-opacity="${a == null ? 1 : a}"/>` + T(x + 10, y + 14.6, txt, f, fg); };
let nUnique = 0;
const uniq = () => 'u' + (++nUnique).toString(36);

// --- Symboles de rareté (pied de carte) : largeur selon le nombre d'étoiles ---
function etoileOr(x, y, size) {
  const id = uniq();
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF3C4"/><stop offset="0.5" stop-color="#E8C46A"/><stop offset="1" stop-color="#B88F33"/></linearGradient></defs><g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(size / 24)})"><path d="${GLYPHS.star}" fill="#5A3C0A" fill-opacity="0.45" transform="translate(0 1.2)"/><path d="${GLYPHS.star}" fill="url(#${id})" stroke="#8A6A22" stroke-width="1.3"/></g>`;
}
function symbolePrisme(x, y, size) {
  const id = uniq();
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${ARC_STOPS}</linearGradient></defs><g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(size / 24)})"><circle cx="12" cy="12" r="11.5" fill="url(#${id})"/><circle cx="12" cy="12" r="10.6" fill="none" stroke="#FFFFFF" stroke-opacity="0.7" stroke-width="1"/><path d="M12 4.8l2.1 4.3 4.7.7-3.4 3.3.8 4.7L12 15.6l-4.2 2.2.8-4.7-3.4-3.3 4.7-.7z" fill="#FFFFFF"/></g>`;
}
const largeurRarete = (r, size) => (!r ? 0 : r.etoiles ? r.etoiles * size * 1.05 : size);
function symboleRarete(r, xDroite, y, size) {
  if (!r) return '';
  if (r.etoiles) { let s = ''; const k = size * 1.05; for (let i = 0; i < r.etoiles; i++) s += etoileOr(xDroite - (r.etoiles - i) * k, y, size); return s; }
  if (r.prisme) return symbolePrisme(xDroite - size, y, size);
  return rareteSym(r, xDroite - size, y, size);
}

// --- Bordure selon la rareté ---
function bordureRarete(card, p) {
  const r = card.rarete || 'commune', cat = card.categorie || 'moment';
  if (cat === 'theme' || !['rare', 'holo', 'full-art', 'illustration', 'illustration-speciale'].includes(r)) return bordure(false, p);
  const hach = a => `<pattern id="${p}bh" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.6" height="7" fill="#FFFFFF" fill-opacity="${a}"/></pattern>`;
  const fond = (defs, fill, a, extra) => `<defs>${defs}${hach(a)}</defs><rect x="-24" y="-24" width="552" height="752" fill="${fill}"/>${extra || ''}<rect x="-24" y="-24" width="552" height="752" fill="url(#${p}bh)"/>`;
  const lisere = (c1, c2) => `<rect x="9" y="9" width="486" height="686" rx="25" fill="none" stroke="${c1}" stroke-width="2.4"/><rect x="11.5" y="11.5" width="481" height="681" rx="23" fill="none" stroke="${c2}" stroke-width="1"/>`;
  const grad = (id, stops, x2, y2) => `<linearGradient id="${p}${id}" x1="0" y1="0" x2="${x2 || 1}" y2="${y2 || 1}">${stops.map((c, i) => `<stop offset="${f1(i / (stops.length - 1))}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  switch (r) {
    case 'rare': return bordure(false, p) + lisere('#FFF3C4', '#B88F33');
    case 'holo': return fond(grad('bg', ['#D5DCE4', '#FFFFFF', '#C3CCD7', '#F4F7FA', '#B9C3CF']) + grad('bi', ['#FF9AD0', '#FFE58A', '#9AF0C4', '#9AD4FF', '#C9A8FF'], 1, 0.4), `url(#${p}bg)`, 0.35,
      `<rect x="-24" y="-24" width="552" height="752" fill="url(#${p}bi)" opacity="0.32"/>`) + lisere('#FFFFFF', '#9AA6B4');
    case 'full-art': return fond(grad('bg', ['#F3EDE2', '#FFFFFF', '#ECE4D6', '#FFFDF8', '#E4DACA']) + grad('bi', ['#FFD1E6', '#FFF3C9', '#D3F2FF'], 1, 0.6), `url(#${p}bg)`, 0.45,
      `<rect x="-24" y="-24" width="552" height="752" fill="url(#${p}bi)" opacity="0.35"/>`) + lisere('#FFFFFF', '#C9B48A');
    case 'illustration': return fond(grad('bg', ['#2A3A6C', '#22305A', '#1A2448']), `url(#${p}bg)`, 0.06) + lisere('#E8C46A', '#8A6A22');
    default: return fond(grad('bg', ['#B88F33', '#F7E3A2', '#D9B864', '#FFF3C4', '#A87F2A']) +
      `<pattern id="${p}bt" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="0.9" fill="#FFFFFF" fill-opacity="0.55"/><circle cx="7" cy="7" r="0.9" fill="#8A6A22" fill-opacity="0.35"/></pattern>`, `url(#${p}bg)`, 0.12,
      `<rect x="-24" y="-24" width="552" height="752" fill="url(#${p}bt)"/>`) + lisere('#FFF6D2', '#8A6A22');
  }
}
function bordureMetal(M, p) {
  const st = M.bord.map((c, i) => `<stop offset="${f1(i / (M.bord.length - 1))}" stop-color="${c}"/>`).join('');
  return `<defs><linearGradient id="${p}bm" x1="0" y1="0" x2="1" y2="1">${st}</linearGradient><pattern id="${p}bmh" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.4" height="7" fill="#FFFFFF" fill-opacity="0.25"/></pattern></defs><rect x="-24" y="-24" width="552" height="752" fill="url(#${p}bm)"/><rect x="-24" y="-24" width="552" height="752" fill="url(#${p}bmh)"/>`;
}
function filetInterieur(col, a) {
  const c = (x, y, sx, sy) => `<path d="M${x} ${y + sy * 26}V${y}H${x + sx * 26}" fill="none" stroke="${col}" stroke-width="2.2" stroke-opacity="${a}"/><path d="M${x + sx * 6} ${y + sy * 6}l${sx * 5} ${sy * 5}" stroke="${col}" stroke-width="2" stroke-opacity="${a}"/>`;
  return `<rect x="32" y="32" width="440" height="640" rx="7" fill="none" stroke="${col}" stroke-opacity="${a * 0.75}" stroke-width="1.2"/>` + c(38, 38, 1, 1) + c(466, 38, -1, 1) + c(38, 666, 1, -1) + c(466, 666, -1, -1);
}
function arcOverlay(p, a) {
  return `<defs><linearGradient id="${p}arc" x1="0" y1="0" x2="1" y2="1">${ARC_STOPS}</linearGradient></defs><rect x="22" y="22" width="460" height="660" clip-path="url(#${p}int)" fill="url(#${p}arc)" style="mix-blend-mode:color"${a ? ` opacity="${a}"` : ''}/><rect x="22" y="22" width="460" height="660" clip-path="url(#${p}int)" fill="url(#${p}arc)" opacity="0.12"/>`;
}

// --- Full art : la photo seule, bandeaux en verre dépoli (sans ornements) ---
function gravureCadre() { return ''; }
function panneauVerre(p, x, y, w, h, rx, img, theme, alpha, col) {
  const id = p + 'vr' + uniq();
  if (!img || !img.data) return `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="${rx}" fill="${col || '#FFF8E6'}" fill-opacity="0.88" stroke="#FFFFFF" stroke-width="1.5"/>`;
  return `<defs><clipPath id="${id}c"><rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="${rx}"/></clipPath><filter id="${id}f" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="14"/></filter></defs>` +
    `<g clip-path="url(#${id}c)"><g filter="url(#${id}f)">${imageDans(img, PLEINE, id, theme, { id: 'i' })}</g><rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${col || '#FFF8E6'}" fill-opacity="${alpha}"/><rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(Math.min(h, 40))}" fill="#FFFFFF" fill-opacity="0.18"/></g>` +
    `<rect x="${f1(x + 0.75)}" y="${f1(y + 0.75)}" width="${f1(w - 1.5)}" height="${f1(h - 1.5)}" rx="${rx}" fill="none" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="1.5"/>`;
}

// --- Reverse à motif : le fond brille, la photo reste mate ---
function reverseFond(col, dessin, p, variante) {
  const et = variante === 'etoiles';
  const g = et ? `<path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z" fill="#D9B864" fill-opacity="0.75" stroke="#8A6A22" stroke-opacity="0.5" stroke-width="0.8"/>`
    : (dessin.startsWith('<') ? `<g opacity="0.34">${dessin}</g>` : `<path d="${dessin}" fill="${col}" fill-opacity="0.08" stroke="${col}" stroke-opacity="0.34" stroke-width="1.3" stroke-linejoin="round"/>`);
  return `<defs><linearGradient id="${p}rvg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E9EEF3"/><stop offset="0.3" stop-color="#FFFFFF"/><stop offset="0.52" stop-color="#E2E8EF"/><stop offset="0.72" stop-color="#FAFCFF"/><stop offset="1" stop-color="#D9E0E8"/></linearGradient>` +
    `<linearGradient id="${p}rvi" x1="0" y1="0" x2="1" y2="0.7"><stop offset="0" stop-color="#FFB3D9"/><stop offset="0.33" stop-color="#B3E5FF"/><stop offset="0.66" stop-color="#FFF1A8"/><stop offset="1" stop-color="#C9B3FF"/></linearGradient>` +
    `<pattern id="${p}rvp" width="48" height="48" patternUnits="userSpaceOnUse" patternTransform="rotate(-14)"><g transform="translate(4 4) scale(0.9)">${g}</g><g transform="translate(29 29) scale(0.62)">${g}</g><circle cx="40" cy="10" r="1.4" fill="#FFFFFF"/><circle cx="12" cy="40" r="1.1" fill="#FFFFFF"/></pattern></defs>` +
    `<rect x="22" y="22" width="460" height="660" fill="url(#${p}rvg)"/><rect x="22" y="22" width="460" height="660" fill="url(#${p}rvi)" opacity="0.35"/><rect x="22" y="22" width="460" height="660" fill="url(#${p}rvp)"/>` +
    `<path d="M22 300 L482 120 V190 L22 370 Z" fill="#FFFFFF" fill-opacity="0.45"/><path d="M22 520 L482 340 V362 L22 542 Z" fill="#FFFFFF" fill-opacity="0.4"/>`;
}

// --- Atouts : en-tête, effets, règle, version « posée sur la photo » ---
function enteteAtoutSur(card, C, nomCouleur) {
  let e = T(40, 46, 'ATOUT', fnt('N', 900, 12.5, false, 3), '#FFFFFF', { opacity: 0.88 });
  const pf = fnt('N', 900, 11.5, false, 1.2), pw = 14 + 6 + width(C.label, pf) + 20;
  e += `<rect x="${f1(466 - pw)}" y="30.5" width="${f1(pw)}" height="23" rx="11.5" fill="#000" fill-opacity="0.25"/><rect x="${f1(466 - pw)}" y="29" width="${f1(pw)}" height="23" rx="11.5" fill="#FFFFFF"/>` +
    `<g transform="translate(${f1(466 - pw + 9)} 33.5) scale(0.6)">${iconeAtout(card.categorie, C.c, '#FFFFFF')}</g>` + T(466 - pw + 29, 45, C.label, pf, C.c);
  const nr = fitLine(card.nom || '', fnt('F', 600, 34), 34, 22, 426);
  return { svg: e + TS(40, 88, card.nom || '', nr.f, nomCouleur || '#FFFFFF'), ok: nr.ok };
}
function texteAtoutSur(card, top, ink, maxH, largeur, x0) {
  const L = largeur || 410, X = x0 == null ? 47 : x0;
  const textes = [[card.effet1 || '', 600], [card.effet2 || '', 500]];
  let best;
  for (let s = 16.5; s >= 11; s -= 0.5) {
    let h = 0; const parts = [];
    textes.forEach(([t, wgt], i) => { if (!t) return; const f = fnt('N', wgt, i ? s - 1.5 : s); const lines = wrap(t, f, L); parts.push({ f, lines, y: h }); h += lines.length * f.size * 1.3 + 9; });
    best = { parts, h: Math.max(0, h - 9), ok: h - 9 <= maxH }; if (best.ok) break;
  }
  if (top == null) return best;
  let out = '';
  best.parts.forEach(pt => { out += TL(X, top + pt.y + pt.f.size * 0.95, pt.lines, pt.f, ink, 1.3); });
  return Object.assign(best, { svg: out });
}
// Texte centré : mêmes lignes que fitBlock, mais équilibrées (pas de mot isolé sur la dernière ligne)
function equilibre(text, f, maxW, lines) {
  if (!lines || lines.length < 2) return lines;
  let lo = maxW * 0.45, hi = maxW, best = lines;
  for (let k = 0; k < 12; k++) { const mid = (lo + hi) / 2, l = wrap(text, f, mid); if (l.length <= lines.length) { best = l; hi = mid; } else lo = mid; }
  return best;
}
function fitCentre(text, f, max, min, maxW, maxLines, lh, maxH) {
  const r = fitBlock(text, f, max, min, maxW, maxLines, lh, maxH);
  return Object.assign({}, r, { lines: equilibre(text, r.f, maxW, r.lines) });
}
// Petite phrase en italique (Moments) : { h, ok, svg(top) }
function petitePhraseSur(card, x0, w, ink, anchor) {
  if (!card.petitePhrase) return { h: 0, ok: true, svg: () => '' };
  const r = fitBlock(card.petitePhrase, fnt('N', 500, 13, true), 13, 10, w, 2, 1.25);
  const h = r.lines.length * r.f.size * 1.25 + 8;
  const x = anchor === 'middle' ? x0 + w / 2 : x0;
  return { h, ok: r.ok, svg: top => TL(x, top + r.f.size, r.lines, r.f, ink, 1.25, anchor === 'middle' ? { anchor: 'middle' } : undefined) };
}
// Ligne « Évolue de … · infos » des Moments
function sousMoment(card, ctx) {
  const evo = card.stade === 'evolution-1' || card.stade === 'evolution-2';
  let sous = card.infos || '';
  if (evo) { const de = (ctx.vignette && ctx.vignette.nom) || card.evolueDeNom || ''; if (de) sous = 'Évolue de ' + de + (sous ? ' · ' + sous : ''); }
  return sous;
}
const libStade = card => card.stade === 'evolution-1' ? 'ÉVOLUTION 1' : card.stade === 'evolution-2' ? 'ÉVOLUTION 2' : 'BASE';
function regleSur(card, C, fonce, clair, alpha, x0, w) {
  x0 = x0 == null ? 37 : x0; w = w || 430;
  const t = card.regle != null && card.regle !== '' ? card.regle : C.regle;
  const tt = card.titreRegle && card.titreRegle.trim() ? card.titreRegle.trim().toLocaleUpperCase('fr-FR') : C.titreRegle;
  const rr = fitBlock(t, fnt('N', 700, 12.5, true), 12.5, 10.5, w - 24, 2, 1.22);
  const tf = fitLine(tt, fnt('N', 900, 10, false, 1.05), 10, 8, w - 24).f;
  const h = 20 + rr.lines.length * rr.f.size * 1.22 + 6;
  return { h, ok: rr.ok, svg: top => `<rect x="${f1(x0)}" y="${f1(top)}" width="${f1(w)}" height="${f1(h)}" rx="7" fill="${fonce}" fill-opacity="${alpha}"/>` + T(x0 + 12, top + 14, tt, tf, clair) + TL(x0 + 12, top + 20 + rr.f.size, rr.lines, rr.f, '#FFFFFF', 1.22) };
}
// Vignette de la carte précédente (évolution), petite image encadrée
const aVignette = ctx => !!(ctx && ctx.vignette && ctx.vignette.image && ctx.vignette.image.data);
function vignetteEvo(ctx, x, y, w, h, p, theme, bord) {
  if (!aVignette(ctx)) return '';
  return imageDans(ctx.vignette.image, { x, y, w, h, rx: 4 }, p, theme, { id: 'vig', mini: true }) + `<rect x="${f1(x - 0.75)}" y="${f1(y - 0.75)}" width="${f1(w + 1.5)}" height="${f1(h + 1.5)}" rx="4.75" fill="none" stroke="${bord || '#FFFFFF'}" stroke-width="1.5"/>`;
}
// « Ajoute une image », placé dans la partie de la photo que le texte laisse libre
function marqueurImage(couleur, cx, cy, txt) {
  return `<g transform="translate(${f1(cx - 23)} ${f1(cy - 40)}) scale(1.9)"><path d="${GLYPHS.image}" fill="none" stroke="${shade(couleur, 0.35)}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g>` + T(cx, cy + 30, txt || 'Ajoute une image (pleine carte)', fnt('N', 700, 16), shade(couleur, 0.45), { anchor: 'middle' });
}
// Bandeau d'infos posé sur une photo : petite pastille sombre, lisible sur toutes les images
function pastilleInfos(txt, x, y, maxW, ink, fond, a) {
  const f = fitLine(txt, fnt('N', 700, 12.5, true), 12.5, 9.5, maxW - 24).f, w = Math.min(maxW, width(txt, f) + 24);
  return { w, ok: true, svg: `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="22" rx="11" fill="${fond || '#0E0B10'}" fill-opacity="${a == null ? 0.55 : a}"/>` + T(x + 12, y + 15.2, txt, f, ink || '#FFFFFF') };
}
// Une citation posée sur la photo (ou sur la couleur de la catégorie)
function citationSur(card, C, p, top, bas, ink, accent, centre, avecInfos) {
  const cit = card.citation || {};
  let s = '';
  const qf = fitCentre(cit.phrase || '', fnt('F', 600, 34), 34, 18, 400, 6, 1.18);
  const th = qf.lines.length * qf.f.size * 1.18;
  const auteur = [cit.auteur ? '— ' + cit.auteur : '', avecInfos ? (card.infos || '') : ''].filter(Boolean).join(' · ');
  const ctx = cit.contexte ? fitCentre(cit.contexte, fnt('N', 600, 14, true), 14, 11, 400, 3, 1.3) : null;
  const total = th + (auteur ? 30 : 0) + (ctx ? ctx.lines.length * ctx.f.size * 1.3 + 14 : 0);
  const debut = centre ? Math.max(top, top + (bas - top - total) / 2) : Math.max(top, bas - total);
  let y = debut;
  s += TL(252, y + qf.f.size * 0.9, qf.lines, qf.f, ink, 1.18, { anchor: 'middle' });
  y += th;
  if (auteur) { const f = fitLine(auteur, fnt('N', 800, 15, true), 15, 11, 400).f; s += T(252, y + 22, auteur, f, accent, { anchor: 'middle' }); y += 30; }
  if (ctx) s += TL(252, y + 10 + ctx.f.size, ctx.lines, ctx.f, ink, 1.3, { anchor: 'middle' });
  return { svg: s, ok: qf.ok, debut, fin: debut + total };
}
const fondCitation = (C, p) => `<defs><linearGradient id="${p}fc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.c}"/><stop offset="1" stop-color="${C.fonce}"/></linearGradient></defs><rect x="22" y="22" width="460" height="660" fill="url(#${p}fc)"/>` +
  T(60, 260, '«', fnt('F', 700, 220), '#FFFFFF', { opacity: 0.12 }) + T(444, 610, '»', fnt('F', 700, 220), '#FFFFFF', { opacity: 0.12, anchor: 'end' });

// ================= Illustration (★) et Gravure (★★★) : la photo couvre toute la carte =================
function rendreIllustration(card, ctx, p, metal) {
  const M = metal ? METAUX[metal] || METAUX.or : null;
  const cat = card.categorie, atout = cat !== 'moment', isCit = cat === 'citation';
  const theme = TH[card.theme] || THEMES[0], C = atout ? CATS[cat] : null;
  const warn = [];
  const dark = M ? M.voile : (atout ? '#0E1116' : '#120C06');
  const txt = M ? M.texte : '#FFFFFF';
  const img = M && card.image ? Object.assign({}, card.image, { filtre: M.filtre }) : card.image;
  const aImage = !!(img && img.data);
  let out = M ? bordureMetal(M, p) : bordureRarete(card, p);
  const photo = isCit && !aImage ? fondCitation(C, p) : imageDans(img, PLEINE, p, atout ? { c: C.c } : theme, { placeholder: 'Ajoute une image (pleine carte)', mini: true });
  out += atout ? fondAtout(C, false, p, photo) : fondInterieur(theme, false, p, photo);
  // liseré intérieur : de la couleur du métal (le fond des Moments le trace en or)
  if (M && !atout && metal !== 'or') out += `<rect x="21.25" y="21.25" width="461.5" height="661.5" rx="10.75" fill="none" stroke="${M.lisere}" stroke-width="1.5"/>`;
  if (M && M.arc) out += arcOverlay(p);
  if (M) out += filetInterieur(M.filet, 0.85);
  // sur la Gravure, le filet métallique passe en bas : le pied remonte au-dessus
  const piedY = M ? 662 : 671.5, regleBas = M ? 644 : 652;
  const divider = 'rgba(255,255,255,0.35)', accent = M ? M.accent : '#FFE7A8';
  let libreHaut, libreBas;   // partie de la photo laissée libre par le texte
  if (!atout) {
    out += voile(p, 'vh', 22, 180, dark, 0.66, 0);
    const evo = card.stade === 'evolution-1' || card.stade === 'evolution-2';
    const cy = 56, hx0 = 42, hx1 = 462;
    out += badge(theme, hx1 - 40, cy - 20, 40);
    const psf = fnt('F', 700, 30), psw = width(card.ps || '', psf), psx = hx1 - 48;
    out += TS(psx, cy + 10.5, card.ps || '', psf, accent, { anchor: 'end' });
    const plf = fnt('N', 900, 12.5, false, 0.5), plw = width('PS', plf);
    if (card.ps) out += TS(psx - psw - 4 - plw, cy + 10, 'PS', plf, accent);
    const nameRight = psx - psw - (card.ps ? plw + 14 : 6);
    if (evo) {
      // comme sur la carte classique : vignette de la carte précédente, stade et « évolue de » au-dessus du nom
      const vg = aVignette(ctx);
      if (vg) out += vignetteEvo(ctx, hx0, cy - 24, 52, 40, p, theme, accent);
      const nx = hx0 + (vg ? 62 : 0);
      const lab = libStade(card), de = (ctx.vignette && ctx.vignette.nom) || card.evolueDeNom || '';
      const lf = fnt('N', 900, 10.5, false, 0.6), lw = width(lab + (de ? ' · ' : ''), lf);
      out += TS(nx, cy - 8, lab + (de ? ' · ' : ''), lf, accent);
      if (de) { const er = fitLine('évolue de ' + de, fnt('N', 800, 10.5, true), 10.5, 8, nameRight - nx - lw); if (!er.ok) warn.push('evolueDe'); out += TS(nx + lw, cy - 8, 'évolue de ' + de, er.f, accent); }
      const r = fitLine(card.nom || '', fnt('F', 600, 29), 29, 15, nameRight - nx);
      if (!r.ok) warn.push('nom');
      out += TS(nx, cy + 18, card.nom || '', r.f, txt);
    } else {
      const pl = plaqueStade('BASE', hx0, cy - 11); out += pl.svg;
      const nx = hx0 + pl.w + 9;
      const r = fitLine(card.nom || '', fnt('F', 600, 31), 31, 15, nameRight - nx);
      if (!r.ok) warn.push('nom');
      out += TS(nx, cy + 11, card.nom || '', r.f, txt);
    }
    libreHaut = 92;
    if (card.infos) { out += pastilleInfos(card.infos, hx0, 88, 420, txt).svg; libreHaut = 116; }
    const themeL = Object.assign({}, theme, { k: M ? M.accent : tint(theme.c, 0.6), talent: M ? M.accent : '#FFB8A8' });
    const pp = petitePhraseSur(card, 42, 420, rgba(txt, 0.86));
    if (!pp.ok) warn.push('petitePhrase');
    const statsY = piedY - 22 - 44 - pp.h;
    const z0 = zoneCapacites(card, themeL, txt, 42, 420, 0, 215, divider);
    if (!z0.ok) warn.push('capacites');
    const capTop = statsY - 12 - z0.h;
    out += voileBas(p, 'vb', capTop - 6, dark, 0.9);
    out += zoneCapacites(card, themeL, txt, 42, 420, capTop, 215, divider).svg;
    out += stats(card, themeL, txt, 42, 420, statsY, divider, true);
    out += pp.svg(statsY + 46);
    libreBas = capTop - 12;
  } else {
    out += voile(p, 'vh', 22, 200, M ? M.voile : C.fonce, 0.92, 0);
    const en = enteteAtoutSur(card, C, txt); if (!en.ok) warn.push('nom');
    out += en.svg;
    libreHaut = 100;
    if (card.infos) { out += pastilleInfos(card.infos, 40, 100, 420, txt).svg; libreHaut = 128; }
    const rg = regleSur(card, C, M ? M.voile : C.fonce, M ? M.accent : C.clair, M ? 0.7 : 0.78);
    if (!rg.ok) warn.push('regle');
    const regleTop = regleBas - rg.h;
    if (isCit) {
      const c0 = citationSur(card, C, p, 150, regleTop - 18, txt, accent, !aImage);
      if (aImage) out += voileBas(p, 'vb', c0.debut - 10, dark, 0.86);
      out += c0.svg;
      if (!c0.ok) warn.push('phrase');
      libreBas = c0.debut - 14;
    } else {
      const pill = cat === 'personnage' ? 30 : 0;
      const tb = texteAtoutSur(card, null, txt, 260, 420);
      if (!tb.ok) warn.push('effet');
      const top = regleTop - 14 - tb.h - pill;
      out += voileBas(p, 'vb', top - 8, dark, 0.92);
      if (pill) out += pilule(42, top - 4, 'APPARITIONS : ' + (card.apparitions || 1), accent === '#FFE7A8' ? '#FFFFFF' : accent, M ? M.voile : C.fonce, 0.92);
      out += texteAtoutSur(card, top + pill, txt, 260, 420, 42).svg;
      libreBas = top - 12;
    }
    out += rg.svg(regleTop);
  }
  if (card.promo) out += bandeauPromo({ x: 22, y: 110, w: 460, h: 572 }, p);
  if (!aImage && !(isCit)) { const h = libreBas - libreHaut; if (h > 96) out += marqueurImage(atout ? C.c : theme.c, 252, libreHaut + h / 2 - 4); }
  out += pied(card, ctx, M ? 60 : 42, M ? 384 : 420, piedY, null, txt, { marque: 'rgba(255,255,255,0.85)' });
  const ty = Math.max(150, Math.min(230, (libreHaut + libreBas) / 2));
  return { svg: out, warn, fen: PLEINE, tampon: { x: 376, y: ty } };
}

// ================= Illustration spéciale (★★) : l'histoire avant tout =================
function rendreSpeciale(card, ctx, p) {
  const cat = card.categorie, atout = cat !== 'moment', isCit = cat === 'citation';
  const theme = TH[card.theme] || THEMES[0], C = atout ? CATS[cat] : null;
  const warn = [];
  const aImage = !!(card.image && card.image.data);
  const OR = '#F4DD98', SOMBRE = '#100A06', CREME = 'rgba(255,246,220,0.9)';
  let out = bordureRarete(card, p);
  out += fondInterieur(theme, false, p, isCit && !aImage ? fondCitation(C, p) : imageDans(card.image, PLEINE, p, atout ? { c: C.c } : theme, { placeholder: 'Ajoute une image (pleine carte)', mini: true }));
  let ondes = ''; for (let y = 10; y < 720; y += 9) { ondes += `M0 ${y}`; for (let k = 0; k < 22; k++) ondes += k ? ' t 24 0' : ' q 12 -4 24 0'; }
  out += `<g clip-path="url(#${p}int)"><path d="${ondes}" fill="none" stroke="#FFFFFF" stroke-opacity="0.055" stroke-width="1.1"/></g>`;
  out += voile(p, 'vh', 22, 150, SOMBRE, 0.55, 0);
  // Le texte se construit de bas en haut : contenu du jeu, puis l'Histoire, puis le titre doré.
  let base, hf, hp = 0, bas = '';
  if (isCit) {
    hf = fitCentre((card.citation && card.citation.phrase) || '', fnt('F', 600, 26), 26, 13, 380, 5, 1.3);
    if (!hf.ok) warn.push('phrase');
    const rgS = regleSur(card, C, SOMBRE, OR, 0.72);
    if (!rgS.ok) warn.push('regle');
    const cx = card.citation && card.citation.contexte ? fitCentre(card.citation.contexte, fnt('N', 600, 13, true), 13, 10.5, 380, 3, 1.3) : null;
    if (cx && !cx.ok) warn.push('contexte');
    hp = hf.lines.length * hf.f.size * 1.3;
    const hh = hp + (cx ? cx.lines.length * cx.f.size * 1.3 + 12 : 0);
    const regleTop = 636 - rgS.h, zoneBas = regleTop - 22;
    base = !aImage ? Math.min(zoneBas - hh, (100 + zoneBas) / 2 - (hh - 102) / 2) : zoneBas - hh;
    if (cx) bas += TL(252, base + hp + 12 + cx.f.size * 0.4, cx.lines, cx.f, 'rgba(255,246,220,0.85)', 1.3, { anchor: 'middle' });
    bas += rgS.svg(regleTop);
  } else {
    let y = 640;
    if (atout) {
      const rg = regleSur(card, C, SOMBRE, OR, 0.72);
      if (!rg.ok) warn.push('regle');
      const regleTop = y - rg.h; bas += rg.svg(regleTop); y = regleTop - 12;
      const tb = texteAtoutSur(card, null, '#FFFFFF', 190, 400);
      if (!tb.ok) warn.push('effet');
      y -= tb.h; bas += texteAtoutSur(card, y, '#FFFFFF', 190, 400).svg;
      if (cat === 'personnage') { y -= 30; bas += pilule(47, y, 'APPARITIONS : ' + (card.apparitions || 1), OR, SOMBRE, 0.92); }
    } else {
      const themeL = Object.assign({}, theme, { k: OR, talent: '#FFB8A8' }), div = 'rgba(244,221,152,0.35)';
      const pp = petitePhraseSur(card, 42, 420, 'rgba(255,246,220,0.85)');
      if (!pp.ok) warn.push('petitePhrase');
      y -= pp.h; bas += pp.svg(y);
      const statsY = y - 46; bas += stats(card, themeL, '#FFFFFF', 42, 420, statsY, div, true);
      const z = zoneCapacites(card, themeL, '#FFFFFF', 42, 420, 0, 200, div);
      if (!z.ok) warn.push('capacites');
      const capTop = statsY - 10 - z.h; bas += zoneCapacites(card, themeL, '#FFFFFF', 42, 420, capTop, 200, div).svg;
      y = capTop;
    }
    y -= 16;
    hf = card.histoire ? fitCentre(card.histoire, fnt('N', 600, 16, true), 16, 11.5, 390, 3, 1.3) : null;
    if (hf && !hf.ok) warn.push('histoire');
    hp = hf ? hf.lines.length * hf.f.size * 1.3 : 0;
    base = hf ? y - hp : y + 4;
  }
  out += voileBas(p, 'vb', isCit && !aImage ? 560 : base - 100, SOMBRE, 0.93);
  out += filetInterieur(OR, 0.9);
  const lab = atout ? C.label : `${libStade(card)} · ${theme.nom.toLocaleUpperCase('fr-FR')}`;
  const lf = fnt('N', 900, 11, false, 1.2), lw = width(lab, lf) + 44;
  out += `<rect x="46" y="46" width="${f1(lw)}" height="26" rx="13" fill="${SOMBRE}" fill-opacity="0.55" stroke="${OR}" stroke-opacity="0.7"/>`;
  out += atout ? `<g transform="translate(53 50) scale(0.75)">${iconeAtout(cat, OR, SOMBRE)}</g>` : badge(theme, 51, 49, 20);
  out += T(78, 63.5, lab, lf, OR);
  if (!atout && card.ps) { const f = fnt('F', 700, 18); const w = width('PS ' + card.ps, f) + 24; out += `<rect x="${f1(458 - w)}" y="46" width="${f1(w)}" height="26" rx="13" fill="${SOMBRE}" fill-opacity="0.55" stroke="${OR}" stroke-opacity="0.7"/>` + T(458 - w / 2, 65, 'PS ' + card.ps, f, OR, { anchor: 'middle' }); }
  out += `<defs><linearGradient id="${p}orT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6D2"/><stop offset="0.55" stop-color="#F2D07A"/><stop offset="1" stop-color="#C9A24C"/></linearGradient></defs>`;
  const nf = fitLine(card.nom || '', fnt('F', 700, isCit ? 44 : 38), isCit ? 44 : 38, 20, 392);
  if (!nf.ok) warn.push('nom');
  const ny = base - 62;
  out += T(252, ny + 3, card.nom || '', nf.f, 'rgba(0,0,0,0.55)', { anchor: 'middle' }) + T(252, ny, card.nom || '', nf.f, `url(#${p}orT)`, { anchor: 'middle' });
  const sous = isCit ? [card.citation && card.citation.auteur ? '— ' + card.citation.auteur : '', card.infos || ''].filter(Boolean).join(' · ') : atout ? (card.infos || '') : sousMoment(card, ctx);
  const vgS = !atout && card.stade !== 'base' && aVignette(ctx);
  if (sous) {
    // évolution : la vignette de la carte précédente devant la ligne, l'ensemble reste centré
    const sf = fitLine(sous, fnt('N', 700, 13.5, true), 13.5, 10, vgS ? 350 : 390).f, sw = width(sous, sf), gx = 252 - (sw + (vgS ? 40 : 0)) / 2;
    if (vgS) out += vignetteEvo(ctx, gx, ny + 10, 32, 22, p, theme, OR);
    out += T(gx + (vgS ? 40 : 0), ny + 26, sous, sf, CREME);
  }
  out += `<path d="M150 ${f1(base - 20)}H232M272 ${f1(base - 20)}H354" stroke="${OR}" stroke-opacity="0.8" stroke-width="1.5"/><path d="M252 ${f1(base - 26)}l6 6-6 6-6-6z" fill="${OR}"/>`;
  if (hf) out += TL(252, base + hf.f.size * (isCit ? 0.4 : 0.9), hf.lines, hf.f, '#FFFFFF', 1.3, { anchor: 'middle' });
  out += bas;
  if (card.promo) out += bandeauPromo({ x: 22, y: 96, w: 460, h: 586 }, p);
  const libreBas = ny - nf.f.size - 12;
  if (!aImage && !isCit && libreBas - 84 > 96) out += marqueurImage(atout ? C.c : theme.c, 252, (84 + libreBas) / 2 - 4);
  out += pied(card, ctx, 56, 392, 656, null, '#FFF6DC', { marque: 'rgba(255,246,220,0.85)' });
  return { svg: out, warn, fen: PLEINE, tampon: { x: 380, y: Math.max(140, Math.min(220, (84 + libreBas) / 2)) } };
}

// ================= Secrète : le prisme =================
function bordurePrisme(p) {
  let out = `<defs><linearGradient id="${p}pbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE0F0"/><stop offset="0.2" stop-color="#FFF6D8"/><stop offset="0.4" stop-color="#D8FFF0"/><stop offset="0.6" stop-color="#D8EEFF"/><stop offset="0.8" stop-color="#EDE0FF"/><stop offset="1" stop-color="#FFE0F0"/></linearGradient>` +
    `<linearGradient id="${p}arcx" x1="0" y1="0" x2="1" y2="1">${ARC_STOPS}</linearGradient></defs><rect x="-24" y="-24" width="552" height="752" fill="url(#${p}pbg)"/>`;
  let r = 11; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  let fac = ''; for (let i = 0; i < 80; i++) { const x = rnd() * 552 - 24, y = rnd() * 752 - 24, k = 10 + rnd() * 26; fac += `M${f1(x)} ${f1(y - k)}L${f1(x + k * 0.8)} ${f1(y + k * 0.4)}L${f1(x - k * 0.7)} ${f1(y + k * 0.6)}Z`; }
  out += `<path d="${fac}" fill="#FFFFFF" fill-opacity="0.35" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="0.8"/>`;
  for (let i = 0; i < 18; i++) { const bord = rnd(); const x = bord < 0.5 ? (rnd() < 0.5 ? rnd() * 18 - 4 : 490 + rnd() * 18) : rnd() * 504, y = bord < 0.5 ? rnd() * 704 : (rnd() < 0.5 ? rnd() * 18 - 4 : 690 + rnd() * 18); out += etoile4(x, y, 3 + rnd() * 5, '#FFFFFF', 0.95); }
  return out + `<rect x="9" y="9" width="486" height="686" rx="25" fill="none" stroke="#FFFFFF" stroke-width="2.6"/><rect x="12" y="12" width="480" height="680" rx="23" fill="none" stroke="url(#${p}arcx)" stroke-width="1.6"/><rect x="15" y="15" width="474" height="674" rx="21" fill="none" stroke="#E8C46A" stroke-opacity="0.8" stroke-width="0.9"/>`;
}
function rendreSecrete(card, ctx, p) {
  const cat = card.categorie, atout = cat !== 'moment', isCit = cat === 'citation';
  const theme = TH[card.theme] || THEMES[0], C = atout ? CATS[cat] : null;
  const warn = [];
  const aImage = !!(card.image && card.image.data);
  let out = `<defs><linearGradient id="${p}pbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE0F0"/><stop offset="0.2" stop-color="#FFF6D8"/><stop offset="0.4" stop-color="#D8FFF0"/><stop offset="0.6" stop-color="#D8EEFF"/><stop offset="0.8" stop-color="#EDE0FF"/><stop offset="1" stop-color="#FFE0F0"/></linearGradient>` +
    `<linearGradient id="${p}arcx" x1="0" y1="0" x2="1" y2="1">${ARC_STOPS}</linearGradient></defs><rect x="-24" y="-24" width="552" height="752" fill="url(#${p}pbg)"/>`;
  let r = 11; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  let fac = ''; for (let i = 0; i < 80; i++) { const x = rnd() * 552 - 24, y = rnd() * 752 - 24, k = 10 + rnd() * 26; fac += `M${f1(x)} ${f1(y - k)}L${f1(x + k * 0.8)} ${f1(y + k * 0.4)}L${f1(x - k * 0.7)} ${f1(y + k * 0.6)}Z`; }
  out += `<path d="${fac}" fill="#FFFFFF" fill-opacity="0.35" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="0.8"/>`;
  for (let i = 0; i < 18; i++) { const bord = rnd(); const x = bord < 0.5 ? (rnd() < 0.5 ? rnd() * 18 - 4 : 490 + rnd() * 18) : rnd() * 504, y = bord < 0.5 ? rnd() * 704 : (rnd() < 0.5 ? rnd() * 18 - 4 : 690 + rnd() * 18); out += etoile4(x, y, 3 + rnd() * 5, '#FFFFFF', 0.95); }
  out += `<rect x="9" y="9" width="486" height="686" rx="25" fill="none" stroke="#FFFFFF" stroke-width="2.6"/><rect x="12" y="12" width="480" height="680" rx="23" fill="none" stroke="url(#${p}arcx)" stroke-width="1.6"/><rect x="15" y="15" width="474" height="674" rx="21" fill="none" stroke="#E8C46A" stroke-opacity="0.8" stroke-width="0.9"/>`;
  out += fondInterieur(theme, false, p, isCit && !aImage ? fondCitation(C, p) : imageDans(card.image, PLEINE, p, atout ? { c: C.c } : theme, { placeholder: 'Ajoute une image (pleine carte)', mini: true }));
  const eclat = (x, y, sx, sy) => `<path d="M${x} ${y}l${sx * 90} ${sy * 12}l${-sx * 40} ${sy * 30}z M${x} ${y}l${sx * 14} ${sy * 95}l${sx * 30} ${-sy * 45}z M${x} ${y}l${sx * 70} ${sy * 70}l${-sx * 10} ${-sy * 38}z" fill="#FFFFFF" fill-opacity="0.45" stroke="#FFFFFF" stroke-width="1.4"/><path d="M${x} ${y}l${sx * 70} ${sy * 70}" stroke="url(#${p}arcx)" stroke-width="2"/>`;
  // éclats de cristal dans les angles seulement, petits, pour laisser la photo respirer
  const coin = (x, y, sx, sy) => `<g transform="translate(${x} ${y}) scale(${sx * 0.38} ${sy * 0.38})">${eclat(0, 0, 1, 1)}</g>`;
  out += `<g clip-path="url(#${p}int)">${coin(22, 22, 1, 1)}${coin(482, 22, -1, 1)}${coin(22, 682, 1, -1)}${coin(482, 682, -1, -1)}</g>`;
  for (let i = 0; i < 6; i++) { const side = i % 2, x = side ? 452 + rnd() * 18 : 34 + rnd() * 18, y = 150 + rnd() * 260; out += etoile4(x, y, 2.5 + rnd() * 3.5, '#FFFFFF', 0.85); }
  const ink = '#2B2440';
  out += panneauVerre(p, 36, 34, 432, 54, 27, card.image, theme, 0.62, '#FFFFFF');
  const psf = fnt('F', 700, 26), psw = atout ? 0 : width(card.ps || '', psf);
  const evoS = !atout && (card.stade === 'evolution-1' || card.stade === 'evolution-2');
  const plS = atout || evoS ? null : plaqueStade('BASE', 52, 50);
  if (plS) out += plS.svg;
  const nx = plS ? 52 + plS.w + 8 : 58, nDroite = atout ? 452 - width(C.label, fnt('N', 900, 11.5, false, 1.2)) - 34 : 414 - psw - (card.ps ? 30 : 6);
  let nf;
  if (evoS) {
    // évolution : le stade et « évolue de … » au-dessus du nom, comme sur la carte classique
    const de = (ctx.vignette && ctx.vignette.nom) || card.evolueDeNom || '';
    const kick = libStade(card) + (de ? ' · évolue de ' + de : '');
    const kr = fitLine(kick, fnt('N', 800, 10.5, false, 0.4), 10.5, 8, nDroite - nx);
    if (!kr.ok) warn.push('evolueDe');
    out += T(nx, 54, kick, kr.f, rgba(ink, 0.7));
    nf = fitLine(card.nom || '', fnt('F', 700, 24), 24, 13, nDroite - nx);
    out += T(nx, 79, card.nom || '', nf.f, ink);
  } else {
    nf = fitLine(card.nom || '', fnt('F', 700, 28), 28, 13, nDroite - nx);
    out += T(nx, 70, card.nom || '', nf.f, ink);
  }
  if (!nf.ok) warn.push('nom');
  // bandeau d'infos sous l'en-tête, dans une petite pastille de verre (avec la vignette de la carte précédente)
  const sousS = isCit ? '' : (card.infos || ''), vgS = evoS && aVignette(ctx);
  if (sousS || vgS) {
    const tx = vgS ? 78 : 50;
    const sf = sousS ? fitLine(sousS, fnt('N', 700, 12.5, true), 12.5, 9.5, 440 - tx).f : null;
    const sw = sousS ? Math.min(432, tx - 36 + width(sousS, sf) + 14) : 40;
    out += panneauVerre(p, 36, 93, sw, 26, 13, card.image, atout ? { c: C.c } : theme, 0.62, '#FFFFFF');
    if (vgS) out += vignetteEvo(ctx, 41, 96, 32, 20, p, theme, '#FFFFFF');
    if (sousS) out += T(tx, 110.5, sousS, sf, ink);
  }
  if (!atout) {
    out += badge(theme, 420, 42, 38) + T(414, 70, card.ps || '', psf, '#9A3B2E', { anchor: 'end' });
    if (card.ps) out += T(414 - psw - 4, 69, 'PS', fnt('N', 900, 11, false, 0.5), '#9A3B2E', { anchor: 'end' });
  } else out += `<g transform="translate(${f1(452 - width(C.label, fnt('N', 900, 11.5, false, 1.2)) - 22)} 52) scale(0.65)">${iconeAtout(cat, C.c, '#FFFFFF')}</g>` + T(452, 66, C.label, fnt('N', 900, 11.5, false, 1.2), C.c, { anchor: 'end' });
  let top;
  if (!atout) {
    const pp = petitePhraseSur(card, 50, 404, rgba(ink, 0.82));
    if (!pp.ok) warn.push('petitePhrase');
    const statsY = 600 - pp.h;
    const z0 = zoneCapacites(card, theme, ink, 50, 404, 0, 260, rgba(ink, 0.25));
    if (!z0.ok) warn.push('capacites');
    top = statsY - z0.h - 16;
    out += panneauVerre(p, 36, top, 432, 648 - top, 14, card.image, theme, 0.66, '#FFFFFF');
    out += zoneCapacites(card, theme, ink, 50, 404, top + 12, 260, rgba(ink, 0.25)).svg;
    out += stats(card, theme, ink, 50, 404, statsY, rgba(ink, 0.25), true);
    out += pp.svg(statsY + 46);
  } else if (isCit) {
    const rg = regleSur(card, C, C.fonce, C.clair, 0.9, 44, 416);
    if (!rg.ok) warn.push('regle');
    const regleTop = 640 - rg.h;
    if (aImage) {
      const c0 = citationSur(card, C, p, 120, regleTop - 14, ink, C.fonce, false, true);
      if (!c0.ok) warn.push('phrase');
      top = c0.debut - 18;
      out += panneauVerre(p, 36, top, 432, 648 - top, 14, card.image, { c: C.c }, 0.7, '#FFFFFF') + c0.svg;
    } else {
      // sans photo : pas de cadre, la phrase en blanc sur le fond, entre deux filets arc-en-ciel
      const c0 = citationSur(card, C, p, 150, regleTop - 40, '#FFFFFF', '#FFE7A8', true, true);
      if (!c0.ok) warn.push('phrase');
      const filet = y => `<rect x="172" y="${f1(y - 1.3)}" width="66" height="2.6" rx="1.3" fill="url(#${p}arcx)"/><rect x="266" y="${f1(y - 1.3)}" width="66" height="2.6" rx="1.3" fill="url(#${p}arcx)"/>` + etoile4(252, y, 8, '#FFFFFF', 0.95);
      out += filet(c0.debut - 26) + c0.svg + filet(c0.fin + 26);
    }
    out += rg.svg(regleTop);
  } else {
    const rg = regleSur(card, C, C.fonce, C.clair, 0.9, 44, 416);
    if (!rg.ok) warn.push('regle');
    const regleTop = 640 - rg.h, pill = cat === 'personnage' ? 28 : 0;
    const tb = texteAtoutSur(card, null, ink, 220, 400);
    if (!tb.ok) warn.push('effet');
    top = regleTop - 12 - tb.h - 16 - pill;
    out += panneauVerre(p, 36, top, 432, 648 - top, 14, card.image, { c: C.c }, 0.66, '#FFFFFF');
    if (pill) out += pilule(52, top + 12, 'APPARITIONS : ' + (card.apparitions || 1), C.c, '#FFFFFF', 0.95);
    out += texteAtoutSur(card, top + 16 + pill, ink, 220, 400).svg.replace(/x="47"/g, 'x="52"');
    out += rg.svg(regleTop);
  }
  if (card.promo) out += bandeauPromo({ x: 22, y: 93, w: 460, h: 589 }, p);
  const haut = sousS || vgS ? 128 : 100, libre = (isCit && !aImage ? 0 : (top == null ? 600 : top)) - 10 - haut;
  if (!aImage && !isCit && libre > 96) out += marqueurImage(atout ? C.c : theme.c, 252, haut + libre / 2 - 4);
  out += `<rect x="58" y="656" width="388" height="22" rx="11" fill="#FFFFFF" fill-opacity="0.74"/>`;
  out += pied(card, ctx, 70, 364, 671.5, null, ink, { marque: ink });
  return { svg: out, warn, fen: PLEINE, tampon: { x: 378, y: Math.max(160, Math.min(230, haut + Math.max(0, libre) / 2)) } };
}

// ================= Panorama : une photo sur 2 ou 3 cartes =================
// card.panorama = { groupe, part (0…), total (2 ou 3) } ; card.image = la photo en largeur, la même sur chaque carte.
const PANO_ECART = 30; // écart entre deux cartes voisines, en unités de carte (8 = 1 mm)
function rendrePanorama(card, ctx, p) {
  const pano = card.panorama, n = pano.total || 3, i = Math.min(n - 1, pano.part || 0);
  const M = card.rarete === 'gravure' ? METAUX[card.metal] || METAUX.or : null;
  const img = M && card.image ? Object.assign({}, card.image, { filtre: M.filtre }) : card.image;
  const cat = card.categorie, atout = cat !== 'moment', isCit = cat === 'citation';
  const theme = TH[card.theme] || THEMES[0], C = atout ? CATS[cat] : null;
  const warn = [];
  let photo;
  if (img && img.data) {
    const pas = 504 + PANO_ECART, VW = n * 504 + (n - 1) * PANO_ECART, VH = 704;
    const zoom = img.zoom || 1, s = Math.max(VW / img.w, VH / img.h) * zoom, iw = img.w * s, ih = img.h * s;
    const ix = (VW - iw) / 2 + (img.ox || 0) * 460 - i * pas, iy = (VH - ih) / 2 + (img.oy || 0) * 660;
    const fl = FILTRES[img.filtre] ? `<defs><filter id="${p}pf" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">${FILTRES[img.filtre].svg}</filter></defs>` : '';
    photo = `${fl}<rect x="22" y="22" width="460" height="660" fill="#FFFFFF"/><image href="${img.data}" x="${f1(ix)}" y="${f1(iy)}" width="${f1(iw)}" height="${f1(ih)}" preserveAspectRatio="none"${fl ? ` filter="url(#${p}pf)"` : ''}/>`;
  } else photo = imageDans(null, PLEINE, p, atout ? { c: C.c } : theme, { placeholder: 'Ajoute une photo en largeur', mini: true });
  let out = M ? bordureMetal(M, p) : card.rarete === 'secrete' ? bordurePrisme(p) : bordureRarete(card, p);
  out += atout ? fondAtout(C, false, p, photo) : fondInterieur(theme, false, p, photo);
  if (M && M.arc) out += arcOverlay(p);
  // Tout le texte en bas : la photo reste libre en haut, d'une carte à l'autre. Le bloc se construit de bas en haut.
  // ctx.panoHaut (hauteur du bloc le plus haut du panorama) aligne les titres des cartes voisines.
  if (M && !atout && card.metal && card.metal !== 'or') out += `<rect x="21.25" y="21.25" width="461.5" height="661.5" rx="10.75" fill="none" stroke="${M.lisere}" stroke-width="1.5"/>`;
  const div = 'rgba(255,255,255,.35)', OR = '#F4DD98';
  let bas = '', y = 648;
  if (atout) {
    const rg = regleSur(card, C, '#0E0B1E', C.clair, 0.62);
    if (!rg.ok) warn.push('regle');
    y -= rg.h; bas += rg.svg(y); y -= 12;
  }
  if (isCit) {
    const cit = card.citation || {};
    if (cit.contexte) {
      const cx = fitCentre(cit.contexte, fnt('N', 600, 13, true), 13, 10.5, 400, 3, 1.3);
      if (!cx.ok) warn.push('contexte');
      y -= cx.lines.length * cx.f.size * 1.3; bas += TL(252, y + cx.f.size * 0.95, cx.lines, cx.f, 'rgba(255,255,255,0.88)', 1.3, { anchor: 'middle' }); y -= 8;
    }
    const aut = [cit.auteur ? '— ' + cit.auteur : '', card.infos || ''].filter(Boolean).join(' · ');
    if (aut) { bas += T(252, y - 4, aut, fitLine(aut, fnt('N', 800, 14, true), 14, 10, 400).f, OR, { anchor: 'middle' }); y -= 24; }
    const qf = fitCentre(cit.phrase || '', fnt('F', 600, 28), 28, 16, 400, 4, 1.18);
    if (!qf.ok) warn.push('phrase');
    y -= qf.lines.length * qf.f.size * 1.18; bas += TL(252, y + qf.f.size * 0.9, qf.lines, qf.f, '#FFFFFF', 1.18, { anchor: 'middle' }); y -= 10;
  } else if (!atout) {
    const themeL = Object.assign({}, theme, { k: tint(theme.c, 0.6), talent: '#FFB8A8' });
    const pp = petitePhraseSur(card, 42, 420, 'rgba(255,255,255,0.86)');
    if (!pp.ok) warn.push('petitePhrase');
    y -= pp.h; bas += pp.svg(y + 2);
    y -= 46; bas += stats(card, themeL, '#FFFFFF', 42, 420, y, div, true);
    const z = zoneCapacites(card, themeL, '#FFFFFF', 42, 420, 0, 220, div);
    if (!z.ok) warn.push('capacites');
    y -= z.h + 10; bas += zoneCapacites(card, themeL, '#FFFFFF', 42, 420, y, 220, div).svg; y -= 4;
  } else {
    const tb = texteAtoutSur(card, null, '#FFFFFF', 220, 420);
    if (!tb.ok) warn.push('effet');
    y -= tb.h; bas += texteAtoutSur(card, y, '#FFFFFF', 220, 420, 42).svg; y -= 8;
    if (cat === 'personnage') { y -= 24; bas += pilule(42, y, 'APPARITIONS : ' + (card.apparitions || 1), '#FFFFFF', C.fonce, 0.92); y -= 8; }
  }
  // en-tête du bloc : pastilles, nom (+ PS), sous-titre ; aligné sur le plus haut des blocs voisins
  const sous = isCit ? '' : atout ? (card.infos || '') : sousMoment(card, ctx);
  const vgP = !atout && card.stade !== 'base' && aVignette(ctx);
  const sousH = sous || vgP ? 24 : 0, hautNat = 648 - (y - sousH - 61);
  y -= Math.max(0, (ctx.panoHaut || 0) - hautNat);
  let tete = '';
  if (sous || vgP) {
    y -= 22;
    if (vgP) tete += vignetteEvo(ctx, 42, y - 1, 30, 21, p, theme, OR);
    if (sous) tete += TS(vgP ? 80 : 42, y + 14, sous, fitLine(sous, fnt('N', 700, 13, true), 13, 9.5, vgP ? 382 : 420).f, 'rgba(255,255,255,0.9)');
    y -= 2;
  }
  const nomBase = y - 6;
  let nomDroite = 462;
  if (!atout) {
    tete += badge(theme, 426, nomBase - 30, 36);
    const psf = fnt('F', 700, 24), psw = card.ps ? width(card.ps, psf) : 0;
    if (card.ps) tete += TS(418, nomBase, card.ps, psf, '#FFE7A8', { anchor: 'end' }) + TS(418 - psw - 4, nomBase - 1, 'PS', fnt('N', 900, 11, false, 0.5), '#FFE7A8', { anchor: 'end' });
    nomDroite = card.ps ? 418 - psw - 30 : 414;
  }
  const nf = fitLine(card.nom || '', fnt('F', 600, 30), 30, 15, nomDroite - 42);
  if (!nf.ok) warn.push('nom');
  tete += TS(42, nomBase, card.nom || '', nf.f, '#FFFFFF');
  y = nomBase - 26 - 21 - 8;
  tete += pilule(42, y, `PANORAMA ${i + 1}/${n}`, '#0E0B1E', OR, 0.72);
  if (!atout) { const lw = width(`PANORAMA ${i + 1}/${n}`, fnt('N', 900, 11, false, 0.9)) + 20; tete += pilule(42 + lw + 6, y, libStade(card), '#FFF8E6', '#5E4A2C', 0.92); }
  else { const lf = fnt('N', 900, 11, false, 1.1), lw = width(C.label, lf) + 22; tete += `<rect x="${f1(462 - lw)}" y="${f1(y)}" width="${f1(lw)}" height="21" rx="10.5" fill="#FFFFFF" fill-opacity="0.92"/>` + T(462 - lw / 2, y + 14.6, C.label, lf, C.c, { anchor: 'middle' }); }
  // voile : fondu depuis la photo, soutenu sous le texte, jusqu'en bas
  const yv = Math.max(22, y - 90), kv = f1(Math.max(0.05, Math.min(0.95, (y - 6 - yv) / (682 - yv))));
  out += `<defs><linearGradient id="${p}vb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E0B1E" stop-opacity="0"/><stop offset="${kv}" stop-color="#0E0B1E" stop-opacity="0.62"/><stop offset="1" stop-color="#0E0B1E" stop-opacity="0.84"/></linearGradient></defs><rect x="22" y="${f1(yv)}" width="460" height="${f1(682 - yv)}" fill="url(#${p}vb)" clip-path="url(#${p}int)"/>`;
  if (card.promo) out += bandeauPromo({ x: 22, y: 22, w: 460, h: 660 }, p);
  if (!(img && img.data) && y - 22 > 110) out += marqueurImage(atout ? C.c : theme.c, 252, 22 + (y - 22) / 2 - 6, 'Ajoute une photo en largeur');
  out += bas + tete;
  out += pied(card, ctx, 42, 420, 671.5, null, '#FFFFFF', { marque: 'rgba(255,255,255,0.85)' });
  return { svg: out, warn, fen: PLEINE, panoHaut: hautNat, tampon: { x: 380, y: Math.max(120, Math.min(200, 22 + (y - 22) / 2)) } };
}

// ================= Tampon : un cachet par-dessus la photo =================
const TAMPONS = [
  { id: 'noel', nom: 'Noël', forme: 'rond', encre: 'rouge', haut: 'MÉMODEX · NOËL', centre: '25', sous: 'DÉC.', bas: '★ {annee} ★' },
  { id: 'nouvel-an', nom: 'Nouvel an', forme: 'rect', encre: 'or', centre: 'BONNE ANNÉE', sous: '{annee}' },
  { id: 'saint-valentin', nom: 'Saint-Valentin', forme: 'coeur', encre: 'rose', centre: '14 FÉV.', sous: 'SAINT-VALENTIN' },
  { id: 'anniversaire', nom: 'Anniversaire', forme: 'rond', encre: 'bleu', haut: 'JOYEUX ANNIVERSAIRE', centre: '♥', sous: '', bas: '★ {annee} ★' },
  { id: 'un-an', nom: '« 1 an »', forme: 'coeur', encre: 'rose', centre: '1 AN', sous: 'ENSEMBLE' },
  { id: 'vacances', nom: 'Vacances', forme: 'rond', encre: 'bleu', haut: 'VACANCES · ÉTÉ', centre: '☀', sous: '', bas: '★ {annee} ★' },
  { id: 'premiere-fois', nom: 'Première fois', forme: 'rect', encre: 'rouge', centre: 'PREMIÈRE FOIS', sous: '{mois} {annee}' },
  { id: 'souvenir', nom: 'Souvenir', forme: 'rond', encre: 'vert', haut: 'MÉMODEX · SOUVENIR', centre: '{jour}', sous: '{mois}', bas: '★ {annee} ★' }
];
const ENCRES = { rouge: '#A3192F', rose: '#B23A5A', bleu: '#1F4E86', vert: '#2E6B3E', or: '#E2B44C', noir: '#2A2530', blanc: '#FFF6E6' };
function texteTampon(s, ctx) {
  const d = ctx.date || new Date();
  const MOIS_T = ['JANV.', 'FÉVR.', 'MARS', 'AVRIL', 'MAI', 'JUIN', 'JUIL.', 'AOÛT', 'SEPT.', 'OCT.', 'NOV.', 'DÉC.'];
  return String(s || '').replace('{annee}', ctx.annee || d.getFullYear()).replace('{mois}', MOIS_T[(ctx.mois || d.getMonth() + 1) - 1]).replace('{jour}', String(d.getDate()));
}
function tamponSvg(t, p, cx, cy, ctx) {
  const modele = TAMPONS.find(m => m.id === t.modele) || {};
  const v = t.modele === 'perso' ? t : Object.assign({}, modele, t.encre ? { encre: t.encre } : {});
  const ink = ENCRES[v.encre] || v.encre || ENCRES.rouge;
  const haut = texteTampon(v.haut, ctx), bas = texteTampon(v.bas, ctx), centre = texteTampon(v.centre, ctx), sous = texteTampon(v.sous, ctx);
  const g = `<filter id="${p}grunge" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="${(t.seed || 4) % 97}" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.1 1.95" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>`;
  let corps = '';
  const nf = (w, s, ls) => fnt('N', w, s, false, ls || 0);
  if (v.forme === 'rond') {
    const taille = txt => Math.min(12, 12 * 140 / Math.max(1, width(txt, fnt('N', 900, 12, false, 2.2))));
    corps += `<path id="${p}tph" d="M-49 0A49 49 0 0 1 49 0" fill="none"/><path id="${p}tpb" d="M-49 0A49 49 0 0 0 49 0" fill="none"/>`;
    corps += `<circle r="60" fill="none" stroke="${ink}" stroke-width="4"/><circle r="40" fill="none" stroke="${ink}" stroke-width="1.8"/>`;
    if (haut) corps += `<text font-family="Nunito" font-weight="900" font-size="${f1(taille(haut))}" letter-spacing="2.2" fill="${ink}"><textPath href="#${p}tph" startOffset="50%" text-anchor="middle">${esc(haut)}</textPath></text>`;
    if (bas) corps += `<text font-family="Nunito" font-weight="900" font-size="${f1(taille(bas))}" letter-spacing="2.2" fill="${ink}" dy="9"><textPath href="#${p}tpb" startOffset="50%" text-anchor="middle">${esc(bas)}</textPath></text>`;
    const cf = fitLine(centre, fnt('F', 700, 26), 26, 12, 70).f;
    corps += T(0, sous ? 6 : 9, centre, cf, ink, { anchor: 'middle' }) + (sous ? T(0, 22, sous, fitLine(sous, nf(900, 10, 1.4), 10, 7, 66).f, ink, { anchor: 'middle' }) : '');
    for (let k = 0; k < 4; k++) corps += `<path d="M-200 ${-21 + k * 14}q12 -7 24 0t24 0t24 0t24 0t24 0t20 0" fill="none" stroke="${ink}" stroke-width="3"/>`;
  } else if (v.forme === 'coeur') {
    const d = 'M0 52C-36 26-62 6-62-20c0-18 14-32 31-32 13 0 24 7 31 18 7-11 18-18 31-18 17 0 31 14 31 32 0 26-26 46-62 72z';
    corps += `<path d="${d}" fill="none" stroke="${ink}" stroke-width="4.5"/><path d="${d}" fill="none" stroke="${ink}" stroke-width="1.6" transform="scale(0.8)"/>`;
    corps += T(0, 8, centre, fitLine(centre, fnt('F', 700, 30), 30, 12, 92).f, ink, { anchor: 'middle' }) + (sous ? T(0, 26, sous, fitLine(sous, nf(900, 10.5, 1.6), 10.5, 7, 80).f, ink, { anchor: 'middle' }) : '');
  } else {
    const f = fitLine(centre, fnt('F', 700, 22, false, 1.5), 22, 12, 240).f, w = Math.max(width(centre, f), width(sous || '', nf(900, 11, 1.6))) + 44;
    corps += `<rect x="${f1(-w / 2)}" y="-34" width="${f1(w)}" height="68" rx="6" fill="none" stroke="${ink}" stroke-width="4"/><rect x="${f1(-w / 2 + 6)}" y="-28" width="${f1(w - 12)}" height="56" rx="3" fill="none" stroke="${ink}" stroke-width="1.5"/>`;
    corps += T(0, sous ? 4 : 8, centre, f, ink, { anchor: 'middle' }) + (sous ? T(0, 21, sous, nf(900, 11, 1.6), ink, { anchor: 'middle' }) : '');
  }
  const angle = t.angle == null ? -14 : t.angle;
  return `<defs>${g}</defs><g transform="translate(${f1(cx)} ${f1(cy)}) rotate(${angle}) scale(${f1(t.echelle || 1.12)})" filter="url(#${p}grunge)" opacity="0.95">${corps}</g>`;
}
function placeTampon(card, r) {
  if (r.tampon) return r.tampon;
  const f = r.fen;
  if (!f || f.w >= 450) return { x: 380, y: 200 };
  return { x: f.x + f.w - 88, y: f.y + Math.min(f.h - 70, 112) };
}

// ================= Aiguillage =================
function hauteurPanorama(card, ctx) {
  if (!card || card.categorie === 'theme' || !card.panorama || !(card.panorama.total > 1)) return 0;
  return rendrePanorama(Object.assign({}, card, { image: null, tampon: null, promo: false }), Object.assign({}, ctx || {}, { panoHaut: 0, p: 'hp_' }), 'hp_').panoHaut || 0;
}
function renderCard(card, ctx) {
  ctx = ctx || {};
  const p = ctx.p || 'c', cat = card.categorie || 'moment';
  let r;
  if (cat !== 'theme' && card.panorama && card.panorama.total > 1) r = rendrePanorama(card, ctx, p);
  else if (cat !== 'theme' && card.rarete === 'illustration') r = rendreIllustration(card, ctx, p);
  else if (cat !== 'theme' && card.rarete === 'gravure') r = rendreIllustration(card, ctx, p, card.metal || 'or');
  else if (cat !== 'theme' && card.rarete === 'illustration-speciale') r = rendreSpeciale(card, ctx, p);
  else if (cat !== 'theme' && card.rarete === 'secrete') r = rendreSecrete(card, ctx, p);
  else r = renderBase(card, ctx);
  if (card.tampon && card.tampon.modele) { const pos = placeTampon(card, r); r = Object.assign({}, r, { svg: r.svg + tamponSvg(card.tampon, p, pos.x, pos.y, ctx) }); }
  return r;
}

window.Memodex = { TAMPONS, ENCRES, METAUX, RARETES_SECRETES, RARETES_PLEINES, PANO_ECART, symboleRarete, hauteurPanorama, THEMES, TH, CATS, RARETES, RAR, MOIS, GLYPHS, FILTRES, SYMBOLES, SYM, renderCard, verso, boosterPage, boosterFace, boosterOuvert, boosterMorceau, boosterTrait, numeros, libelleSerie, badge, moisSym, symbole, rareteSym, tint, shade, esc, width, fnt };
})();
