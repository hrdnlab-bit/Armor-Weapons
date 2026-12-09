/*
 * PackOpening.jsx — Apertura del pacchetto.
 * Sigillo → il pacchetto si apre → le 5 carte escono coperte e si girano una alla volta,
 * con un bagliore del colore della rarità (più lunga e più forte per Epiche e Leggendarie).
 * «Salta» gira tutto subito; un clic su una carta coperta la gira in anticipo.
 * Audio: Medieval Dark Fantasy (parchment, bells, metal).
 * Persistence: writes to user_collection via Supabase.
 */
import { useState, useCallback, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { generatePack } from '../services/packOdds';
import backUrl from '../assets/dorso_carta.png';
import { playMedievalSound } from '../game/data/medievalAudio';
import { addCardsToCollection } from '../services/collection';
import { redeemPack } from '../services/packs';
import { useAuth } from '../context/AuthContext';
import CardArt, { NoArtIcon } from './CardArt';

import TypeEmblem from './TypeEmblem';
import { t } from '../i18n';
import GameIcon from './GameIcon';

const S = (k) => t(`stats.${k}`);
/* ── Particles ────────────────────────────────────── */
function Particles({ count = 30, color = '#c9a84c' }) {
  const particles = useRef(
    Array.from({ length: count }, (_, i) => ({
      id: i,
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: Math.random() * 4 + 2,
      delay: Math.random() * 2,
      dur: Math.random() * 3 + 2,
      dx: (Math.random() - 0.5) * 200,
      dy: (Math.random() - 0.5) * 200,
    }))
  ).current;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-10">
      {particles.map(p => (
        <motion.div
          key={p.id}
          className="absolute rounded-full"
          style={{
            left: `${p.x}%`, top: `${p.y}%`,
            width: p.size, height: p.size,
            backgroundColor: color,
            boxShadow: `0 0 ${p.size * 2}px ${color}`,
          }}
          animate={{
            x: [0, p.dx, 0],
            y: [0, p.dy, 0],
            opacity: [0, 1, 0],
            scale: [0.5, 1.5, 0.5],
          }}
          transition={{
            duration: p.dur,
            delay: p.delay,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
      ))}
    </div>
  );
}

/* ── Rarity color maps ────────────────────────────── */
const RARITY_COLORS = {
  leggendaria: { border: '#c9a84c', glow: 'rgba(201,168,76,0.6)', particles: '#ffd700' },
  epica:       { border: '#8b5fbf', glow: 'rgba(139,95,191,0.5)', particles: '#b388ff' },
  rara:        { border: '#2a5da8', glow: 'rgba(42,93,168,0.4)',  particles: '#64b5f6' },
  comune:      { border: '#5a5a7a', glow: 'rgba(90,90,122,0.3)', particles: '#8a8a9a' },
};


/* ── Rivelazione: carte coperte in fila, girate una alla volta ── */
const ENTER_S = 0.55;           // uscita dal pacchetto
const FLIP_GAP = 0.75;          // pausa tra una carta e la successiva
const RARE_EXTRA = { comune: 0, rara: 0.15, epica: 0.45, leggendaria: 0.8 };

function RevealCard({ card, index, flipped, onFlip }) {
  const rc = RARITY_COLORS[card.rarity?.id] ?? RARITY_COLORS.comune;
  const special = card.rarity?.id === 'epica' || card.rarity?.id === 'leggendaria';
  const legendary = card.rarity?.id === 'leggendaria';
  return (
    <motion.button
      type="button"
      onClick={() => !flipped && onFlip(index)}
      aria-label={flipped ? `${card.name} · ${card.rarity?.label}` : t('pack.flip')}
      className="relative shrink-0 w-[17vw] max-w-[132px] min-w-[58px] aspect-[3/4] cursor-pointer"
      style={{ perspective: 900 }}
      initial={{ opacity: 0, y: 60, scale: 0.5, rotate: (index - 2) * -8 }}
      animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
      transition={{ delay: index * 0.08, duration: ENTER_S, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {/* bagliore della rarità, acceso quando la carta si gira */}
      <motion.span
        className="absolute -inset-[18%] rounded-[30%] pointer-events-none"
        style={{ background: `radial-gradient(circle, ${rc.glow} 0%, transparent 68%)` }}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={flipped ? { opacity: special ? [0, 1, 0.75] : [0, 0.8, 0.45], scale: special ? [0.6, 1.35, 1.1] : [0.6, 1.1, 1] } : { opacity: 0, scale: 0.6 }}
        transition={{ duration: special ? 1.1 : 0.6, ease: 'easeOut' }}
      />
      {legendary && flipped && (
        <motion.span
          className="absolute -inset-[45%] pointer-events-none"
          style={{ background: 'conic-gradient(from 0deg, transparent 0 8%, rgba(255,215,0,0.35) 10%, transparent 12% 33%, rgba(255,215,0,0.3) 35%, transparent 37% 58%, rgba(255,215,0,0.35) 60%, transparent 62% 83%, rgba(255,215,0,0.3) 85%, transparent 87%)', maskImage: 'radial-gradient(circle, #000 25%, transparent 70%)', WebkitMaskImage: 'radial-gradient(circle, #000 25%, transparent 70%)' }}
          initial={{ opacity: 0, rotate: 0 }}
          animate={{ opacity: [0, 1, 0.7], rotate: 90 }}
          transition={{ opacity: { duration: 1 }, rotate: { duration: 8, ease: 'linear', repeat: Infinity } }}
        />
      )}
      <motion.span
        className="absolute inset-0 block"
        style={{ transformStyle: 'preserve-3d' }}
        animate={{ rotateY: flipped ? 180 : 0, scale: flipped && special ? [1, 1.12, 1] : 1 }}
        transition={{ rotateY: { duration: 0.55, ease: [0.4, 0, 0.2, 1] }, scale: { duration: 0.7 } }}
      >
        {/* dorso */}
        <span className="absolute inset-0 rounded-lg overflow-hidden border border-fantasy-gold/50 shadow-[0_8px_20px_rgba(0,0,0,0.6)]" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
          <img src={backUrl} alt="" draggable={false} className="w-full h-full object-cover" />
        </span>
        {/* fronte */}
        <span
          className="absolute inset-0 rounded-lg overflow-hidden border-2"
          style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', borderColor: rc.border, background: '#12121a', boxShadow: `0 0 ${special ? 26 : 12}px ${rc.glow}` }}
        >
          <CardArt catalogId={card.catalogId} />
          <span className="relative h-full p-1.5 flex flex-col items-center justify-between text-center">
            <NoArtIcon catalogId={card.catalogId} className="flex flex-1 items-center"><TypeEmblem type={card.type} size={40} /></NoArtIcon>
            <span>
              <span className="block font-display font-semibold text-white text-[9px] sm:text-[11px] leading-tight">{card.name}</span>
              <span className="block text-[8px] sm:text-[10px] font-bold mt-0.5" style={{ color: rc.border }}>{card.rarity?.label}</span>
            </span>
          </span>
        </span>
      </motion.span>
    </motion.button>
  );
}

function RevealSpread({ cards, onAllRevealed }) {
  const [flipped, setFlipped] = useState(() => cards.map(() => false));
  const timers = useRef([]);
  const doneRef = useRef(false);

  const up = useRef(cards.map(() => false));     // stato vero, per non ripetere il suono
  const flip = useCallback((i) => {
    if (up.current[i]) return;
    up.current[i] = true;
    const id = cards[i].rarity?.id;
    playMedievalSound(id === 'leggendaria' || id === 'epica' ? 'bell' : 'cardReveal');
    setFlipped([...up.current]);
  }, [cards]);

  /* sequenza automatica: dopo l'uscita, una carta alla volta; le rare tengono la scena un po' di più */
  useEffect(() => {
    let at = ENTER_S + 0.45 + 0.08 * cards.length;
    cards.forEach((c, i) => {
      timers.current.push(setTimeout(() => flip(i), at * 1000));
      at += FLIP_GAP + (RARE_EXTRA[c.rarity?.id] ?? 0);
    });
    const list = timers.current;
    return () => { list.forEach(clearTimeout); timers.current = []; };
  }, [cards, flip]);

  useEffect(() => {
    if (doneRef.current || !flipped.every(Boolean)) return undefined;
    doneRef.current = true;
    const id = setTimeout(onAllRevealed, 900);
    return () => clearTimeout(id);
  }, [flipped, onAllRevealed]);

  const skip = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    playMedievalSound('cardReveal');
    up.current = cards.map(() => true);
    setFlipped([...up.current]);
  };
  const allUp = flipped.every(Boolean);

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex justify-center items-end gap-[1.6vw] sm:gap-4">
        {cards.map((c, i) => <RevealCard key={i} card={c} index={i} flipped={flipped[i]} onFlip={flip} />)}
      </div>
      <button
        type="button"
        onClick={skip}
        disabled={allUp}
        className="px-5 py-2 rounded-lg border border-fantasy-gold/40 text-fantasy-gold-light text-xs font-display tracking-widest uppercase hover:bg-fantasy-gold/10 transition disabled:opacity-0"
      >
        {t('pack.skip')}
      </button>
    </div>
  );
}

/* ═══════════ Main PackOpening Component ═══════════ */
/** `allowCancel`: false quando il pacchetto è già pagato (Negozio): niente «Annulla», solo apertura */
export default function PackOpening({ packTier = 'standard', typeFilter = null, packId = null, onClose, onCardsAdded, allowCancel = true, title }) {
  const { user } = useAuth();
  const [phase, setPhase] = useState('sealed'); // sealed | cutting | reveal | done
  const [cards, setCards] = useState([]);
  const [saving, setSaving] = useState(false);

  const openPack = useCallback(() => {
    playMedievalSound('packOpen');
    setPhase('cutting');

    const rolled = generatePack(packTier, typeFilter);
    setCards(rolled);

    setTimeout(() => {
      playMedievalSound('bell');
      setPhase('reveal');
      setTimeout(() => playMedievalSound('cardReveal'), 400);
    }, 1400);
  }, [packTier, typeFilter]);

  const onAllRevealed = useCallback(() => {
    playMedievalSound('armor');
    setPhase('done');
  }, []);

  const saveAndClose = useCallback(async () => {
    if (!user || cards.length === 0) { onClose?.(); return; }
    setSaving(true);
    try {
      const cardsToAdd = cards.map(c => ({ catalogId: c.catalogId }));
      await addCardsToCollection(user.id, cardsToAdd);
      if (packId) await redeemPack(user.id, packId);
      playMedievalSound('save');
      onCardsAdded?.(cards);
    } catch (err) {
      console.error('Save cards error:', err);
    } finally {
      setSaving(false);
      onClose?.();
    }
  }, [user, cards, packId, onClose, onCardsAdded]);

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-[200] flex items-center justify-center"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(12px)' }}
      >
        <Particles count={40} color="#c9a84c44" />

        <div className={`relative z-20 w-full px-4 ${phase === 'reveal' ? 'max-w-4xl' : 'max-w-md'}`}>
          {/* ── PACCHETTO SIGILLATO ──────────────────── */}
          {phase === 'sealed' && (
            <motion.div className="flex flex-col items-center gap-6">
              <motion.div
                onClick={openPack}
                className="relative w-52 h-72 rounded-2xl border-2 border-fantasy-gold flex items-center justify-center cursor-pointer overflow-hidden"
                style={{
                  background: 'linear-gradient(145deg, #1a1505 0%, #12121a 40%, #1a0a1a 100%)',
                  boxShadow: '0 0 40px rgba(201,168,76,0.25), inset 0 0 60px rgba(0,0,0,0.5)',
                }}
                whileHover={{ scale: 1.05, boxShadow: '0 0 60px rgba(201,168,76,0.4)' }}
                whileTap={{ scale: 0.95 }}
                animate={{ y: [0, -8, 0] }}
                transition={{ y: { duration: 2.5, repeat: Infinity, ease: 'easeInOut' } }}
              >
                {/* Sigillo di cera */}
                <div className="absolute top-6 w-16 h-16 rounded-full flex items-center justify-center"
                  style={{ background: 'radial-gradient(circle, #8a0303 30%, #5a0202 100%)', boxShadow: '0 4px 12px rgba(138,3,3,0.6)' }}
                >
                  <span className="font-display font-black text-sm" style={{ color: '#e8c87a', textShadow: '0 1px 0 #3a0101' }}>A&amp;W</span>
                </div>

                <div className="text-center mt-10">
                  <span className="flex justify-center mb-3">
                    {typeFilter
                      ? <TypeEmblem type={typeFilter} size={88} />
                      : ['knight', 'weapon', 'shield', 'item', 'terrain'].map((ty) => <TypeEmblem key={ty} type={ty} size={28} className="-mx-0.5" />)}
                  </span>
                  <p className="font-display font-bold text-sm px-3" style={{ color: '#c9a84c' }}>
                    {title ?? (packTier === 'premium' ? t('pack.premium') : t('pack.standard'))}
                  </p>
                  <p className="text-[10px] text-gray-500 mt-1">{t('pack.five')}</p>
                </div>

                <motion.div
                  className="absolute inset-0 pointer-events-none"
                  style={{ background: 'linear-gradient(105deg, transparent 40%, rgba(255,255,255,0.05) 45%, rgba(255,255,255,0.1) 50%, rgba(255,255,255,0.05) 55%, transparent 60%)' }}
                  animate={{ x: [-200, 300] }}
                  transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
                />
              </motion.div>

              <motion.p
                className="text-gray-400 text-sm font-display"
                animate={{ opacity: [0.4, 1, 0.4] }}
                transition={{ duration: 2, repeat: Infinity }}
              >
                {t('pack.seal')}
              </motion.p>
            </motion.div>
          )}

          {/* ── ANIMAZIONE APERTURA ───────────────── */}
          {phase === 'cutting' && (
            <motion.div className="flex items-center justify-center h-72 relative">
              <motion.div
                className="absolute w-52 h-72 rounded-2xl border-2 border-fantasy-gold overflow-hidden"
                style={{ background: 'linear-gradient(145deg, #1a1505 0%, #12121a 100%)', clipPath: 'inset(0 50% 0 0)' }}
                animate={{ x: -80, rotate: -12, opacity: 0 }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
              />
              <motion.div
                className="absolute w-52 h-72 rounded-2xl border-2 border-fantasy-gold overflow-hidden"
                style={{ background: 'linear-gradient(145deg, #1a1505 0%, #12121a 100%)', clipPath: 'inset(0 0 0 50%)' }}
                animate={{ x: 80, rotate: 12, opacity: 0 }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
              />
              <motion.div
                className="absolute w-4 h-72 rounded-full"
                style={{ background: 'linear-gradient(180deg, transparent, #c9a84c, #ffd700, #c9a84c, transparent)' }}
                initial={{ scaleX: 1, opacity: 1 }}
                animate={{ scaleX: [1, 40, 0], opacity: [1, 0.8, 0] }}
                transition={{ duration: 1.2, ease: 'easeOut' }}
              />
              <Particles count={50} color="#c9a84c" />
            </motion.div>
          )}

          {/* ── RIVELAZIONE: carte coperte che si girano una alla volta ── */}
          {phase === 'reveal' && <RevealSpread cards={cards} onAllRevealed={onAllRevealed} />}

          {/* ── COMPLETATO ───────────────────────────── */}
          {phase === 'done' && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center"
            >
              <h3 className="font-display font-bold text-xl text-white mb-6">
                {t('pack.got')}
              </h3>
              <div className="flex justify-center gap-3 flex-wrap mb-8">
                {cards.map((card, i) => {
                  const rc = RARITY_COLORS[card.rarity?.id] ?? RARITY_COLORS.comune;
                  return (
                    <motion.div
                      key={i}
                      initial={{ scale: 0, rotate: -10 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ delay: i * 0.1, type: 'spring', stiffness: 300 }}
                    >
                      <div
                        className="relative w-20 sm:w-24 rounded-xl border-2 overflow-hidden"
                        style={{
                          borderColor: rc.border,
                          background: '#12121a',
                          boxShadow: `0 0 12px ${rc.glow}`,
                        }}
                      >
                        <CardArt catalogId={card.catalogId} />
                        <div className="relative aspect-[3/4] p-1.5 flex flex-col items-center justify-between">
                          <NoArtIcon catalogId={card.catalogId} className="flex"><TypeEmblem type={card.type} size={28} /></NoArtIcon>
                          <p className="font-display font-semibold text-white text-[8px] text-center leading-tight">{card.name}</p>
                          <p className="text-[7px] font-bold" style={{ color: rc.border }}>{card.rarity.label}</p>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
              <button
                onClick={saveAndClose}
                disabled={saving}
                className="w-full py-3.5 rounded-xl font-display font-bold text-sm tracking-wider transition disabled:opacity-50"
                style={{
                  background: 'linear-gradient(135deg, #c9a84c, #e4c96a)',
                  color: '#0a0a0f',
                }}
              >
                {saving ? t('pack.saving') : t('pack.claim')}
              </button>
            </motion.div>
          )}

          {phase === 'sealed' && allowCancel && (
            <button
              onClick={onClose}
              className="mt-6 w-full py-2 text-gray-500 text-xs hover:text-white transition font-display"
            >
              {t('pack.cancel')}
            </button>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
