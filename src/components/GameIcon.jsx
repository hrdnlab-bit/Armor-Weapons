/**
 * components/GameIcon.jsx — Icone incise del gioco (al posto delle emoji).
 *
 * <GameIcon name="coin" size={18} />
 * Tratto oro brunito su griglia 24×24, nello stesso stile degli emblemi dei tipi.
 * Disegnate a mano qui: nessuna libreria esterna e nessuna attribuzione richiesta.
 * `tone`: 'gold' (predefinito), 'silver', 'crimson', 'emerald' oppure un colore CSS.
 */
import { useId } from 'react';

/* Ogni icona: d = tratti; fill = forme chiuse da velare leggermente; dots = [x, y, r] pieni */
const ICONS = {
  coin: { d: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 5.6a6.4 6.4 0 1 0 0 12.8a6.4 6.4 0 1 0 0-12.8z M9.3 14.6L12 8.6l2.7 6 M10.2 12.6h3.6', fill: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z' },
  cards: { d: 'M4.2 7.6l6.1-1.7 3.4 12.5-6.1 1.7z M10.5 4h8a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M14.5 8.5l1.5 2.5-1.5 2.5-1.5-2.5z', fill: 'M10.5 4h8a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z' },
  chest: { d: 'M4 10.5h16V20H4z M4 10.5C4 7 6.5 5 12 5s8 2 8 5.5 M4 14h16 M8 5.6v4.9 M16 5.6v4.9 M10.8 13h2.4v3.2h-2.4z', fill: 'M4 10.5h16V20H4z' },
  pouch: { d: 'M8.5 4.5h7L14 7.2c3.2 1.6 5.4 4.6 5.4 7.6 0 3.3-2.8 5.2-7.4 5.2s-7.4-1.9-7.4-5.2c0-3 2.2-6 5.4-7.6z M9.6 7.2h4.8 M12 11v5 M10.4 12.2c.6-.8 2.6-.8 3.2 0s-3.2 1.6-2.6 2.6 2.6.8 3.2 0', fill: 'M14 7.2c3.2 1.6 5.4 4.6 5.4 7.6 0 3.3-2.8 5.2-7.4 5.2s-7.4-1.9-7.4-5.2c0-3 2.2-6 5.4-7.6z' },
  trophy: { d: 'M8 4h8v5.5a4 4 0 0 1-8 0z M8 6.2H5.2c0 2.2 1.2 3.6 3.1 3.9 M16 6.2h2.8c0 2.2-1.2 3.6-3.1 3.9 M12 13.5v2.8 M9 20h6l-.8-3.7H9.8z', fill: 'M8 4h8v5.5a4 4 0 0 1-8 0z' },
  helm: { d: 'M7 20.5l-.5-8.5a5.5 5.5 0 0 1 11 0l-.5 8.5z M6.6 12.2h10.8 M12 12.2v8.3 M9 16h1.4 M13.6 16H15 M12 6.5c0-2 1.4-3 3.4-3', fill: 'M7 20.5l-.5-8.5a5.5 5.5 0 0 1 11 0l-.5 8.5z' },
  seal: { d: 'M12 3.5a6.2 6.2 0 1 0 0 12.4a6.2 6.2 0 1 0 0-12.4z M9.2 15.2L7.4 21l2.8-1.4 1.8 1.9 M14.8 15.2l1.8 5.8-2.8-1.4-1.8 1.9 M12 6.6l.9 2.2 2.3.2-1.8 1.5.6 2.3-2-1.3-2 1.3.6-2.3-1.8-1.5 2.3-.2z', fill: 'M12 3.5a6.2 6.2 0 1 0 0 12.4a6.2 6.2 0 1 0 0-12.4z' },
  swords: { d: 'M4 4l10.2 10.2 M4 4h2.6l9 9 M13 16.6l3.6-3.6 M15.4 15.4L20 20 M20 4L9.8 14.2 M20 4h-2.6l-9 9 M11 16.6L7.4 13 M8.6 15.4L4 20' },
  shield: { d: 'M12 3l7.2 3v6c0 4.6-3 7.6-7.2 9-4.2-1.4-7.2-4.4-7.2-9V6z M12 6.2v11.6 M8 10.4h8', fill: 'M12 3l7.2 3v6c0 4.6-3 7.6-7.2 9-4.2-1.4-7.2-4.4-7.2-9V6z' },
  skull: { d: 'M12 3.2c4.4 0 7.4 3 7.4 7 0 2.5-1.2 4-3 5V18h-8.8v-2.8c-1.8-1-3-2.5-3-5 0-4 3-7 7.4-7z M10.2 18v2.6 M13.8 18v2.6 M11.2 14.6l.8-1.6.8 1.6', fill: 'M12 3.2c4.4 0 7.4 3 7.4 7 0 2.5-1.2 4-3 5V18h-8.8v-2.8c-1.8-1-3-2.5-3-5 0-4 3-7 7.4-7z', dots: [[9, 10.6, 1.7], [15, 10.6, 1.7]] },
  crown: { d: 'M4 17.5L5.4 8l4.2 4.2L12 5.6l2.4 6.6L18.6 8 20 17.5z M4 20.5h16', fill: 'M4 17.5L5.4 8l4.2 4.2L12 5.6l2.4 6.6L18.6 8 20 17.5z', dots: [[12, 14.6, 1.1]] },
  scroll: { d: 'M5.5 3.5h13a1.5 1.5 0 0 1 0 3h-13a1.5 1.5 0 0 1 0-3z M5.5 17.5h13a1.5 1.5 0 0 1 0 3h-13a1.5 1.5 0 0 1 0-3z M7 6.5v11 M17 6.5v11 M9.5 10h5 M9.5 13h3.6', fill: 'M7 6.5h10v11H7z' },
  forge: { d: 'M3.5 13.5h12.5c0 2.2-1.8 3.4-4.2 3.6V19h3v1.8H7.2V19h3v-1.9c-3.2-.3-5.4-1.6-6.7-3.6z M14.2 3.2l4.6 4.6-2.1 2.1-4.6-4.6z M14.8 8.5l-4.4 4.4', fill: 'M3.5 13.5h12.5c0 2.2-1.8 3.4-4.2 3.6V19h3v1.8H7.2V19h3v-1.9c-3.2-.3-5.4-1.6-6.7-3.6z' },
  campfire: { d: 'M12 3.2c3 3.4 4.8 5.8 4.8 8.6a4.8 4.8 0 0 1-9.6 0c0-1.9.9-3.3 1.9-4.3 0 1.9 1 2.9 1.9 2.9-.9-2.8 0-5.2 1-7.2z M4.5 20.5l15-3.4 M4.5 17.1l15 3.4', fill: 'M12 3.2c3 3.4 4.8 5.8 4.8 8.6a4.8 4.8 0 0 1-9.6 0c0-1.9.9-3.3 1.9-4.3 0 1.9 1 2.9 1.9 2.9-.9-2.8 0-5.2 1-7.2z' },
  flame: { d: 'M12 2.8c3.4 3.8 5.6 6.6 5.6 10a5.6 5.6 0 0 1-11.2 0c0-2.2 1-3.9 2.2-5 0 2.2 1.2 3.4 2.2 3.4-1-3.3 0-6.1 1.2-8.4z', fill: 'M12 2.8c3.4 3.8 5.6 6.6 5.6 10a5.6 5.6 0 0 1-11.2 0c0-2.2 1-3.9 2.2-5 0 2.2 1.2 3.4 2.2 3.4-1-3.3 0-6.1 1.2-8.4z' },
  heart: { d: 'M12 20.2s-7.4-4.4-7.4-10.2A4.2 4.2 0 0 1 12 7.3 4.2 4.2 0 0 1 19.4 10c0 5.8-7.4 10.2-7.4 10.2z', fill: 'M12 20.2s-7.4-4.4-7.4-10.2A4.2 4.2 0 0 1 12 7.3 4.2 4.2 0 0 1 19.4 10c0 5.8-7.4 10.2-7.4 10.2z' },
  dice: { d: 'M4.6 7.8L12 3.6l7.4 4.2v8.4L12 20.4l-7.4-4.2z M4.6 7.8L12 12l7.4-4.2 M12 12v8.4', fill: 'M4.6 7.8L12 3.6l7.4 4.2v8.4L12 20.4l-7.4-4.2z', dots: [[12, 7.8, 0.9], [8, 12.4, 0.9], [8.4, 15.6, 0.9], [15.6, 13, 0.9], [17, 15.4, 0.9], [14.4, 16.6, 0.9]] },
  sparkle: { d: 'M12 3l1.9 6.3L20 11l-6.1 1.9L12 19.2l-1.9-6.3L4 11l6.1-1.7z M18.5 3.5v3 M17 5h3', fill: 'M12 3l1.9 6.3L20 11l-6.1 1.9L12 19.2l-1.9-6.3L4 11l6.1-1.7z' },
  urn: { d: 'M5.5 7h13 M9.2 7V4.8h5.6V7 M7.2 7l1 13.2h7.6l1-13.2 M10.4 10.2v7 M13.6 10.2v7' },
  eyeOff: { d: 'M2.8 12S6.2 6 12 6s9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6z M12 9.4a2.6 2.6 0 1 0 0 5.2a2.6 2.6 0 1 0 0-5.2z M4 20L20 4' },
  noSword: { d: 'M6.4 17.6L17.6 6.4 M15 4.4h4.6V9 M8.2 13.6l2.2 2.2 M5.2 18.8l-1 1 M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M5.6 5.6l12.8 12.8' },
  drop: { d: 'M12 3c3.6 5 6.2 8 6.2 11.2a6.2 6.2 0 0 1-12.4 0C5.8 11 8.4 8 12 3z M9.2 14.6a2.8 2.8 0 0 0 2.4 2.8', fill: 'M12 3c3.6 5 6.2 8 6.2 11.2a6.2 6.2 0 0 1-12.4 0C5.8 11 8.4 8 12 3z' },
  mirror: { d: 'M12 3a5 6 0 1 0 0 12a5 6 0 1 0 0-12z M12 15v5.2 M9.4 20.6h5.2 M10 6.8l2-1.8 M9.6 9.6l3.6-3.2', fill: 'M12 3a5 6 0 1 0 0 12a5 6 0 1 0 0-12z' },
  mountain: { d: 'M2.8 19.5L9.2 8l3.4 5.4 2.2-3.2 6.4 9.3z M9.2 8l-1.8 4 1.8-.8 1.4 1.5 M14.8 10.2l-1 2.4 1.6-.4', fill: 'M2.8 19.5L9.2 8l3.4 5.4 2.2-3.2 6.4 9.3z' },
  flask: { d: 'M9.6 3.5h4.8 M10.4 3.5v5.2L5.2 18a1.8 1.8 0 0 0 1.6 2.6h10.4a1.8 1.8 0 0 0 1.6-2.6l-5.2-9.3V3.5 M7.4 14.4h9.2', fill: 'M7.4 14.4h9.2l2 3.6a1.8 1.8 0 0 1-1.6 2.6H6.8A1.8 1.8 0 0 1 5.2 18z' },
  chain: { d: 'M7.8 9.2l-2 2a3.2 3.2 0 0 0 4.5 4.5l2-2 M16.2 14.8l2-2a3.2 3.2 0 0 0-4.5-4.5l-2 2 M9.6 14.4l4.8-4.8' },
  /* campagna della mappa */
  banner: { d: 'M6 2.8v18.4 M6 4h12.2l-3.2 4.4 3.2 4.4H6 M9.6 6.6l1.4 1.8-1.4 1.8', fill: 'M6 4h12.2l-3.2 4.4 3.2 4.4H6z' },
  ingot: { d: 'M3.2 17.2l3-6.4h11.6l3 6.4z M6.2 10.8l2-3.6h7.6l2 3.6 M8.6 14h6.8', fill: 'M3.2 17.2l3-6.4h11.6l3 6.4z' },
  relic: { d: 'M12 2.8l6.2 6.4L12 21.2 5.8 9.2z M5.8 9.2h12.4 M9.4 9.2L12 2.8l2.6 6.4L12 21.2z', fill: 'M12 2.8l6.2 6.4L12 21.2 5.8 9.2z' },
  tower: { d: 'M7.6 21V9.4h8.8V21z M6.6 9.4V4.6h2.2v2h2.1v-2h2.2v2h2.1v-2h2.2v4.8 M10.8 21v-4.2h2.4V21 M11 12h2', fill: 'M7.6 21V9.4h8.8V21z' },
  chapel: { d: 'M12 2.6v4.2 M10.2 4.4h3.6 M5.8 21v-9.6L12 7.2l6.2 4.2V21z M10.2 21v-4.8a1.8 1.8 0 0 1 3.6 0V21', fill: 'M5.8 21v-9.6L12 7.2l6.2 4.2V21z' },
  stall: { d: 'M3.6 9.4l2.2-5h12.4l2.2 5z M3.6 9.4c0 1.4 1.4 2.2 2.8 2.2s2.8-.8 2.8-2.2c0 1.4 1.4 2.2 2.8 2.2s2.8-.8 2.8-2.2c0 1.4 1.4 2.2 2.8 2.2s2.8-.8 2.8-2.2 M5.2 11.6V20h13.6v-8.4 M9.6 20v-5h4.8v5', fill: 'M3.6 9.4l2.2-5h12.4l2.2 5z' },
  book: { d: 'M4.4 5.2c2.6-.8 5.2-.6 7.6 1v13.4c-2.4-1.6-5-1.8-7.6-1z M19.6 5.2c-2.6-.8-5.2-.6-7.6 1v13.4c2.4-1.6 5-1.8 7.6-1z', fill: 'M4.4 5.2c2.6-.8 5.2-.6 7.6 1v13.4c-2.4-1.6-5-1.8-7.6-1z' },
  arrowDown: { d: 'M12 3.5v15 M6.5 13l5.5 5.5 5.5-5.5' },
};

