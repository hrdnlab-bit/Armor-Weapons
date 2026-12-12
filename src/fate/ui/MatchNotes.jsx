/**
 * fate/ui/MatchNotes.jsx — Le scritte brevi della partita, uguali su computer e telefono:
 *   Coin       moneta d'inizio a due facce (Cavalieri / Non Morti) e "Inizi tu" / "Inizia l'avversario"
 *   TurnNote   il turno è passato: lo dice a schermo, anche quando a passare è l'avversario
 *   StartTip   promemoria dei comandi a inizio partita (il tasto destro cambia, poi scarta)
 *   Legend     leggenda minima dei comandi accanto al riquadro del turno (solo computer)
 *   BuffTip    spiegazione del buff sotto il mouse, o toccato sul telefono
 */
import { useEffect, useState } from 'react';
import { uiScale } from '../../services/uiScale';
import useMatchStore from '../match/matchStore';
import { readCampaign } from '../../campaign/store';
import { t, getLang } from '../../i18n';
import FactionEmblem from './FactionEmblem';
import useTip, { setTip } from './tip';

const TITLE = '"Cinzel", Georgia, serif';
const TEXT = '"IM Fell English", Georgia, serif';

export const NOTES_CSS = `
.fate-dmg.big { font-size: 58px; text-shadow: 0 0 18px #ff4a1a, 0 0 8px #000, 0 3px 0 #400; }
@keyframes coin-spin { 0% { transform: translateY(150px) rotateX(0) scale(.55) } 45% { transform: translateY(-96px) rotateX(calc(var(--end) * .55)) scale(1.14) } 88% { transform: translateY(0) rotateX(var(--end)) scale(1) } 94% { transform: translateY(-9px) rotateX(var(--end)) scale(1.02) } 100% { transform: translateY(0) rotateX(var(--end)) scale(1) } }
@keyframes note-fade { from { opacity: 0 } }
@keyframes coin-shadow { 0% { opacity: 0; transform: scale(.5) } 45% { opacity: .25; transform: scale(.6) } 88%,100% { opacity: .75; transform: scale(1) } }
@keyframes coin-out { to { opacity: 0; visibility: hidden } }
@keyframes coin-shine { 0% { transform: translateX(-130%) skewX(-18deg) } 100% { transform: translateX(130%) skewX(-18deg) } }
@keyframes note-in { 0% { opacity: 0; transform: scale(1.12); letter-spacing: .3em; filter: blur(6px) } 18% { opacity: 1; transform: none; letter-spacing: .1em; filter: none } 78% { opacity: 1 } 100% { opacity: 0 } }
.fate-coin { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; z-index: 12; perspective: 900px; animation: coin-out .4s 3.2s forwards; background: radial-gradient(circle at 50% 46%, rgba(0,0,0,.5), transparent 46%); }
.fate-coin-body { position: relative; width: 148px; height: 148px; transform-style: preserve-3d; animation: coin-spin 1.5s cubic-bezier(.3,.1,.35,1) both; }
.fate-coin-face { position: absolute; inset: 0; border-radius: 50%; display: grid; place-items: center; backface-visibility: hidden; -webkit-backface-visibility: hidden; overflow: hidden; animation: note-fade .14s both; }
.fate-coin-face::before { content: ""; position: absolute; inset: 7px; border-radius: 50%; border: 2px dotted rgba(0,0,0,.4); }
.fate-coin-face::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent 35%, rgba(255,255,255,.55) 50%, transparent 65%); animation: coin-shine .9s 1.45s both; }
.fate-coin-face.k { background: radial-gradient(circle at 35% 28%, #fff0b8, #d9ab3c 45%, #8a5e14 88%); box-shadow: inset 0 0 0 5px #e9c568, inset 0 0 0 7px #7a5310, inset 0 -8px 18px rgba(70,40,0,.5); }
.fate-coin-face.u { transform: rotateX(180deg); background: radial-gradient(circle at 35% 28%, #dfe9ec, #7c8f97 45%, #2e3a42 88%); box-shadow: inset 0 0 0 5px #a9bac1, inset 0 0 0 7px #27323a, inset 0 -8px 18px rgba(0,12,18,.6); }
.fate-coin-edge { position: absolute; inset: 0; border-radius: 50%; background: #6a4a14; }
.fate-coin-shadow { width: 120px; height: 16px; margin-top: 16px; border-radius: 50%; background: radial-gradient(closest-side, rgba(0,0,0,.85), transparent); animation: coin-shadow 1.5s both; }
.fate-coin-title { margin-top: 10px; font: 700 clamp(26px, 5vw, 42px) ${TITLE}; text-align: center; text-shadow: 0 0 22px currentColor, 0 0 6px #000, 0 3px 0 #000; animation: fate-fade .4s 1.45s both; }
.fate-coin-sub { margin-top: 4px; font: italic 17px ${TEXT}; color: #f4e6c8; text-shadow: 0 1px 4px #000, 0 0 8px #000; animation: fate-fade .4s 1.65s both; }
.fate-turn { position: absolute; left: 0; right: 0; top: 38%; text-align: center; pointer-events: none; z-index: 11; padding: 0 14px; animation: note-in 1.7s ease-out both; }
.fate-turn b { display: block; font: 700 clamp(21px, 3.6vw, 36px) ${TITLE}; color: var(--c); letter-spacing: inherit; text-shadow: 0 0 18px var(--c), 0 0 6px #000, 0 2px 0 #000; }
.fate-turn span { display: block; margin-top: 3px; font: italic clamp(15px, 1.7vw, 19px) ${TEXT}; letter-spacing: .02em; color: #f4e6c8; text-shadow: 0 0 8px #000, 0 1px 2px #000; }
.fate-tip { position: fixed; z-index: 60; width: 232px; padding: 8px 11px 9px; pointer-events: none; background: rgba(13,9,7,.95); border: 1px solid rgba(201,168,76,.6); border-radius: 7px; box-shadow: 0 8px 24px rgba(0,0,0,.7); color: #f0e2c4; font: 14px/1.32 ${TEXT}; }
.fate-tip h4 { margin: 0 0 3px; display: flex; justify-content: space-between; gap: 8px; align-items: baseline; font: 700 13px ${TITLE}; color: var(--c); }
.fate-tip h4 small { font: italic 12px ${TEXT}; color: #bfae8c; white-space: nowrap; }
.fate-start { position: absolute; left: 50%; top: 25%; transform: translateX(-50%); width: max-content; max-width: min(92vw, 560px); text-align: center; pointer-events: none; font: 16px/1.35 ${TEXT}; color: #f4e6c8; text-shadow: 0 0 8px #000, 0 1px 2px #000; animation: note-fade .5s both; z-index: 5; }
.fate-start b { color: #f2d06a; font-weight: 400; }
.fate-phone .fate-start { top: auto; bottom: calc(env(safe-area-inset-bottom, 0px) + 330px); font-size: 14.5px; padding: 6px 12px; width: 88vw; background: radial-gradient(closest-side, rgba(0,0,0,.78), rgba(0,0,0,.5) 60%, transparent); }
.fate-legend { display: grid; gap: 5px; width: 128px; pointer-events: none; font: 12.5px/1.2 ${TEXT}; color: #d8c8a4; text-shadow: 0 1px 2px #000, 0 0 5px #000; }
.fate-legend div { display: grid; grid-template-columns: 17px 1fr; gap: 6px; align-items: start; }
.fate-legend svg { width: 15px; height: 19px; }
`;

