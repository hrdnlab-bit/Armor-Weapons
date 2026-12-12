/**
 * fate/ui/MatchHUD.jsx — Interfaccia sopra la partita: i due giocatori, turno, PA,
 * Attacca / Fine turno, registro, anteprima grande della carta sotto il mouse,
 * lancio della moneta, scelta del mazzo, fine partita con rivincita.
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/im-fell-english/400.css';
import '@fontsource/im-fell-english/400-italic.css';
import { play } from '../audio/fateAudio';
import { AudioSettingsButton } from '../../components/AudioSettings';
import { setCursor, cursorStyle } from './cursor';
import useMatchStore, { reasonText } from '../match/matchStore';
import { getEffectiveStats, attackBlockReason } from '../../engine';
import { setSelectedDeck } from '../../services/deckTools';
import { DIFFICULTIES, DIFFICULTY_IDS, DEFAULT_DIFFICULTY, difficultyOf, rewardFor } from '../logic/difficulty';
import { EQUIP_DECK_SIZE, KNIGHTS_PER_PLAYER, DECK_TOTAL, PA_CAP } from '../../engine/rules';
import { recordAiMatchResult } from '../../services/elo';
import { useAuth } from '../../context/AuthContext';
import useCampaign, { creditNormalWin } from '../../campaign/store';
import { territory } from '../../campaign/engine';
import { useCoinEgg, dismissCoinEgg, setCoinEggUser } from '../scene/coinEgg';
import { getLang } from '../../i18n';
import { OnlinePanel, OnlineStatus, OnlineOver } from '../online/OnlineUI';
import { closeRoom } from '../online/room';
import { useMyDecks } from './useMyDecks';
import PhoneHUD, { PHONE_CSS, RotateHint } from './PhoneHUD';
import { useDevice, isTouchDevice } from './device';
import { setFxSettings } from '../scene/cine/settings';

const GOLD = '#c9a84c';
import { t } from '../../i18n';

const S = (k) => t(`stats.${k}`);

export const TITLE_FONT = '"Cinzel", Georgia, serif';
export const TEXT_FONT = '"IM Fell English", Georgia, serif';
/* pannelli con le cornici Kenney "Fantasy UI Borders" (CC0), tinte d'oro antico */
const panel = {
  background: 'linear-gradient(180deg, rgba(26,18,13,0.93), rgba(12,9,7,0.93)) padding-box',
  border: '14px solid transparent',
  borderImage: 'url(/fate/ui/border-panel.png) 30 / 14px / 2px round',
  color: '#eadcc0', boxShadow: '0 10px 40px rgba(0,0,0,0.55)', fontFamily: TEXT_FONT,
};
/* il pannello di chi è di turno: stessa cornice delle altre, solo un alone caldo leggero */
const panelActive = { filter: 'drop-shadow(0 0 6px #c9a84c40)' };
const Divider = () => <img src="/fate/ui/divider.png" alt="" style={{ width: '100%', height: 10, display: 'block', opacity: 0.8, margin: '2px 0' }} />;

