/**
 * kingdom/hex.js — Geometria esagonale per la mappa del regno.
 *
 * Esagoni "pointy-top" (punta in alto) con coordinate assiali (q, r).
 * Riferimento: https://www.redblobgames.com/grids/hexagons/
 *
 *   x = size * √3 * (q + r/2)
 *   y = size * 3/2 * r
 *
 * Le coordinate sono in unità "mondo" (i pixel della mappa a risoluzione piena).
 */

export const SQRT3 = Math.sqrt(3);

/** Direzioni dei 6 vicini, in senso orario partendo da est (angolo 0°, 60°, … in coordinate schermo). */
export const DIRS = [
  { q: 1, r: 0 },   // E
  { q: 0, r: 1 },   // SE
  { q: -1, r: 1 },  // SO
  { q: -1, r: 0 },  // O
  { q: 0, r: -1 },  // NO
  { q: 1, r: -1 },  // NE
];

export const hexKey = (q, r) => `${q},${r}`;

export function hexToPixel(q, r, size) {
  return { x: size * SQRT3 * (q + r / 2), y: size * 1.5 * r };
}

/** Arrotondamento cubico all'esagono più vicino. */
export function hexRound(qf, rf) {
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);
  const dq = Math.abs(q - qf);
  const dr = Math.abs(r - rf);
  const ds = Math.abs(s - sf);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  // +0 evita il -0 (hexKey(-0, 0) === "0,0" comunque, ma i test confrontano gli oggetti)
  return { q: q + 0, r: r + 0 };
}

export function pixelToHex(x, y, size) {
  const qf = ((SQRT3 / 3) * x - (1 / 3) * y) / size;
  const rf = ((2 / 3) * y) / size;
  return hexRound(qf, rf);
}

/** Vertice i (0…5) di un esagono pointy-top: angolo 30° + 60°·i (0 = basso a destra, poi orario). */
export function hexCorner(cx, cy, size, i) {
  const a = (Math.PI / 180) * (60 * i + 30);
  return { x: cx + size * Math.cos(a), y: cy + size * Math.sin(a) };
}

export function hexCorners(cx, cy, size) {
  return [0, 1, 2, 3, 4, 5].map((i) => hexCorner(cx, cy, size, i));
}

/** Lato condiviso con il vicino in direzione d: vertici (d+5)%6 e d. */
export function hexEdge(cx, cy, size, d) {
  return [hexCorner(cx, cy, size, (d + 5) % 6), hexCorner(cx, cy, size, d)];
}

export function hexDistance(a, b) {
  return (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
}

export function hexNeighbors(q, r) {
  return DIRS.map((d) => ({ q: q + d.q, r: r + d.r }));
}

/**
 * Tutti gli esagoni il cui centro cade dentro il rettangolo [0,width]×[0,height]
 * (con un margine di mezzo esagono, così i bordi della mappa sono coperti).
 */
export function rectGrid(width, height, size) {
  const cells = [];
  const rowH = size * 1.5;
  const colW = size * SQRT3;
  const rMax = Math.ceil(height / rowH);
  for (let r = 0; r <= rMax; r++) {
    const qStart = Math.floor(-r / 2) - 1;
    const qEnd = Math.ceil(width / colW - r / 2) + 1;
    for (let q = qStart; q <= qEnd; q++) {
      const { x, y } = hexToPixel(q, r, size);
      if (x < -colW / 2 || x > width + colW / 2 || y > height + size * 0.5) continue;
      cells.push({ q, r, x, y });
    }
  }
  return cells;
}

/** Path SVG di un esagono (stringa "M… L… Z"). */
export function hexPath(cx, cy, size) {
  const c = hexCorners(cx, cy, size);
  return `M${c.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}Z`;
}
