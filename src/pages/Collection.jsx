import { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import Navbar from '../components/layout/Navbar';
import BackToLobby from '../components/layout/BackToLobby';
import PageBackdrop from '../components/layout/PageBackdrop';
import { CARD_CATALOG, TYPE_LABELS_IT, RARITIES } from '../game/data/cardCatalog';
import { useAuth } from '../context/AuthContext';
import { getCollectionMap, getNewCards, markCardSeen, markAllCardsSeen } from '../services/collection';
import { playMedievalSound } from '../game/data/medievalAudio';
import SmartFilter from '../components/SmartFilter';
import CardArt, { NoArtIcon } from '../components/CardArt';


import TypeEmblem from '../components/TypeEmblem';
import { t } from '../i18n';
import { useSeo } from '../i18n/Seo';
import useCampaign from '../campaign/store';
import RelicForge from '../campaign/ui/RelicForge';
import GameIcon from '../components/GameIcon';

const S = (k) => t(`stats.${k}`);
const RARITY_BORDER = {
  leggendaria: '#c9a84c',
  epica: '#8b5fbf',
  rara: '#2a5da8',
  comune: '#5a5a7a',
};

/* ispezione della carta: apertura e chiusura con FLIP (GSAP) dalla casella della griglia */
const ZOOM_IN = 0.42;
const ZOOM_OUT = 0.36;

/* ── Ispezione: carta ingrandita con inclinazione 3D + badge "nuova" ──
   Apertura/chiusura FLIP: la carta parte dalla sua casella e ci ritorna, sempre sopra le vicine
   (resta nel livello z-[200] per tutta l'animazione; la casella torna visibile solo alla fine).
   Clic ripetuti ignorati durante la chiusura; chiudere a metà apertura inverte dal punto in cui è. */
function CardZoom({ card, owned, isNew, getSlot, closing, onClosed, onRequestClose, finishRef }) {
  const borderColor = RARITY_BORDER[card.rarity?.id ?? 'comune'];
  const cardRef = useRef(null);
  const boxRef = useRef(null);
  const backRef = useRef(null);
  const infoRef = useRef(null);
  const tween = useRef(null);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0 });

  /* trasformazione che porta la carta ingrandita sopra la casella (stessa larghezza, angolo in alto a sinistra) */
  const toSlot = useCallback(() => {
    const box = boxRef.current;
    const slot = getSlot();
    if (!box || !slot) return null;
    const B = box.getBoundingClientRect();
    const cur = gsap.getProperty(box, 'scale');
    const curX = gsap.getProperty(box, 'x');
    const curY = gsap.getProperty(box, 'y');
    /* rettangolo di riposo (senza la trasformazione in corso) */
    const restW = B.width / cur;
    const restL = B.left - curX;
    const restT = B.top - curY;
    const S = slot.getBoundingClientRect();
    /* sulla casella si vede solo l'illustrazione: il pannello informazioni viene ritagliato via */
    const restH = B.height / cur;
    const artH = restW * (4 / 3) + 6;
    const cut = Math.max(0, restH - artH);
    return { x: S.left - restL, y: S.top - restT, scale: S.width / restW, clipPath: `inset(0px 0px ${cut.toFixed(1)}px 0px round 16px)` };
  }, [getSlot]);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const from = toSlot();
    gsap.set(box, { transformOrigin: '0 0' });
    /* a carta aperta niente ritaglio: l'inclinazione 3D non deve essere tagliata */
    tween.current = gsap.timeline({ onComplete: () => gsap.set(box, { clearProps: 'clipPath' }) });
    if (from) tween.current.fromTo(box, from, { x: 0, y: 0, scale: 1, clipPath: 'inset(0px 0px 0px 0px round 16px)', duration: ZOOM_IN, ease: 'power3.out' }, 0);
    tween.current
      .fromTo(backRef.current, { opacity: 0 }, { opacity: 1, duration: ZOOM_IN * 0.8, ease: 'power1.out' }, 0)
      .fromTo(infoRef.current, { opacity: 0 }, { opacity: 1, duration: ZOOM_IN * 0.6, ease: 'power1.out' }, ZOOM_IN * 0.35);
    return () => tween.current?.kill();
  }, [toSlot]);

  useEffect(() => {
    if (!closing) return;
    tween.current?.kill();
    setTilt({ rotateX: 0, rotateY: 0 });
    const to = toSlot();
    if (!gsap.getProperty(boxRef.current, 'clipPath') || gsap.getProperty(boxRef.current, 'clipPath') === 'none') {
      gsap.set(boxRef.current, { clipPath: 'inset(0px 0px 0px 0px round 16px)' });
    }
    const tl = gsap.timeline({ onComplete: onClosed });
    if (to) tl.to(boxRef.current, { ...to, duration: ZOOM_OUT, ease: 'power3.inOut' }, 0);
    tl.to(backRef.current, { opacity: 0, duration: ZOOM_OUT, ease: 'power1.in' }, 0)
      .to(infoRef.current, { opacity: 0, duration: ZOOM_OUT * 0.5, ease: 'power1.in' }, 0);
    tween.current = tl;
    finishRef.current = () => tl.progress(1);     // un nuovo clic durante la chiusura la completa subito
    return () => { finishRef.current = null; };
  }, [closing, toSlot, onClosed, finishRef]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onRequestClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onRequestClose]);

  const handleMouseMove = useCallback((e) => {
    if (!cardRef.current || closing) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const rotateX = ((y - rect.height / 2) / (rect.height / 2)) * -15;
    const rotateY = ((x - rect.width / 2) / (rect.width / 2)) * 15;
    setTilt({ rotateX, rotateY });
  }, [closing]);

  const handleMouseLeave = useCallback(() => {
    setTilt({ rotateX: 0, rotateY: 0 });
  }, []);

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ pointerEvents: closing ? 'none' : 'auto' }} onClick={onRequestClose}>
      <div ref={backRef} className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(4px)', opacity: 0 }} />
      <div ref={boxRef} className="relative max-w-sm w-full mx-4" style={{ willChange: 'transform' }}>
      <motion.div
        ref={cardRef}
        className="relative w-full rounded-2xl overflow-hidden"
        style={{
          background: '#12121a',
          border: `3px solid ${borderColor}`,
          boxShadow: `0 0 40px ${borderColor}44`,
          perspective: 800,
          transformStyle: 'preserve-3d',
        }}
        animate={{ rotateX: tilt.rotateX, rotateY: tilt.rotateY }}
        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={e => e.stopPropagation()}
      >
        {/* Badge pulsante "NUOVA" — mostrato solo all'ispezione con zoom */}
        {isNew && (
          <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5">
            <span className="flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600" />
            </span>
            <span className="text-red-400 text-[0.625rem] font-bold uppercase tracking-wider">{t('collection.new')}</span>
          </div>
        )}

        {/* Area artwork */}
        <div className="relative aspect-[3/4] bg-black flex items-center justify-center p-6">
          <CardArt catalogId={card.catalogId} shade={false} sizes="(max-width: 768px) 90vw, 440px" fallback={<TypeEmblem type={card.type} size={128} className="opacity-90" />} />
        </div>

        {/* Informazioni (compaiono a carta aperta, spariscono prima del ritorno) */}
        <div ref={infoRef} className="p-5" style={{ opacity: 0 }}>
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-display font-bold text-white text-lg leading-tight">{card.name}</h3>
            <span className="px-2 py-0.5 rounded text-xs font-bold"
              style={{ background: `${card.rarity?.color}22`, color: card.rarity?.color }}>
              {card.rarity?.label}
            </span>
          </div>

          <div className="flex gap-4 mb-3 text-sm">
            {card.type === 'knight' && (
              <>
                <span className="text-red-400">{S('atk')} {card.baseAtk}</span>
                <span className="text-green-400">{S('def')} {card.baseDef}</span>
                <span className="text-yellow-400">{S('pa')} {card.basePa}</span>
              </>
            )}
            {card.type === 'weapon' && <><span className="text-red-400">+{card.atkBonus} {S('atk')}</span><span className="text-yellow-400">{S('cu')} {card.cu}</span></>}
            {card.type === 'shield' && <><span className="text-green-400">+{card.defBonus} {S('def')}</span><span className="text-yellow-400">{S('cu')} {card.cu}</span></>}
            {(card.type === 'item' || card.type === 'terrain') && (
              <span className="text-fantasy-silver text-xs">{card.desc}</span>
            )}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-fantasy-silver text-xs">{t('collection.owned')}</span>
            <span className="font-display font-bold text-lg"
              style={{ color: owned > 0 ? '#c9a84c' : '#ff4444' }}>
              {owned}
            </span>
          </div>
        </div>

        {/* Pulsante chiudi */}
        <button
          onClick={onRequestClose}
          aria-label={t('common.close')}
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black transition text-sm"
        >
          ✕
        </button>
      </motion.div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════ */