const CSS = `
@keyframes fate-dmg { 0% { transform: translateY(0) scale(0.6); opacity: 0 } 15% { transform: translateY(-10px) scale(1.25); opacity: 1 } 100% { transform: translateY(-70px) scale(1); opacity: 0 } }
.fate-dmg { font: 700 42px Cinzel, Georgia, serif; color: #ff4a3a; text-shadow: 0 0 10px #000, 0 2px 0 #400; animation: fate-dmg 1.3s ease-out forwards; }
/* sequenze cinematiche: scritta sull'effetto e titolo delle leggendarie */
@keyframes cine-label { 0% { transform: translateY(10px) scale(0.7); opacity: 0; filter: blur(4px) } 14% { transform: translateY(-4px) scale(1.06); opacity: 1; filter: none } 70% { transform: translateY(-26px); opacity: 1 } 100% { transform: translateY(-44px); opacity: 0 } }
.cine-label { text-align: center; white-space: nowrap; animation: cine-label 2s cubic-bezier(.2,.8,.3,1) forwards; }
.cine-label-sm { animation-duration: 1.3s; }
.cine-label-title { display: inline-flex; align-items: center; gap: 6px; font: 700 26px Cinzel, Georgia, serif; letter-spacing: .04em; color: var(--c); text-shadow: 0 0 14px var(--c), 0 0 4px #000, 0 2px 0 #000; }
.cine-label-sm .cine-label-title { font-size: 22px; }
.cine-label-sub { font: italic 15px "IM Fell English", Georgia, serif; color: #f4e6c8; text-shadow: 0 0 6px #000, 0 1px 0 #000; margin-top: 1px; }
@keyframes cine-banner { 0% { opacity: 0; letter-spacing: .5em; filter: blur(8px) } 22% { opacity: 1; letter-spacing: .14em; filter: none } 78% { opacity: 1 } 100% { opacity: 0; letter-spacing: .1em } }
@keyframes cine-rule { 0% { transform: scaleX(0) } 30% { transform: scaleX(1) } 100% { transform: scaleX(1) } }
.cine-banner { position: absolute; left: 22%; right: 22%; top: 30%; text-align: center; animation: cine-banner 1.8s ease-out forwards; }
.cine-banner-title { font: 700 clamp(26px, 4.2vw, 56px) Cinzel, Georgia, serif; text-transform: uppercase; letter-spacing: .14em; color: var(--c); text-shadow: 0 0 24px var(--c), 0 0 6px #000, 0 3px 0 #000; }
.cine-banner-rule { width: min(46vw, 520px); height: 2px; margin: 8px auto; background: linear-gradient(90deg, transparent, var(--c), transparent); animation: cine-rule 1.8s ease-out forwards; }
.cine-banner-sub { font: italic clamp(14px, 1.6vw, 20px) "IM Fell English", Georgia, serif; color: #f4e6c8; letter-spacing: .3em; text-transform: uppercase; text-shadow: 0 0 8px #000; }
@media (max-width: 640px) {
  .cine-label { white-space: normal; width: min(84vw, 340px); }
  .cine-label-title { font-size: 19px; flex-wrap: wrap; justify-content: center; line-height: 1.15; }
  .cine-label-sm .cine-label-title { font-size: 16px; }
  .cine-label-sub { font-size: 13px; }
  .cine-banner { left: 5%; right: 5%; top: 26%; }
  .cine-banner-title { font-size: 24px; letter-spacing: .08em; }
  .cine-banner-rule { width: 70vw; }
  .cine-banner-sub { font-size: 12px; letter-spacing: .18em; }
}
/* telefono: pannello azioni e registro compatti, in basso negli angoli, per non coprire le carte sul tavolo */
@media (max-width: 640px) {
  .fate-actions { width: 112px !important; right: 6px !important; bottom: 6px !important; padding: 4px 5px !important; gap: 4px !important; }
  .fate-actions > div:first-child { font-size: 11px !important; }
  .fate-attack { width: 56px !important; height: 56px !important; font-size: 10px !important; letter-spacing: .5px !important; }
  .fate-actions button.fate-btn:not(.fate-attack) { padding: 4px 6px !important; font-size: 11px !important; }
  .fate-actions-hint { display: none; }
  .fate-log { width: calc(100vw - 136px) !important; left: 6px !important; bottom: 6px !important; font-size: 11.5px !important; line-height: 1.3 !important; padding: 3px 6px !important; }
  .fate-log > div:nth-last-child(n+4) { display: none; }
}
@media (max-width: 960px) {
  .fate-plate { width: min(30vw, 270px) !important; padding: 5px 9px 7px !important; }
  .fate-plate-kn { display: none; }
}
@keyframes fate-egg-coin { 0% { transform: translateY(-40px) scale(0.4) rotate(-200deg); opacity: 0 } 60% { transform: translateY(4px) scale(1.15) rotate(10deg); opacity: 1 } 100% { transform: none; opacity: 1 } }
@keyframes fate-egg { 0% { transform: translateY(30px) scale(0.85); opacity: 0 } 100% { transform: none; opacity: 1 } }
@keyframes fate-coin { 0% { transform: rotateY(0) scale(0.6) } 70% { transform: rotateY(1440deg) scale(1.1) } 100% { transform: rotateY(1800deg) scale(1) } }
@keyframes fate-coin-out { to { opacity: 0; visibility: hidden } }
@keyframes fate-fade { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
@keyframes fate-pulse { 0%,100% { box-shadow: 0 0 0 0 #c0302066, inset 0 0 12px #000 } 50% { box-shadow: 0 0 0 7px #c0302000, inset 0 0 12px #000 } }
.fate-root, .fate-root button, .fate-root a { cursor: ${cursorStyle}; }
.fate-btn { transition: filter .15s, transform .08s; }
.fate-btn:not(:disabled):hover { filter: brightness(1.18); }
.fate-btn:not(:disabled):active { transform: translateY(1px); }
.fate-range { accent-color: #c9a84c; width: 100%; }
`;

function Btn({ children, onClick, disabled, primary, danger, small, title, style }) {
  return (
    <button
      type="button" className="fate-btn" disabled={disabled} title={title}
      onClick={(e) => { play('click'); onClick?.(e); }}
      onMouseEnter={() => setCursor(disabled ? 'no' : 'hand')}
      onMouseLeave={() => setCursor()}
      style={{
        padding: small ? '3px 10px' : '7px 14px', fontSize: small ? 11 : 13, letterSpacing: 1,
        fontFamily: TITLE_FONT, fontWeight: 600, textTransform: 'uppercase',
        opacity: disabled ? 0.45 : 1, color: danger ? '#ffb4a8' : '#f4e6c8',
        background: primary ? 'linear-gradient(180deg,#6a4a1a,#3a2810) padding-box' : 'rgba(34,25,18,0.92) padding-box',
        border: '6px solid transparent',
        borderImage: 'url(/fate/ui/border-button.png) 14 / 6px / 0 round',
        textShadow: '0 1px 2px #000', ...style,
      }}
    >
      {children}
    </button>
  );
}

