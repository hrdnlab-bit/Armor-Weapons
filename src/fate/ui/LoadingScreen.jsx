/**
 * fate/ui/LoadingScreen.jsx — Velo di caricamento della partita (tema dark fantasy).
 * Barra di avanzamento reale (la calcola FatePage) e un consiglio sulle regole.
 * Quando `visible` diventa false si dissolve e poi si smonta.
 */
import { useEffect, useState } from 'react';
import { t } from '../../i18n';

const TIPS = t('game.tips');

const GOLD = '#c9a84c';

export default function LoadingScreen({ visible, progress = 0, label = t('game.loadTable') }) {
  const [mounted, setMounted] = useState(visible);
  const [tip, setTip] = useState(() => Math.floor(Math.random() * TIPS.length));
  useEffect(() => {
    if (visible) { setMounted(true); return undefined; }
    const id = setTimeout(() => setMounted(false), 700);
    return () => clearTimeout(id);
  }, [visible]);
  useEffect(() => {
    if (!visible) return undefined;
    const id = setInterval(() => setTip((t) => (t + 1) % TIPS.length), 4500);
    return () => clearInterval(id);
  }, [visible]);
  if (!mounted) return null;
  const pct = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  return (
    <div
      className="fate-z" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Caricamento della partita"
      style={{
        position: 'absolute', inset: 0, zIndex: 50, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        background: 'radial-gradient(ellipse at 50% 45%, #2a1a10 0%, #120a07 45%, #050304 100%)',
        opacity: visible ? 1 : 0, transition: 'opacity 0.6s ease', pointerEvents: visible ? 'auto' : 'none',
        padding: '0 24px', boxSizing: 'border-box', overflow: 'hidden',
        color: '#eadcc0', fontFamily: '"IM Fell English", Georgia, serif',
      }}
    >
      <style>{`
        @keyframes fate-glow { 0%,100% { opacity: .55; transform: scale(1) } 50% { opacity: .8; transform: scale(1.04) } }
        @keyframes fate-tip { from { opacity: 0; transform: translateY(4px) } to { opacity: .85; transform: none } }
      `}</style>
      <div style={{ position: 'absolute', width: 'min(520px, 120vw)', height: 'min(520px, 120vw)', borderRadius: '50%', background: 'radial-gradient(circle, #c9732a33 0%, transparent 65%)', animation: 'fate-glow 3.2s ease-in-out infinite', pointerEvents: 'none' }} />
      <div style={{ fontFamily: '"Cinzel", Georgia, serif', fontWeight: 700, fontSize: 'clamp(20px, 5.9vw, 40px)', letterSpacing: '0.15em', paddingLeft: '0.15em', whiteSpace: 'nowrap', textAlign: 'center', color: GOLD, textShadow: '0 2px 12px #000', position: 'relative' }}>
        ARMORS &amp; WEAPONS
      </div>
      <img src="/fate/ui/divider.png" alt="" style={{ width: 'min(380px, 72vw)', height: 12, opacity: 0.8, margin: '8px 0 22px', position: 'relative' }} />
      <div style={{ width: 'min(380px, 72vw)', position: 'relative' }}>
        <div style={{ height: 'clamp(10px, 2.8vw, 14px)', border: '1px solid #7a5a2a', background: '#0d0805', boxShadow: 'inset 0 0 6px #000, 0 0 10px #000', borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(180deg,#f0d27a,#b07a2a 55%,#6a4416)', boxShadow: '0 0 10px #c9a84c88', transition: 'width 0.25s ease' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'clamp(12px, 3.3vw, 14px)', marginTop: 6, opacity: 0.8 }}>
          <span>{label}</span><span>{pct}%</span>
        </div>
      </div>
      <div key={tip} style={{ marginTop: 'clamp(22px, 6vw, 34px)', maxWidth: 'min(460px, 76vw)', textAlign: 'center', fontStyle: 'italic', fontSize: 'clamp(13.5px, 3.7vw, 16px)', animation: 'fate-tip 0.6s ease forwards', position: 'relative' }}>
        <span style={{ fontFamily: '"Cinzel", Georgia, serif', fontStyle: 'normal', fontSize: 12, letterSpacing: 2, color: GOLD, display: 'block', marginBottom: 4 }}>{t('game.tip')}</span>
        {TIPS[tip]}
      </div>
    </div>
  );
}
