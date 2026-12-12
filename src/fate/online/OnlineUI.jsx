/**
 * fate/online/OnlineUI.jsx — Schermate della partita online sul tavolo (PC e telefono):
 * scelta del mazzo, stanza in attesa con codice e link, stato del collegamento e timer, fine partita.
 */
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import useMatchStore from '../match/matchStore';
import { useMyDecks } from '../ui/useMyDecks';
import { randomCatalogDeck } from '../logic/players';
import { play } from '../audio/fateAudio';
import { isTouchDevice } from '../ui/device';
import useRoom, { createRoom, joinRoom, closeRoom, askRematch, roomsAvailable, TURN_S } from './room';
import { parseCode } from './code';
import { t } from '../../i18n';

const O = (k, vars) => t(`online.${k}`, vars);
const TITLE = '"Cinzel", Georgia, serif';
const GOLD = '#c9a84c';

/** Indirizzo da mandare all'amico */
export const inviteLink = (code) => `${window.location.origin}/fate?room=${code}`;

const CSS = `
.on-wrap { position: absolute; inset: 0; z-index: 2; display: flex; align-items: center; justify-content: center; pointer-events: none; padding: 12px; box-sizing: border-box; }
.on-panel { pointer-events: auto; width: min(460px, 100%); max-height: 88%; overflow: auto; box-sizing: border-box; padding: 18px 18px 20px; color: #eadcc0; text-align: center;
  background: linear-gradient(180deg, rgba(26,18,13,.96), rgba(12,9,7,.96)); border: 1px solid rgba(201,168,76,.5); border-radius: 14px; box-shadow: 0 20px 60px rgba(0,0,0,.7); }
.on-panel h2 { font: 700 21px ${TITLE}; letter-spacing: .05em; color: ${GOLD}; margin: 0 0 6px; }
.on-panel p { font-size: 15.5px; line-height: 1.45; margin: 6px 0 12px; }
.on-small { font-size: 13.5px !important; opacity: .78; }
.on-btn { display: block; width: 100%; min-height: 46px; padding: 8px 14px; border-radius: 10px; font: 700 13px ${TITLE}; letter-spacing: .06em; color: #f4e6c8;
  background: rgba(34,25,18,.92); border: 1px solid rgba(201,168,76,.45); transition: filter .15s; }
.on-btn.primary { background: linear-gradient(180deg, #6a4a1a, #3a2810); border-color: #e2c06a; }
.on-btn.danger { color: #ffb4a8; border-color: rgba(176,64,48,.7); }
.on-btn:hover:not(:disabled) { filter: brightness(1.18); }
.on-btn:disabled { opacity: .45; }
.on-stack { display: grid; gap: 8px; }
.on-code { font: 700 clamp(30px, 10vw, 44px) ${TITLE}; letter-spacing: .2em; padding-left: .2em; color: #ffe9a8; margin: 4px 0 10px; user-select: all; }
.on-link { width: 100%; box-sizing: border-box; padding: 10px; border-radius: 8px; border: 1px solid rgba(201,168,76,.3); background: rgba(0,0,0,.4); color: #d8c8a4; font: 13px monospace; text-align: center; margin-bottom: 10px; }
.on-check { display: flex; align-items: center; gap: 10px; justify-content: center; min-height: 44px; font-size: 15px; }
.on-check input { width: 20px; height: 20px; accent-color: ${GOLD}; }
.on-dots::after { content: ''; animation: on-dots 1.5s steps(4) infinite; display: inline-block; width: 1.2em; text-align: left; }
@keyframes on-dots { 0% { content: '' } 25% { content: '.' } 50% { content: '..' } 75% { content: '...' } }
.on-bar { display: inline-flex; align-items: center; gap: 8px; max-width: 100%; box-sizing: border-box; padding: 4px 12px; border-radius: 999px; font-size: 13.5px; line-height: 1.25; color: #eadcc0; background: rgba(10,8,6,.86); border: 1px solid rgba(201,168,76,.4); }
.on-bar.warn { color: #ffd0c0; border-color: rgba(220,90,70,.75); }
.on-bar b { font: 700 13px ${TITLE}; font-variant-numeric: tabular-nums; }
.on-top { position: absolute; top: 58px; left: 50%; transform: translateX(-50%); pointer-events: none; white-space: nowrap; }
@media (prefers-reduced-motion: reduce) { .on-dots::after { animation: none; content: '...'; } }
`;

