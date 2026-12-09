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
import { getUserDecks } from '../../services/decks';
import { getSelectedDeck, setSelectedDeck, resolveSelectedDeck } from '../../services/deckTools';
import { isValidDeck } from '../logic/players';
import { DIFFICULTIES, DIFFICULTY_IDS, DEFAULT_DIFFICULTY, difficultyOf, rewardFor } from '../logic/difficulty';
import { EQUIP_DECK_SIZE, KNIGHTS_PER_PLAYER, DECK_TOTAL } from '../../engine/rules';
import { recordAiMatchResult } from '../../services/elo';
import { useAuth } from '../../context/AuthContext';
import useCampaign, { creditNormalWin } from '../../campaign/store';
import { territory } from '../../campaign/engine';
import { getLang } from '../../i18n';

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
@keyframes fate-coin { 0% { transform: rotateY(0) scale(0.6) } 70% { transform: rotateY(1440deg) scale(1.1) } 100% { transform: rotateY(1800deg) scale(1) } }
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
function PlayerBar({ p, align }) {
  const match = useMatchStore((s) => s.match);
  const side = match.battle[p === 1 ? 'p1' : 'p2'];
  const player = match.players[p];
  const k = side.activeCard;
  const st = k ? getEffectiveStats(k, match.battle.activeTerrain) : null;
  const total = 5;
  const lost = total - side.cardsLeft - (k ? 1 : 0);
  const active = match.status === 'playing' && match.battle.turn === p;
  return (
    <div style={{
      ...panel, ...(active ? panelActive : null), position: 'absolute', top: 10, [align]: 10, padding: '4px 8px', minWidth: 230,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'baseline' }}>
        <b style={{ fontFamily: TITLE_FONT, fontSize: 15, letterSpacing: 0.5, color: p === 1 ? '#f4e6c8' : '#ffb4a8' }}>{player.name}</b>
        <span style={{ fontSize: 12, fontStyle: 'italic', opacity: 0.7 }}>{player.kind === 'ai' ? t('game.kindAi') : player.kind === 'remote' ? t('game.kindOnline') : t('game.kindYou')}</span>
      </div>
      <Divider />
      <div style={{ display: 'flex', gap: 4, margin: '6px 0' }} title={t('game.knightsTitle')}>
        {Array.from({ length: total }, (_, i) => {
          const isLost = i < lost;
          const isField = !isLost && i === lost && k;
          return (
            <span key={i} style={{
              width: 16, height: 22, borderRadius: 3, border: `1px solid ${GOLD}88`,
              background: isLost ? '#2a0a0a' : isField ? GOLD : '#4a3a28', opacity: isLost ? 0.5 : 1,
              fontSize: 10, textAlign: 'center', lineHeight: '20px',
            }}>{isLost ? '✝' : ''}</span>
          );
        })}
      </div>
      {k && (
        <div style={{ fontSize: 13 }}>
          {k.name} — <span style={{ color: '#ff8a7a' }}>{S('atk')} {st.atk}</span> · <span style={{ color: '#8ae09a' }}>{S('def')} {st.def}</span> · <span style={{ color: '#f2c94c' }}>{S('pa')} {st.pa}</span>
        </div>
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
    <div style={{ ...panel, position: 'absolute', right: 10, bottom: 10, padding: '6px 8px', width: 186, display: 'grid', gap: 8, justifyItems: 'center' }}>
      <div style={{ fontFamily: TITLE_FONT, fontSize: 13, letterSpacing: 0.5, color: b.turn === 1 ? '#b8e0a0' : '#ffb4a8', textAlign: 'center' }}>{turnLabel}</div>
      <button
        type="button" className="fate-btn" onClick={() => s.command({ type: 'attack' })} disabled={!canAttack}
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
      <div style={{ fontSize: 12, fontStyle: 'italic', opacity: 0.7, lineHeight: 1.3, textAlign: 'center' }}>
        {t('game.controls')}
      </div>
      {aiBusy && <div style={{ fontSize: 12, fontStyle: 'italic', opacity: 0.6 }}>{t('game.thinking')}</div>}
    </div>
  );
}

function Log() {
  const log = useMatchStore((s) => s.log);
  return (
    <div style={{ ...panel, position: 'absolute', left: 10, bottom: 10, width: 300, padding: '4px 8px', fontSize: 13.5, lineHeight: 1.45, background: 'rgba(10,8,6,0.78) padding-box' }}>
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
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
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
      <div style={{ ...panel, padding: 26, textAlign: 'center', minWidth: 320 }}>
        <div style={{ fontFamily: TITLE_FONT, fontWeight: 700, fontSize: 38, color: m.outcome === 'win' ? GOLD : '#ff8a7a', marginBottom: 6, letterSpacing: 4 }}>{label}</div>
        <Divider />
        <div style={{ fontSize: 13, opacity: 0.8, marginBottom: 8 }}>{t('game.versus', { a: m.players[1].name, b: m.players[2].name, n: m.history.length })}</div>
        {m.players[2]?.kind === 'ai' && (
          <div style={{ fontSize: 16, marginBottom: 16 }}>
            {t('game.aiLabel', { name: diff.label })} <RewardLine reward={reward} />
            {!user && <div style={{ fontSize: 11, opacity: 0.6 }}>{t('game.loginToSave')}</div>}
          </div>
        )}
        {m.campaign ? (
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <Btn primary onClick={() => { s.leave(); navigate('/mappa'); }}>{t('campaign.backToMap')}</Btn>
          </div>
        ) : (
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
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
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, margin: '4px 0 10px' }}>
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
            <div style={{ fontSize: 13, marginTop: 3, whiteSpace: 'nowrap' }}><RewardLine reward={win} /></div>
            <div style={{ fontSize: 11, opacity: 0.75, whiteSpace: 'nowrap' }}>{t('game.ifLose', { n: signed(loss.elo) })}</div>
          </button>
        );
      })}
    </div>
  );
}

