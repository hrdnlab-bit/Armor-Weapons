/**
 * fate/ui/PhoneHUD.jsx — L'interfaccia del tavolo per telefono (docs/MOBILE-FATE.md).
 *
 * Non è l'HUD del computer rimpicciolito: una striscia sottile per giocatore (avversario in alto,
 * tu alla base dello schermo), sopra la tua striscia i comandi centrati — Registro, la moneta Attacca,
 * Fine turno —, la carta toccata a tutto schermo con "Usa" e "Sostituisci", registro e menu in cassetti.
 * Le regole e lo stato sono quelli della partita (matchStore): cambia solo come si gioca con le dita.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useMatchStore, { reasonText, shownBattle } from '../match/matchStore';
import { getEffectiveStats, attackBlockReason } from '../../engine';
import { KNIGHTS_PER_PLAYER, PA_CAP } from '../../engine/rules';
import { rewardFor, difficultyOf } from '../logic/difficulty';
import { useAuth } from '../../context/AuthContext';
import { AudioSettingsPanel } from '../../components/AudioSettings';
import { claimAiReward, CampaignLines } from './MatchHUD';
import { OnlineStatus } from '../online/OnlineUI';
import { closeRoom } from '../online/room';
import { getFxSettings, setFxSettings, onFxSettings } from '../scene/cine/settings';
import { artPath } from '../../services/cardArt';
import { play } from '../audio/fateAudio';
import { t } from '../../i18n';
import usePhoneUi from './phoneUi';
import { haptic } from './device';
import CardCanvas from './CardCanvas';

const P = (k, v) => t(`phone.${k}`, v);
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);

export const PHONE_CSS = `
.ph { position: absolute; inset: 0; pointer-events: none; font-family: "IM Fell English", Georgia, serif; color: #f4e6c8;
  --st: env(safe-area-inset-top, 0px); --sb: env(safe-area-inset-bottom, 0px); -webkit-tap-highlight-color: transparent; }
.ph * { box-sizing: border-box; }
:where(.ph) button { font: inherit; color: inherit; border: 0; background: none; padding: 0; cursor: pointer; touch-action: manipulation; }
.ph-strip { position: absolute; left: 8px; right: 8px; display: flex; align-items: center; gap: 9px; padding: 5px 8px 5px 5px;
  background: rgba(14,10,7,.84); border: 1px solid rgba(201,168,76,.38); border-radius: 14px; box-shadow: 0 6px 18px rgba(0,0,0,.5); pointer-events: auto; }
.ph-strip.top { top: calc(var(--st) + 6px); }
.ph-strip.me { bottom: calc(var(--sb) + 8px); padding: 4px 12px 4px 4px; }
.ph-strip.active { border-color: #e2c06a; box-shadow: 0 0 16px rgba(226,176,74,.4), 0 6px 18px rgba(0,0,0,.5); }
.ph-portrait { width: 42px; height: 42px; flex: none; border-radius: 50%; border: 2px solid #c9a84c; background: #1a120c center 20% / cover;
  box-shadow: 0 0 0 2px #000, 0 0 10px rgba(201,168,76,.35); }
.me .ph-portrait { width: 36px; height: 36px; }
.ph-who { flex: 1; min-width: 0; }
.ph-nrow { display: flex; align-items: center; gap: 8px; }
.ph-nrow .ph-name { flex: 1; min-width: 0; }
.ph-name { font: 700 12.5px Cinzel, Georgia, serif; letter-spacing: .02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ph-name small { font: italic 11px "IM Fell English", Georgia, serif; color: #bfae8c; letter-spacing: 0; margin-left: 4px; }
.ph-stats { display: flex; align-items: center; gap: 9px; margin-top: 3px; font: 700 13px Cinzel, Georgia, serif; }
.ph-def { display: flex; align-items: center; gap: 5px; }
.ph-bar { width: 64px; height: 7px; border-radius: 4px; background: #241a12; box-shadow: inset 0 0 0 1px #3a2c1c; overflow: hidden; }
.ph-bar i { display: block; height: 100%; border-radius: 4px; transition: width .5s ease, background .5s; }
.ph-def small { font: 11px "IM Fell English", Georgia, serif; color: #bfae8c; }
.ph-atk { display: flex; align-items: center; gap: 3px; color: #ff9a80; }
.ph-gems { display: flex; gap: 3px; margin-left: 1px; }
.ph-gem { width: 9px; height: 9px; transform: rotate(45deg); border-radius: 1px; background: radial-gradient(circle at 30% 30%, #fff6c8, #f2b632 45%, #a8560a); box-shadow: 0 0 6px #ffb02e; transition: all .3s; }
.ph-gem.off { background: #1a1410; box-shadow: inset 0 0 0 1px #4a3a26; }
.ph-knights { display: flex; gap: 2px; flex: none; }
.ph-knights svg { display: block; }
.ph-icon { width: 44px; height: 44px; flex: none; border-radius: 10px; display: grid; place-items: center; background: rgba(255,255,255,.04); border: 1px solid rgba(201,168,76,.38) !important; }
.ph-icon svg { width: 20px; height: 20px; fill: none; stroke: #e8cf87; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.ph-thumb { position: absolute; left: 0; right: 0; bottom: calc(var(--sb) + 64px); display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 14px; padding: 0 12px; pointer-events: none; }
.ph-thumb > * { pointer-events: auto; }
.ph-coin { width: 80px; height: 80px; border-radius: 50%; display: grid; place-items: center; text-align: center; font: 700 11px Cinzel, Georgia, serif !important; letter-spacing: .1em;
  background: radial-gradient(circle at 40% 32%, #b02a22, #4a0a08 70%) !important; border: 2px solid #c9a84c !important; outline: 1px solid #6a1010; outline-offset: 3px;
  box-shadow: 0 10px 22px rgba(0,0,0,.7); text-shadow: 0 1px 3px #000; transition: transform .08s, opacity .2s; }
.ph-coin.ready { animation: ph-pulse 2.2s infinite; }
.ph-coin:disabled { background: #221c1a !important; border-color: #4a4038 !important; outline-color: #2a2422; opacity: .6; }
.ph-coin:active:not(:disabled) { transform: scale(.92); }
.ph-coin svg { width: 24px; height: 24px; stroke: #e8cf87; fill: none; stroke-width: 1.8; display: block; margin: 0 auto 2px; }
@keyframes ph-pulse { 0%,100% { box-shadow: 0 0 0 0 rgba(192,48,32,.5), 0 10px 22px rgba(0,0,0,.7) } 50% { box-shadow: 0 0 0 9px rgba(192,48,32,0), 0 10px 22px rgba(0,0,0,.7) } }
.ph-end { width: 100%; max-width: 124px; min-height: 44px; padding: 0 6px; border-radius: 12px; text-align: center; font: 700 11.5px Cinzel, Georgia, serif !important; letter-spacing: .1em; color: #f0dca8 !important;
  background: linear-gradient(#4a3618, #2a1d0c) !important; border: 1px solid #c9a84c !important; box-shadow: 0 6px 14px rgba(0,0,0,.6); }
.ph-end.log { justify-self: end; color: #d8c8a4 !important; background: rgba(14,10,7,.84) !important; border-color: rgba(201,168,76,.45) !important; }
.ph-end:disabled { opacity: .45; }
.ph-end.armed { color: #1a1006 !important; background: linear-gradient(#f2d98e, #c9a84c) !important; box-shadow: 0 0 16px rgba(232,207,135,.6); }
.ph-tab { position: absolute; left: 50%; bottom: calc(var(--sb) + 4px); width: 120px; height: 22px; margin-left: -60px; display: grid; place-items: center; pointer-events: auto; }
.ph-tab i { width: 40px; height: 4px; border-radius: 2px; background: rgba(232,207,135,.45); }
.ph-toast { position: absolute; left: 50%; transform: translateX(-50%); top: 58.5%; width: max-content; max-width: 92vw; padding: 6px 12px; border-radius: 10px;
  background: rgba(10,8,6,.92); border: 1px solid rgba(201,168,76,.38); font-size: 14px; text-align: center; animation: fate-fade .2s ease-out; }
.ph-under { position: absolute; left: 12px; right: 12px; top: calc(var(--st) + 62px); display: flex; flex-direction: column; align-items: center; gap: 2px; text-align: center; }
.ph-camp { padding: 2px 10px; border-radius: 9px; background: rgba(10,8,6,.8); border: 1px solid rgba(201,168,76,.3); font-size: 12px; line-height: 1.3; max-width: 100%; }
.ph-camp b { font: 700 11.5px Cinzel, Georgia, serif; color: #e8cf87; }
.ph-thinking { font-style: italic; font-size: 13px; opacity: .75; white-space: nowrap; text-shadow: 0 1px 3px #000; }
/* centrata sull'asse dei Cavalieri e mai più larga dello spazio tra i mazzi: i nomi lunghi si accorciano */
.ph-midline { display: flex; align-items: center; justify-content: center; gap: 6px; max-width: 70vw; margin: 0 auto; font: 700 12px Cinzel, Georgia, serif; letter-spacing: .14em; text-transform: uppercase; white-space: nowrap;
  color: #ffb4a8; text-shadow: 0 0 8px #000, 0 1px 0 #000; }
.ph-midline.mine { color: #e8cf87; text-shadow: 0 0 10px rgba(232,207,135,.55), 0 1px 0 #000; }
.ph-midline span { overflow: hidden; text-overflow: ellipsis; }
.ph-midline::before, .ph-midline::after { content: ""; flex: none; width: 16px; height: 1px; background: linear-gradient(90deg, transparent, currentColor); }
.ph-midline::after { background: linear-gradient(90deg, currentColor, transparent); }
/* carta a tutto schermo */
.ph-dim { position: absolute; inset: 0; background: rgba(5,4,3,.74); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); pointer-events: auto; animation: fate-fade .15s ease-out; }
.ph-sheet { position: absolute; left: 0; right: 0; top: calc(var(--st) + 14px); bottom: calc(var(--sb) + 14px); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 0 22px; pointer-events: auto; }
.ph-sheet canvas { width: min(68vw, 42vh * .66, 300px); display: block; border-radius: 10px; filter: drop-shadow(0 0 26px rgba(232,207,135,.3)) drop-shadow(0 20px 30px #000); animation: ph-pop .22s cubic-bezier(.2,.9,.3,1.2); }
@keyframes ph-pop { from { transform: scale(.82) translateY(30px); opacity: 0 } to { transform: none; opacity: 1 } }
.ph-title { font: 700 20px Cinzel, Georgia, serif; color: #e8cf87; text-align: center; text-shadow: 0 0 14px rgba(232,207,135,.4); }
.ph-sub { font-style: italic; font-size: 13px; color: #bfae8c; text-align: center; }
.ph-why { font-size: 14px; color: #ffc8b8; text-align: center; }
.ph-btn { width: min(340px, 100%); padding: 14px 0; border-radius: 14px; text-align: center; font: 700 14px Cinzel, Georgia, serif !important; letter-spacing: .1em; }
.ph-btn.primary { color: #1a1006 !important; background: linear-gradient(#f2d98e, #c9a84c 55%, #9a7a2a) !important; box-shadow: 0 8px 20px rgba(0,0,0,.6), 0 0 18px rgba(232,207,135,.3); }
.ph-btn.primary:disabled { filter: grayscale(.8) brightness(.6); }
.ph-btn.ghost { background: rgba(255,255,255,.04) !important; border: 1px solid rgba(201,168,76,.38) !important; }
.ph-btn.danger { color: #ffb4a8 !important; background: rgba(120,20,14,.25) !important; border: 1px solid rgba(255,120,100,.45) !important; }
/* cassetti dal basso */
.ph-drawer { position: absolute; left: 0; right: 0; bottom: 0; max-height: 72vh; overflow: auto; padding: 10px 16px calc(var(--sb) + 18px);
  background: linear-gradient(180deg, rgba(30,21,14,.98), rgba(12,9,7,.98)); border-top: 1px solid rgba(201,168,76,.5); border-radius: 18px 18px 0 0;
  box-shadow: 0 -10px 40px rgba(0,0,0,.7); pointer-events: auto; animation: ph-up .22s cubic-bezier(.2,.9,.3,1); }
@keyframes ph-up { from { transform: translateY(100%) } to { transform: none } }
.ph-drawer h3 { font: 700 14px Cinzel, Georgia, serif; letter-spacing: .14em; color: #e8cf87; text-transform: uppercase; margin: 6px 0 10px; text-align: center; }
.ph-grab { width: 40px; height: 4px; border-radius: 2px; background: rgba(232,207,135,.45); margin: 0 auto 4px; }
.ph-log div { padding: 5px 0; border-bottom: 1px solid rgba(201,168,76,.12); font-size: 15px; line-height: 1.3; }
.ph-seg { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 6px; margin-bottom: 12px; }
.ph-seg button { padding: 0; min-height: 44px; border-radius: 10px; font: 600 11.5px Cinzel, Georgia, serif !important; letter-spacing: .06em; background: rgba(255,255,255,.04) !important; border: 1px solid rgba(201,168,76,.3) !important; }
.ph-seg button[aria-pressed="true"] { background: linear-gradient(#6a4a1a, #3a2810) !important; border-color: #e2c06a !important; color: #fff3d0 !important; }
.ph-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 0 0 12px; font-size: 15px; }
.ph-stack { display: grid; gap: 8px; margin-top: 14px; }
.ph-stack .ph-btn { width: 100%; }
/* telefono girato */
.ph-rotate { position: fixed; inset: 0; z-index: 400; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; background: #070405; pointer-events: auto; text-align: center; padding: 20px; }
.ph-rotate svg { width: 64px; height: 64px; stroke: #e8cf87; fill: none; stroke-width: 1.6; animation: ph-turn 2s ease-in-out infinite; }
@keyframes ph-turn { 0%,30% { transform: rotate(90deg) } 60%,100% { transform: rotate(0) } }
@media (prefers-reduced-motion: reduce) { .ph-coin.ready, .ph-rotate svg { animation: none; } }
@media (max-width: 380px) { .ph-thumb { gap: 10px; } .ph-bar { width: 54px; } }
@media (max-height: 720px) { .ph-coin { width: 70px; height: 70px; } .ph-thumb { bottom: calc(var(--sb) + 60px); } }
`;

/* ═══════ Striscia di un giocatore ═══════ */
function KnightPips({ lost, field, total }) {
  return (
    <span className="ph-knights" title={t('game.knightsTitle')}>
      {Array.from({ length: total }, (_, i) => {
        const isLost = i < lost;
        const isField = !isLost && i === lost && field;
        return (
          <svg key={i} width="9" height="12" viewBox="0 0 24 28" aria-hidden="true" style={{ opacity: isLost ? 0.35 : 1 }}>
            <path d="M12 1l10 4v8c0 6.5-4.4 11.8-10 14C6.4 24.8 2 19.5 2 13V5z" fill={isLost ? '#2a1010' : isField ? '#e2c06a' : '#6a5838'} stroke="#000" strokeWidth="1.5" />
          </svg>
        );
      })}
    </span>
  );
}

function Strip({ p }) {
  const match = useMatchStore((s) => s.match);
  const openDrawer = usePhoneUi((s) => s.openDrawer);
  const b = useMatchStore(shownBattle);             // numeri a fine animazione
  const side = b[p === 1 ? 'p1' : 'p2'];
  const player = match.players[p];
  const k = side.activeCard;
  const st = k ? getEffectiveStats(k, b.activeTerrain, b[p === 1 ? 'p2' : 'p1'].activeCard) : null;
  const lost = KNIGHTS_PER_PLAYER - side.cardsLeft - (k ? 1 : 0);
  const active = match.status === 'playing' && match.battle.turn === p;
  const maxDef = k ? Math.max(k.maxDef ?? k.baseDef ?? 1, st.def, 1) : 1;
  const pct = k ? Math.max(0, Math.min(1, st.def / maxDef)) : 0;
  const col = pct > 0.5 ? '#4fb35f, #8fd46a' : pct > 0.25 ? '#b07a1a, #e2b04a' : '#8a1a14, #e2483a';
  const top = p === 2;
  const diff = player.kind === 'ai' && player.difficulty ? difficultyOf(player.difficulty).label : null;
  return (
    <div className={`ph-strip ${top ? 'top' : 'me'}${active ? ' active' : ''}`}>
      <div className="ph-portrait" style={{ backgroundImage: k?.catalogId ? `url(${artPath(k.catalogId, 'sm')})` : undefined }} />
      <div className="ph-who">
        {top && (
          <div className="ph-nrow">
            <div className="ph-name">
              {k?.name ?? player.name}
              <small>· {player.name}{diff ? ` · ${diff}` : ''}</small>
            </div>
            <KnightPips lost={lost} field={!!k} total={KNIGHTS_PER_PLAYER} />
          </div>
        )}
        {k ? (
          <div className="ph-stats" style={top ? null : { marginTop: 0 }}>
            <span className="ph-def" title={t('stats.def')}>
              <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z" fill="#7fd18f" stroke="#0a2a10" /></svg>
              <span className="ph-bar"><i style={{ width: `${pct * 100}%`, background: `linear-gradient(90deg, ${col})` }} /></span>
              {st.def}<small>/{maxDef}</small>
            </span>
            <span className="ph-atk" title={t('stats.atk')}>
              <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 2l-9.5 9.5-1.6-1.6-1.4 1.4 1.6 1.6-3.6 3.6-1.5-.4L2 18.1 5.9 22l2-2-.4-1.5 3.6-3.6 1.6 1.6 1.4-1.4-1.6-1.6L22 4V2z" fill="#ff8a6a" /></svg>
              {st.atk}
            </span>
            <span className="ph-gems" title={t('stats.pa')}>
              {Array.from({ length: Math.min(PA_CAP, Math.max(st.pa, k.basePa ?? 0, 1)) }, (_, i) => <i key={i} className={`ph-gem${i < st.pa ? '' : ' off'}`} />)}
            </span>
          </div>
        ) : (
          <div className="ph-sub" style={{ textAlign: 'left' }}>{t('game.falling')}</div>
        )}
      </div>
      {!top && <KnightPips lost={lost} field={!!k} total={KNIGHTS_PER_PLAYER} />}
      {top && (
          <button type="button" className="ph-icon" aria-label={P('menu')} onClick={() => { play('click'); openDrawer('menu'); }}>
            <svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
      )}
    </div>
  );
}

/* ═══════ Comandi centrati sopra la tua striscia: Registro, Attacca, Fine turno ═══════ */
function Thumb() {
  const s = useMatchStore();
  const openDrawer = usePhoneUi((x) => x.openDrawer);
  const b = s.match.battle;
  const canAct = s.canAct();
  const why = canAct ? attackBlockReason(b, 1) : null;
  const canAttack = canAct && why === null;
  const blinded = b.p1.buffs.some((x) => x.id === 'sabbia' || x.id === 'noAttack');
  const label = blinded && b.turn === 1 ? t('game.blocked') : b.hasAttacked && b.turn === 1 ? t('game.done') : t('game.attack');
  /* Fine turno con PA e carte ancora usabili: il primo tocco chiede conferma, il secondo (entro 3 s) passa */
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return undefined; const id = setTimeout(() => setArmed(false), 3000); return () => clearTimeout(id); }, [armed]);
  useEffect(() => { setArmed(false); }, [b.turn]);
  const usable = canAct && b.p1.weaponSlots.some((c, i) => c && s.blockReason({ type: 'play', slot: i }) === null);
  const endTurn = () => {
    play('click'); haptic('tap');
    if ((usable || canAttack) && !armed) { setArmed(true); useMatchStore.setState({ notice: P(canAttack ? 'confirmEndAttack' : 'confirmEnd') }); return; }
    setArmed(false); s.command({ type: 'endTurn' });
  };
  return (
    <div className="ph-thumb">
      <button type="button" className="ph-end log" onClick={() => { play('click'); openDrawer('log'); }}>{P('log')}</button>
      <button
        type="button" className={`ph-coin${canAttack ? ' ready' : ''}`} disabled={!canAct}
        onClick={() => {
          if (!canAttack) { useMatchStore.setState({ notice: reasonText(why) }); haptic('tap'); return; }
          haptic('attack'); s.command({ type: 'attack' });
        }}
        style={!canAttack && canAct ? { opacity: 0.6 } : undefined}
      >
        <span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6L9 21l-6-6zM5 13l6 6" /></svg>
          {label}
        </span>
      </button>
      <button type="button" className={`ph-end${armed ? ' armed' : ''}`} disabled={!canAct} onClick={endTurn}>
        {armed ? P('confirm') : t('game.endTurn')}
      </button>
    </div>
  );
}

/* ═══════ La carta a tutto schermo ═══════ */
const TYPE_KEY = { arma: 'weapon', scudo: 'shield', oggetto: 'item', terreno: 'terrain' };
function CardSheet() {
  const sheet = usePhoneUi((s) => s.sheet);
  const close = usePhoneUi((s) => s.closeSheet);
  const s = useMatchStore();
  const openedAt = usePhoneUi((s) => s.openedAt);
  const y0 = useRef(null);
  const pressed = useRef(0);           // scheda in cui il dito si è davvero appoggiato
  if (!sheet) return null;
  const mine = sheet.slot != null;
  const card = sheet.card;
  const canAct = s.match && s.canAct();
  const reason = mine && canAct ? s.blockReason({ type: 'play', slot: sheet.slot }) : null;
  const type = card?.type ?? (card?.baseAtk != null ? 'knight' : null);
  const typeLabel = type === 'knight' || card?.baseAtk != null ? t('types.knight.one') : TYPE_KEY[type] ? t(`types.${TYPE_KEY[type]}.one`) : '';
  const cost = card?.cu ?? 0;
  const side = s.match?.battle.p1;
  const free = side && !side.hasUsedRedraw && side.weaponsLeft > 0;
  const act = (cmd) => { close(); haptic(cmd.type === 'play' ? 'play' : 'tap'); s.command(cmd); };
  /* Il browser manda un "clic" anche dopo il tocco che ha aperto la scheda, e cade su ciò che ora sta sotto il
     dito: se è "Sostituisci" scarterebbe la carta. Valgono solo i clic cominciati dentro la scheda (o da tastiera). */
  const ghost = (e) => { if (e.detail !== 0 && pressed.current !== openedAt) { e.stopPropagation(); e.preventDefault(); } };
  return (
    <div style={{ display: 'contents' }} onPointerDownCapture={() => { pressed.current = openedAt; }} onClickCapture={ghost}>
      <div className="ph-dim" onClick={close} />
      <div
        className="ph-sheet"
        onClick={(e) => { if (e.target === e.currentTarget) close(e); }}
        onPointerDown={(e) => { y0.current = e.clientY; }}
        onPointerUp={(e) => { if (y0.current != null && e.clientY - y0.current > 90) close(); y0.current = null; }}
      >
        <CardCanvas source={sheet.canvas} title={sheet.title} />
        <div>
          <div className="ph-title">{sheet.title}</div>
          <div className="ph-sub">
            {typeLabel}{mine && type !== 'knight' ? ` · ${P('cost', { n: cost })}` : ''}
          </div>
        </div>
        {mine && canAct && (
          <>
            {reason && <div className="ph-why">{reasonText(reason)}</div>}
            <button type="button" className="ph-btn primary" disabled={!!reason} onClick={() => act({ type: 'play', slot: sheet.slot })}>
              {cost > 0 ? P('use', { n: cost }) : P('useFree')}
            </button>
            <button type="button" className="ph-btn danger" onClick={() => act({ type: 'discard', slot: sheet.slot })}>
              {free ? P('replaceFree') : P('replace')}
            </button>
          </>
        )}
        <button type="button" className="ph-btn ghost" onClick={close}>{P('close')}</button>
        {mine && canAct && <div className="ph-sub" style={{ fontSize: 12 }}>{P('dragHint')}</div>}
      </div>
    </div>
  );
}

/* ═══════ Cassetti: registro e menu ═══════ */
function useFx() {
  const [fx, setFx] = useState(getFxSettings());
  useEffect(() => onFxSettings((v) => setFx({ ...v })), []);
  return fx;
}

function Drawers() {
  const drawer = usePhoneUi((s) => s.drawer);
  const close = usePhoneUi((s) => s.closeDrawer);
  const log = useMatchStore((s) => s.log);
  const match = useMatchStore((s) => s.match);
  const leave = useMatchStore((s) => s.leave);
  const online = useMatchStore((s) => !!s.online);
  const { user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const fx = useFx();
  const y0 = useRef(null);
  const listRef = useRef(null);
  useEffect(() => { if (drawer === 'log' && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight; }, [drawer, log.length]);
  if (!drawer) return null;
  const inCampaign = !!match?.campaign;
  const swipe = {
    onPointerDown: (e) => { y0.current = e.clientY; },
    onPointerUp: (e) => { if (y0.current != null && e.clientY - y0.current > 70) close(); y0.current = null; },
  };
  return (
    <>
      <div className="ph-dim" style={{ backdropFilter: 'none', background: 'rgba(0,0,0,.45)' }} onClick={close} />
      <div className="ph-drawer" ref={listRef}>
        <div {...swipe} style={{ padding: '4px 0 2px' }}><div className="ph-grab" /></div>
        {drawer === 'log' ? (
          <>
            <h3>{P('log')}</h3>
            <div className="ph-log">{log.slice(-30).map((l, i) => <div key={`${log.length}-${i}`}>{l}</div>)}</div>
          </>
        ) : (
          <>
            <h3>{P('menu')}</h3>
            <div className="ph-sub" style={{ textAlign: 'left', margin: '0 0 6px' }}>{P('ui')}</div>
            <div className="ph-seg">
              {['phone', 'desktop'].map((id) => (
                <button key={id} type="button" aria-pressed={id === 'phone'} onClick={() => { play('click'); setFxSettings({ ui: id }); }}>
                  {P(`ui_${id}`)}
                </button>
              ))}
            </div>
            <label className="ph-row">
              <span>{P('haptics')}</span>
              <input type="checkbox" checked={fx.haptics !== false} onChange={(e) => setFxSettings({ haptics: e.target.checked })} style={{ width: 22, height: 22, accentColor: '#c9a84c' }} />
            </label>
            <AudioSettingsPanel onClose={close} style={{ position: 'static', width: '100%' }} />
            <div className="ph-stack">
              {match?.status === 'playing' && (
                <button type="button" className="ph-btn danger" onClick={() => {
                  if (online) { if (window.confirm(t('online.abandonQ'))) { close(); closeRoom(); navigate('/lobby'); } return; }
                  if (!window.confirm(match.players[2]?.kind === 'ai' ? t('game.abandonAi', { n: signed(rewardFor(match.players[2].difficulty, 'abandon').elo) }) : t('game.abandonQ'))) return;
                  claimAiReward(match, 'abandon', { userId: user?.id, refreshProfile });
                  close(); leave();
                  if (inCampaign) navigate('/mappa');
                }}>{t('game.abandon')}</button>
              )}
              <Link to={inCampaign ? '/mappa' : '/lobby'} onClick={close} style={{ display: 'block' }}>
                <span className="ph-btn ghost" style={{ display: 'block', width: '100%' }}>{inCampaign ? t('campaign.mapShort') : t('game.exit')}</span>
              </Link>
            </div>
          </>
        )}
      </div>
    </>
  );
}

/* ═══════ Vibrazione sugli eventi della partita ═══════ */
function Haptics() {
  const lastHit = useMatchStore((s) => s.lastHit);
  const fallen = useMatchStore((s) => s.fallShown);
  const outcome = useMatchStore((s) => (s.match?.status === 'over' ? s.match.outcome : null));
  useEffect(() => { if (lastHit) haptic(lastHit.target === 1 ? 'hit' : 'attack'); }, [lastHit]);
  useEffect(() => { if (fallen) haptic('fall'); }, [fallen]);
  useEffect(() => { if (outcome === 'win') haptic('win'); }, [outcome]);
  return null;
}

/** Telefono in orizzontale: si gioca in verticale */
export function RotateHint() {
  return (
    <div className="ph-rotate">
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></svg>
      <div className="ph-title">{P('rotate')}</div>
      <div className="ph-sub">{P('rotateSub')}</div>
    </div>
  );
}

/* ═══════ HUD per telefono ═══════ */
export default function PhoneHUD() {
  const match = useMatchStore((s) => s.match);
  const notice = useMatchStore((s) => s.notice);
  const aiBusy = useMatchStore((s) => s.aiBusy);
  const sheet = usePhoneUi((s) => s.sheet);
  const closeSheet = usePhoneUi((s) => s.closeSheet);
  const closeDrawer = usePhoneUi((s) => s.closeDrawer);
  /* cambia la partita o il turno passa all'avversario: si chiude quello che era aperto */
  const turn = match?.battle.turn;
  useEffect(() => { if (turn !== 1) closeSheet(); }, [turn, closeSheet]);
  useEffect(() => () => { closeSheet(); closeDrawer(); }, [closeSheet, closeDrawer]);
  if (!match) return null;
  const playing = match.status === 'playing';
  return (
    <div className="ph">
      <Haptics />
      <Strip p={2} />
      <div className="ph-under">
        {match.campaign && <div className="ph-camp"><CampaignLines compact /></div>}
        <OnlineStatus />
        {aiBusy && playing && <div className="ph-thinking">{t('game.thinking')}</div>}
      </div>
      <Strip p={1} />
      {playing && <Thumb />}
      {notice && !sheet && <div className="ph-toast">{notice}</div>}
      <CardSheet />
      <Drawers />
    </div>
  );
}
