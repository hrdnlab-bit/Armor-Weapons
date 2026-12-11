/**
 * Map.jsx — Run roguelike: scelta del mazzo, mappa a 3 atti e nodi (/map).
 * La logica è nel motore (src/engine/run); qui solo interfaccia e salvataggio (localStorage).
 * Le battaglie si giocano sul tavolo 3D: /dev-game?run=1, che a fine partita torna qui.
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import { useAuth } from '../context/AuthContext';
import { getUserDecks } from '../services/decks';
import { addCardsToCollection } from '../services/collection';
import { loadRun, saveRun, clearRun } from '../services/runStorage';
import { t, tRich } from '../i18n';
import { useSeo } from '../i18n/Seo';
import GameIcon from '../components/GameIcon';
import {
  RUN_CONFIG, NODE_INFO, createRun, availableNodes, chooseNode, chooseReward, chooseEventOption,
  currentEvent, buyOffer, removeCard, healAtShop, upgradeCard, canUpgrade, gameCardFromRack,
  campRest, campTrain, leaveNode, aliveKnights, catalogCard, autoSelectCards, starterSelection,
} from '../engine';

const GOLD = '#c9a84c';
const TYPE_LABEL = (type) => t(`types.${type}.one`);
const S = (k) => t(`stats.${k}`);   // ATK, DEF, PA/AP, CU/UC

const REASON_VARS = { max: RUN_CONFIG.maxRack, min: RUN_CONFIG.minRack, knights: RUN_CONFIG.knights, cards: RUN_CONFIG.startingCards };
const reasonText = (reason) => {
  const txt = t(`map.reasons.${reason}`, REASON_VARS);
  return txt.startsWith('map.reasons.') ? t('map.notPossible', { reason }) : txt;
};

/* ═══════ Piccoli componenti ═══════ */
function Panel({ title, children, className = '' }) {
  return (
    <div className={`bg-fantasy-card border border-fantasy-border rounded-lg p-4 ${className}`}>
      {title && <h3 className="font-display text-fantasy-gold tracking-widest uppercase text-sm mb-3">{title}</h3>}
      {children}
    </div>
  );
}

