/**
 * fate/scene/cardFaces.js — Facce delle carte della partita, disegnate su canvas con la
 * cornice vera del gioco (src/assets/fronte_carta.png) e il dorso (dorso_carta.png).
 *
 * Illustrazioni: se esiste public/fate/cards/art/<ID>.webp ed è elencata in
 * public/fate/cards/art/manifest.json, viene messa sotto la cornice; altrimenti
 * si disegna un segnaposto (sfumatura del colore del tipo + simbolo dell'effetto).
 * Nome, testo e numeri vanno nelle zone di cardLayout.js.
 */
import * as THREE from 'three';
import frontUrl from '../../assets/fronte_carta.png';
import backUrl from '../../assets/dorso_carta.png';
import { CARD_CATALOG } from '../../game/data/cardCatalog';
import { FRAME, ZONES } from './cardLayout';
import { artPath, loadArtManifest } from '../../services/cardArt';
import { emblemKey, EMBLEM_TYPES } from '../../components/TypeEmblem';
import { t } from '../../i18n';
import { drawGameIcon } from '../../components/GameIcon';
import { uiScale } from '../../services/uiScale';

const STAT = (k) => t(`stats.${k}`);   // ATK, DEF, PA/AP, CU/UC

const TEX_W = 512;
/* oltre 1080p le carte si vedono più grandi: stesso disegno, più pixel */
const RES = typeof window !== 'undefined' && uiScale(window.screen.width, window.screen.height) > 1 ? 1.5 : 1;
const S = TEX_W / FRAME.w;                    // scala cornice → canvas
const TEX_H = Math.round(FRAME.h * S);        // 779
export const CARD_ASPECT = FRAME.h / FRAME.w; // 1.521

const BY_ID = new Map(CARD_CATALOG.map((c) => [c.catalogId, c]));
const images = { front: null, back: null, art: new Map(), focus: {}, emblem: new Map(), emblemSm: new Map() };
let loading = null;

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Carica cornice, dorso e illustrazioni disponibili. Da chiamare prima di montare la scena.
 *  onProgress(fatte, totali) riceve l'avanzamento reale (anche se il caricamento era già partito). */
const progress = { done: 0, total: 1, listeners: new Set() };
const emit = () => progress.listeners.forEach((f) => f(progress.done, progress.total));
export function loadCardAssets(onProgress) {
  if (onProgress) { progress.listeners.add(onProgress); onProgress(progress.done, progress.total); }
  if (!loading) {
    loading = (async () => {
      const tick = () => { progress.done++; emit(); };
      progress.total = 3 + EMBLEM_TYPES.length; emit();
      const [front, back] = await Promise.all([loadImage(frontUrl), loadImage(backUrl)].map((p) => p.then((v) => { tick(); return v; })));
      images.front = front;
      images.back = back;
      /* emblemi dei tipi: medaglione (segnaposto senza illustrazione) e versione piccola (riga del tipo) */
      await Promise.all(EMBLEM_TYPES.map(async (t) => {
        const [big, sm] = await Promise.all([loadImage(`/emblems/${t}-256.webp`), loadImage(`/emblems/${t}-sm.webp`)]);
        if (big) images.emblem.set(t, big);
        if (sm) images.emblemSm.set(t, sm);
        tick();
      }));
      const m = await loadArtManifest();
      tick();
      const ids = [...m.ids];
      progress.total = 3 + EMBLEM_TYPES.length + ids.length; emit();
      images.focus = m.focus;
      await Promise.all(ids.map(async (id) => {
        const img = await loadImage(artPath(id, 'sm'));
        if (img) images.art.set(id, img);
        tick();
      }));
      return true;
    })();
  }
  const out = loading;
  if (onProgress) out.finally(() => progress.listeners.delete(onProgress));
  return out;
}

/** Solo quello che serve a disegnare una carta (bustina singola): cornice, dorso, stemmi e la sua illustrazione */
export async function loadOneCard(id) {
  const [front, back, m] = await Promise.all([
    images.front ?? loadImage(frontUrl), images.back ?? loadImage(backUrl), loadArtManifest(),
    ...EMBLEM_TYPES.filter((k) => !images.emblemSm.has(k)).map(async (k) => { const sm = await loadImage(`/emblems/${k}-sm.webp`); if (sm) images.emblemSm.set(k, sm); }),
  ]);
  images.front = front; images.back = back; images.focus = m.focus;
  if (!images.art.has(id) && [...m.ids].includes(id)) { const art = await loadImage(artPath(id, 'sm')); if (art) images.art.set(id, art); }
}

