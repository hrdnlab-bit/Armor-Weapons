/*
 * ChestOpening.jsx — Apertura del Forziere Iniziale.
 *
 * Un forziere 3D vero (chest/Chest3D.jsx, modello Poly Haven CC0): si tocca, trema e la
 * serratura si sgancia, il coperchio si spalanca sulla cerniera con luce dorata, scintille
 * e polvere; poi le carte escono dalla bocca del forziere e si dispongono una alla volta,
 * ognuna col colore della sua rarità.
 * Due soli suoni (mixer di fate/audio, categoria Interfaccia): apertura del forziere e
 * apparizione del contenuto.
 *
 * Contenuto: esattamente un mazzo valido, 5 Cavalieri + 25 carte = 30 (services/starterChest.js).
 */
import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CARD_CATALOG } from '../game/data/cardCatalog';
import { play } from '../fate/audio/fateAudio';

const SITE = { site: true };   // suoni del sito: volume fisso, non seguono le impostazioni del gioco
import { claimStarterChest } from '../services/starterChest';
import { useAuth } from '../context/AuthContext';
import CardArt, { NoArtIcon } from './CardArt';
import { DECK_TOTAL, KNIGHTS_PER_PLAYER, EQUIP_DECK_SIZE } from '../engine/rules';

import TypeEmblem from './TypeEmblem';
import { t } from '../i18n';
/* la scena 3D (three + R3F) si carica solo quando serve */
const Chest3D = lazy(() => import('./chest/Chest3D'));