function StartPanel() {
  const userId = useMatchStore((s) => s.userId);
  const start = useMatchStore((s) => s.start);
  const [decks, setDecks] = useState(null);
  const [difficulty, setDifficulty] = useState(loadDifficulty);
  useEffect(() => {
    getUserDecks(userId).then((d) => {
      const all = d ?? [];
      /* il mazzo scelto nel Deck Builder (versione salvata più recente) va in cima */
      const sel = resolveSelectedDeck(getSelectedDeck(userId), all);
      const valid = all.filter((x) => isValidDeck({ knights: x.knights, cards: x.cards }));
      if (sel && isValidDeck(sel)) {
        const rest = valid.filter((x) => x.id !== sel.id || !sel.id);
        setDecks([{ ...sel, id: sel.id ?? 'selected', selected: true }, ...rest]);
      } else setDecks(valid);
    }).catch(() => setDecks([]));
  }, [userId]);
  const pickDifficulty = (id) => {
    setDifficulty(id);
    try { localStorage.setItem(DIFF_KEY, id); } catch { /* niente */ }
  };
  const playDeck = (d) => {
    setSelectedDeck(userId, d.id === 'selected' ? { ...d, id: null } : d);
    start({ deck: { knights: d.knights, cards: d.cards }, deckName: d.name, difficulty });
  };
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ ...panel, width: 470, padding: '12px 16px' }}>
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
        </div>
        {decks?.length === 0 && <p style={{ fontSize: 11, opacity: 0.6, marginTop: 10 }}>{t('game.noDecks', { k: KNIGHTS_PER_PLAYER, c: EQUIP_DECK_SIZE, total: DECK_TOTAL })}</p>}
      </div>
    </div>
  );
}

/* ═══════ Audio: generale e per categoria (salvato nel browser) ═══════ */
/* ═══════ HUD completo ═══════ */
export default function MatchHUD() {
  const match = useMatchStore((s) => s.match);
  const notice = useMatchStore((s) => s.notice);
  const leave = useMatchStore((s) => s.leave);
  const { user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const inCampaign = !!match?.campaign;
  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => useMatchStore.setState({ notice: null }), 2600);
    return () => clearTimeout(id);
  }, [notice]);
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
        <div style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <AudioSettingsButton buttonStyle={{ width: 32, height: 32 }} />
          {match?.status === 'playing' && (
            <Btn small danger onClick={() => {
              if (!window.confirm(match.players[2]?.kind === 'ai' ? t('game.abandonAi', { n: signed(rewardFor(match.players[2].difficulty, 'abandon').elo) }) : t('game.abandonQ'))) return;
              claimAiReward(match, 'abandon', { userId: user?.id, refreshProfile });
              leave();
              if (inCampaign) navigate('/mappa');
            }}>{t('game.abandon')}</Btn>
          )}
          <Link to={inCampaign ? '/mappa' : '/lobby'}><Btn small>{inCampaign ? t('campaign.mapShort') : t('game.exit')}</Btn></Link>
        </div>
        {notice && match && (
          <div style={{ ...panel, position: 'absolute', bottom: 14, left: '50%', transform: 'translateX(-50%)', padding: '2px 10px', fontSize: 15, color: '#ffc8b8' }}>
            {notice}
          </div>
        )}
        {!match && <StartPanel />}
        {match && <GameOver />}
      </div>
      <Coin />
    </div>
  );
}