/* ═══════ Giocatori ═══════ */
/* ═══════ Targhe dei giocatori (in alto): metallo inciso, barra della DEF, gemme dei PA ═══════ */
const HUD_FONT = '"Inter", "Segoe UI", system-ui, sans-serif';
const plate = {
  position: 'absolute', top: 10, width: 'clamp(190px, 44vw, 300px)', boxSizing: 'border-box',
  padding: '8px 12px 10px', borderRadius: 6, color: '#f1e6cf', fontFamily: HUD_FONT,
  background: 'linear-gradient(180deg, #3a3129 0%, #221c17 45%, #16120e 100%)',
  border: '1px solid #7a6440',
  boxShadow: 'inset 0 1px 0 #ffffff22, inset 0 -2px 0 #00000080, inset 0 0 0 3px #0f0c09, inset 0 0 0 4px #5a4a30, 0 6px 18px #000a',
};
const rivet = (pos) => ({
  position: 'absolute', width: 6, height: 6, borderRadius: '50%', ...pos,
  background: 'radial-gradient(circle at 35% 30%, #e8d4a0, #7a6440 55%, #2a2014)', boxShadow: '0 1px 1px #000',
});
const SwordIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M20 2l-9.5 9.5-1.6-1.6-1.4 1.4 1.6 1.6-3.6 3.6-1.5-.4L2 18.1 5.9 22l2-2-.4-1.5 3.6-3.6 1.6 1.6 1.4-1.4-1.6-1.6L22 4V2z" fill="#ff8a6a" stroke="#2a0a04" strokeWidth="0.8" /></svg>
);
const ShieldIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z" fill="#7fd18f" stroke="#0a2a10" strokeWidth="1" /></svg>
);
function PaGem({ on }) {
  return (
    <span style={{
      width: 13, height: 13, transform: 'rotate(45deg)', display: 'inline-block', borderRadius: 2,
      background: on ? 'radial-gradient(circle at 30% 30%, #fff6c8, #f2b632 45%, #a8560a)' : '#1a1410',
      border: `1px solid ${on ? '#ffe08a' : '#4a3c28'}`,
      boxShadow: on ? '0 0 8px #ffb02e, inset 0 0 2px #fff' : 'inset 0 1px 2px #000',
      transition: 'all 0.3s',
    }} />
  );
}

function PlayerBar({ p, align }) {
  const match = useMatchStore((s) => s.match);
  const side = match.battle[p === 1 ? 'p1' : 'p2'];
  const player = match.players[p];
  const k = side.activeCard;
  const st = k ? getEffectiveStats(k, match.battle.activeTerrain, match.battle[p === 1 ? 'p2' : 'p1'].activeCard) : null;
  const total = KNIGHTS_PER_PLAYER;
  const lost = total - side.cardsLeft - (k ? 1 : 0);
  const active = match.status === 'playing' && match.battle.turn === p;
  const maxDef = k ? Math.max(k.maxDef ?? k.baseDef ?? 1, st.def, 1) : 1;
  const defPct = k ? Math.max(0, Math.min(1, st.def / maxDef)) : 0;
  const defColor = defPct > 0.5 ? '#4fb35f' : defPct > 0.25 ? '#d9a23a' : '#c8382c';
  const mine = p === 1;
  return (
    <div className="fate-plate" style={{
      ...plate, [align]: 10,
      ...(active ? { border: '1px solid #e2c06a', boxShadow: `${plate.boxShadow}, 0 0 16px #e2b04a66` } : null),
    }}>
      <span style={rivet({ top: 5, left: 5 })} /><span style={rivet({ top: 5, right: 5 })} />
      <span style={rivet({ bottom: 5, left: 5 })} /><span style={rivet({ bottom: 5, right: 5 })} />
      {/* nome, tipo, Cavalieri rimasti */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexDirection: align === 'right' ? 'row-reverse' : 'row' }}>
        <div style={{
          flex: 'none', width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center',
          background: mine ? 'radial-gradient(circle at 35% 30%, #5a7a9a, #1c2a3a)' : 'radial-gradient(circle at 35% 30%, #9a4a3a, #3a1410)',
          border: '2px solid #c9a84c', fontFamily: TITLE_FONT, fontSize: 15, color: '#f4e6c8', textShadow: '0 1px 2px #000',
        }}>{mine ? '♞' : '☠'}</div>
        <div style={{ flex: 1, minWidth: 0, textAlign: align }}>
          <div style={{ fontFamily: TITLE_FONT, fontWeight: 700, fontSize: 'clamp(12px, 1.5vw, 15px)', letterSpacing: 1, textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: mine ? '#f4e6c8' : '#ffc2b4', textShadow: '0 1px 0 #000' }}>{player.name}</div>
          <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: 1.2, textTransform: 'uppercase', color: active ? '#f2d06a' : '#a8987c' }}>
            {active ? t('game.hud.turn') : player.kind === 'ai' ? t('game.kindAi') : player.kind === 'remote' ? t('game.kindOnline') : ' '}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 3 }} title={t('game.knightsTitle')}>
          {Array.from({ length: total }, (_, i) => {
            const isLost = i < lost;
            const isField = !isLost && i === lost && k;
            return (
              <svg key={i} width="11" height="14" viewBox="0 0 24 28" aria-hidden="true" style={{ opacity: isLost ? 0.35 : 1 }}>
                <path d="M12 1l10 4v8c0 6.5-4.4 11.8-10 14C6.4 24.8 2 19.5 2 13V5z" fill={isLost ? '#2a1010' : isField ? '#e2c06a' : '#6a5838'} stroke="#000" strokeWidth="1.5" />
                {isLost && <path d="M7 9l10 10M17 9L7 19" stroke="#c8382c" strokeWidth="3" />}
              </svg>
            );
          })}
        </div>
      </div>
      {k ? (
        <>
          <div className="fate-plate-kn" style={{ marginTop: 6, fontFamily: TITLE_FONT, fontSize: 12, color: '#d8c08a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textAlign: align }}>{k.name}</div>
          {/* DEF = vita del Cavaliere */}
          <div title={S('def')} style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldIcon />
            <div style={{ flex: 1, height: 12, borderRadius: 3, background: '#0c0907', border: '1px solid #4a3c28', boxShadow: 'inset 0 1px 3px #000', overflow: 'hidden', position: 'relative' }}>
              <div style={{ width: `${defPct * 100}%`, height: '100%', background: `linear-gradient(180deg, ${defColor}, ${defColor}aa 60%, #00000055)`, transition: 'width 0.5s ease, background 0.5s' }} />
            </div>
            <b style={{ minWidth: 42, textAlign: 'right', fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{st.def}<span style={{ fontSize: 10, color: '#8a7a60', fontWeight: 600 }}>/{maxDef}</span></b>
          </div>
          {/* ATK e PA */}
          <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div title={S('atk')} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <SwordIcon />
              <b style={{ fontSize: 18, fontWeight: 800, color: '#ffb09a', fontVariantNumeric: 'tabular-nums', textShadow: '0 1px 0 #000' }}>{st.atk}</b>
              <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: 1, color: '#a8987c' }}>{S('atk')}</span>
            </div>
            <div title={S('pa')} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: 1, color: '#a8987c' }}>{S('pa')}</span>
              {Array.from({ length: PA_CAP }, (_, i) => <PaGem key={i} on={i < st.pa} />)}
            </div>
          </div>
        </>
      ) : (
        <div style={{ marginTop: 8, fontSize: 12, fontStyle: 'italic', color: '#a8987c', textAlign: align }}>{t('game.hud.noKnight')}</div>
      )}
    </div>
  );
}