/* ═══════ Stile ═══════ */
const TYPE_INFO = {
  knight: { label: t('types.knight.one'), color: '#5a1414', glyph: 'helm' },
  arma: { label: t('types.weapon.one'), color: '#5a2a10', glyph: 'swords' },
  scudo: { label: t('types.shield.one'), color: '#1e3a2a', glyph: 'shield' },
  oggetto: { label: t('types.item.one'), color: '#4a3a10', glyph: 'flask' },
  terreno: { label: t('types.terrain.one'), color: '#2e1e4a', glyph: 'mountain' },
};
const EFFECT_GLYPH = {
  // ripiego se manca lo stemma del tipo: icone incise di components/GameIcon
  ampolla: 'flask', sidro: 'pouch', sabbia: 'eyeOff', afferra: 'chain', veleno: 'skull', lacrima: 'drop',
  sangue: 'heart', fortuna: 'dice', sacrificio: 'flame', sottrai: 'noSword',
  terremoto: 'mountain', pioggia: 'drop', catene: 'chain', sonno: 'sparkle', riflesso: 'mirror',
};
const RARITY_COLOR = { comune: '#9a9aaa', rara: '#3a75d8', epica: '#a070e0', leggendaria: '#e8c050' };

export const cardType = (card) => (card?.type ?? (card?.baseAtk != null ? 'knight' : 'oggetto'));
export const catalogOf = (card) => (card?.catalogId ? BY_ID.get(card.catalogId) : null);

/* ═══════ Disegno ═══════ */
function fitText(ctx, text, maxW, size, weight = 'bold', family = 'Georgia, serif') {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (s > 10 && ctx.measureText(text).width > maxW) { s -= 1; ctx.font = `${weight} ${s}px ${family}`; }
  return s;
}

function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

const z = (r) => ({ x: r.x0 * S, y: r.y0 * S, w: (r.x1 - r.x0) * S, h: (r.y1 - r.y0) * S });

function band(ctx, r, alpha = 0.72) {
  const g = ctx.createLinearGradient(0, r.y - 10, 0, r.y + r.h + 10);
  g.addColorStop(0, 'rgba(8,5,4,0)');
  g.addColorStop(0.18, `rgba(8,5,4,${alpha})`);
  g.addColorStop(0.82, `rgba(8,5,4,${alpha})`);
  g.addColorStop(1, 'rgba(8,5,4,0)');
  ctx.fillStyle = g;
  ctx.fillRect(r.x - 6, r.y - 10, r.w + 12, r.h + 20);
}