const RARITY = {
  leggendaria: { border: '#e0b84c', glow: '#ffd700', order: 0 },
  epica: { border: '#9b6fd0', glow: '#a855f7', order: 1 },
  rara: { border: '#3a72c8', glow: '#3b82f6', order: 2 },
  comune: { border: '#6a6a80', glow: '#9ca3af', order: 3 },
};
const TYPE_ORDER = { knight: 0, weapon: 1, shield: 2, item: 3, terrain: 4 };
const BY_ID = new Map(CARD_CATALOG.map((c) => [c.catalogId, c]));
const CARD_GAP = 0.14;          // secondi fra una carta e la successiva
/* posizione del forziere sulla tela a tutto schermo (chest/ChestRig.jsx): centro, poi in basso sotto le carte */
const fit = (W, H) => Math.min(520, H * 0.7, W * 0.98);
const big = (W, H) => ({ x: W / 2, y: H * 0.14 + fit(W, H) / 2, h: fit(W, H) });
const low = (W, H) => ({ x: W / 2, y: H * 0.44 + fit(W, H) / 2, h: fit(W, H) * 0.62 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── Una carta che esce dal forziere e si posa nella griglia ── */
function RevealCard({ card, qty, index }) {
  const r = RARITY[card.rarity?.id] ?? RARITY.comune;
  const special = r.order <= 1;
  return (
    <motion.div
      initial={{ opacity: 0, y: 260, scale: 0.25, rotateY: 180 }}
      animate={{ opacity: 1, y: 0, scale: 1, rotateY: 0 }}
      transition={{ delay: index * CARD_GAP, type: 'spring', stiffness: 120, damping: 15, mass: 0.8 }}
      style={{
        position: 'relative', width: 84, height: 124, borderRadius: 8, overflow: 'hidden',
        background: '#12101a', border: `2px solid ${r.border}`,
        boxShadow: `0 0 ${special ? 22 : 12}px ${r.glow}${special ? '99' : '55'}, 0 8px 18px rgba(0,0,0,0.6)`,
        transformStyle: 'preserve-3d',
      }}
      title={`${card.name} · ${card.rarity?.label ?? ''}${qty > 1 ? ` · ×${qty}` : ''}`}
    >
      <CardArt catalogId={card.catalogId} />
      <div style={{ position: 'relative', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'center', padding: 5 }}>
        <NoArtIcon catalogId={card.catalogId} className="flex"><TypeEmblem type={card.type} size={32} /></NoArtIcon>
        <div style={{ textAlign: 'center', textShadow: '0 1px 3px #000' }}>
          <p className="font-display" style={{ color: '#fff', fontSize: 8.5, lineHeight: 1.1, fontWeight: 600 }}>{card.name}</p>
          <p style={{ color: r.border, fontSize: 7.5, marginTop: 1 }}>{card.rarity?.label}</p>
        </div>
      </div>
      {qty > 1 && (
        <span style={{ position: 'absolute', top: 4, right: 4, fontSize: 10, fontWeight: 700, color: '#f4e6c8', background: 'rgba(0,0,0,0.7)', borderRadius: 4, padding: '0 4px' }}>×{qty}</span>
      )}
      {/* riflesso che attraversa la carta appena arriva */}
      <motion.div
        initial={{ x: '-120%' }} animate={{ x: '140%' }}
        transition={{ delay: index * CARD_GAP + 0.35, duration: 0.7, ease: 'easeOut' }}
        style={{ position: 'absolute', inset: 0, background: `linear-gradient(105deg, transparent 30%, ${r.glow}66 50%, transparent 70%)`, pointerEvents: 'none' }}
      />
    </motion.div>
  );
}

/* ══════════════════════════════════════════════════════
 * ChestOpening — Props: onClose, onCardsAdded
 * ══════════════════════════════════════════════════════ */
export default function ChestOpening({ onClose, onCardsAdded }) {
  const { user } = useAuth();
  const [phase, setPhase] = useState('sealed');      // sealed → unlock → open → reveal → done
  const [cards, setCards] = useState([]);            // [{ catalogId, quantity }]
  const [busy, setBusy] = useState(false);

  const handleOpen = useCallback(async () => {
    if (busy || !user) return;
    setBusy(true);
    const claim = claimStarterChest(user.id);        // in parallelo con l'animazione
    /* 1 — la serratura cede (fa parte del suono di apertura) */
    setPhase('unlock');
    play('chestUnlock', SITE);
    play('chestUnlock', { ...SITE, delay: 0.45, volume: 0.8 });
    await wait(1100);
    /* 2 — il coperchio si spalanca: suono di apertura */
    setPhase('open');
    play('chestOpen', SITE);
    const got = await claim;
    setCards(got ?? []);
    await wait(1500);
    /* 3 — il contenuto appare: secondo suono */
    setPhase('reveal');
    play('chestReveal', SITE);
    const unique = new Set((got ?? []).map((c) => c.catalogId)).size;
    await wait(unique * CARD_GAP * 1000 + 900);
    setPhase('done');
    setBusy(false);
  }, [busy, user]);

  const handleClose = useCallback(() => {
    play('click', SITE);
    onCardsAdded?.(cards);
    onClose?.();
  }, [onClose, onCardsAdded, cards]);

  const shown = useMemo(() => cards
    .map((c) => ({ card: BY_ID.get(c.catalogId), qty: c.quantity }))
    .filter((x) => x.card)
    .sort((a, b) => (TYPE_ORDER[a.card.type] - TYPE_ORDER[b.card.type])
      || ((RARITY[a.card.rarity?.id]?.order ?? 3) - (RARITY[b.card.rarity?.id]?.order ?? 3))), [cards]);
  const total = cards.reduce((s, c) => s + c.quantity, 0);
  const revealing = phase === 'reveal' || phase === 'done';

  return (
    <motion.div
      className="fixed inset-0 z-[200] flex items-center justify-center"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}
    >
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 60%, #1e140c 0%, #0a0706 55%, #030202 100%)' }} />
      {/* bagliore che si accende con l'apertura */}
      <motion.div
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(circle at 50% 62%, rgba(255,196,90,0.35) 0%, transparent 45%)' }}
        animate={{ opacity: phase === 'sealed' ? 0.25 : phase === 'unlock' ? 0.45 : 1 }}
        transition={{ duration: 0.8 }}
      />

      {/* forziere 3D: in basso nella rivelazione, per lasciare spazio alle carte */}
      <motion.div
        className="absolute inset-0"
        onClick={phase === 'sealed' ? handleOpen : undefined}
        role={phase === 'sealed' ? 'button' : undefined}
        aria-label={phase === 'sealed' ? t('chest.open') : undefined}
      >
        <Suspense fallback={<div className="absolute inset-0 flex items-center justify-center text-fantasy-gold font-display">Il forziere arriva…</div>}>
          <Chest3D frame={revealing ? low : big} phase={phase === 'done' ? 'reveal' : phase} style={{ cursor: phase === 'sealed' ? 'pointer' : 'default' }} />
        </Suspense>
      </motion.div>

      <div className="relative z-30 flex flex-col items-center w-full px-4 pointer-events-none" style={{ minHeight: '100%' }}>
        <AnimatePresence>
          {phase === 'sealed' && (
            <motion.div key="hint" className="absolute flex flex-col items-center" style={{ bottom: '12%' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <motion.p
                className="text-fantasy-gold font-display font-bold text-xl tracking-wider"
                animate={{ opacity: [0.55, 1, 0.55] }} transition={{ duration: 2.2, repeat: Infinity }}
              >
                {t('chest.tap')}
              </motion.p>
              <p className="text-fantasy-silver text-sm mt-2">{t('chest.sub', { n: DECK_TOTAL })}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {revealing && (
          <div className="absolute flex flex-col items-center w-full" style={{ top: '5%' }}>
            <motion.h2
              className="font-display font-bold text-2xl text-fantasy-gold mb-4 tracking-wider"
              initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
            >
              {t('chest.contents')}
            </motion.h2>
            <div className="flex flex-wrap justify-center gap-2" style={{ maxWidth: 960, perspective: 900 }}>
              {shown.map(({ card, qty }, i) => <RevealCard key={card.catalogId} card={card} qty={qty} index={i} />)}
            </div>
          </div>
        )}

        <AnimatePresence>
          {phase === 'done' && (
            <motion.div
              key="done" className="absolute flex flex-col items-center pointer-events-auto" style={{ bottom: '6%' }}
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 180, damping: 18 }}
            >
              <p className="text-fantasy-silver text-sm mb-3 text-center">
                {total > 0
                  ? t('chest.added', { total, k: KNIGHTS_PER_PLAYER, c: EQUIP_DECK_SIZE })
                  : t('chest.already')}
              </p>
              <button
                onClick={handleClose}
                className="px-10 py-3 rounded-xl font-display font-bold text-sm tracking-wider transition hover:brightness-110"
                style={{ background: 'linear-gradient(135deg, #c9a84c, #e4c96a)', color: '#0a0a0f', boxShadow: '0 0 24px rgba(201,168,76,0.35)' }}
              >
                {t('chest.continue')}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