/* ═══════ Azioni ═══════ */
function Actions() {
  const s = useMatchStore();
  const { match, aiBusy, fallen } = s;
  const b = match.battle;
  const canAct = s.canAct();
  const atkReason = canAct ? attackBlockReason(b, 1) : null;
  const canAttack = canAct && atkReason === null;
  const blinded = b.p1.buffs.some((x) => x.id === 'sabbia' || x.id === 'noAttack');
  const turnLabel = match.status !== 'playing' ? t('game.over')
    : fallen ? t('game.falling')
      : b.turn === 1 ? t('game.yourTurn') : t('game.theirTurn', { name: match.players[2].name });
  return (
    <div className="fate-actions" style={{ ...panel, position: 'absolute', right: 10, bottom: 10, padding: '6px 8px', width: 186, display: 'grid', gap: 8, justifyItems: 'center' }}>
      <div style={{ fontFamily: TITLE_FONT, fontSize: 13, letterSpacing: 0.5, color: b.turn === 1 ? '#b8e0a0' : '#ffb4a8', textAlign: 'center' }}>{turnLabel}</div>
      <button
        type="button" className="fate-btn fate-attack" onClick={() => s.command({ type: 'attack' })} disabled={!canAttack}
        title={atkReason ? reasonText(atkReason) : t('game.attackTitle')}
        onMouseEnter={() => setCursor(canAttack ? 'sword' : 'no')}
        onMouseLeave={() => setCursor()}
        style={{
          width: 86, height: 86, borderRadius: '50%',
          background: canAttack ? 'radial-gradient(circle at 40% 35%, #8a2020, #3a0808)' : '#221c1a',
          border: `2px solid ${canAttack ? '#c9a84c' : '#4a4038'}`, outline: `1px solid ${canAttack ? '#6a1010' : '#2a2422'}`, outlineOffset: 3,
          color: '#f4e6c8', fontFamily: TITLE_FONT, fontWeight: 700, fontSize: 12, letterSpacing: 1.5,
          opacity: canAttack ? 1 : 0.55, textShadow: '0 1px 3px #000',
          animation: canAttack ? 'fate-pulse 2.2s infinite' : 'none',
        }}
      >
        {blinded && b.turn === 1 ? t('game.blocked') : b.hasAttacked && b.turn === 1 ? t('game.done') : t('game.attack')}
      </button>
      <Btn primary disabled={!canAct} onClick={() => s.command({ type: 'endTurn' })} style={{ width: '100%', textAlign: 'center' }}>{t('game.endTurn')}</Btn>
      <div className="fate-actions-hint" style={{ fontSize: 12, fontStyle: 'italic', opacity: 0.7, lineHeight: 1.3, textAlign: 'center' }}>
        {t('game.controls')}
      </div>
      {aiBusy && <div style={{ fontSize: 12, fontStyle: 'italic', opacity: 0.6 }}>{t('game.thinking')}</div>}
    </div>
  );
}

