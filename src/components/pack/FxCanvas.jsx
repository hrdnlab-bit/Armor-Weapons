/**
 * pack/FxCanvas.jsx — Particelle 2D a tutto schermo sopra le carte (rivelazione dei pacchetti).
 *
 * `ref.current.burst(x, y, kind)` con kind:
 *   dust   — sbuffo di polvere grigia (comune)
 *   glint  — scintille azzurre a raggiera (rara)
 *   arcane — anello viola, braci e fumo violaceo (epica)
 *   regal  — esplosione di braci d'oro, scintille lunghe, fumo caldo (leggendaria)
 * e un filo continuo di braci dal basso (ambiente). Il ciclo gira solo quando serve.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

const rnd = (a, b) => a + Math.random() * (b - a);

/* sprite pre-disegnati e colorati, una volta sola */
const sprites = new Map();
function sprite(kind, color) {
  const key = kind + color;
  if (sprites.has(key)) return sprites.get(key);
  const s = kind === 'smoke' ? 96 : 32;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  if (kind === 'smoke') {
    for (let i = 0; i < 16; i++) {
      const x = s / 2 + rnd(-16, 16); const y = s / 2 + rnd(-16, 16); const r = rnd(12, 28);
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, color.replace('A', '0.2'));
      grd.addColorStop(1, color.replace('A', '0'));
      g.fillStyle = grd;
      g.fillRect(0, 0, s, s);
    }
  } else {
    const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.25, color.replace('A', '0.9'));
    grd.addColorStop(1, color.replace('A', '0'));
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
  }
  sprites.set(key, c);
  return c;
}

const PALETTE = {
  dust: { smoke: 'rgba(150,140,130,A)' },
  glint: { spark: 'rgba(120,190,255,A)', ember: 'rgba(160,210,255,A)', smoke: 'rgba(90,120,170,A)' },
  arcane: { spark: 'rgba(200,140,255,A)', ember: 'rgba(180,110,255,A)', smoke: 'rgba(90,50,130,A)', ring: '#b388ff' },
  regal: { spark: 'rgba(255,210,110,A)', ember: 'rgba(255,170,60,A)', smoke: 'rgba(140,90,40,A)', ring: '#ffd36a' },
  ambient: { ember: 'rgba(255,150,60,A)' },
};

const FxCanvas = forwardRef(function FxCanvas({ ambient = true }, ref) {
  const cv = useRef(null);
  const parts = useRef([]);
  const rings = useRef([]);
  const raf = useRef(0);
  const last = useRef(0);
  const amb = useRef(ambient);
  amb.current = ambient;

  const add = (p) => { if (parts.current.length < 900) parts.current.push({ age: 0, rot: rnd(0, 6.28), vr: rnd(-1, 1), drag: 1, grav: 0, ...p }); };

  const loop = (t) => {
    const c = cv.current;
    if (!c) return;
    const g = c.getContext('2d');
    const dpr = c.width / c.clientWidth || 1;
    const dt = Math.min(0.05, (t - (last.current || t)) / 1000);
    last.current = t;
    const W = c.clientWidth; const H = c.clientHeight;
    if (amb.current && Math.random() < dt * 9) {
      add({ type: 'ember', x: rnd(0, W), y: H + 10, vx: rnd(-12, 12), vy: rnd(-70, -30), life: rnd(4, 8), size: rnd(2, 4.5), color: PALETTE.ambient.ember, flick: rnd(5, 12), drag: 0.1 });
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const list = parts.current;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) { list.splice(i, 1); continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.type === 'ember') p.vx += Math.sin(p.age * 2 + p.rot) * 6 * dt;
      const u = p.age / p.life;
      if (p.type === 'smoke') {
        const sz = p.size * (1 + u * p.grow);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = p.alpha * Math.min(1, p.age / 0.15) * (1 - u);
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
        g.drawImage(sprite('smoke', p.color), -sz / 2, -sz / 2, sz, sz);
        g.restore();
      } else if (p.type === 'spark') {
        /* scia: linea lungo la velocità */
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = (1 - u) ** 1.5;
        g.strokeStyle = p.color.replace('A', '1');
        g.lineWidth = p.size * (1 - u * 0.6);
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
        g.stroke();
      } else {
        g.globalCompositeOperation = 'lighter';
        const fl = p.flick ? 0.6 + 0.4 * Math.sin(p.age * p.flick + p.rot * 7) : 1;
        g.globalAlpha = Math.min(1, p.age / 0.1) * (1 - u) * fl;
        const sz = p.size * 4;
        g.drawImage(sprite('glow', p.color), p.x - sz / 2, p.y - sz / 2, sz, sz);
      }
    }
    /* anelli d'urto */
    const rs = rings.current;
    for (let i = rs.length - 1; i >= 0; i--) {
      const r = rs[i];
      r.age += dt;
      if (r.age < 0) continue;
      const u = r.age / r.life;
      if (u >= 1) { rs.splice(i, 1); continue; }
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = (1 - u) ** 2 * 0.9;
      g.strokeStyle = r.color;
      g.lineWidth = r.w * (1 - u) + 1;
      g.beginPath();
      g.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * (1 - (1 - u) ** 3), 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    raf.current = requestAnimationFrame(loop);
  };

  useEffect(() => {
    const c = cv.current;
    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr;
    };
    fit();
    window.addEventListener('resize', fit);
    raf.current = requestAnimationFrame(loop);
    return () => { window.removeEventListener('resize', fit); cancelAnimationFrame(raf.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useImperativeHandle(ref, () => ({
    burst(x, y, kind) {
      const P = PALETTE[kind] ?? PALETTE.dust;
      const big = kind === 'regal' ? 1 : kind === 'arcane' ? 0.7 : kind === 'glint' ? 0.45 : 0.25;
      const smokeN = Math.round(6 + 22 * big);
      for (let i = 0; i < smokeN; i++) {
        const a = rnd(0, 6.28); const s = rnd(20, 120) * (0.5 + big);
        add({ type: 'smoke', x: x + rnd(-20, 20), y: y + rnd(-30, 30), vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6 - 25, drag: 2.2, life: rnd(1.4, 2.6), size: rnd(40, 80), grow: rnd(1.2, 2.4), alpha: kind === 'dust' ? 0.5 : 0.55, color: P.smoke, vr: rnd(-0.6, 0.6) });
      }
      if (P.spark) {
        const n = Math.round(60 * big);
        for (let i = 0; i < n; i++) {
          const a = rnd(0, 6.28); const s = rnd(250, 900) * (0.6 + big * 0.6);
          add({ type: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, drag: 3.2, grav: 420, life: rnd(0.4, 0.9), size: rnd(1.2, 2.6), color: P.spark });
        }
      }
      if (P.ember) {
        const n = Math.round(90 * big);
        for (let i = 0; i < n; i++) {
          add({ type: 'ember', x: x + rnd(-60, 60), y: y + rnd(-80, 80), vx: rnd(-90, 90), vy: rnd(-220, -40), drag: 0.9, grav: -20, life: rnd(1.2, 3.2), size: rnd(1.5, 3.5), color: P.ember, flick: rnd(6, 16) });
        }
      }
      if (P.ring) {
        rings.current.push({ x, y, r0: 20, r1: 260 * (0.6 + big * 0.6), w: 10, age: 0, life: 0.8, color: P.ring });
        if (kind === 'regal') rings.current.push({ x, y, r0: 10, r1: 520, w: 4, age: -0.12, life: 1.1, color: '#fff2c0' });
      }
    },
  }), []);

  return <canvas ref={cv} className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 30 }} aria-hidden="true" />;
});

export default FxCanvas;