const Btn = ({ kind = '', onClick, ...rest }) => (
  <button type="button" className={`on-btn ${kind}`} onClick={(e) => { play('click'); onClick?.(e); }} {...rest} />
);

/* ═══════ Mazzo, poi crea o entra ═══════ */
function DeckChoice({ code }) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [, setParams] = useSearchParams();
  const decks = useMyDecks(user?.id);
  const [timer, setTimer] = useState(false);
  const creating = !code;
  const go = (deck) => {
    const name = profile?.username ?? user?.user_metadata?.full_name ?? '';
    if (creating) setParams({ room: createRoom({ userId: user?.id, name, deck, timer }) }, { replace: true });
    else joinRoom({ code, userId: user?.id, name, deck });
  };
  return (
    <div className="on-panel">
      <h2>{creating ? O('createTitle') : O('joinTitle', { code })}</h2>
      <p>{O('pickDeck')}</p>
      {creating && (
        <label className="on-check">
          <input type="checkbox" checked={timer} onChange={(e) => setTimer(e.target.checked)} />
          {O('timerOption', { n: TURN_S })}
        </label>
      )}
      <div className="on-stack">
        {decks === null && <p className="on-small">{t('game.loadingDecks')}</p>}
        {decks?.map((d, i) => (
          <Btn key={d.id} kind={i === 0 ? 'primary' : ''} onClick={() => go({ knights: d.knights, cards: d.cards })}>
            {d.name || t('deck.unnamed')}{d.selected ? t('game.selected') : ''}
          </Btn>
        ))}
        {decks && <Btn kind={decks.length ? '' : 'primary'} onClick={() => go(randomCatalogDeck())}>{O('randomDeck')}</Btn>}
        <Btn onClick={() => navigate('/lobby')}>{t('phone.exitLobby')}</Btn>
      </div>
      <p className="on-small" style={{ margin: '12px 0 0' }}>{O('friendly')}</p>
    </div>
  );
}

/* ═══════ L'host aspetta l'amico ═══════ */
function Waiting() {
  const code = useRoom((s) => s.code);
  const joined = useRoom((s) => s.joined);
  const [copied, setCopied] = useState(null);
  const link = inviteLink(code);
  const exit = useExit();
  const canShare = isTouchDevice() && typeof navigator.share === 'function';      // sul PC basta copiare il link
  useEffect(() => { if (!copied) return undefined; const id = setTimeout(() => setCopied(null), 2200); return () => clearTimeout(id); }, [copied]);
  const copy = async (what, text) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); } catch { setCopied('fail'); }
  };
  return (
    <div className="on-panel">
      <h2>{O('yourRoom')}</h2>
      <p className="on-small" style={{ marginBottom: 0 }}>{O('codeLabel')}</p>
      <div className="on-code" data-testid="room-code">{code}</div>
      <input className="on-link" readOnly value={link} aria-label={O('linkLabel')} onFocus={(e) => e.target.select()} />
      <div className="on-stack">
        {canShare && (
          <Btn kind="primary" onClick={() => navigator.share({ title: 'Armors & Weapons', text: O('shareText', { code }), url: link }).catch(() => {})}>{O('share')}</Btn>
        )}
        <Btn kind={canShare ? '' : 'primary'} onClick={() => copy('link', link)}>{copied === 'link' ? O('copied') : O('copyLink')}</Btn>
        <Btn onClick={() => copy('code', code)}>{copied === 'code' ? O('copied') : O('copyCode')}</Btn>
      </div>
      {copied === 'fail' && <p className="on-small">{O('copyFail')}</p>}
      <p className="on-dots" role="status">{joined ? O('waitingFriend') : O('connecting')}</p>
      <p className="on-small">{O('keepOpen')}</p>
      <Btn kind="danger" onClick={exit}>{O('closeRoom')}</Btn>
    </div>
  );
}

function useExit() {
  const navigate = useNavigate();
  return () => { closeRoom(); navigate('/lobby'); };
}

/* ═══════ Messaggi dell'ospite (o della stanza aperta due volte) ═══════ */
function Message({ title, body, dots }) {
  const exit = useExit();
  return (
    <div className="on-panel" role="status">
      <h2>{title}</h2>
      <p className={dots ? 'on-dots' : ''}>{body}</p>
      <Btn onClick={exit}>{t('phone.exitLobby')}</Btn>
    </div>
  );
}