function Log() {
  const log = useMatchStore((s) => s.log);
  return (
    <div className="fate-log" style={{ ...panel, position: 'absolute', left: 10, bottom: 10, width: 300, padding: '4px 8px', fontSize: 13.5, lineHeight: 1.45, background: 'rgba(10,8,6,0.78) padding-box' }}>
      {log.slice(-7).map((l, i, arr) => (
        <div key={`${log.length}-${i}`} style={{ opacity: 0.45 + 0.55 * ((i + 1) / arr.length) }}>{l}</div>
      ))}
    </div>
  );
}

/** Anteprima grande della carta sotto il mouse */
function Preview() {
  const preview = useMatchStore((s) => s.preview);
  if (!preview?.url) return null;
  return (
    <div style={{ position: 'absolute', left: 16, top: 156, width: 'min(300px, 26vw)', pointerEvents: 'none', animation: 'fate-fade 0.12s ease-out' }}>
      <img src={preview.url} alt={preview.title} style={{ width: '100%', display: 'block', filter: 'drop-shadow(0 12px 30px #000)' }} />
    </div>
  );
}

function Coin() {
  const coin = useMatchStore((s) => s.coin);
  const players = useMatchStore((s) => s.match?.players);
  if (!coin || !players) return null;
  return (
    /* sparisce da sola a fine lancio (prima che lo stato venga pulito) */
    <div key={coin.id} style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', animation: 'fate-coin-out 0.3s 1.85s forwards' }}>
      <div style={{
        width: 110, height: 110, borderRadius: '50%', background: 'radial-gradient(circle at 35% 30%, #ffe9a0, #b08a2a 60%, #6a4a10)',
        border: '4px solid #f2d06a', boxShadow: '0 0 40px #000', animation: 'fate-coin 1.4s ease-out forwards',
        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 44, color: '#5a3a08', fontFamily: TITLE_FONT,
      }}>{coin.first === 1 ? '♞' : '☠'}</div>
      <div style={{ marginTop: 16, fontFamily: TITLE_FONT, fontSize: 22, color: '#f4e6c8', textShadow: '0 2px 8px #000', animation: 'fate-fade 0.4s 1.2s both' }}>
        {coin.first === 1 ? t('game.youStart') : t('game.theyStart', { name: players[2].name })}
      </div>
    </div>
  );
}

/* ═══════ Easter egg delle monete: ogni 100 clic, 1 moneta d'oro dal tesoriere ═══════ */
function CoinEggPopup() {
  const reward = useCoinEgg((s) => s.reward);
  useEffect(() => {
    if (!reward) return undefined;
    try { play('coins', { volume: 0.9 }); } catch { /* audio non disponibile */ }
    const id = setTimeout(dismissCoinEgg, 5200);
    return () => clearTimeout(id);
  }, [reward]);
  if (!reward) return null;
  return (
    <div key={reward.id} onClick={dismissCoinEgg} style={{ ...panel, background: 'linear-gradient(180deg, #1f1610, #0c0806) padding-box', position: 'absolute', top: 150, left: '50%', marginLeft: -170, width: 340, boxSizing: 'border-box', padding: '12px 14px', zIndex: 40, display: 'flex', gap: 12, alignItems: 'center', pointerEvents: 'auto', cursor: 'pointer', animation: 'fate-egg 0.6s cubic-bezier(.2,1.4,.4,1) both' }}>
      <div style={{ flex: 'none', width: 54, height: 54, borderRadius: '50%', background: 'radial-gradient(circle at 35% 30%, #ffe9a0, #b08a2a 60%, #6a4a10)', border: '3px solid #f2d06a', boxShadow: '0 0 22px #f2d06a88', animation: 'fate-egg-coin 1.1s ease-out both', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: TITLE_FONT, fontSize: 22, color: '#5a3a08' }}>+{reward.gold}</div>
      <div>
        <div style={{ fontFamily: TITLE_FONT, color: GOLD, fontSize: 15, letterSpacing: 1 }}>{t('game.coinEgg.title')}</div>
        <div style={{ fontSize: 13, lineHeight: 1.35, color: '#f4e6c8', marginTop: 2 }}>{t('game.coinEgg.body')}</div>
      </div>
    </div>
  );
}

/* ═══════ Ricompense contro l'IA (oro / ELO secondo la difficoltà) ═══════ */
const REWARDED_KEY = 'aw.fate.rewarded.v1';
function alreadyRewarded(id) {
  try { return (JSON.parse(localStorage.getItem(REWARDED_KEY) ?? '[]')).includes(id); } catch { return false; }
}
function markRewarded(id) {
  try {
    const list = JSON.parse(localStorage.getItem(REWARDED_KEY) ?? '[]');
    localStorage.setItem(REWARDED_KEY, JSON.stringify([...list, id].slice(-40)));
  } catch { /* storage non disponibile */ }
}
const signed = (n) => (n > 0 ? `+${n}` : String(n));
function RewardLine({ reward, style }) {
  return (
    <span style={style}>
      {reward.gold > 0 && <span style={{ color: GOLD }}>{t('game.gold', { n: reward.gold })}</span>}
      <span style={{ color: reward.elo >= 0 ? '#9fe0a0' : '#ff9a8a' }}>{signed(reward.elo)} ELO</span>
    </span>
  );
}