/* ═══════ Moneta (l'opacità sta sulle facce: sul corpo appiattirebbe il 3D e si vedrebbe sempre la prima) ═══════ */
/** Fazione del giocatore: nella campagna quella scelta, altrove i Cavalieri */
function myFaction(match, userId) {
  return (match?.campaign && readCampaign(userId ?? null)?.faction) || 'cavalieri';
}

export function Coin() {
  const coin = useMatchStore((s) => s.coin);
  const match = useMatchStore((s) => s.match);
  const userId = useMatchStore((s) => s.userId);
  if (!coin || !match) return null;
  const mine = myFaction(match, userId);
  const winner = coin.first === 1 ? mine : mine === 'cavalieri' ? 'non_morti' : 'cavalieri';
  const you = coin.first === 1;
  return (
    <div key={coin.id} className="fate-coin" role="status">
      {/* la faccia dei Non Morti sta sul retro: mezzo giro in più */}
      <div className="fate-coin-body" style={{ '--end': `${winner === 'non_morti' ? 1980 : 1800}deg` }}>
        <div className="fate-coin-face k"><FactionEmblem faction="cavalieri" size={102} light="#fff2bd" dark="#553806" /></div>
        <div className="fate-coin-face u"><FactionEmblem faction="non_morti" size={104} light="#eef7f8" dark="#141d24" /></div>
      </div>
      <div className="fate-coin-shadow" />
      <div className="fate-coin-title" style={{ color: you ? '#f2d06a' : '#ff9a86' }}>{t(you ? 'game.youStart' : 'game.foeStarts')}</div>
      <div className="fate-coin-sub">{t(`campaign.faction.${winner}.name`)}{you ? '' : ` · ${match.players[2].name}`}</div>
    </div>
  );
}

