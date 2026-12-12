/**
 * kingdom/KingdomMap.jsx — Mappa del regno: trascina, zoom, griglia esagonale, territori.
 *
 * Non dipende dall'immagine: riceve
 *   data   dati dei territori (services/territories.js)
 *   index  indexTerritories(data)
 *   tiles  manifest della piramide di tile (public/kingdom/manifest.json) + baseUrl
 * L'immagine viene stirata sulle dimensioni del mondo (data.world), così basta rigenerare i
 * tile con docs/assets-src/mappa/make_tiles.py per cambiare mappa.
 *
 * Interazione:
 *   mouse: trascina per spostare, rotellina per lo zoom (centrato sul puntatore), clic seleziona
 *   touch: un dito sposta, due dita zoomano, tocco seleziona
 *   tastiera (mappa a fuoco): frecce, + / −, 0 per tornare alla vista intera, Esc deseleziona
 *
 * Prestazioni: lo spostamento cambia solo il transform CSS di un contenitore (niente render di
 * React). React ridisegna solo quando cambia il livello di dettaglio, l'esagono sotto il
 * puntatore o la selezione. Lo spessore delle linee resta costante sullo schermo grazie alla
 * variabile CSS --k (scala corrente).
 */
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { pixelToHex, hexKey, hexPath, hexToPixel, hexEdge, DIRS } from './hex';

export const FACTION_COLOR = {
  cavalieri: '#d9ae52',
  non_morti: '#a274e0',
  contested: '#cf4a3c',
};
export const colorOf = (owner) => FACTION_COLOR[owner ?? 'contested'];

/** Dettaglio: 0 = solo colori, 1 = nomi dei territori, 2 = anche le coordinate degli esagoni. */
const DETAIL_NAMES = 16;   // raggio dell'esagono sullo schermo, in px
const DETAIL_COORDS = 38;
const ZOOM_STEP = 1.6;

function clampNum(v, a, b) { return Math.max(a, Math.min(b, v)); }

/* ── Strato immagine: base sempre visibile + tile del livello adatto allo zoom ── */
const TileLayer = memo(function TileLayer({ tiles, world, tileSet }) {
  if (!tiles) return null;
  const { baseUrl, manifest } = tiles;
  return (
    <>
      <img
        src={`${baseUrl}/base.webp`}
        alt=""
        draggable={false}
        className="absolute left-0 top-0 max-w-none select-none"
        style={{ width: world.width, height: world.height }}
      />
      {tileSet && tileSet.items.map(({ tx, ty, left, top, w, h }) => (
        <img
          key={`${tileSet.z}/${tx}_${ty}`}
          src={`${baseUrl}/tiles/${tileSet.z}/${tx}_${ty}.${manifest.format ?? 'webp'}`}
          alt=""
          draggable={false}
          decoding="async"
          className="absolute max-w-none select-none"
          style={{ left, top, width: w, height: h }}
        />
      ))}
    </>
  );
});

/* ── Strato vettoriale: territori, griglia, confini ── */
const HexLayer = memo(function HexLayer({ data, index, showGrid }) {
  const { world, hexSize, territories } = data;
  const fills = useMemo(() => territories.map((t) => ({
    id: t.id,
    color: colorOf(t.owner),
    d: t.cells.map((c) => { const p = hexToPixel(c.q, c.r, hexSize); return hexPath(p.x, p.y, hexSize); }).join(''),
  })), [territories, hexSize]);
  const grid = useMemo(() => fills.map((f) => f.d).join(''), [fills]);
  return (
    <svg className="absolute left-0 top-0 overflow-hidden pointer-events-none" width={world.width} height={world.height} viewBox={`0 0 ${world.width} ${world.height}`} aria-hidden="true">
      <g>
        {fills.map((f) => <path key={f.id} d={f.d} fill={f.color} fillOpacity={0.15} />)}
      </g>
      {showGrid && <path d={grid} fill="none" stroke="#f4e7c3" strokeOpacity={0.16} className="km-line" style={{ '--w': 1 }} />}
      <path d={index.borders} fill="none" stroke="#120d08" strokeOpacity={0.75} className="km-line" style={{ '--w': 2.2 }} strokeLinecap="round" />
      <path d={index.front} fill="none" stroke="#f0c46a" strokeOpacity={0.85} className="km-line km-front" style={{ '--w': 2.4 }} strokeLinecap="round" />
    </svg>
  );
});