/** Registra una volta sola il risultato di una partita contro l'IA (anche dopo un ricaricamento) */
export async function claimAiReward(match, outcome, { userId, refreshProfile } = {}) {
  if (!match || match.players[2]?.kind !== 'ai' || alreadyRewarded(match.id)) return null;
  markRewarded(match.id);
  const reward = rewardFor(match.players[2].difficulty, outcome);
  /* prima il premio della partita, poi la campagna: entrambi scrivono profiles.gold
     (leggi-poi-scrivi), in parallelo uno cancellerebbe l'altro */
  if (userId) {
    await recordAiMatchResult(userId, outcome, reward);
    refreshProfile?.();
  }
  if (match.campaign) settleCampaign(match, outcome, userId);
  else if (outcome === 'win') creditNormalWin(userId ?? null);
  return reward;
}

/** Esito di una battaglia della mappa: una volta sola (il nonce lega la partita all'attacco pagato) */
export function settleCampaign(match, outcome, userId) {
  const c = useCampaign.getState();
  if (!c.loaded || c.userId !== (userId ?? null)) c.load(userId ?? null);
  return useCampaign.getState().resolve(outcome === 'win' ? 'win' : 'loss', match.campaign.nonce);
}

const placeName = (id) => { const ter = territory(id); return ter ? ter.name[getLang()] ?? ter.name.it : id; };

/** Le stesse notizie della battaglia della mappa, in poche righe (tavolo per telefono) */
export function CampaignLines() {
  const match = useMatchStore((s) => s.match);
  const c = match.campaign;
  const next = match.battle.p2.weaponDeck?.at(-1);
  return (
    <>
      <b>{t('campaign.inBattle', { place: placeName(c.territoryId) })}</b>
      {c.boss && <span style={{ color: '#ff9a8a' }}> · {t('campaign.bossShort')}</span>}
      {c.rule && <div style={{ color: '#ffd9a8' }}>{t(`campaign.rule.${c.rule}.short`)}</div>}
      {c.forts?.length > 0 && <div>{c.forts.map((f) => t(`campaign.fort.${f}.name`)).join(' · ')}</div>}
      {c.forts?.includes('torre') && next && <div style={{ color: '#b8e0a0' }}>{t('campaign.peek', { card: next.name })}</div>}
    </>
  );
}

/** Riquadro in battaglia: territorio, regola del luogo, fortificazioni attive (Torre: prossima carta nemica) */
function CampaignBox() {
  const match = useMatchStore((s) => s.match);
  const c = match.campaign;
  const next = match.battle.p2.weaponDeck?.at(-1);
  return (
    <div style={{ ...panel, position: 'absolute', top: 54, left: '50%', transform: 'translateX(-50%)', padding: '4px 12px', maxWidth: 420, textAlign: 'center', fontSize: 13, lineHeight: 1.35 }}>
      <div style={{ fontFamily: TITLE_FONT, color: GOLD, fontSize: 14, letterSpacing: 1 }}>{t('campaign.inBattle', { place: placeName(c.territoryId) })}</div>
      {c.rule && <div style={{ color: '#ffd9a8' }}>{t(`campaign.rule.${c.rule}.short`)}</div>}
      {c.boss && <div style={{ color: '#ff9a8a' }}>{t('campaign.bossShort')}</div>}
      {c.forts?.length > 0 && (
        <div style={{ opacity: 0.85 }}>{c.forts.map((f) => t(`campaign.fort.${f}.name`)).join(' · ')}</div>
      )}
      {c.forts?.includes('torre') && next && (
        <div style={{ color: '#b8e0a0' }}>{t('campaign.peek', { card: next.name })}</div>
      )}
    </div>
  );
}

function GameOver() {
  const s = useMatchStore();
  const navigate = useNavigate();
  const { user, refreshProfile } = useAuth();
  const m = s.match;
  const over = m.status === 'over';
  const diff = difficultyOf(m.players[2]?.difficulty);
  const reward = rewardFor(diff.id, m.outcome);
  useEffect(() => {
    if (over) claimAiReward(m, m.outcome, { userId: user?.id, refreshProfile });
  }, [over, m, user?.id, refreshProfile]);
  if (!over) return null;
  const label = m.outcome === 'win' ? t('game.win') : m.outcome === 'loss' ? t('game.loss') : t('game.drawBig');
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)', animation: 'fate-fade 0.5s' }}>
      <div style={{ ...panel, padding: 'clamp(14px, 4vw, 26px)', textAlign: 'center', minWidth: 'min(320px, 94vw)', maxWidth: '96vw' }}>
        <div style={{ fontFamily: TITLE_FONT, fontWeight: 700, fontSize: 38, color: m.outcome === 'win' ? GOLD : '#ff8a7a', marginBottom: 6, letterSpacing: 4 }}>{label}</div>
        <Divider />
        <div style={{ fontSize: 13, opacity: 0.8, marginBottom: 8 }}>{t('game.versus', { a: m.players[1].name, b: m.players[2].name, n: m.history.length })}</div>
        {m.players[2]?.kind === 'ai' && (
          <div style={{ fontSize: 16, marginBottom: 16 }}>
            {t('game.aiLabel', { name: diff.label })} <RewardLine reward={reward} />
            {!user && <div style={{ fontSize: 11, opacity: 0.6 }}>{t('game.loginToSave')}</div>}
          </div>
        )}
        {s.online ? <OnlineOver /> : m.campaign ? (
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <Btn primary onClick={() => { s.leave(); navigate('/mappa'); }}>{t('campaign.backToMap')}</Btn>
          </div>
        ) : (
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Btn primary onClick={s.rematch}>{t('game.rematch')}</Btn>
          <Btn onClick={s.leave}>{t('game.changeDeck')}</Btn>
          <Link to="/lobby"><Btn>{t('game.exit')}</Btn></Link>
        </div>
        )}
        {m.campaign && <div style={{ fontSize: 12, opacity: 0.7, marginTop: 10 }}>{t(m.outcome === 'win' ? 'campaign.afterWinHint' : 'campaign.afterLossHint')}</div>}
      </div>
    </div>
  );
}

