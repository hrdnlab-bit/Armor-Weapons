/**
 * home/Embers.jsx — Braci che salgono nell'aria (canvas leggero, si ferma fuori schermo
 * e con "riduci movimento").
 */
import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from './motion';

export default function Embers({ density = 1, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || prefersReducedMotion()) return undefined;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = 0; let h = 0; let raf = 0; let visible = true;
    const parts = [];
    const resize = () => {
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const spawn = (anywhere) => ({
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : h + 10,
      r: 0.6 + Math.random() * 1.8,
      vy: 0.25 + Math.random() * 0.7,
      vx: (Math.random() - 0.5) * 0.25,
      life: 0, max: 280 + Math.random() * 380,
      hue: 22 + Math.random() * 22,
      phase: Math.random() * Math.PI * 2,
    });
    resize();
    const count = Math.round(Math.min(70, (w * h) / 22000) * density);
    for (let i = 0; i < count; i++) parts.push(spawn(true));
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!visible) return;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      for (const p of parts) {
        p.life++; p.y -= p.vy; p.x += p.vx + Math.sin((p.life + p.phase * 60) / 50) * 0.18;
        const k = Math.sin(Math.min(1, p.life / p.max) * Math.PI);
        if (p.life > p.max || p.y < -10) Object.assign(p, spawn(false));
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        g.addColorStop(0, `hsla(${p.hue}, 100%, 70%, ${0.9 * k})`);
        g.addColorStop(1, `hsla(${p.hue}, 100%, 50%, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 4, 0, Math.PI * 2); ctx.fill();
      }
    };
    tick();
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(canvas);
    window.addEventListener('resize', resize);
    return () => { cancelAnimationFrame(raf); io.disconnect(); window.removeEventListener('resize', resize); };
  }, [density]);
  return <canvas ref={ref} className={`pointer-events-none ${className}`} aria-hidden="true" />;
}