function outlinePath(t, index, hexSize) {
  if (!t) return '';
  let d = '';
  for (const c of t.cells) {
    const p = hexToPixel(c.q, c.r, hexSize);
    for (let k = 0; k < 6; k++) {
      if (index.byCell.get(hexKey(c.q + DIRS[k].q, c.r + DIRS[k].r)) === t.id) continue;
      const [a, b] = hexEdge(p.x, p.y, hexSize, k);
      d += `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
    }
  }
  return d;
}

const FocusLayer = memo(function FocusLayer({ data, index, hoverId, selectedId, hoverCell }) {
  const { world, hexSize } = data;
  const sel = index.byId.get(selectedId);
  const hov = hoverId && hoverId !== selectedId ? index.byId.get(hoverId) : null;
  const selOutline = useMemo(() => outlinePath(sel, index, hexSize), [sel, index, hexSize]);
  const hovOutline = useMemo(() => outlinePath(hov, index, hexSize), [hov, index, hexSize]);
  const fillOf = (t) => t.cells.map((c) => { const p = hexToPixel(c.q, c.r, hexSize); return hexPath(p.x, p.y, hexSize); }).join('');
  const cellP = hoverCell ? hexToPixel(hoverCell.q, hoverCell.r, hexSize) : null;
  return (
    <svg className="absolute left-0 top-0 overflow-hidden pointer-events-none" width={world.width} height={world.height} viewBox={`0 0 ${world.width} ${world.height}`} aria-hidden="true">
      {hov && <path d={fillOf(hov)} fill={colorOf(hov.owner)} fillOpacity={0.16} />}
      {hov && <path d={hovOutline} fill="none" stroke={colorOf(hov.owner)} strokeOpacity={0.9} className="km-line" style={{ '--w': 2 }} strokeLinecap="round" />}
      {sel && <path d={fillOf(sel)} fill={colorOf(sel.owner)} fillOpacity={0.28} />}
      {sel && <path d={selOutline} fill="none" stroke="#fff1c9" className="km-line km-selected" style={{ '--w': 3 }} strokeLinecap="round" />}
      {cellP && <path d={hexPath(cellP.x, cellP.y, hexSize * 0.94)} fill="#fff" fillOpacity={0.08} stroke="#fff" strokeOpacity={0.55} className="km-line" style={{ '--w': 1.2 }} />}
    </svg>
  );
});

const LabelLayer = memo(function LabelLayer({ data, index, detail, showCoords }) {
  const { world, hexSize, territories } = data;
  if (detail < 1) return null;
  const nameSize = hexSize * 0.4;
  const coordSize = hexSize * 0.22;
  return (
    <svg className="absolute left-0 top-0 overflow-hidden pointer-events-none select-none" width={world.width} height={world.height} viewBox={`0 0 ${world.width} ${world.height}`} aria-hidden="true">
      {showCoords && detail >= 2 && (
        <g fontFamily="ui-monospace, Menlo, Consolas, monospace" fontSize={coordSize} fill="#f4e7c3" fillOpacity={0.6} textAnchor="middle">
          {territories.flatMap((t) => t.cells.map((c) => {
            const p = hexToPixel(c.q, c.r, hexSize);
            return <text key={`${c.q},${c.r}`} x={p.x} y={p.y + hexSize * 0.62}>{c.q},{c.r}</text>;
          }))}
        </g>
      )}
      <g fontFamily="Cinzel, Georgia, serif" fontWeight="700" fontSize={nameSize} textAnchor="middle" dominantBaseline="middle" style={{ paintOrder: 'stroke' }} stroke="#0b0806" strokeWidth={nameSize * 0.18} strokeOpacity={0.85} strokeLinejoin="round">
        {territories.map((t) => {
          const c = index.centers.get(t.id);
          return <text key={t.id} x={c.x} y={c.y} fill="#f6ead0">{t.name}</text>;
        })}
      </g>
    </svg>
  );
});

/* ═══════════════ Componente ═══════════════ */
/** Ingrandimento massimo rispetto alla vista iniziale: circa uno scatto di rotella */
const MAX_ZOOM_IN = 1.2;

const KingdomMap = forwardRef(function KingdomMap({
  data,
  index,
  tiles,
  selectedId = null,
  onSelect,
  showGrid = true,
  showCoords = true,
  labels = {},
  renderTooltip,
  className = '',
  children,          // strati in più, in coordinate del mondo (sopra le etichette): segnalini della campagna
}, ref) {
  const W = data.world.width;
  const H = data.world.height;
  const hexSize = data.hexSize;

  const boxRef = useRef(null);
  const worldRef = useRef(null);
  const view = useRef({ x: 0, y: 0, k: 0.1 });
  const size = useRef({ w: 0, h: 0, kMin: 0.1, kMax: 1 });
  const tween = useRef(null);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const raf = useRef(0);
  const tileTimer = useRef(0);

  const [detail, setDetail] = useState(0);
  const [tileSet, setTileSet] = useState(null);
  const [hover, setHover] = useState(null); // { id, q, r, sx, sy }
  const detailRef = useRef(0);

  /* ── vista ── */
  const clampView = useCallback((v) => {
    const { w, h, kMin, kMax } = size.current;
    const k = clampNum(v.k, kMin, kMax);
    const sw = W * k;
    const sh = H * k;
    const x = sw <= w ? (w - sw) / 2 : clampNum(v.x, w - sw, 0);
    const y = sh <= h ? (h - sh) / 2 : clampNum(v.y, h - sh, 0);
    return { x, y, k };
  }, [W, H]);

  const computeTiles = useCallback(() => {
    if (!tiles) return;
    const { manifest } = tiles;
    const { x, y, k } = view.current;
    const { w, h } = size.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const need = W * k * dpr;
    const lvl = manifest.levels.find((l) => l.width >= need * 0.9) ?? manifest.levels[manifest.levels.length - 1];
    const f = W / lvl.width;               // unità mondo per pixel del livello
    const T = manifest.tileSize;
    const x0 = Math.max(0, Math.floor((-x / k) / f / T));
    const y0 = Math.max(0, Math.floor((-y / k) / f / T));
    const x1 = Math.min(lvl.cols - 1, Math.floor(((w - x) / k) / f / T));
    const y1 = Math.min(lvl.rows - 1, Math.floor(((h - y) / k) / f / T));
    const items = [];
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const pw = Math.min(T, lvl.width - tx * T);
        const ph = Math.min(T, lvl.height - ty * T);
        // +1 px del livello: niente righe sottili fra un tile e l'altro
        items.push({ tx, ty, left: tx * T * f, top: ty * T * f, w: (pw + 1) * f, h: (ph + 1) * f });
      }
    }
    setTileSet((prev) => {
      const key = `${lvl.z}:${x0}-${x1}:${y0}-${y1}`;
      return prev?.key === key ? prev : { key, z: lvl.z, items };
    });
  }, [tiles, W]);

  const apply = useCallback(() => {
    const el = worldRef.current;
    if (!el) return;
    const { x, y, k } = view.current;
    el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${k})`;
    el.style.setProperty('--k', String(k));
    const px = k * hexSize;
    const d = px >= DETAIL_COORDS ? 2 : px >= DETAIL_NAMES ? 1 : 0;
    if (d !== detailRef.current) { detailRef.current = d; setDetail(d); }
    clearTimeout(tileTimer.current);
    tileTimer.current = setTimeout(computeTiles, 90);
  }, [hexSize, computeTiles]);

  const setView = useCallback((v, animate = false) => {
    const target = clampView(v);
    tween.current?.kill();
    if (!animate) {
      view.current = target;
      apply();
      return;
    }
    tween.current = gsap.to(view.current, { ...target, duration: 0.5, ease: 'power2.out', onUpdate: apply });
  }, [clampView, apply]);

  const zoomAt = useCallback((factor, px, py, animate = false) => {
    const { x, y, k } = view.current;
    const { kMin, kMax } = size.current;
    const nk = clampNum(k * factor, kMin, kMax);
    const wx = (px - x) / k;
    const wy = (py - y) / k;
    setView({ k: nk, x: px - wx * nk, y: py - wy * nk }, animate);
  }, [setView]);

  const fit = useCallback((animate = false) => {
    // riempie il riquadro (su telefono in verticale la mappa intera sarebbe una striscia),
    // ma senza superare il doppio della vista intera; con lo zoom indietro si vede tutto
    const { w, h, kMin } = size.current;
    const k = Math.min(Math.max(w / W, h / H), kMin * 2);
    setView({ k, x: (w - W * k) / 2, y: (h - H * k) / 2 }, animate);
  }, [setView, W, H]);

  /** Centra un territorio; `zoom: false` lo porta al centro senza ingrandire */
  const focusTerritory = useCallback((id, animate = true, { zoom = true } = {}) => {
    const c = index.centers.get(id);
    if (!c) return;
    const { w, h, kMin } = size.current;
    const k = zoom ? Math.max(view.current.k, Math.min(size.current.kMax, kMin * 2.6)) : view.current.k;
    setView({ k, x: w / 2 - c.x * k, y: h / 2 - c.y * k }, animate);
  }, [index, setView]);

  useImperativeHandle(ref, () => ({
    zoomIn: () => zoomAt(ZOOM_STEP, size.current.w / 2, size.current.h / 2, true),
    zoomOut: () => zoomAt(1 / ZOOM_STEP, size.current.w / 2, size.current.h / 2, true),
    reset: () => fit(true),
    focus: focusTerritory,
    getView: () => ({ ...view.current }),
  }), [zoomAt, fit, focusTerritory]);

  /* ── dimensioni del contenitore ── */
  useLayoutEffect(() => {
    const box = boxRef.current;
    let first = true;
    const measure = () => {
      const r = box.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const kMin = Math.min(r.width / W, r.height / H);
      const kFit = Math.min(Math.max(r.width / W, r.height / H), kMin * 2);   // come fit(): riempie il riquadro
      /* ingrandimento: al massimo uno scatto di rotella oltre la vista iniziale (MAX_ZOOM_IN), poi si
         blocca; anche pinch e pulsanti si fermano lì. Indietro si può sempre tornare alla mappa intera. */
      const kMax = kFit * MAX_ZOOM_IN;
      const prev = size.current;
      size.current = { w: r.width, h: r.height, kMin, kMax, kFit };
      if (first) { first = false; fit(false); return; }
      // mantiene il centro della vista quando cambia la finestra
      const v = view.current;
      const cx = (prev.w / 2 - v.x) / v.k;
      const cy = (prev.h / 2 - v.y) / v.k;
      /* stesso rapporto con la vista "riempi" di prima: se il riquadro cambia forma (pannelli che compaiono,
         telefono ruotato) la mappa non resta più piccola del riquadro */
      const k = Math.max(kMin, v.k * (kFit / (prev.kFit ?? prev.kMin)));
      setView({ k, x: r.width / 2 - cx * k, y: r.height / 2 - cy * k });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [W, H, fit, setView]);

  useEffect(() => () => { tween.current?.kill(); clearTimeout(tileTimer.current); cancelAnimationFrame(raf.current); }, []);

  /* ── rotellina (passive: false per bloccare lo scroll della pagina) ── */
  useEffect(() => {
    const box = boxRef.current;
    const onWheel = (e) => {
      e.preventDefault();
      const r = box.getBoundingClientRect();
      const speed = e.ctrlKey ? 0.01 : 0.0016; // ctrlKey = pinch del trackpad
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomAt(Math.exp(-dy * speed), e.clientX - r.left, e.clientY - r.top);
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => box.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  /* ── puntatori ── */
  const cellAt = (clientX, clientY) => {
    const r = boxRef.current.getBoundingClientRect();
    const { x, y, k } = view.current;
    const sx = clientX - r.left;
    const sy = clientY - r.top;
    const h = pixelToHex((sx - x) / k, (sy - y) / k, hexSize);
    const id = index.byCell.get(hexKey(h.q, h.r)) ?? null;
    return { id, q: h.q, r: h.r, sx, sy };
  };

  const startDrag = (p, moved = false) => {
    gesture.current = { type: 'drag', sx: p.x, sy: p.y, x0: view.current.x, y0: view.current.y, moved };
  };

  const onPointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    try { boxRef.current.setPointerCapture(e.pointerId); } catch { /* puntatore già rilasciato */ }
    tween.current?.kill();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) {
      startDrag({ x: e.clientX, y: e.clientY });
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const r = boxRef.current.getBoundingClientRect();
      const mx = (a.x + b.x) / 2 - r.left;
      const my = (a.y + b.y) / 2 - r.top;
      const { x, y, k } = view.current;
      gesture.current = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, k0: k, wx: (mx - x) / k, wy: (my - y) / k, moved: true };
      setHover(null);
    }
  };

  const onPointerMove = (e) => {
    const g = gesture.current;
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g?.type === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const r = boxRef.current.getBoundingClientRect();
      const mx = (a.x + b.x) / 2 - r.left;
      const my = (a.y + b.y) / 2 - r.top;
      const k = g.k0 * (Math.hypot(a.x - b.x, a.y - b.y) / g.d0);
      const ck = clampNum(k, size.current.kMin, size.current.kMax);
      setView({ k: ck, x: mx - g.wx * ck, y: my - g.wy * ck });
      return;
    }
    if (g?.type === 'drag' && pointers.current.size === 1) {
      const dx = e.clientX - g.sx;
      const dy = e.clientY - g.sy;
      /* il dito trema più del mouse: con 5 px molti tocchi diventavano trascinamenti e il territorio non si apriva */
      if (!g.moved && Math.abs(dx) + Math.abs(dy) > (e.pointerType === 'mouse' ? 5 : 14)) { g.moved = true; setHover(null); }
      if (g.moved) setView({ k: view.current.k, x: g.x0 + dx, y: g.y0 + dy });
      return;
    }
    if (e.pointerType === 'mouse') {
      cancelAnimationFrame(raf.current);
      const cx = e.clientX;
      const cy = e.clientY;
      raf.current = requestAnimationFrame(() => {
        const c = cellAt(cx, cy);
        setHover((prev) => (c.id === null ? null : prev && prev.q === c.q && prev.r === c.r ? { ...prev, sx: c.sx, sy: c.sy } : c));
      });
    }
  };

  const onPointerUp = (e) => {
    const g = gesture.current;
    const wasClick = g?.type === 'drag' && !g.moved && pointers.current.size === 1;
    pointers.current.delete(e.pointerId);
    if (wasClick) {
      const c = cellAt(e.clientX, e.clientY);
      onSelect?.(c.id, c.id ? { q: c.q, r: c.r } : null);
    }
    if (pointers.current.size === 1) {
      // fine del pinch: il dito rimasto continua a trascinare, senza diventare un clic
      startDrag([...pointers.current.values()][0], true);
    } else if (pointers.current.size === 0) {
      gesture.current = null;
    }
  };

  const onKeyDown = (e) => {
    const { w, h } = size.current;
    const step = 90;
    const v = view.current;
    switch (e.key) {
      case '+': case '=': zoomAt(ZOOM_STEP, w / 2, h / 2, true); break;
      case '-': case '_': zoomAt(1 / ZOOM_STEP, w / 2, h / 2, true); break;
      case '0': fit(true); break;
      case 'ArrowLeft': setView({ ...v, x: v.x + step }, true); break;
      case 'ArrowRight': setView({ ...v, x: v.x - step }, true); break;
      case 'ArrowUp': setView({ ...v, y: v.y + step }, true); break;
      case 'ArrowDown': setView({ ...v, y: v.y - step }, true); break;
      case 'Escape': onSelect?.(null, null); break;
      default: return;
    }
    e.preventDefault();
  };

  const hoverT = hover ? index.byId.get(hover.id) : null;

  return (
    <div
      ref={boxRef}
      className={`km-root overflow-hidden select-none outline-none focus-visible:ring-2 focus-visible:ring-fantasy-gold/70 ${className || 'relative h-full'}`}
      style={{ touchAction: 'none' }}
      tabIndex={0}
      role="application"
      aria-label={labels.map}
      aria-roledescription={labels.roledescription}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse' && !pointers.current.size) setHover(null); }}
      onKeyDown={onKeyDown}
    >
      <div ref={worldRef} className="km-world absolute left-0 top-0 will-change-transform" style={{ width: W, height: H, transformOrigin: '0 0' }}>
        <TileLayer tiles={tiles} world={data.world} tileSet={tileSet} />
        <HexLayer data={data} index={index} showGrid={showGrid} />
        <FocusLayer data={data} index={index} hoverId={hover?.id} hoverCell={hover} selectedId={selectedId} />
        <LabelLayer data={data} index={index} detail={detail} showCoords={showCoords} />
        {children}
      </div>

      {/* bordi scuriti: la mappa "affonda" nel tavolo */}
      <div className="pointer-events-none absolute inset-0" style={{ boxShadow: 'inset 0 0 90px 30px rgba(0,0,0,0.75)' }} />

      {hoverT && renderTooltip && (
        <div
          className="pointer-events-none absolute z-10"
          style={{ left: hover.sx, top: hover.sy, transform: `translate(${hover.sx > size.current.w - 240 ? 'calc(-100% - 14px)' : '14px'}, ${hover.sy > size.current.h - 120 ? 'calc(-100% - 10px)' : '10px'})` }}
        >
          {renderTooltip(hoverT, { q: hover.q, r: hover.r })}
        </div>
      )}
    </div>
  );
});

export default KingdomMap;