/* ═══════ Inizio: difficoltà dell'IA e mazzo ═══════ */
const DIFF_KEY = 'aw.fate.difficulty.v1';
const loadDifficulty = () => { try { return DIFFICULTIES[localStorage.getItem(DIFF_KEY)] ? localStorage.getItem(DIFF_KEY) : DEFAULT_DIFFICULTY; } catch { return DEFAULT_DIFFICULTY; } };

function DifficultyPicker({ value, onChange }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, margin: '4px 0 10px' }}>
      {DIFFICULTY_IDS.map((id) => {
        const d = DIFFICULTIES[id];
        const on = id === value;
        const win = rewardFor(id, 'win');
        const loss = rewardFor(id, 'loss');
        return (
          <button
            key={id} type="button" className="fate-btn" aria-pressed={on}
            onClick={() => { play('click'); onChange(id); }}
            onMouseEnter={() => setCursor('hand')} onMouseLeave={() => setCursor()}
            title={d.desc}
            style={{
              padding: '6px 4px 5px', textAlign: 'center', color: '#f4e6c8', fontFamily: TEXT_FONT,
              background: on ? 'linear-gradient(180deg,#6a4a1a,#3a2810) padding-box' : 'rgba(34,25,18,0.92) padding-box',
              border: '6px solid transparent', borderImage: 'url(/fate/ui/border-button.png) 14 / 6px / 0 round',
              opacity: on ? 1 : 0.78,
            }}
          >
            <div style={{ fontFamily: TITLE_FONT, fontWeight: 700, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase' }}>{d.label}</div>
            <div style={{ fontSize: 'clamp(11px, 3.1vw, 13px)', marginTop: 3 }}><RewardLine reward={win} /></div>
            <div style={{ fontSize: 11, opacity: 0.75 }}>{t('game.ifLose', { n: signed(loss.elo) })}</div>
          </button>
        );
      })}
    </div>
  );
}

function StartPanel() {
  const navigate = useNavigate();
  const { mode } = useDevice();
  const userId = useMatchStore((s) => s.userId);
  const start = useMatchStore((s) => s.start);
  const decks = useMyDecks(userId);
  const [difficulty, setDifficulty] = useState(loadDifficulty);
  const pickDifficulty = (id) => {
    setDifficulty(id);
    try { localStorage.setItem(DIFF_KEY, id); } catch { /* niente */ }
  };
  const playDeck = (d) => {
    setSelectedDeck(userId, d.id === 'selected' ? { ...d, id: null } : d);
    start({ deck: { knights: d.knights, cards: d.cards }, deckName: d.name, difficulty });
  };
  return (
    /* il contenitore non prende i tocchi: copriva "Esci" e gli altri pulsanti in alto */
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
      <div style={{ ...panel, width: 'min(470px, 96vw)', maxHeight: '88%', overflow: 'auto', padding: '12px 16px', pointerEvents: 'auto' }}>
        <div style={{ fontFamily: TITLE_FONT, color: GOLD, fontSize: 21, letterSpacing: 1, marginBottom: 4, fontWeight: 700 }}>{t('game.sitDown')}</div>
        <Divider />
        <p style={{ fontSize: 15, lineHeight: 1.45, margin: '6px 0 8px', opacity: 0.92 }}>
          {t('game.intro', { total: DECK_TOTAL, k: KNIGHTS_PER_PLAYER, c: EQUIP_DECK_SIZE })}
        </p>
        <div style={{ fontFamily: TITLE_FONT, fontSize: 12, letterSpacing: 1, color: GOLD, textTransform: 'uppercase' }}>{t('game.difficulty')} <span style={{ textTransform: 'none', opacity: 0.7, fontFamily: TEXT_FONT, letterSpacing: 0 }}>{t('game.rewardIfWin')}</span></div>
        <DifficultyPicker value={difficulty} onChange={pickDifficulty} />
        <div style={{ fontSize: 12, opacity: 0.75, margin: '-4px 0 10px', fontStyle: 'italic' }}>{DIFFICULTIES[difficulty].desc}</div>
        {decks === null && <p style={{ fontSize: 13, opacity: 0.7 }}>{t('game.loadingDecks')}</p>}
        <div style={{ display: 'grid', gap: 8 }}>
          {decks?.map((d) => (
            <Btn key={d.id} primary={d.selected} onClick={() => playDeck(d)}>
              {t('game.playWith', { name: d.name || t('deck.unnamed') })}{d.selected ? t('game.selected') : ''}
            </Btn>
          ))}
          <Btn primary={!decks?.some((d) => d.selected)} onClick={() => start({ difficulty })}>{t('game.playRandom')}</Btn>
          <Btn onClick={() => navigate('/lobby')}>{t('phone.exitLobby')}</Btn>
          {isTouchDevice() && mode !== 'phone' && <Btn onClick={() => setFxSettings({ ui: 'phone' })}>{t('phone.toPhone')}</Btn>}
        </div>
        {decks?.length === 0 && <p style={{ fontSize: 11, opacity: 0.6, marginTop: 10 }}>{t('game.noDecks', { k: KNIGHTS_PER_PLAYER, c: EQUIP_DECK_SIZE, total: DECK_TOTAL })}</p>}
      </div>
    </div>
  );
}

