/**
 * fate/scene/cardTextures.js — Facce delle carte disegnate su canvas (segnaposto procedurali).
 * Quando arriveranno le illustrazioni vere (public/fate/, vedi docs/ASSET-FATE.md)
 * basterà sostituire `drawArt` con il disegno dell'immagine.
 * Le texture sono in cache per chiave: stessa carta e stessi valori → stessa texture.
 */
import * as THREE from 'three';
import { catalogCard } from '../../engine';
import { TILE_INFO } from '../logic/fate';
import { OUTCOME_LABEL } from '../logic/trials';

export const TEX_W = 320;
export const TEX_H = 448;
const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const TITLE_FONT = 'Georgia, "Times New Roman", serif';

const cache = new Map();

function makeTexture(key, draw) {
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d');
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (cache.size > 400) {           // limite morbido: libera le più vecchie
    const [oldKey, oldTex] = cache.entries().next().value;
    oldTex.dispose();
    cache.delete(oldKey);
  }
  cache.set(key, tex);
  return tex;
}

/* ═══════ Primitive di disegno ═══════ */
function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Rumore leggero per dare grana (carta, pergamena) */
function grain(ctx, alpha = 0.06, seed = 1) {
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha * 0.6})`;
    ctx.fillRect(rnd() * TEX_W, rnd() * TEX_H, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

function parchment(ctx, tint = '#d8c39a', seed = 1) {
  const g = ctx.createRadialGradient(TEX_W / 2, TEX_H / 2, 40, TEX_W / 2, TEX_H / 2, TEX_H * 0.7);
  g.addColorStop(0, tint);
  g.addColorStop(1, '#8f7550');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, TEX_W, TEX_H);
  grain(ctx, 0.07, seed);
}

function frame(ctx, color, inner = '#2a2014') {
  ctx.lineWidth = 10;
  ctx.strokeStyle = inner;
  rounded(ctx, 8, 8, TEX_W - 16, TEX_H - 16, 18);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = color;
  rounded(ctx, 16, 16, TEX_W - 32, TEX_H - 32, 14);
  ctx.stroke();
}

function wrapText(ctx, text, x, y, maxW, lineH, maxLines = 4) {
  const words = String(text).split(' ');
  let line = '';
  let lines = 0;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      lines++;
      line = w;
      if (lines >= maxLines) return;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, y + lines * lineH);
}

function fitText(ctx, text, maxW, size, font = TITLE_FONT, weight = 'bold') {
  let s = size;
  do { ctx.font = `${weight} ${s}px ${font}`; s -= 1; } while (ctx.measureText(text).width > maxW && s > 10);
}

/** Riquadro illustrazione: sfumatura scura + simbolo (segnaposto dell'illustrazione) */
function drawArt(ctx, { icon, colors = ['#3a2a40', '#120c16'], y = 60, h = 220 }) {
  const x = 30, w = TEX_W - 60;
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, colors[0]);
  g.addColorStop(1, colors[1]);
  ctx.save();
  rounded(ctx, x, y, w, h, 10);
  ctx.clip();
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  const glow = ctx.createRadialGradient(TEX_W / 2, y + h / 2, 10, TEX_W / 2, y + h / 2, h * 0.7);
  glow.addColorStop(0, 'rgba(255,200,120,0.35)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, w, h);
  grain(ctx, 0.05, 7);
  ctx.font = `${Math.round(h * 0.5)}px ${EMOJI_FONT}`;
  ctx.fillStyle = '#f2dcae';             // colore per i font che disegnano i simboli in monocromo
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 12;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(icon, TEX_W / 2, y + h / 2 + 6);
  ctx.restore();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(40,28,14,0.9)';
  rounded(ctx, x, y, w, h, 10);
  ctx.stroke();
}

/* ═══════ Dorso ═══════ */
export function backTexture() {
  return makeTexture('back', (ctx) => {
    const g = ctx.createLinearGradient(0, 0, TEX_W, TEX_H);
    g.addColorStop(0, '#2b1d3a');
    g.addColorStop(1, '#130d1c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, TEX_W, TEX_H);
    /* motivo a losanghe */
    ctx.strokeStyle = 'rgba(201,168,76,0.18)';
    ctx.lineWidth = 2;
    for (let i = -TEX_H; i < TEX_W + TEX_H; i += 28) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + TEX_H, TEX_H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i, TEX_H); ctx.lineTo(i + TEX_H, 0); ctx.stroke();
    }
    grain(ctx, 0.05, 3);
    frame(ctx, '#c9a84c', '#0b0710');
    /* emblema: scudo con spade incrociate */
    const cx = TEX_W / 2, cy = TEX_H / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = '#c9a84c';
    ctx.fillStyle = '#1c1228';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -70); ctx.lineTo(55, -50); ctx.lineTo(50, 20); ctx.quadraticCurveTo(30, 60, 0, 80);
    ctx.quadraticCurveTo(-30, 60, -50, 20); ctx.lineTo(-55, -50); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.lineWidth = 6;
    for (const s of [1, -1]) {
      ctx.save();
      ctx.rotate(s * Math.PI / 4);
      ctx.beginPath(); ctx.moveTo(0, -95); ctx.lineTo(0, 75); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-18, 52); ctx.lineTo(18, 52); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    ctx.fillStyle = '#c9a84c';
    ctx.textAlign = 'center';
    ctx.font = `bold 26px ${TITLE_FONT}`;
    ctx.fillText('A  &  W', cx, TEX_H - 52);
  });
}

/* ═══════ Carte incontro del tabellone ═══════ */
const TILE_COLORS = {
  start: ['#3c4a2c', '#11160c'], battle: ['#5a1e1a', '#150706'], elite: ['#3b1240', '#0e0410'],
  boss: ['#6b4a12', '#1a1004'], event: ['#2c3a52', '#0a0e16'], fortune: ['#2e4a3a', '#0a140f'],
  food: ['#4a3a1a', '#140f06'], shop: ['#4a4012', '#141004'], forge: ['#4a2a12', '#140a04'],
  camp: ['#5a3010', '#160a02'],
};

export function tileTexture(type, subtitle = '') {
  return makeTexture(`tile:${type}:${subtitle}`, (ctx) => {
    parchment(ctx, '#d6c196', type.length);
    frame(ctx, '#7a5a2a');
    const info = TILE_INFO[type] ?? { label: type, icon: '?' };
    drawArt(ctx, { icon: info.icon, colors: TILE_COLORS[type] ?? TILE_COLORS.event, y: 40, h: 250 });
    ctx.fillStyle = '#2a1c0c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    fitText(ctx, info.label, TEX_W - 60, 30);
    ctx.fillText(info.label, TEX_W / 2, 336);
    if (subtitle) {
      ctx.font = `italic 19px ${TITLE_FONT}`;
      ctx.fillStyle = '#4a3418';
      wrapText(ctx, subtitle, TEX_W / 2, 372, TEX_W - 70, 22, 3);
    }
  });
}

/* ═══════ Esiti delle prove di fortuna ═══════ */
const OUTCOME_STYLE = {
  great: { icon: '☀️', colors: ['#7a5a10', '#221804'], text: '#5a3c00' },
  success: { icon: '🗡️', colors: ['#24502e', '#08140a'], text: '#123a18' },
  fail: { icon: '🩸', colors: ['#5a1a16', '#160606'], text: '#5a120c' },
  disaster: { icon: '💀', colors: ['#1a1a1a', '#000000'], text: '#1a1a1a' },
};

export function outcomeTexture(outcome) {
  return makeTexture(`outcome:${outcome}`, (ctx) => {
    const st = OUTCOME_STYLE[outcome];
    parchment(ctx, '#dcc8a0', 11);
    frame(ctx, st.text);
    drawArt(ctx, { icon: st.icon, colors: st.colors, y: 50, h: 260 });
    ctx.fillStyle = st.text;
    ctx.textAlign = 'center';
    fitText(ctx, OUTCOME_LABEL[outcome], TEX_W - 60, 32);
    ctx.fillText(OUTCOME_LABEL[outcome], TEX_W / 2, 370);
  });
}

/* ═══════ Carte di gioco (Cavalieri ed equipaggiamento) ═══════ */
const TYPE_STYLE = {
  knight: { icon: '🛡️', colors: ['#3a3a52', '#0c0c16'], frame: '#c9a84c', label: 'Cavaliere' },
  arma: { icon: '⚔️', colors: ['#5a2420', '#160806'], frame: '#b04a3a', label: 'Arma' },
  scudo: { icon: '🛡️', colors: ['#1e3a5a', '#060e18'], frame: '#3a7ab0', label: 'Scudo' },
  oggetto: { icon: '⚗️', colors: ['#3a2456', '#0e0618'], frame: '#8b5fbf', label: 'Oggetto' },
  terreno: { icon: '🌋', colors: ['#2a4a2a', '#081208'], frame: '#4a9a4a', label: 'Terreno' },
};
const ITEM_ICONS = {
  ampolla: '🧪', sidro: '🍺', sabbia: '🌪️', afferra: '🪝', veleno: '☠️', lacrima: '💧',
  sangue: '🩸', fortuna: '🍀', sacrificio: '🔥', sottrai: '✋',
};
const TERRAIN_ICONS = { terremoto: '🌋', pioggia: '🌧️', catene: '⛓️', sonno: '💤', riflesso: '🪞' };

/**
 * Carta del motore (Cavaliere con statistiche attuali, o carta equipaggiamento).
 * `stats`: per i Cavalieri { atk, def, pa } effettive da mostrare.
 */
export function gameCardTexture(card, stats = null) {
  const isKnight = !card.type;
  const t = isKnight ? 'knight' : card.type;
  const s = isKnight ? (stats ?? { atk: card.atk, def: card.def, pa: card.pa }) : null;
  const key = `game:${card.id}:${card.name}:${isKnight ? `${s.atk}/${s.def}/${s.pa}` : `${card.bonus}/${card.cu}/${card.desc ?? ''}`}`;
  return makeTexture(key, (ctx) => {
    const st = TYPE_STYLE[t];
    const rarity = card.catalogId ? catalogCard(card.catalogId)?.rarity : null;
    parchment(ctx, '#d4bf94', String(card.id).length);
    frame(ctx, st.frame);
    const icon = t === 'oggetto' ? ITEM_ICONS[card.itemId] ?? st.icon
      : t === 'terreno' ? TERRAIN_ICONS[card.itemId] ?? st.icon : st.icon;
    drawArt(ctx, { icon, colors: st.colors, y: 66, h: 190 });
    /* nome */
    ctx.fillStyle = '#2a1c0c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    fitText(ctx, card.name, TEX_W - 56, 26);
    ctx.fillText(card.name, TEX_W / 2, 50);
    /* gemma di rarità */
    if (rarity) {
      ctx.fillStyle = rarity.color;
      ctx.beginPath(); ctx.arc(TEX_W - 40, 288, 9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.font = `italic 17px ${TITLE_FONT}`;
    ctx.fillStyle = '#5a4020';
    ctx.fillText(st.label, TEX_W / 2, 290);
    /* valori */
    if (isKnight) {
      const box = (x, label, value, color) => {
        ctx.fillStyle = color;
        rounded(ctx, x - 40, 312, 80, 86, 10); ctx.fill();
        ctx.fillStyle = '#f4e6c8';
        ctx.font = `bold 15px ${TITLE_FONT}`;
        ctx.fillText(label, x, 336);
        ctx.font = `bold 40px ${TITLE_FONT}`;
        ctx.fillText(String(value), x, 382);
      };
      box(70, 'ATK', s.atk, '#8a2a20');
      box(160, 'DEF', s.def, '#24508a');
      box(250, 'PA', s.pa, '#5a5a1a');
    } else {
      ctx.font = `bold 30px ${TITLE_FONT}`;
      ctx.fillStyle = '#2a1c0c';
      if (t === 'arma') ctx.fillText(`ATK +${card.bonus}`, TEX_W / 2, 346);
      else if (t === 'scudo') ctx.fillText(`DEF +${card.bonus}`, TEX_W / 2, 346);
      else {
        ctx.font = `17px ${TITLE_FONT}`;
        wrapText(ctx, card.desc ?? '', TEX_W / 2, 326, TEX_W - 70, 21, 3);
      }
      if (t !== 'terreno') {
        ctx.fillStyle = '#5a5a1a';
        ctx.beginPath(); ctx.arc(TEX_W / 2, 398, 22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f4e6c8';
        ctx.font = `bold 22px ${TITLE_FONT}`;
        ctx.fillText(String(card.cu ?? 0), TEX_W / 2, 406);
        ctx.font = `bold 12px ${TITLE_FONT}`;
        ctx.fillStyle = '#5a4020';
        ctx.fillText('COSTO PA', TEX_W / 2, 434);
      }
    }
  });
}

/** Carta del catalogo (ricompense, mercante): convertita in carta di gioco per il disegno */
export function catalogTexture(catalogId, upgrades = 0) {
  const c = catalogCard(catalogId);
  if (!c) return backTexture();
  const typeMap = { weapon: 'arma', shield: 'scudo', item: 'oggetto', terrain: 'terreno' };
  if (c.type === 'knight') {
    return gameCardTexture({ id: `cat-${catalogId}`, name: c.name, catalogId, atk: c.baseAtk, def: c.baseDef, pa: c.basePa });
  }
  return gameCardTexture({
    id: `cat-${catalogId}-${upgrades}`, catalogId, type: typeMap[c.type],
    name: upgrades ? `${c.name} ${'+'.repeat(upgrades)}` : c.name,
    bonus: (c.atkBonus ?? c.defBonus ?? 0) + (c.type === 'weapon' || c.type === 'shield' ? upgrades : 0),
    cu: c.type === 'item' ? Math.max(0, c.cu - upgrades) : c.cu, desc: c.desc,
    itemId: c.itemId ?? c.terrainId,
  });
}

/* ═══════ Panno e legno del tavolo ═══════ */
export function feltTexture() {
  if (cache.has('felt')) return cache.get('felt');
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2c2440';
  ctx.fillRect(0, 0, 512, 512);
  let s = 17;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < 9000; i++) {
    const v = rnd();
    ctx.fillStyle = v < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(120,100,160,0.06)';
    ctx.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set('felt', tex);
  return tex;
}

export function woodTexture() {
  if (cache.has('wood')) return cache.get('wood');
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#3a2414';
  ctx.fillRect(0, 0, 512, 128);
  let s = 23;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < 70; i++) {
    ctx.strokeStyle = `rgba(${rnd() < 0.5 ? '20,10,4' : '90,56,30'},${0.25 + rnd() * 0.3})`;
    ctx.lineWidth = 1 + rnd() * 2;
    const y = rnd() * 128;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) ctx.lineTo(x, y + Math.sin(x / 60 + i) * 3);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set('wood', tex);
  return tex;
}

export function tentTexture() {
  if (cache.has('tent')) return cache.get('tent');
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  for (let x = 0; x < 512; x += 64) {
    ctx.fillStyle = (x / 64) % 2 ? '#3a1612' : '#4a2216';
    ctx.fillRect(x, 0, 64, 256);
  }
  ctx.fillStyle = 'rgba(201,168,76,0.25)';
  for (let x = 0; x < 512; x += 64) ctx.fillRect(x, 0, 3, 256);
  let s = 29;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(rnd() * 512, rnd() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set('tent', tex);
  return tex;
}
