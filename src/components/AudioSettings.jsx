/**
 * AudioSettings.jsx — Impostazioni audio del gioco (/fate): il sito non le usa.
 *
 *  - <AudioSettingsButton />: pulsante a ingranaggio + pannello (generale, musica, effetti,
 *    dettaglio effetti, muto). Tutto passa dal mixer di src/fate/audio/fateAudio.js e resta
 *    salvato nel browser.
 *  - <MusicDirector />: avvia la musica di sottofondo al primo gesto dell'utente (i browser
 *    bloccano l'audio prima) e la accende/spegne quando cambiano le impostazioni.
 */
import { useEffect, useRef, useState } from 'react';
import {
  getAudioSettings, setAudioSettings, onAudioSettings, startMusic, stopMusic, play, CATEGORIES, CATEGORY_LABEL,
} from '../fate/audio/fateAudio';
import { t } from '../i18n';
import { getFxSettings, setFxSettings, onFxSettings } from '../fate/scene/cine/settings';

const GOLD = '#c9a84c';
const TITLE = '"Cinzel", Georgia, serif';
const TEXT = '"IM Fell English", Georgia, serif';

const panelStyle = {
  background: 'linear-gradient(180deg, rgba(26,18,13,0.96), rgba(12,9,7,0.96)) padding-box',
  border: '14px solid transparent',
  borderImage: 'url(/fate/ui/border-panel.png) 30 / 14px / 2px round',
  color: '#eadcc0', boxShadow: '0 10px 40px rgba(0,0,0,0.6)', fontFamily: TEXT,
};

function useAudioSettings() {
  const [cfg, setCfg] = useState(getAudioSettings());
  useEffect(() => onAudioSettings((s) => setCfg({ ...s })), []);
  return cfg;
}

export function GearIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

function Slider({ label, value, onChange, disabled }) {
  return (
    <label style={{ display: 'grid', gridTemplateColumns: '104px 1fr 34px', alignItems: 'center', gap: 8, fontSize: 14, opacity: disabled ? 0.45 : 1 }}>
      <span>{label}</span>
      <input
        type="range" min={0} max={1} step={0.05} value={value} disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ accentColor: GOLD, width: '100%' }}
        aria-label={label}
      />
      <span style={{ fontSize: 12, opacity: 0.7, textAlign: 'right' }}>{Math.round(value * 100)}</span>
    </label>
  );
}

function Toggle({ label, on, onChange }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14, cursor: 'pointer' }}>
      <span>{label}</span>
      <input type="checkbox" checked={on} onChange={(e) => { play('toggle'); onChange(e.target.checked); }} style={{ accentColor: GOLD, width: 16, height: 16 }} />
    </label>
  );
}

/** Pannello delle impostazioni audio (senza pulsante) */
export function AudioSettingsPanel({ onClose, style }) {
  const cfg = useAudioSettings();
  const [detail, setDetail] = useState(false);
  const [fx, setFx] = useState(getFxSettings);
  useEffect(() => onFxSettings(setFx), []);
  return (
    <div role="dialog" aria-label={t('audio.aria')} style={{ ...panelStyle, width: 290, padding: '8px 12px 10px', display: 'grid', gap: 8, ...style }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontFamily: TITLE, fontWeight: 700, color: GOLD, letterSpacing: 1, fontSize: 15 }}>{t('audio.title')}</span>
        {onClose && (
          <button type="button" onClick={onClose} aria-label={t('common.close')} style={{ background: 'none', border: 0, color: '#eadcc0', fontSize: 18, cursor: 'pointer', lineHeight: 1 }}>×</button>
        )}
      </div>
      <Slider label={t('audio.master')} value={cfg.master} disabled={cfg.muted} onChange={(v) => setAudioSettings({ master: v })} />
      <Slider label={t('audio.music')} value={cfg.music} disabled={cfg.muted || cfg.musicOn === false} onChange={(v) => setAudioSettings({ music: v })} />
      <Slider label={t('audio.sfx')} value={cfg.sfx} disabled={cfg.muted} onChange={(v) => setAudioSettings({ sfx: v })} />
      <button
        type="button" onClick={() => setDetail((d) => !d)}
        style={{ background: 'none', border: 0, color: GOLD, fontFamily: TEXT, fontSize: 13, textAlign: 'left', cursor: 'pointer', padding: 0 }}
      >
        {detail ? '▾' : '▸'} {t('audio.detail')}
      </button>
      {detail && CATEGORIES.map((c) => (
        <Slider key={c} label={CATEGORY_LABEL[c]} value={cfg[c]} disabled={cfg.muted} onChange={(v) => setAudioSettings({ [c]: v })} />
      ))}
      <div style={{ height: 1, background: '#c9a84c33', margin: '2px 0' }} />
      <Toggle label={t('audio.musicOn')} on={cfg.musicOn !== false} onChange={(on) => setAudioSettings({ musicOn: on })} />
      <Toggle label={t('audio.mute')} on={!!cfg.muted} onChange={(m) => setAudioSettings({ muted: m })} />
      {/* animazioni delle carte più brevi (sequenze cinematiche a metà durata, senza rallentatore) */}
      <Toggle label={t('audio.fastFx')} on={!!fx.fast} onChange={(on) => setFxSettings({ fast: on })} />
    </div>
  );
}

/**
 * Pulsante a ingranaggio che apre il pannello.
 * placement: 'below' (il pannello si apre sotto) | 'above' (sopra, per i pulsanti in basso).
 */
export function AudioSettingsButton({ placement = 'below', align = 'center', buttonStyle, className }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', esc); };
  }, [open]);
  const pos = placement === 'above' ? { bottom: 'calc(100% + 8px)' } : { top: 'calc(100% + 8px)' };
  const x = align === 'left' ? { left: 0 } : align === 'right' ? { right: 0 } : { left: '50%', transform: 'translateX(-50%)' };
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        type="button" className={className} title={t('audio.settings')} aria-label={t('audio.aria')} aria-expanded={open}
        onClick={() => { play('click'); setOpen((o) => !o); }}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, borderRadius: 8,
          color: '#f4e6c8', background: 'rgba(34,25,18,0.92)', border: '1px solid #c9a84c66', cursor: 'pointer',
          boxShadow: '0 4px 14px rgba(0,0,0,0.5)', ...buttonStyle,
        }}
      >
        <GearIcon />
      </button>
      {open && <AudioSettingsPanel onClose={() => setOpen(false)} style={{ position: 'absolute', zIndex: 300, ...pos, ...x }} />}
    </div>
  );
}

/** Musica di sottofondo del gioco (/fate): parte al primo gesto dell'utente, si ferma uscendo */
export function MusicDirector() {
  useEffect(() => {
    let armed = true;
    const want = (s = getAudioSettings()) => s.musicOn !== false && !s.muted;
    const first = () => {
      if (!armed) return;
      armed = false;
      if (want()) startMusic();
    };
    if (navigator.userActivation?.hasBeenActive) first();   // arrivati con un clic: si parte subito
    else {
      window.addEventListener('pointerdown', first, { once: true });
      window.addEventListener('keydown', first, { once: true });
    }
    const off = onAudioSettings((s) => {
      if (armed) return;               // prima del gesto non si avvia nulla
      if (want(s)) startMusic({ fade: 1.5 });
      else stopMusic();
    });
    return () => { window.removeEventListener('pointerdown', first); window.removeEventListener('keydown', first); off(); stopMusic(); };
  }, []);
  return null;
}