const TONES = {
  gold: ['#f3dc97', '#c9a84c', '#7a5a22'],
  silver: ['#eef3f6', '#b8c4cc', '#5e6a72'],
  crimson: ['#ff9a8a', '#c2453b', '#6a1612'],
  emerald: ['#bdf0c9', '#3f9a5c', '#1a4a2a'],
};

export const GAME_ICONS = Object.keys(ICONS);

/** Stessa icona su un canvas 2D (facce delle carte 3D): (x, y) = angolo in alto a sinistra. */
export function drawGameIcon(ctx, name, x, y, size, tone = 'gold') {
  const icon = ICONS[name];
  if (!icon || typeof Path2D === 'undefined') return false;
  const [hi, mid, lo] = TONES[tone] ?? [tone, tone, tone];
  const k = size / 24;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (icon.fill) { ctx.globalAlpha = 0.16; ctx.fillStyle = mid; ctx.fill(new Path2D(icon.fill)); ctx.globalAlpha = 1; }
  const stroke = new Path2D(icon.d);
  ctx.save(); ctx.translate(0, 0.6); ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 2.6; ctx.stroke(stroke); ctx.restore();
  const g = ctx.createLinearGradient(0, 0, 9.6, 24);
  g.addColorStop(0, hi); g.addColorStop(0.55, mid); g.addColorStop(1, lo);
  ctx.strokeStyle = g; ctx.fillStyle = g; ctx.lineWidth = 1.6;
  ctx.stroke(stroke);
  icon.dots?.forEach(([cx, cy, r]) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); });
  ctx.restore();
  return true;
}

export default function GameIcon({ name, size = 20, tone = 'gold', className = '', style, title }) {
  const id = useId().replace(/:/g, '');
  const icon = ICONS[name];
  if (!icon) return null;
  const [hi, mid, lo] = TONES[tone] ?? [tone, tone, tone];
  return (
    <svg
      width={`${size / 16}rem`} height={`${size / 16}rem`} viewBox="0 0 24 24" fill="none"
      className={`inline-block shrink-0 align-[-0.15em] ${className}`} style={style}
      role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor={hi} />
          <stop offset="0.55" stopColor={mid} />
          <stop offset="1" stopColor={lo} />
        </linearGradient>
      </defs>
      {icon.fill && <path d={icon.fill} fill={mid} opacity="0.16" />}
      {/* ombra incisa sotto il tratto, poi il tratto in oro */}
      <path d={icon.d} stroke="#000" strokeOpacity="0.55" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 0.6)" />
      <path d={icon.d} stroke={`url(#g${id})`} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      {icon.dots?.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={`url(#g${id})`} />)}
    </svg>
  );
}