function Btn({ children, onClick, disabled, variant = 'default', className = '' }) {
  const styles = {
    default: 'border-fantasy-gold/60 text-fantasy-gold-light hover:bg-fantasy-gold/10',
    primary: 'border-fantasy-gold bg-fantasy-gold/20 text-white hover:bg-fantasy-gold/30',
    danger: 'border-fantasy-red/70 text-red-300 hover:bg-fantasy-red/20',
  };
  return (
    <button
      type="button" onClick={onClick} disabled={disabled}
      className={`px-3 py-1.5 rounded border text-sm transition disabled:opacity-35 disabled:cursor-not-allowed ${styles[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

function cardStat(c, upgrades = 0) {
  if (!c) return '';
  if (c.type === 'knight') return `${S('atk')} ${c.baseAtk} · ${S('def')} ${c.baseDef} · ${S('pa')} ${c.basePa}`;
  if (c.type === 'weapon') return `${S('atk')} +${c.atkBonus + upgrades} · ${S('cu')} ${c.cu}`;
  if (c.type === 'shield') return `${S('def')} +${c.defBonus + upgrades} · ${S('cu')} ${c.cu}`;
  if (c.type === 'item') return `${c.desc} · ${S('cu')} ${Math.max(0, c.cu - upgrades)}`;
  return c.desc;
}

function CardTile({ catalogId, upgrades = 0, onClick, selected, footer, disabled }) {
  const c = catalogCard(catalogId);
  if (!c) return null;
  return (
    <div
      onClick={disabled ? undefined : onClick}
      className={`rounded border p-2 text-left text-xs bg-black/30 transition ${onClick && !disabled ? 'cursor-pointer hover:bg-white/5' : ''} ${disabled ? 'opacity-40' : ''}`}
      style={{ borderColor: selected ? GOLD : `${c.rarity.color}88`, boxShadow: selected ? `0 0 0 1px ${GOLD}` : 'none' }}
    >
      <div className="flex justify-between gap-2">
        <span className="font-semibold text-white">{c.name}{upgrades ? ` ${'+'.repeat(upgrades)}` : ''}</span>
        <span style={{ color: c.rarity.color }}>{c.rarity.label}</span>
      </div>
      <div className="text-fantasy-silver mt-0.5">{TYPE_LABEL(c.type)} — {cardStat(c, upgrades)}</div>
      {footer && <div className="mt-1">{footer}</div>}
    </div>
  );
}

function KnightBar({ k, onClick, action }) {
  const pct = Math.max(0, Math.min(100, (k.def / k.baseDef) * 100));
  return (
    <div
      onClick={k.alive ? onClick : undefined}
      className={`rounded border p-2 text-xs ${k.alive ? 'border-fantasy-border bg-black/30' : 'border-red-900/50 bg-red-950/20 opacity-50'} ${onClick && k.alive ? 'cursor-pointer hover:border-fantasy-gold' : ''}`}
    >
      <div className="flex justify-between gap-2">
        <span className="font-semibold text-white truncate">{k.alive ? '' : '✝ '}{k.name}</span>
        <span className="text-fantasy-silver whitespace-nowrap">{S('atk')} {k.baseAtk} · {S('pa')} {k.basePa}</span>
      </div>
      <div className="mt-1 h-2 rounded bg-black/60 overflow-hidden">
        <div className="h-full" style={{ width: `${k.alive ? pct : 0}%`, background: pct > 50 ? '#2a8a3a' : pct > 25 ? '#c9a84c' : '#a83232' }} />
      </div>
      <div className="mt-0.5 text-fantasy-silver">{k.alive ? `${S('def')} ${k.def}/${k.baseDef}` : t('map.fallen')}{action ? ` — ${action}` : ''}</div>
    </div>
  );
}

/* ═══════ Mappa ═══════ */
function MapView({ run, onChoose }) {
  const act = run.map.acts[run.act - 1];
  const R = act.rows.length;
  const C = RUN_CONFIG.cols;
  const W = 420, ROW_H = 74, PAD = 34;
  const H = (R + 1) * ROW_H + PAD;
  const pos = (n) => ({ x: ((n.col + 0.5) / C) * W, y: H - PAD / 2 - ROW_H / 2 - n.row * ROW_H });
  const nodes = [...act.rows.flat(), act.bossId].map((id) => run.map.nodes[id]);
  const reachable = new Set(availableNodes(run));
  const visited = new Set(run.visited);

  return (
    <div className="relative mx-auto" style={{ width: W, height: H }}>
      <svg width={W} height={H} className="absolute inset-0">
        {nodes.flatMap((n) => n.next.map((nid) => {
          const a = pos(n), b = pos(run.map.nodes[nid]);
          const walked = visited.has(n.id) && visited.has(nid);
          return (
            <line key={`${n.id}-${nid}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={walked ? GOLD : '#3a3a4a'} strokeWidth={walked ? 3 : 1.5} strokeDasharray={walked ? '' : '4 4'} />
          );
        }))}
      </svg>
      {nodes.map((n) => {
        const p = pos(n);
        const info = NODE_INFO[n.type];
        const can = reachable.has(n.id);
        const here = run.position === n.id;
        const size = n.type === 'boss' ? 56 : 42;
        return (
          <button
            key={n.id} type="button" title={info.label} disabled={!can}
            onClick={() => onChoose(n.id)}
            className="absolute flex items-center justify-center rounded-full border-2 transition"
            style={{
              left: p.x - size / 2, top: p.y - size / 2, width: size, height: size,
              fontSize: n.type === 'boss' ? 26 : 19,
              background: here ? '#3a2f10' : visited.has(n.id) ? '#1d1d28' : '#12121a',
              borderColor: can ? GOLD : here ? GOLD : visited.has(n.id) ? '#6a5a2a' : '#2a2a3a',
              boxShadow: can ? `0 0 12px ${GOLD}99` : 'none',
              opacity: can || visited.has(n.id) || here ? 1 : 0.55,
              cursor: can ? 'pointer' : 'default',
              animation: can ? 'aw-pulse 1.6s ease-in-out infinite' : 'none',
            }}
          >
            <GameIcon name={info.icon} size={n.type === 'boss' ? 28 : 20} />
          </button>
        );
      })}
      <style>{'@keyframes aw-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}'}</style>
    </div>
  );
}

