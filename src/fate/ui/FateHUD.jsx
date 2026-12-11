/**
 * fate/ui/FateHUD.jsx — Interfaccia sopra la scena: risorse, Cavalieri, voce del mazziere,
 * pannello dell'incontro aperto, comandi della battaglia, schermata iniziale e finale.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import useFateStore from '../store';
import {
  FATE_CONFIG, TILE_INFO, currentTrial, canAttempt, canDecline, trialAttempt, trialDecline,
  trialContinue, closeNotice, buyFood,
} from '../logic/fate';
import { OUTCOME_LABEL } from '../logic/trials';
import {
  RUN_CONFIG, aliveKnights, catalogCard, currentEvent, chooseEventOption, leaveNode, removeCard,
  healAtShop, upgradeCard, canUpgrade, gameCardFromRack, campRest, campTrain, autoSelectCards,
  starterSelection, attackBlockReason, getEffectiveStats,
} from '../../engine';
import { getUserDecks } from '../../services/decks';

/* ═══════ Stile ═══════ */
const GOLD = '#c9a84c';
const panel = {
  background: 'linear-gradient(180deg, rgba(28,20,14,0.94), rgba(14,10,8,0.94))',
  border: `1px solid ${GOLD}55`, borderRadius: 10, color: '#eadcc0',
  boxShadow: '0 10px 40px rgba(0,0,0,0.6)', fontFamily: 'Georgia, serif',
};
const TYPE_LABEL = { knight: 'Cavaliere', weapon: 'Arma', shield: 'Scudo', item: 'Oggetto', terrain: 'Terreno' };

function Btn({ children, onClick, disabled, primary, danger, small, title }) {
  return (
    <button
      type="button" onClick={onClick} disabled={disabled} title={title}
      style={{
        padding: small ? '4px 10px' : '8px 14px', borderRadius: 6, fontSize: small ? 12 : 14,
        fontFamily: 'Georgia, serif', cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.4 : 1, color: danger ? '#ffb4a8' : '#f4e6c8',
        background: primary ? 'linear-gradient(180deg,#7a5a20,#4a3410)' : 'rgba(40,30,20,0.9)',
        border: `1px solid ${danger ? '#a83232' : primary ? GOLD : `${GOLD}66`}`,
        textAlign: 'left',
      }}
    >
      {children}
    </button>
  );
}

const Title = ({ children }) => (
  <div style={{ color: GOLD, fontSize: 18, letterSpacing: 1, marginBottom: 8, fontWeight: 'bold' }}>{children}</div>
);
const Text = ({ children, italic }) => (
  <p style={{ fontSize: 14, lineHeight: 1.45, margin: '0 0 12px', fontStyle: italic ? 'italic' : 'normal', opacity: 0.92 }}>{children}</p>
);

function cardLine(catalogId, upgrades = 0) {
  const c = catalogCard(catalogId);
  if (!c) return catalogId;
  const v = c.type === 'weapon' ? `ATK +${c.atkBonus + upgrades}` : c.type === 'shield' ? `DEF +${c.defBonus + upgrades}`
    : c.type === 'item' ? `${c.desc} · CU ${Math.max(0, c.cu - upgrades)}` : c.desc;
  return `${c.name}${upgrades ? ` ${'+'.repeat(upgrades)}` : ''} — ${TYPE_LABEL[c.type]}: ${v}`;
}

/* ═══════ Barra superiore e Cavalieri ═══════ */
function Resources({ run }) {
  const items = [
    ['Atto', `${run.act}/${RUN_CONFIG.acts}`],
    ['🍖 Cibo', run.food],
    ['💰 Oro', run.gold],
    ['🃏 Carte', run.rack.length],
    ['❤️ Vite', `${aliveKnights(run).length}/${run.knights.length}`],
  ];
  return (
    <div style={{ ...panel, position: 'absolute', top: 12, left: 12, padding: '8px 12px', display: 'flex', gap: 14, fontSize: 14 }}>
      {items.map(([k, v]) => (
        <div key={k} style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 11, opacity: 0.7 }}>{k}</div>
          <div style={{ fontWeight: 'bold', color: k.includes('Cibo') && run.food === 0 ? '#ff8a7a' : '#f4e6c8' }}>{v}</div>
        </div>
      ))}
    </div>
  );
}