/* ═══════ Audio: generale e per categoria (salvato nel browser) ═══════ */
/* ═══════ HUD completo ═══════ */
export default function MatchHUD({ room = null }) {
  const match = useMatchStore((s) => s.match);
  const notice = useMatchStore((s) => s.notice);
  const leave = useMatchStore((s) => s.leave);
  const online = useMatchStore((s) => !!s.online);
  const { user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const inCampaign = !!match?.campaign;
  useEffect(() => { setCoinEggUser(user?.id, refreshProfile); }, [user?.id, refreshProfile]);
  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => useMatchStore.setState({ notice: null }), 2600);
    return () => clearTimeout(id);
  }, [notice]);
  const { mode, rotate } = useDevice();
  if (mode === 'phone') {
    /* tavolo per telefono: HUD a sé (PhoneHUD); inizio, moneta e fine partita sono gli stessi, impaginati stretti */
    return (
      <div className="fate-root fate-phone" style={{ position: 'absolute', inset: 0, zIndex: 10, pointerEvents: 'none', fontFamily: TEXT_FONT }}>
        <style>{CSS}{PHONE_CSS}</style>
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 50%, transparent 55%, rgba(0,0,0,0.6) 100%)' }} />
        {/* la moneta del lancio sta sotto la carta aperta e i cassetti */}
        <Coin />
        <PhoneHUD />
        <div style={{ pointerEvents: 'auto' }}>
          {room ? <OnlinePanel param={room} /> : !match && <StartPanel />}
          <CoinEggPopup />
          {match && <GameOver />}
        </div>
        {rotate && <RotateHint />}
      </div>
    );
  }
  return (
    <div className="fate-root" style={{ position: 'absolute', inset: 0, zIndex: 10, pointerEvents: 'none', fontFamily: TEXT_FONT }}>
      <style>{CSS}</style>
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 55%, transparent 45%, rgba(0,0,0,0.65) 100%)' }} />
      <Preview />
      <div style={{ pointerEvents: 'auto' }}>
        {match && <PlayerBar p={1} align="left" />}
        {match && <PlayerBar p={2} align="right" />}
        {match && <Actions />}
        {match && <Log />}
        {match?.campaign && <CampaignBox />}
        <OnlineStatus className="on-top" />
        <div style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 8, alignItems: 'flex-start', zIndex: 3 }}>
          <AudioSettingsButton buttonStyle={{ width: 32, height: 32 }} />
          {match?.status === 'playing' && (
            <Btn small danger onClick={() => {
              if (online) { if (window.confirm(t('online.abandonQ'))) { closeRoom(); navigate('/lobby'); } return; }
              if (!window.confirm(match.players[2]?.kind === 'ai' ? t('game.abandonAi', { n: signed(rewardFor(match.players[2].difficulty, 'abandon').elo) }) : t('game.abandonQ'))) return;
              claimAiReward(match, 'abandon', { userId: user?.id, refreshProfile });
              leave();
              if (inCampaign) navigate('/mappa');
            }}>{t('game.abandon')}</Btn>
          )}
          {/* su telefono e tablet si può sempre tornare al tavolo per telefono (su un computer non c'è) */}
          {isTouchDevice() && <Btn small primary onClick={() => setFxSettings({ ui: 'phone' })}>{t('phone.toPhone')}</Btn>}
          <Link to={inCampaign ? '/mappa' : '/lobby'}><Btn small>{inCampaign ? t('campaign.mapShort') : t('game.exit')}</Btn></Link>
        </div>
        {notice && match && (
          <div style={{ ...panel, position: 'absolute', bottom: 14, left: '50%', transform: 'translateX(-50%)', padding: '2px 10px', fontSize: 15, color: '#ffc8b8' }}>
            {notice}
          </div>
        )}
        {room ? <OnlinePanel param={room} /> : !match && <StartPanel />}
        <CoinEggPopup />
        {match && <GameOver />}
      </div>
      <Coin />
    </div>
  );
}