/* ═══════ Nuova run ═══════ */
function NewRun({ userId, onStart }) {
  const [decks, setDecks] = useState(null);
  const [deckId, setDeckId] = useState(null);
  const [picked, setPicked] = useState([]);   // indici delle carte del mazzo scelte

  useEffect(() => {
    getUserDecks(userId).then((d) => setDecks(d.filter((x) => x.knights?.length === RUN_CONFIG.knights)));
  }, [userId]);

  const deck = decks?.find((d) => d.id === deckId);
  const cards = useMemo(
    () => (deck?.cards ?? []).filter((id) => ['weapon', 'shield', 'item', 'terrain'].includes(catalogCard(id)?.type)),
    [deck],
  );

  const selectDeck = (d) => {
    setDeckId(d.id);
    const auto = autoSelectCards(d.cards);
    /* indici corrispondenti alla scelta automatica */
    const used = new Set();
    const validCards = d.cards.filter((id) => ['weapon', 'shield', 'item', 'terrain'].includes(catalogCard(id)?.type));
    setPicked(auto.map((id) => {
      const i = validCards.findIndex((x, j) => x === id && !used.has(j));
      used.add(i);
      return i;
    }));
  };

  const toggle = (i) => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i)
    : p.length < RUN_CONFIG.startingCards ? [...p, i] : p));

  const start = () => onStart({ knights: deck.knights, cards: picked.map((i) => cards[i]), deckName: deck.name });
  const startRandom = () => onStart({ ...starterSelection(), deckName: t('map.randomDeck') });

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <Panel title={t('map.newRun')}>
        <p className="text-sm text-fantasy-silver">
          {tRich('map.intro', {
            knights: <b className="text-white">{t('map.nKnights', { n: RUN_CONFIG.knights })}</b>,
            cards: <b className="text-white">{t('map.nCards', { n: RUN_CONFIG.startingCards })}</b>,
          })}
        </p>
      </Panel>

      <Panel title={t('map.pickDeck')}>
        {decks === null && <p className="text-sm text-fantasy-silver">{t('map.loadingDecks')}</p>}
        {decks?.length === 0 && (
          <p className="text-sm text-fantasy-silver">{t('map.noDecks')}</p>
        )}
        <div className="flex flex-wrap gap-2">
          {decks?.map((d) => (
            <Btn key={d.id} variant={d.id === deckId ? 'primary' : 'default'} onClick={() => selectDeck(d)}>
              {t('map.deckBtn', { name: d.name, n: d.cards?.length ?? 0 })}
            </Btn>
          ))}
          <Btn onClick={startRandom}>{t('map.startRandom')}</Btn>
        </div>
      </Panel>

      {deck && (
        <>
          <Panel title={t('map.knights')}>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              {deck.knights.map((id, i) => <CardTile key={i} catalogId={id} />)}
            </div>
          </Panel>
          <Panel title={t('map.pickCards', { n: RUN_CONFIG.startingCards, picked: picked.length })}>
            {cards.length < RUN_CONFIG.startingCards && (
              <p className="text-sm text-red-300 mb-2">{t('map.tooFew', { have: cards.length, need: RUN_CONFIG.startingCards })}</p>
            )}
            <div className="flex gap-2 mb-3">
              <Btn onClick={() => selectDeck(deck)}>{t('map.auto')}</Btn>
              <Btn onClick={() => setPicked([])}>{t('map.clear')}</Btn>
              <Btn variant="primary" disabled={picked.length !== RUN_CONFIG.startingCards} onClick={start}>{t('map.start')}</Btn>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 max-h-[420px] overflow-y-auto pr-1">
              {cards.map((id, i) => (
                <CardTile key={i} catalogId={id} selected={picked.includes(i)} onClick={() => toggle(i)} />
              ))}
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}

/* ═══════ Schermate dei nodi ═══════ */
function BattleScreen({ run, onFight }) {
  const { enemy } = run.pending;
  return (
    <Panel title={<><GameIcon name={NODE_INFO[enemy.kind].icon} size={16} className="mr-1.5" />{NODE_INFO[enemy.kind].label}: {enemy.name}</>}>
      <p className="text-sm text-fantasy-silver mb-3">
        {t('map.battleBody', { enemy: enemy.cards.length, knights: aliveKnights(run).length, cards: run.rack.length })}
      </p>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-4">
        {enemy.knights.map((id, i) => <CardTile key={i} catalogId={id} />)}
      </div>
      <Btn variant="primary" onClick={onFight}><GameIcon name="swords" size={16} className="mr-1.5" />{t('map.fight')}</Btn>
    </Panel>
  );
}

function RewardScreen({ run, act }) {
  const { options, gold } = run.pending;
  return (
    <Panel title={t('map.rewardTitle')}>
      <p className="text-sm text-fantasy-silver mb-3">{t('map.rewardBody', { gold })}</p>
      <div className="grid md:grid-cols-3 gap-3 mb-3">
        {options.map((id, i) => <CardTile key={i} catalogId={id} onClick={() => act(chooseReward(run, i))} />)}
      </div>
      <Btn onClick={() => act(chooseReward(run, null))}>{t('map.skip')}</Btn>
    </Panel>
  );
}

function EventScreen({ run, act }) {
  const ev = currentEvent(run);
  return (
    <Panel title={<><GameIcon name="scroll" size={16} className="mr-1.5" />{ev.title}</>}>
      <p className="text-sm text-fantasy-silver mb-4 italic">{ev.text}</p>
      <div className="space-y-2">
        {ev.options.map((o, i) => {
          const ok = !o.can || o.can(run);
          return (
            <div key={i} className="flex items-center gap-3">
              <Btn disabled={!ok} onClick={() => act(chooseEventOption(run, i))}>{o.label}</Btn>
              <span className="text-xs text-fantasy-silver">{o.desc}</span>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function ShopScreen({ run, act }) {
  const [mode, setMode] = useState(null);   // 'remove' | 'heal'
  const { offers, removed } = run.pending;
  return (
    <Panel title={<><GameIcon name="pouch" size={16} className="mr-1.5" />{NODE_INFO.shop.label}</>}>
      <div className="grid md:grid-cols-4 gap-2 mb-4">
        {offers.map((o, i) => (
          <CardTile
            key={i} catalogId={o.catalogId} disabled={o.sold || run.gold < o.price}
            onClick={() => act(buyOffer(run, i))}
            footer={<span style={{ color: GOLD }}>{o.sold ? t('map.sold') : t('map.gold', { n: o.price })}</span>}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-2 mb-3">
        <Btn disabled={removed || run.gold < RUN_CONFIG.removeCost} onClick={() => setMode(mode === 'remove' ? null : 'remove')}>
          {t('map.removeCard', { n: RUN_CONFIG.removeCost })}
        </Btn>
        <Btn disabled={run.gold < RUN_CONFIG.healCost} onClick={() => setMode(mode === 'heal' ? null : 'heal')}>
          {t('map.healKnight', { amount: RUN_CONFIG.healAmount, n: RUN_CONFIG.healCost })}
        </Btn>
        <Btn variant="primary" onClick={() => act(leaveNode(run))}>{t('map.leaveShop')}</Btn>
      </div>
      {mode === 'remove' && (
        <div className="grid md:grid-cols-4 gap-2 max-h-72 overflow-y-auto">
          {run.rack.map((c) => (
            <CardTile key={c.uid} catalogId={c.catalogId} upgrades={c.upgrades}
              onClick={() => { act(removeCard(run, c.uid)); setMode(null); }} />
          ))}
        </div>
      )}
      {mode === 'heal' && (
        <div className="grid md:grid-cols-5 gap-2">
          {run.knights.map((k) => (
            <KnightBar key={k.uid} k={k} onClick={() => act(healAtShop(run, k.uid))} action={t('map.healAction')} />
          ))}
        </div>
      )}
    </Panel>
  );
}

function ForgeScreen({ run, act }) {
  const upgradable = run.rack.filter(canUpgrade);
  return (
    <Panel title={<><GameIcon name="forge" size={16} className="mr-1.5" />{NODE_INFO.forge.label}</>}>
      <p className="text-sm text-fantasy-silver mb-3">
        {t('map.forgeBody', { n: RUN_CONFIG.maxUpgrades.gear })}
      </p>
      <div className="grid md:grid-cols-4 gap-2 max-h-80 overflow-y-auto mb-3">
        {upgradable.map((c) => {
          const next = gameCardFromRack({ ...c, upgrades: c.upgrades + 1 });
          return (
            <CardTile key={c.uid} catalogId={c.catalogId} upgrades={c.upgrades}
              onClick={() => act(upgradeCard(run, c.uid))}
              footer={<span style={{ color: GOLD }}>→ {next.type === 'oggetto' ? `${S('cu')} ${next.cu}` : t('map.bonus', { n: next.bonus })}</span>} />
          );
        })}
      </div>
      <Btn onClick={() => act(leaveNode(run))}>{t('map.leaveForge')}</Btn>
    </Panel>
  );
}

function CampScreen({ run, act }) {
  const [train, setTrain] = useState(false);
  return (
    <Panel title={<><GameIcon name="campfire" size={16} className="mr-1.5" />{NODE_INFO.camp.label}</>}>
      <div className="flex flex-wrap gap-2 mb-3">
        <Btn variant="primary" onClick={() => act(campRest(run))}>{t('map.rest')}</Btn>
        <Btn onClick={() => setTrain(!train)}>{t('map.train')}</Btn>
      </div>
      {train && (
        <div className="grid md:grid-cols-5 gap-2">
          {run.knights.map((k) => (
            <KnightBar key={k.uid} k={k} onClick={() => act(campTrain(run, k.uid))} action={t('map.trainAction')} />
          ))}
        </div>
      )}
    </Panel>
  );
}

function EndScreen({ run, onNew }) {
  const won = run.status === 'won';
  return (
    <Panel title={<><GameIcon name={won ? 'crown' : 'skull'} size={16} className="mr-1.5" />{won ? t('map.runWon') : t('map.runOver')}</>}>
      <p className="text-sm text-fantasy-silver mb-3">
        {won ? t('map.wonBody') : t('map.lostBody', { act: run.act })}{' '}
        {t('map.stats', { battles: run.stats.battles, elites: run.stats.elites, bosses: run.stats.bosses, cards: run.obtained.length, lost: run.stats.knightsLost })}
      </p>
      <p className="text-xs text-fantasy-silver mb-3">
        {RUN_CONFIG.addRunCardsToCollection
          ? t('map.toCollection')
          : t('map.notToCollection')}
      </p>
      <Btn variant="primary" onClick={onNew}>{t('map.newRun')}</Btn>
    </Panel>
  );
}

/* ═══════ Pagina ═══════ */
export default function Map() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [run, setRun] = useState(() => loadRun(user?.id));
  const [msg, setMsg] = useState(null);
  const [showRack, setShowRack] = useState(false);
  useSeo('map');

  /* Ricarica la run salvata (es. al ritorno dal tavolo 3D) */
  useEffect(() => { setRun(loadRun(user?.id)); }, [user?.id]);

  /* Fine run: carte nella collezione solo se l'opzione è attiva */
  useEffect(() => {
    if (!run || run.status === 'active' || run.collectionSynced) return;
    if (!RUN_CONFIG.addRunCardsToCollection || !run.obtained.length || !user?.id) return;
    const synced = { ...run, collectionSynced: true };
    saveRun(user.id, synced);
    setRun(synced);
    addCardsToCollection(user.id, run.obtained.map((catalogId) => ({ catalogId })));
  }, [run, user?.id]);

  const act = (res) => {
    if (!res.ok) { setMsg(reasonText(res.reason)); return; }
    setMsg(null);
    saveRun(user?.id, res.run);
    setRun(res.run);
  };

  const start = (sel) => {
    const res = createRun(sel);
    if (!res.ok) { setMsg(reasonText(res.reason)); return; }
    act(res);
  };

  const abandon = () => {
    if (!window.confirm(t('map.confirmAbandon'))) return;
    clearRun(user?.id);
    setRun(null);
  };

  const newRun = () => { clearRun(user?.id); setRun(null); };

  return (
    <div className="min-h-screen bg-fantasy-darker">
      <Navbar />
      <div className="pt-24 pb-20 px-4">
        {msg && (
          <div className="max-w-5xl mx-auto mb-3 px-3 py-2 rounded border border-fantasy-red/60 bg-fantasy-red/10 text-sm text-red-200">
            {msg}
          </div>
        )}

        {!run && <NewRun userId={user?.id} onStart={start} />}

        {run && (
          <div className="max-w-6xl mx-auto grid lg:grid-cols-[280px_1fr] gap-4">
            {/* ── Colonna sinistra: stato della run ── */}
            <div className="space-y-3">
              <Panel title={t('map.act', { act: run.act, n: RUN_CONFIG.acts })}>
                <div className="text-sm space-y-1">
                  <div><GameIcon name="coin" size={15} className="mr-1" /><span style={{ color: GOLD }}>{t('map.gold', { n: run.gold })}</span></div>
                  <div><GameIcon name="cards" size={15} className="mr-1" />{t('map.rack', { n: run.rack.length })}</div>
                  <div><GameIcon name="heart" size={15} tone="crimson" className="mr-1" />{t('map.lives', { alive: aliveKnights(run).length, n: run.knights.length })}</div>
                  {run.deckName && <div className="text-fantasy-silver text-xs">{t('map.deck', { name: run.deckName })}</div>}
                </div>
                <div className="flex gap-2 mt-3">
                  <Btn onClick={() => setShowRack(!showRack)}>{showRack ? t('map.hideCards') : t('map.showCards')}</Btn>
                  {run.status === 'active' && <Btn variant="danger" onClick={abandon}>{t('map.abandon')}</Btn>}
                </div>
              </Panel>
              <Panel title={t('map.knights')}>
                <div className="space-y-2">{run.knights.map((k) => <KnightBar key={k.uid} k={k} />)}</div>
              </Panel>
              <Panel title={t('map.log')}>
                <div className="text-xs text-fantasy-silver space-y-0.5 max-h-48 overflow-y-auto">
                  {[...run.log].reverse().slice(0, 14).map((l, i) => <div key={i}>{l}</div>)}
                </div>
              </Panel>
            </div>

            {/* ── Colonna destra: mappa o nodo corrente ── */}
            <div className="space-y-4">
              {showRack && (
                <Panel title={t('map.rackTitle')}>
                  <div className="grid md:grid-cols-4 gap-2 max-h-72 overflow-y-auto">
                    {run.rack.map((c) => <CardTile key={c.uid} catalogId={c.catalogId} upgrades={c.upgrades} />)}
                  </div>
                </Panel>
              )}
              {run.screen === 'map' && (
                <Panel title={t('map.mapTitle', { act: run.act })}>
                  <p className="text-xs text-fantasy-silver mb-2 text-center">
                    {t('map.pickNode')} {Object.values(NODE_INFO).map((i, k) => <span key={i.icon} className="whitespace-nowrap">{k > 0 && ' · '}<GameIcon name={i.icon} size={14} className="mr-0.5" />{i.label}</span>)}
                  </p>
                  <MapView run={run} onChoose={(id) => act(chooseNode(run, id))} />
                </Panel>
              )}
              {run.screen === 'battle' && <BattleScreen run={run} onFight={() => navigate('/dev-game?run=1')} />}
              {run.screen === 'reward' && <RewardScreen run={run} act={act} />}
              {run.screen === 'event' && <EventScreen run={run} act={act} />}
              {run.screen === 'shop' && <ShopScreen run={run} act={act} />}
              {run.screen === 'forge' && <ForgeScreen run={run} act={act} />}
              {run.screen === 'camp' && <CampScreen run={run} act={act} />}
              {run.screen === 'end' && <EndScreen run={run} onNew={newRun} />}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