export default function Collection() {
  const { user } = useAuth();
  const [owned, setOwned] = useState({});
  const [newCards, setNewCards] = useState(new Set());
  const [selectedTypes, setSelectedTypes] = useState(new Set());
  const [selectedRarities, setSelectedRarities] = useState(new Set());
  const [search, setSearch] = useState('');
  const [zoomedCard, setZoomedCard] = useState(null);
  const [closing, setClosing] = useState(false);
  const [forge, setForge] = useState(false);
  const campaign = useCampaign((x) => x.s);
  const loadCampaign = useCampaign((x) => x.load);
  const slotRefs = useRef(new Map());          // catalogId → elemento della casella
  const finishClose = useRef(null);
  useSeo('collection');

  useEffect(() => {
    if (!user) return;
    getCollectionMap(user.id).then(setOwned);
    getNewCards(user.id).then(setNewCards);
    loadCampaign(user.id);
  }, [user, loadCampaign]);

  /* "Segna tutte come viste": toglie subito i pallini, li rimette se la scrittura fallisce */
  const markAllSeen = useCallback(async () => {
    playMedievalSound('click');
    const prev = newCards;
    setNewCards(new Set());
    if (user && !(await markAllCardsSeen(user.id))) setNewCards(prev);
  }, [newCards, user]);

  // Apri zoom — nessun effetto collaterale qui
  const handleZoom = useCallback((card) => {
    finishClose.current?.();                   // una chiusura in corso si completa subito
    playMedievalSound('click');
    setClosing(false);
    setZoomedCard(card);
  }, []);

  // Chiudi zoom — segna come vista alla chiusura se era nuova
  const handleCloseZoom = useCallback(() => {
    if (!zoomedCard || closing) return;        // clic ripetuti: una sola chiusura
    setClosing(true);
  }, [zoomedCard, closing]);

  /* fine dell'animazione di ritorno: ora la casella torna visibile */
  const handleClosed = useCallback(() => {
    if (zoomedCard && user && newCards.has(zoomedCard.catalogId)) {
      markCardSeen(user.id, zoomedCard.catalogId);
      setNewCards(prev => {
        const next = new Set(prev);
        next.delete(zoomedCard.catalogId);
        return next;
      });
    }
    setZoomedCard(null);
    setClosing(false);
  }, [zoomedCard, user, newCards]);

  const getSlot = useCallback(() => (zoomedCard ? slotRefs.current.get(zoomedCard.catalogId) : null), [zoomedCard]);

  const filteredCards = useMemo(() => {
    return CARD_CATALOG.filter(c => {
      if (selectedTypes.size > 0 && !selectedTypes.has(c.type)) return false;
      if (selectedRarities.size > 0 && !selectedRarities.has(c.rarity?.id)) return false;
      if (search && !c.name.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [selectedTypes, selectedRarities, search]);

  const uniqueOwned = Object.keys(owned).length;

  const rarityStats = useMemo(() => RARITIES.map(r => ({
    id: r.id,
    label: r.label,
    color: r.color,
    total: CARD_CATALOG.filter(c => c.rarity?.id === r.id).length,
    unique: CARD_CATALOG.filter(c => c.rarity?.id === r.id && (owned[c.catalogId] ?? 0) > 0).length,
  })), [owned]);

  return (
    <div className="isolate min-h-screen bg-fantasy-darker">
      <PageBackdrop name="collezione" />
      <Navbar />
      <div className="pt-24 pb-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <BackToLobby />
          <h1 className="font-display font-bold text-3xl text-white mb-1">
            {t('collection.titleA')} <span className="text-gold-gradient">{t('collection.titleB')}</span>
          </h1>
          <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
            <p className="text-fantasy-silver text-sm">
              {t('collection.lead')}
            </p>
            {campaign && (
              <button type="button" onClick={() => setForge(true)} className="inline-flex items-center gap-2 rounded-md border border-emerald-400/50 bg-emerald-950/30 px-3 py-2 text-sm font-semibold text-emerald-100 hover:bg-emerald-900/40">
                <GameIcon name="relic" size={18} tone="emerald" />{t('campaign.forge.button', { n: campaign.res.reliquie })}
              </button>
            )}
          </div>
          {forge && (
            <RelicForge
              userId={user?.id} owned={owned} onClose={() => setForge(false)}
              onCrafted={(id) => setOwned((o) => ({ ...o, [id]: (o[id] ?? 0) + 1 }))}
            />
          )}

          <div className="flex gap-6">
            {/* ── Barra laterale (schermi grandi) ── */}
            <aside className="hidden lg:block w-52 flex-shrink-0">
              <div className="sticky top-24 rounded-xl border border-fantasy-gold/20 bg-fantasy-card p-4">
                <h2 className="font-display font-bold text-fantasy-gold text-[0.6875rem] uppercase tracking-widest mb-4">
                  {t('collection.progress')}
                </h2>
                <div className="space-y-2.5">
                  {rarityStats.map(r => (
                    <div key={r.id} className="flex items-center justify-between">
                      <span className="text-xs font-display" style={{ color: r.color }}>{r.label}</span>
                      <span className="text-xs font-mono text-fantasy-silver">
                        <span style={{ color: r.color }}>{r.unique}</span>
                        <span className="opacity-30 mx-0.5">/</span>
                        {r.total}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 pt-3 border-t border-fantasy-border">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-display text-white uppercase tracking-wide">{t('collection.total')}</span>
                    <span className="text-xs font-mono">
                      <span className="text-fantasy-gold">{uniqueOwned}</span>
                      <span className="opacity-30 mx-0.5">/</span>
                      <span className="text-fantasy-silver">{CARD_CATALOG.length}</span>
                    </span>
                  </div>
                </div>
                {newCards.size > 0 && (
                  <button
                    type="button"
                    onClick={markAllSeen}
                    className="mt-3 w-full flex items-center justify-center gap-1.5 rounded-md border border-fantasy-gold/30 px-2 py-1.5 text-[0.6875rem] font-display uppercase tracking-wider text-fantasy-silver hover:text-fantasy-gold hover:border-fantasy-gold/60 transition"
                  >
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-500" aria-hidden="true" />
                    {t('collection.markAllSeen', { count: newCards.size })}
                  </button>
                )}
              </div>
            </aside>

            {/* ── Contenuto principale ── */}
            <div className="flex-1 min-w-0">
              {/* telefono e tablet: la barra laterale non c'è, il tasto sta sopra la ricerca */}
              {newCards.size > 0 && (
                <button
                  type="button"
                  onClick={markAllSeen}
                  className="lg:hidden mb-3 w-full sm:w-auto flex items-center justify-center gap-2 rounded-lg border border-fantasy-gold/40 bg-fantasy-card px-4 py-2.5 text-xs font-display uppercase tracking-wider text-fantasy-silver active:text-fantasy-gold hover:text-fantasy-gold hover:border-fantasy-gold/70 transition"
                >
                  <span className="inline-block w-2 h-2 rounded-full bg-red-500" aria-hidden="true" />
                  {t('collection.markAllSeen', { count: newCards.size })}
                </button>
              )}
              <div className="flex flex-col sm:flex-row gap-3 mb-6">
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder={t('collection.search')}
                  className="flex-1 px-3 py-2 bg-fantasy-card border border-fantasy-border rounded-lg text-white text-sm placeholder:text-fantasy-silver/50 focus:outline-none focus:border-fantasy-gold transition"
                />
                <SmartFilter
                  typeOptions={TYPE_LABELS_IT}
                  rarityOptions={RARITIES}
                  selectedTypes={selectedTypes}
                  selectedRarities={selectedRarities}
                  onChange={(types, rarities) => { setSelectedTypes(types); setSelectedRarities(rarities); }}
                />
              </div>

              {/* Statistiche mobile — riga compatta, nascosta su lg+ */}
              <div className="flex flex-wrap gap-2 mb-4 lg:hidden">
                {rarityStats.map(r => (
                  <span key={r.id} className="px-2 py-1 bg-fantasy-card border border-fantasy-border rounded-lg text-[0.625rem] font-display"
                    style={{ color: r.color }}>
                    {r.label}: {r.unique}/{r.total}
                  </span>
                ))}
              </div>

              {/* Griglia carte */}
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3">
            {filteredCards.map(card => {
              const qty = owned[card.catalogId] ?? 0;
              const isNew = qty > 0 && newCards.has(card.catalogId);
              const borderColor = RARITY_BORDER[card.rarity?.id ?? 'comune'];
              return (
                <div
                  key={card.catalogId}
                  ref={(el) => { if (el) slotRefs.current.set(card.catalogId, el); else slotRefs.current.delete(card.catalogId); }}
                  onClick={() => handleZoom(card)}
                  className="relative rounded-xl overflow-hidden text-left cursor-pointer transition-transform duration-200 hover:scale-[1.03]"
                  style={{
                    visibility: zoomedCard?.catalogId === card.catalogId ? 'hidden' : undefined,
                    background: qty > 0 ? '#12121a' : '#0a0a0f',
                    border: `2px solid ${qty > 0 ? borderColor : '#1a1a2a'}`,
                    opacity: qty > 0 ? 1 : 0.35,
                  }}
                >
                  <CardArt catalogId={card.catalogId} dim={qty <= 0} />
                  <div className="relative aspect-[3/4] p-2 flex flex-col items-center justify-between">
                    <NoArtIcon catalogId={card.catalogId} className="flex flex-1 items-center"><TypeEmblem type={card.type} size={64} /></NoArtIcon>
                    <div className="text-center">
                      <p className="font-display font-semibold text-white text-[0.625rem] leading-tight">{card.name}</p>
                      <p className="text-[0.5rem] mt-0.5" style={{ color: card.rarity?.color }}>{card.rarity?.label}</p>
                    </div>
                    <div className="text-[0.5rem] text-fantasy-silver">
                      {card.type === 'knight' && `${S('atk')}:${card.baseAtk} ${S('def')}:${card.baseDef} ${S('pa')}:${card.basePa}`}
                      {card.type === 'weapon' && `+${card.atkBonus} ${S('atk')} · ${S('cu')} ${card.cu}`}
                      {card.type === 'shield' && `+${card.defBonus} ${S('def')} · ${S('cu')} ${card.cu}`}
                      {card.desc && <div>{card.desc}</div>}
                    </div>
                  </div>
                  {/* Badge quantità */}
                  <div className="absolute top-1 right-1 px-1.5 py-0.5 rounded text-[0.5625rem] font-bold"
                    style={{
                      background: qty > 0 ? 'rgba(201,168,76,0.2)' : 'rgba(255,50,50,0.2)',
                      color: qty > 0 ? '#c9a84c' : '#ff4444',
                    }}
                  >
                    x{qty}
                  </div>
                  {/* Badge carta nuova */}
                  {isNew && (
                    <span className="absolute top-1 left-1 flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600" />
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {filteredCards.length === 0 && (
            <p className="text-center text-fantasy-silver/40 text-sm py-12">
              {t('collection.empty')}
            </p>
          )}
            </div>{/* fine flex-1 min-w-0 */}
          </div>{/* fine flex gap-6 */}
        </div>
      </div>

      {/* Overlay zoom — inclinazione 3D + badge attivo SOLO QUI */}
      {zoomedCard && (
        <CardZoom
          key={zoomedCard.catalogId}
          card={zoomedCard}
          owned={owned[zoomedCard.catalogId] ?? 0}
          isNew={newCards.has(zoomedCard.catalogId)}
          getSlot={getSlot}
          closing={closing}
          onClosed={handleClosed}
          onRequestClose={handleCloseZoom}
          finishRef={finishClose}
        />
      )}
    </div>
  );
}