/** Quando non c'è ancora la partita. `param`: valore di ?room= nell'indirizzo ("new" oppure un codice) */
export function OnlinePanel({ param }) {
  const phase = useRoom((s) => s.phase);
  const slow = useRoom((s) => s.slow);
  const joined = useRoom((s) => s.joined);
  const hasMatch = useMatchStore((s) => !!s.match);
  const navigate = useNavigate();
  const code = parseCode(param);
  let body = null;
  if (!roomsAvailable()) body = <Message title={O('title')} body={O('unavailable')} />;
  else if (phase === 'elsewhere') {
    body = <div className="on-panel"><h2>{O('elsewhereTitle')}</h2><p>{O('elsewhere')}</p><Btn onClick={() => navigate('/lobby')}>{t('phone.exitLobby')}</Btn></div>;
  } else if (hasMatch) return null;
  else if (phase === 'waiting') body = <Waiting />;
  else if (phase === 'full') body = <Message title={O('fullTitle')} body={O('full')} />;
  else if (phase === 'joining') body = <Message title={O('joiningTitle')} body={slow ? O('slow') : joined ? O('joining') : O('connecting')} dots={!slow} />;
  else if (phase === 'playing') return null;
  else if (param !== 'new' && !code) body = <div className="on-panel"><h2>{O('badCodeTitle')}</h2><p>{O('badCode')}</p><Btn onClick={() => navigate('/lobby')}>{t('phone.exitLobby')}</Btn></div>;
  else body = <DeckChoice code={param === 'new' ? null : code} />;
  return <div className="on-wrap"><style>{CSS}</style>{body}</div>;
}

/** Striscia con timer di turno e collegamento; niente da dire = non si vede */
export function OnlineStatus({ className = '' }) {
  const r = useRoom();
  const match = useMatchStore((s) => s.match);
  const online = useMatchStore((s) => s.online);
  if (!online || match?.status !== 'playing' || r.phase !== 'playing') return null;
  let body = null;
  let warn = true;
  if (!r.joined) body = <span className="on-dots">{O('reconnecting')}</span>;
  else if (!r.foeOnline && r.countdown != null) body = <>{O('foeGone', { name: r.foe })} <b>{r.countdown}s</b></>;
  else if (!r.foeOnline) body = <span className="on-dots">{O('lookingFor', { name: r.foe })}</span>;
  else if (r.timer && r.turnLeft != null) {
    warn = r.turnLeft <= 15;
    body = <>{match.battle.turn === 1 ? O('yourTime') : O('foeTime', { name: r.foe })} <b>{Math.floor(r.turnLeft / 60)}:{String(r.turnLeft % 60).padStart(2, '0')}</b></>;
  }
  if (!body) return null;
  return <div className={className} role="status"><style>{CSS}</style><div className={`on-bar${warn ? ' warn' : ''}`}>{body}</div></div>;
}

/** Pulsanti di fine partita */
export function OnlineOver() {
  const { foeLeft, foeOnline, wantRematch, foeWantsRematch, foe } = useRoom();
  const match = useMatchStore((s) => s.match);
  const exit = useExit();
  const gone = foeLeft || !foeOnline;
  return (
    <div style={{ width: 'min(340px, 84vw)', margin: '0 auto' }}>
      <style>{CSS}</style>
      {match.endReason && (
        <p style={{ margin: '0 0 12px', fontSize: 15 }}>
          {O(`${match.endReason}${match.outcome === 'win' ? 'Win' : 'Loss'}`, { name: foe })}
        </p>
      )}
      <div className="on-stack">
        <Btn kind="primary" disabled={gone || wantRematch} onClick={askRematch}>{wantRematch && !gone ? O('rematchWait') : t('game.rematch')}</Btn>
        <Btn onClick={exit}>{t('phone.exitLobby')}</Btn>
      </div>
      <p className="on-small" role="status" style={{ margin: '10px 0 0' }}>
        {gone ? O('foeLeft', { name: foe }) : foeWantsRematch && !wantRematch ? O('foeRematch', { name: foe }) : O('friendly')}
      </p>
    </div>
  );
}