function Knights({ run }) {
  return (
    <div style={{ ...panel, position: 'absolute', top: 80, left: 12, padding: 8, width: 210 }}>
      {run.knights.map((k) => {
        const pct = k.alive ? Math.max(0, Math.min(100, (k.def / k.baseDef) * 100)) : 0;
        return (
          <div key={k.uid} style={{ marginBottom: 6, opacity: k.alive ? 1 : 0.4, fontSize: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 120 }}>{k.alive ? '' : '✝ '}{k.name}</span>
              <span style={{ opacity: 0.75 }}>{k.alive ? `${k.def}/${k.baseDef}` : 'caduto'}</span>
            </div>
            <div style={{ height: 4, background: '#000a', borderRadius: 2 }}>
              <div style={{ height: '100%', width: `${pct}%`, borderRadius: 2, background: pct > 50 ? '#3a9a4a' : pct > 25 ? GOLD : '#b03a2a' }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DealerLine({ text }) {
  const [shown, setShown] = useState('');
  useEffect(() => {
    let i = 0;
    setShown('');
    const id = setInterval(() => { i += 2; setShown(text.slice(0, i)); if (i >= text.length) clearInterval(id); }, 30);
    return () => clearInterval(id);
  }, [text]);
  if (!text) return null;
  return (
    <div style={{
      position: 'absolute', top: 14, left: '50%', transform: 'translateX(-50%)', maxWidth: 520,
      color: '#f0dfb8', fontFamily: 'Georgia, serif', fontStyle: 'italic', fontSize: 17, textAlign: 'center',
      textShadow: '0 2px 8px #000, 0 0 2px #000', pointerEvents: 'none',
    }}>
      «{shown}»
    </div>
  );
}

/* ═══════ Pannello dell'incontro ═══════ */
function EncounterPanel({ run }) {
  const s = useFateStore();
  const { act } = s;
  const [mode, setMode] = useState(null);
  useEffect(() => setMode(null), [run.screen, run.position]);

  const box = (children) => (
    <div style={{ ...panel, position: 'absolute', right: 16, top: 90, width: 360, padding: 16, maxHeight: 'calc(100vh - 120px)', overflowY: 'auto' }}>
      {children}
    </div>
  );

  switch (run.screen) {
    case 'battle': {
      if (s.battle) return null;
      const { enemy } = run.pending;
      return box(<>
        <Title>{TILE_INFO[enemy.kind].icon} {enemy.name}</Title>
        <Text>{TILE_INFO[enemy.kind].label}: 5 Cavalieri e {enemy.cards.length} carte. Tu combatti con {aliveKnights(run).length} Cavalieri e {run.rack.length} carte. Chi inizia lo decide la moneta.</Text>
        <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 12 }}>
          {enemy.knights.map((id, i) => <div key={i}>• {catalogCard(id)?.name} ({catalogCard(id)?.baseAtk}/{catalogCard(id)?.baseDef})</div>)}
        </div>
        <Btn primary onClick={s.enterBattle}>⚔️ Combatti</Btn>
      </>);
    }
    case 'event': {
      const ev = currentEvent(run);
      return box(<>
        <Title>📜 {ev.title}</Title>
        <Text italic>{ev.text}</Text>
        <div style={{ display: 'grid', gap: 8 }}>
          {ev.options.map((o, i) => (
            <Btn key={i} disabled={o.can && !o.can(run)} onClick={() => act(chooseEventOption, i)}>
              <b>{o.label}</b><br /><span style={{ fontSize: 12, opacity: 0.8 }}>{o.desc}</span>
            </Btn>
          ))}
        </div>
      </>);
    }
    case 'fortune': {
      const trial = currentTrial(run);
      const { stage, outcome, text } = run.pending;
      return box(<>
        <Title>🎲 {trial.title}</Title>
        <Text italic>{trial.text}</Text>
        {stage === 'offer' && (<>
          <Text>Sul tavolo: {trial.deck.map((o) => OUTCOME_LABEL[o]).join(', ')}. Se accetti, le carte vengono girate e mescolate: ne sceglierai una.</Text>
          <div style={{ display: 'grid', gap: 8 }}>
            <Btn primary disabled={!canAttempt(run)} onClick={() => act(trialAttempt)}>{trial.attempt}</Btn>
            <Btn disabled={!canDecline(run)} onClick={() => act(trialDecline)}>{trial.decline.label}</Btn>
          </div>
        </>)}
        {stage === 'pick' && <Text>Scegli una delle carte coperte sul tavolo.</Text>}
        {stage === 'result' && (<>
          <Title>{OUTCOME_LABEL[outcome]}</Title>
          <Text>{text}</Text>
          <Btn primary onClick={() => act(trialContinue)}>Continua</Btn>
        </>)}
      </>);
    }
    case 'notice':
      return box(<>
        <Title>{run.pending.title}</Title>
        <Text>{run.pending.text}</Text>
        <Btn primary onClick={() => act(closeNotice)}>Continua</Btn>
      </>);
    case 'reward':
      return box(<>
        <Title>Vittoria!</Title>
        <Text>+{run.pending.gold} oro. Scegli una carta sul tavolo da aggiungere alla Rastrelliera.</Text>
        <div style={{ fontSize: 12, opacity: 0.85, marginBottom: 10 }}>
          {run.pending.options.map((id, i) => <div key={i}>• {cardLine(id)}</div>)}
        </div>
        <Btn onClick={() => s.chooseReward(null)}>Salta la ricompensa</Btn>
      </>);
    case 'shop':
      return box(<>
        <Title>💰 Mercante</Title>
        <Text>Clicca una carta sul tavolo per comprarla.</Text>
        <div style={{ fontSize: 12, opacity: 0.85, marginBottom: 10 }}>
          {run.pending.offers.map((o, i) => <div key={i} style={{ textDecoration: o.sold ? 'line-through' : 'none' }}>• {o.price} oro — {cardLine(o.catalogId)}</div>)}
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          <Btn disabled={run.gold < FATE_CONFIG.shopFood.price || run.food >= FATE_CONFIG.maxFood} onClick={() => act(buyFood)}>
            🍖 +{FATE_CONFIG.shopFood.amount} cibo ({FATE_CONFIG.shopFood.price} oro)
          </Btn>
          <Btn disabled={run.pending.removed || run.gold < RUN_CONFIG.removeCost} onClick={() => setMode(mode === 'remove' ? null : 'remove')}>
            Rimuovi una carta ({RUN_CONFIG.removeCost} oro)
          </Btn>
          <Btn disabled={run.gold < RUN_CONFIG.healCost} onClick={() => setMode(mode === 'heal' ? null : 'heal')}>
            Cura un Cavaliere: +{RUN_CONFIG.healAmount} DEF ({RUN_CONFIG.healCost} oro)
          </Btn>
          {mode === 'remove' && run.rack.map((c) => (
            <Btn small key={c.uid} onClick={() => act(removeCard, c.uid)}>{cardLine(c.catalogId, c.upgrades)}</Btn>
          ))}
          {mode === 'heal' && aliveKnights(run).map((k) => (
            <Btn small key={k.uid} disabled={k.def >= k.baseDef} onClick={() => act(healAtShop, k.uid)}>{k.name} — DEF {k.def}/{k.baseDef}</Btn>
          ))}
          <Btn primary onClick={() => act(leaveNode)}>Riprendi il cammino</Btn>
        </div>
      </>);
    case 'forge':
      return box(<>
        <Title>🔨 Forgia</Title>
        <Text>Migliora una carta: armi e scudi +1, oggetti −1 CU.</Text>
        <div style={{ display: 'grid', gap: 6 }}>
          {run.rack.filter(canUpgrade).map((c) => {
            const next = gameCardFromRack({ ...c, upgrades: c.upgrades + 1 });
            return (
              <Btn small key={c.uid} onClick={() => act(upgradeCard, c.uid)}>
                {cardLine(c.catalogId, c.upgrades)} → {next.type === 'oggetto' ? `CU ${next.cu}` : `+${next.bonus}`}
              </Btn>
            );
          })}
          <Btn primary onClick={() => act(leaveNode)}>Lascia la forgia</Btn>
        </div>
      </>);
    case 'camp':
      return box(<>
        <Title>🔥 Bivacco</Title>
        <Text>Una notte attorno al fuoco. Riposare o allenarsi?</Text>
        <div style={{ display: 'grid', gap: 8 }}>
          <Btn primary onClick={() => act(campRest)}>Riposa: ogni Cavaliere recupera metà della DEF base</Btn>
          <Btn onClick={() => setMode(mode === 'train' ? null : 'train')}>Addestra: un Cavaliere +1 ATK per sempre</Btn>
          {mode === 'train' && aliveKnights(run).map((k) => (
            <Btn small key={k.uid} onClick={() => act(campTrain, k.uid)}>{k.name} — ATK {k.baseAtk}</Btn>
          ))}
        </div>
      </>);
    case 'end':
      return box(<>
        <Title>{run.status === 'won' ? '👑 Il viaggio è compiuto' : '✝ La storia finisce qui'}</Title>
        <Text>
          Battaglie vinte: {run.stats.battles} (élite {run.stats.elites}, boss {run.stats.bosses}).
          Carte ottenute: {run.obtained.length}. Cavalieri caduti: {run.stats.knightsLost}.
        </Text>
        <Btn primary onClick={s.abandon}>Nuovo viaggio</Btn>
      </>);
    default:
      return null;
  }
}

/* ═══════ Battaglia ═══════ */
function BattleHUD() {
  const s = useFateStore();
  const { battle, battleLog, aiBusy, fallen } = s;
  if (!battle) return null;
  const canAct = s.canAct();
  const canAttack = canAct && attackBlockReason(battle, 1) === null;
  const me = battle.p1.activeCard ? getEffectiveStats(battle.p1.activeCard, battle.activeTerrain) : null;
  const blinded = battle.p1.buffs.some((b) => b.id === 'sabbia');

  return (
    <>
      <div style={{ ...panel, position: 'absolute', right: 16, top: '42%', padding: 12, width: 200, display: 'grid', gap: 10 }}>
        <div style={{ textAlign: 'center', fontSize: 14, color: battle.turn === 1 ? '#9ae0a0' : '#ffb4a8' }}>
          {battle.gameOver ? 'Battaglia finita' : battle.turn === 1 ? (fallen ? '…' : 'Il tuo turno') : 'Turno avversario…'}
        </div>
        {me && <div style={{ fontSize: 12, textAlign: 'center', opacity: 0.85 }}>PA disponibili: <b>{me.pa}</b></div>}
        <Btn primary disabled={!canAttack} onClick={s.attack}>{blinded ? '🙈 Accecato' : '⚔️ Attacca'}</Btn>
        <Btn disabled={!canAct} onClick={s.endTurn}>⏭ Fine turno</Btn>
        <div style={{ fontSize: 11, opacity: 0.7, lineHeight: 1.4 }}>
          Clic su una carta: equipaggia.<br />Tasto destro: distruggi (la prima del turno si ripesca).
        </div>
        {aiBusy && <div style={{ fontSize: 11, opacity: 0.6, textAlign: 'center' }}>L'avversario sta giocando…</div>}
      </div>
      <div style={{
        position: 'absolute', left: 12, bottom: 12, width: 300, padding: 10, fontSize: 12, lineHeight: 1.5,
        ...panel, background: 'rgba(10,8,6,0.75)',
      }}>
        {battleLog.slice(-7).map((l, i, arr) => (
          <div key={`${battleLog.length}-${i}`} style={{ opacity: 0.45 + 0.55 * ((i + 1) / arr.length) }}>{l}</div>
        ))}
      </div>
      <div style={{ position: 'absolute', left: '50%', bottom: 10, transform: 'translateX(-50%)', fontSize: 12, color: '#d8c8a8', textShadow: '0 1px 4px #000', display: 'flex', gap: 24 }}>
        <span>Tuoi Cavalieri in riserva: {battle.p1.cardsLeft} · Rastrelliera: {battle.p1.weaponsLeft}</span>
        <span>Avversario: {battle.p2.cardsLeft} Cavalieri · {battle.p2.weaponsLeft} carte</span>
      </div>
      {battle.gameOver && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.45)' }}>
          <div style={{ ...panel, padding: 24, textAlign: 'center', minWidth: 300 }}>
            <div style={{ fontSize: 34, color: battle.outcome === 'win' ? GOLD : '#ff8a7a', marginBottom: 12 }}>
              {battle.outcome === 'win' ? 'VITTORIA' : battle.outcome === 'loss' ? 'SCONFITTA' : 'PAREGGIO'}
            </div>
            <Btn primary onClick={s.finishBattle}>Continua</Btn>
          </div>
        </div>
      )}
    </>
  );
}

/* ═══════ Inizio ═══════ */
function StartPanel({ userId }) {
  const newRun = useFateStore((s) => s.newRun);
  const notice = useFateStore((s) => s.notice);
  const [decks, setDecks] = useState(null);
  useEffect(() => {
    getUserDecks(userId).then((d) => setDecks(d.filter((x) => x.knights?.length === RUN_CONFIG.knights)))
      .catch(() => setDecks([]));
  }, [userId]);

  const start = (deck) => {
    const cards = autoSelectCards(deck.cards ?? []);
    newRun({ knights: deck.knights, cards, deckName: deck.name });
  };

  return (
    <div style={{ ...panel, position: 'absolute', right: 16, top: 90, width: 380, padding: 18 }}>
      <Title>Un nuovo viaggio</Title>
      <Text>
        Porti 5 Cavalieri (le tue vite) e {RUN_CONFIG.startingCards} carte. Muovi la pedina sulle carte del tavolo:
        ogni passo costa 1 cibo. Tre atti, un boss alla fine di ognuno. Gli avversari hanno sempre 5 Cavalieri.
      </Text>
      {notice && <Text>⚠️ {notice}</Text>}
      {decks === null && <Text>Caricamento dei mazzi…</Text>}
      <div style={{ display: 'grid', gap: 8 }}>
        {decks?.map((d) => (
          <Btn key={d.id} disabled={(d.cards?.length ?? 0) < RUN_CONFIG.startingCards} onClick={() => start(d)}>
            Mazzo «{d.name}» ({d.cards?.length ?? 0} carte)
          </Btn>
        ))}
        <Btn primary onClick={() => newRun({ ...starterSelection(), deckName: 'Mazzo casuale' })}>Parti con un mazzo casuale</Btn>
      </div>
    </div>
  );
}

/* ═══════ HUD completo ═══════ */
export default function FateHUD() {
  const s = useFateStore();
  const { run, battle, dealerLine, notice, userId } = s;
  const [showRack, setShowRack] = useState(false);

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {/* vignettatura */}
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 55%, transparent 45%, rgba(0,0,0,0.65) 100%)' }} />
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        <DealerLine text={dealerLine} />
      </div>
      <div style={{ pointerEvents: 'auto' }}>
        {run && <Resources run={run} />}
        {run && <Knights run={run} />}
        <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 8 }}>
          {run && <Btn small onClick={() => setShowRack(!showRack)}>{showRack ? 'Chiudi' : 'Rastrelliera'}</Btn>}
          {run && run.status === 'active' && (
            <Btn small danger onClick={() => { if (window.confirm('Abbandonare il viaggio? I progressi andranno persi.')) s.abandon(); }}>Abbandona</Btn>
          )}
          <Link to="/lobby"><Btn small>Esci</Btn></Link>
        </div>
        {!run && <StartPanel userId={userId} />}
        {run && !battle && <EncounterPanel run={run} />}
        {run && <BattleHUD />}
        {run && run.screen === 'map' && !battle && (
          <div style={{ position: 'absolute', bottom: 14, left: '50%', transform: 'translateX(-50%)', fontSize: 13, color: '#e8d8b8', textShadow: '0 1px 4px #000' }}>
            Clicca una carta illuminata accanto alla pedina per avanzare (−1 cibo{run.food === 0 ? ': senza cibo i Cavalieri patiscono la fame' : ''}).
          </div>
        )}
        {notice && run && (
          <div style={{ ...panel, position: 'absolute', bottom: 44, left: '50%', transform: 'translateX(-50%)', padding: '6px 12px', fontSize: 13, color: '#ffc8b8' }}>
            {notice}
          </div>
        )}
        {showRack && run && (
          <div style={{ ...panel, position: 'absolute', left: 240, top: 80, width: 420, maxHeight: '70vh', overflowY: 'auto', padding: 12, fontSize: 12 }}>
            <Title>Rastrelliera ({run.rack.length})</Title>
            {run.rack.map((c) => <div key={c.uid}>• {cardLine(c.catalogId, c.upgrades)}</div>)}
          </div>
        )}
      </div>
    </div>
  );
}