/* ═══════ Il turno passa ═══════ */
export function TurnNote() {
  const note = useMatchStore((s) => s.turnNote);
  const busy = useMatchStore((s) => !!s.showcase);       // prima finiscono le animazioni del turno
  const name = useMatchStore((s) => s.match?.players[2].name);
  const status = useMatchStore((s) => s.match?.status);
  const [seen, setSeen] = useState(null);
  const [on, setOn] = useState(null);
  useEffect(() => {
    if (!note || busy || seen === note.id) return undefined;
    /* un attimo di respiro: la scritta dell'ultima animazione finisce di sparire */
    const id = setTimeout(() => { setSeen(note.id); setOn(note); }, 600);
    return () => clearTimeout(id);
  }, [note, busy, seen]);
  useEffect(() => { if (!on) return undefined; const id = setTimeout(() => setOn(null), 1700); return () => clearTimeout(id); }, [on]);
  useEffect(() => { if (busy) setOn(null); }, [busy]);   // una nuova azione la toglie di mezzo
  if (!on || status !== 'playing') return null;
  const foePassed = on.by === 2;
  return (
    <div key={on.id} className="fate-turn" role="status" style={{ '--c': foePassed ? '#f2d06a' : '#ff9a86' }}>
      <b>{t(foePassed ? 'game.foePassed' : 'game.foeTurn')}</b>
      <span>{foePassed ? t('game.yourTurnNow') : name}</span>
    </div>
  );
}

/* ═══════ Comandi ═══════ */
const rich = (s) => s.split('*').map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));
export function StartTip({ phone = false }) {
  const tip = useMatchStore((s) => s.startTip);
  const playing = useMatchStore((s) => s.match?.status === 'playing');
  if (!tip || !playing) return null;
  return <div className="fate-start" role="note">{rich(t(phone ? 'game.startTipPhone' : 'game.startTip'))}</div>;
}

const Mouse = ({ side }) => (
  <svg viewBox="0 0 20 26" fill="none" stroke="#d8c08a" strokeWidth="1.6" aria-hidden="true">
    <rect x="2" y="1.5" width="16" height="23" rx="8" />
    {side && <path d={side === 'l' ? 'M10 1.5C5 1.5 2 5 2 9.5V11h8z' : 'M10 1.5c5 0 8 3.5 8 8V11h-8z'} fill="#f2d06a" stroke="none" />}
    <path d="M2 11h16M10 1.5V11" />
  </svg>
);
const DragIcon = () => (
  <svg viewBox="0 0 20 26" fill="none" stroke="#d8c08a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4.5" y="12" width="11" height="12.5" rx="1.6" /><path d="M10 9V1.8M6.6 5L10 1.6 13.4 5" stroke="#f2d06a" />
  </svg>
);
export function Legend({ style }) {
  return (
    <div className="fate-legend" style={style}>
      <div><Mouse side="l" /><span>{t('game.keys.left')}</span></div>
      <div><Mouse side="r" /><span>{t('game.keys.right')}</span></div>
      <div><DragIcon /><span>{t('game.keys.drag')}</span></div>
    </div>
  );
}

/* ═══════ Spiegazione di un buff ═══════ */
const GOOD = new Set(['balsamo', 'berserk', 'sete', 'esecuzione', 'mietitura', 'furia', 'saldo', 'assorbe', 'smorza', 'spine', 'scaglie', 'fiala', 'essenza']);
/** Valore mostrato quando il motore non lo scrive nel buff */
const AMOUNT = { tetano: 1, tossina: 2, balsamo: 1 };
export function BuffTip() {
  const tip = useTip((s) => s.tip);
  const match = useMatchStore((s) => s.match);
  useEffect(() => () => setTip(null), [match?.id]);
  useEffect(() => {
    if (!tip?.tap) return undefined;
    /* telefono: si chiude da sola o toccando altrove */
    const off = () => setTip(null);
    const id = setTimeout(off, 5000);
    const late = setTimeout(() => window.addEventListener('pointerdown', off, { once: true }), 50);
    return () => { clearTimeout(id); clearTimeout(late); window.removeEventListener('pointerdown', off); };
  }, [tip]);
  if (!tip || !match) return null;
  const b = tip.buff;
  const W = 232; const H = 110; const m = 8;
  /* il riquadro sta dentro l'interfaccia ingrandita: le coordinate del mouse vanno divise per l'ingrandimento */
  const k = uiScale(); const tx = tip.x / k; const ty = tip.y / k;
  const vw = window.innerWidth / k; const vh = window.innerHeight / k;
  const left = tip.tap ? Math.min(vw - W - m, Math.max(m, tx - W / 2)) : tx + 16 + W > vw - m ? tx - W - 14 : tx + 16;
  const top = ty + 18 + H > vh - m ? ty - H - 4 : ty + 18;
  const en = getLang() !== 'it';
  const n = Number(b.turns);
  const left2 = n > 0 ? t(n === 1 ? 'game.turnLeft' : 'game.turnsLeft', { n }) : b.turns == null ? t('game.untilUsed') : '';
  return (
    <div className="fate-tip" role="tooltip" lang={en ? 'en' : 'it'} style={{ left, top, '--c': GOOD.has(b.id) ? '#a8e08a' : '#ff9a86' }}>
      <h4>{t(`game.buffs.${b.id}`)}<small>{left2}</small></h4>
      {t(`game.buffTip.${b.id}`, { n: b.amt ?? AMOUNT[b.id] ?? 0 })}
    </div>
  );
}