function drawArt(ctx, card, type) {
  const win = z(ZONES.window);
  const art = card.catalogId ? images.art.get(card.catalogId) : null;
  if (art) {
    /* inquadratura per carta (manifest.json → focus[ID]): l'illustrazione copre sempre la finestra;
       x/y = ancoraggio 0..1 (0.5 = centrato; y alto = si vede la parte bassa), zoom ≥ 1 facoltativo */
    const f = images.focus[card.catalogId] ?? {};
    const fx = f.x ?? 0.5;
    const fy = f.y ?? 0.5;
    const zoom = Math.max(1, f.zoom ?? 1);
    const cover = Math.max(win.w / art.width, win.h / art.height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(win.x, win.y, win.w, win.h);
    ctx.clip();
    const k = cover * zoom;
    const w = art.width * k;
    const h = art.height * k;
    ctx.drawImage(art, win.x + (win.w - w) * fx, win.y + (win.h - h) * fy, w, h);
    ctx.restore();
    return;
  }
  /* segnaposto: sfumatura del tipo, vignettatura, simbolo grande */
  const info = TYPE_INFO[type];
  const g = ctx.createRadialGradient(TEX_W / 2, TEX_H * 0.42, 10, TEX_W / 2, TEX_H * 0.45, TEX_H * 0.55);
  g.addColorStop(0, info.color);
  g.addColorStop(1, '#070405');
  ctx.fillStyle = g;
  ctx.fillRect(win.x, win.y, win.w, win.h);
  const sub = z(ZONES.subject);
  const emblem = images.emblem.get(emblemKey(type));
  if (emblem) {
    const d = Math.min(sub.w, sub.h) * 0.78;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 22;
    ctx.drawImage(emblem, sub.x + (sub.w - d) / 2, sub.y + (sub.h - d) / 2, d, d);
    ctx.restore();
    return;
  }
  const glyph = (card.itemId && EFFECT_GLYPH[card.itemId]) || info.glyph;
  const d = Math.min(sub.w, sub.h) * 0.6;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 18;
  drawGameIcon(ctx, glyph, sub.x + (sub.w - d) / 2, sub.y + (sub.h - d) / 2, d);
  ctx.restore();
}

function statCircle(ctx, cx, value, label, color, boosted) {
  const { y, r } = ZONES.stats;
  const X = cx * S;
  const Y = y * S;
  const R = r * S;
  ctx.save();
  const g = ctx.createRadialGradient(X, Y - R * 0.3, 2, X, Y, R);
  g.addColorStop(0, '#2a1d14');
  g.addColorStop(1, '#0c0806');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(X, Y, R, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = boosted ? 4 : 2.5;
  ctx.strokeStyle = boosted ? '#fff2c0' : color;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = `bold ${Math.round(R * 0.95)}px Georgia, serif`;
  ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
  ctx.fillText(String(value), X, Y + R * 0.08);
  ctx.font = `bold ${Math.round(R * 0.34)}px Georgia, serif`;
  ctx.fillStyle = '#d8c8a8';
  ctx.fillText(label, X, Y - R * 0.66);
  ctx.restore();
}

/* Fondo di ogni carta (illustrazione, cornice, nome, testo), dipinto una volta sola: quando cambia un
   numero si copia il fondo e si ridisegnano solo i tre cerchi, senza ombre e testi da rifare.
   willReadFrequently: la tela resta in memoria normale, la GPU riceve pixel già pronti. */
const bases = new Map();
const BASES_MAX = 90;
const newCanvas = () => { const c = document.createElement('canvas'); c.width = TEX_W * RES; c.height = Math.round(TEX_H * RES); c.getContext('2d', { willReadFrequently: true }).scale(RES, RES); return c; };
function paintBase(card) {
  const key = `${card.catalogId ?? card.id}|${card.name}|${images.art.has(card.catalogId)}`;
  const old = bases.get(key);
  if (old) { bases.delete(key); bases.set(key, old); return old; }
  const canvas = newCanvas();
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const type = cardType(card);
  const cat = catalogOf(card);

  drawArt(ctx, card, type);
  band(ctx, z(ZONES.name), 0.8);
  /* v2: ogni carta ha un effetto (Cavalieri: tratto); il testo del catalogo è già nella lingua scelta */
  const desc = cat?.desc ?? card.desc;
  const hasText = !!desc;
  if (hasText) band(ctx, z(ZONES.text), 0.78);
  band(ctx, { x: z(ZONES.window).x, y: (ZONES.stats.y - ZONES.stats.r - 20) * S, w: z(ZONES.window).w, h: (ZONES.stats.r * 2 + 40) * S }, 0.55);
  if (images.front) ctx.drawImage(images.front, 0, 0, TEX_W, TEX_H);

  /* gemma della rarità nel medaglione alto */
  const rar = cat?.rarity?.id;
  if (rar) {
    ctx.save();
    ctx.fillStyle = RARITY_COLOR[rar];
    ctx.shadowColor = RARITY_COLOR[rar];
    ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(TEX_W / 2, 210 * S, 26 * S, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /* nome e tipo */
  const nz = z(ZONES.name);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f3e2b8';
  ctx.shadowColor = '#000'; ctx.shadowBlur = 5;
  fitText(ctx, card.name, nz.w, 26);
  ctx.fillText(card.name, nz.x + nz.w / 2, nz.y + nz.h * 0.42);
  ctx.font = `italic ${13}px Georgia, serif`;
  ctx.fillStyle = '#c9a84c';
  const tl = `${TYPE_INFO[type].label}${cat?.rarity ? ` · ${cat.rarity.label}` : ''}`;
  const sm = images.emblemSm.get(emblemKey(type));
  if (sm) {
    /* emblema piccolo prima del tipo, il gruppo resta centrato */
    const e = 20, gap = 5;
    const tw = ctx.measureText(tl).width;
    const x0 = nz.x + (nz.w - (e + gap + tw)) / 2;
    ctx.shadowBlur = 0;
    ctx.drawImage(sm, x0, nz.y + nz.h * 0.9 - e / 2, e, e);
    ctx.shadowBlur = 5;
    ctx.textAlign = 'left';
    ctx.fillText(tl, x0 + e + gap, nz.y + nz.h * 0.9);
  } else ctx.fillText(tl, nz.x + nz.w / 2, nz.y + nz.h * 0.9);
  ctx.restore();

  /* testo dell'effetto */
  if (hasText) {
    const tz = z(ZONES.text);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4ead2';
    ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
    let size = 19;
    let lines;
    do {
      ctx.font = `${size}px Georgia, serif`;
      lines = wrap(ctx, desc, tz.w - 16);
      size -= 1;
    } while (lines.length * (size + 5) > tz.h && size > 11);
    const lh = size + 5;
    const y0 = tz.y + (tz.h - lines.length * lh) / 2 + lh * 0.75;
    lines.forEach((l, i) => ctx.fillText(l, tz.x + tz.w / 2, y0 + i * lh));
    ctx.restore();
  }

  bases.set(key, canvas);
  if (bases.size > BASES_MAX) bases.delete(bases.keys().next().value);
  return canvas;
}

/**
 * Disegna la faccia di una carta di gioco.
 * @param {object} card    carta del motore (Cavaliere o equipaggiamento)
 * @param {object} [stats] statistiche effettive del Cavaliere ({atk,def,pa}) se in campo
 * @param {object} [extra] { turns } per un terreno attivo
 */
function paint(card, stats, extra = {}) {
  const canvas = newCanvas();
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(paintBase(card), 0, 0, TEX_W, TEX_H);
  const type = cardType(card);

  /* statistiche */
  const st = ZONES.stats;
  if (type === 'knight') {
    const s = stats ?? { atk: card.atk, def: card.def, pa: card.pa };
    statCircle(ctx, st.atk, s.atk, STAT('atk'), '#ff6a5a', s.atk > card.baseAtk);
    statCircle(ctx, st.def, s.def, STAT('def'), '#7ee08a', s.def > (card.maxDef ?? card.baseDef));
    statCircle(ctx, st.pa, s.pa, STAT('pa'), '#f2c94c', s.pa > card.basePa);
  } else if (type === 'arma') {
    statCircle(ctx, st.atk, `+${card.bonus}`, STAT('atk'), '#ff6a5a');
    statCircle(ctx, st.pa, card.cu ?? 0, STAT('cu'), '#f2c94c');
  } else if (type === 'scudo') {
    statCircle(ctx, st.def, `+${card.bonus}`, STAT('def'), '#7ee08a');
    statCircle(ctx, st.pa, card.cu ?? 0, STAT('cu'), '#f2c94c');
  } else if (type === 'oggetto') {
    statCircle(ctx, st.def, card.cu ?? 0, STAT('cu'), '#f2c94c');
  } else if (type === 'terreno' && extra.turns != null) {
    statCircle(ctx, st.def, extra.turns, 'TURNI', '#b89aff');
  }
  return canvas;
}

/* ═══════ Cache delle texture ═══════ */
const cache = new Map();
const CACHE_MAX = 160;

function toTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function cached(key, make) {
  let t = cache.get(key);
  if (t) { cache.delete(key); cache.set(key, t); return t; }
  t = toTexture(make());
  cache.set(key, t);
  if (cache.size > CACHE_MAX) {
    const [oldKey, old] = cache.entries().next().value;
    cache.delete(oldKey);
    old.dispose();
  }
  return t;
}

/** Texture della faccia di una carta di gioco */
export function cardFace(card, stats, extra = {}) {
  const own = stats ?? (cardType(card) === 'knight' ? card : null);      // senza stats valgono i numeri della carta
  const s = own ? `${own.atk}/${own.def}/${own.pa}` : '';
  /* copie della stessa carta condividono la texture (prima se ne dipingeva una per copia) */
  const key = `c|${card.catalogId ?? card.id}|${card.name}|${card.bonus}|${card.cu}|${s}|${extra.turns ?? ''}|${card.baseAtk ?? ''}/${card.maxDef ?? card.baseDef ?? ''}/${card.basePa ?? ''}`;
  return cached(key, () => paint(card, stats, extra));
}

let backTex = null;
/** Texture del dorso (dorso_carta.png) */
export function cardBack() {
  if (backTex) return backTex;
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d');
  if (images.back) ctx.drawImage(images.back, 0, 0, TEX_W, TEX_H);
  else { ctx.fillStyle = '#120c08'; ctx.fillRect(0, 0, TEX_W, TEX_H); }
  backTex = toTexture(canvas);
  return backTex;
}

/** Immagine (data URL) di una texture, per l'anteprima ingrandita nell'HUD */
const urls = new WeakMap();
export function textureUrl(tex) {
  if (!tex?.image) return null;
  let u = urls.get(tex.image);
  if (!u) { u = tex.image.toDataURL('image/png'); urls.set(tex.image, u); }
  return u;
}
