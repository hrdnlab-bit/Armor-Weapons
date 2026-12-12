import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import Navbar from '../components/layout/Navbar';
import BoosterOpening from '../components/pack/BoosterOpening';
import { ownedPacks } from '../services/shopPacks';
import ChestOpening from '../components/ChestOpening';
import { useAuth } from '../context/AuthContext';
import { getPendingPacks } from '../services/packs';
import { hasClaimedStarter } from '../services/starterChest';
import { generateStarterDeck } from '../game/data/cardLibrary';
import { playMedievalSound } from '../game/data/medievalAudio';
import { t } from '../i18n';
import { useSeo } from '../i18n/Seo';
import GameIcon from '../components/GameIcon';
import FriendMatch from './lobby/FriendMatch';

const LEVEL_RANKS = [1, 10, 20, 30, 50, 100];   // livello minimo di ogni grado (nomi in i18n: lobby.ranks)

function getRank(level = 1) {
  let i = 0;
  LEVEL_RANKS.forEach((min, k) => { if (level >= min) i = k; });
  return t('lobby.ranks')[i];
}

const QUICK_ACTIONS = [
  { key: 'map', to: '/mappa', icon: 'banner' },
  { key: 'collection', to: '/collection', icon: 'cards' },
  { key: 'deck', to: '/deck-builder', icon: 'chest' },
  { key: 'shop', to: '/shop', icon: 'pouch' },
  { key: 'leaderboard', to: '/leaderboard', icon: 'trophy' },
  { key: 'profile', to: '/profile', icon: 'helm' },
];

/* ── Stemma Araldico (Heraldic Badge) ──────────────── */
function HeraldicBadge({ tier }) {
  if (!tier) return null;

  const badges = {
    'tier-1': {
      // Ferro battuto
      base: '#6b6b6b', accent: '#8a8a8a', shine: '#b0b0b0',
      inner: '#4a4a4a', label: 'I',
    },
    'tier-2': {
      // Argento antico
      base: '#a8a8b8', accent: '#c0c0d0', shine: '#e0e0f0',
      inner: '#8a8a9a', label: 'II',
    },
    'tier-3': {
      // Oro brunito
      base: '#c9a84c', accent: '#e4c96a', shine: '#ffd700',
      inner: '#a08030', label: 'III',
    },
  };

  const b = badges[tier];
  if (!b) return null;

  return (
    <div className="absolute -top-1 -right-1 z-10" title={t('lobby.tier', { n: b.label })}>
      <svg width="1.75rem" height="2rem" viewBox="0 0 28 32">
        {/* Forma dello scudo */}
        <path
          d="M14 1 L26 5 L26 16 Q26 26 14 31 Q2 26 2 16 L2 5 Z"
          fill={b.base}
          stroke={b.accent}
          strokeWidth="1.5"
        />
        {/* Piastra interna */}
        <path
          d="M14 4 L23 7 L23 15 Q23 23 14 27 Q5 23 5 15 L5 7 Z"
          fill={b.inner}
          stroke={b.accent}
          strokeWidth="0.5"
        />
        {/* Riflesso di luce */}
        <path
          d="M8 7 L14 5 L14 14 L8 12 Z"
          fill={b.shine}
          opacity="0.15"
        />
        {/* Numero tier */}
        <text
          x="14" y="18"
          textAnchor="middle"
          fill={b.shine}
          fontSize="8"
          fontFamily="Cinzel, serif"
          fontWeight="bold"
        >
          {b.label}
        </text>
      </svg>
    </div>
  );
}

export default function Lobby() {
  const { user, profile, gold, refreshProfile } = useAuth();
  const [pendingPacks, setPendingPacks] = useState([]);
  const [openingPack, setOpeningPack] = useState(null);
  const [showStarterChest, setShowStarterChest] = useState(false);
  const [firstBattle, setFirstBattle] = useState(false);   // dopo il forziere iniziale: invito alla prima partita
  useSeo('lobby');

  const level   = profile?.level  ?? 1;
  const wins    = profile?.wins   ?? 0;
  const losses  = profile?.losses ?? 0;
  const elo     = profile?.elo    ?? 100;
  const rank    = getRank(level);
  const avatarUrl = user?.user_metadata?.avatar_url;
  const displayName = profile?.username
    ?? user?.user_metadata?.full_name
    ?? t('profile.player');
  const tier = profile?.subscription_tier;
  const winRate = wins + losses > 0 ? Math.round((wins / (wins + losses)) * 100) : 0;

  // Carica i pacchetti in sospeso
  useEffect(() => {
    if (!user) return;
    getPendingPacks(user.id).then(setPendingPacks);
  }, [user]);

  // Controlla se il forziere iniziale deve essere mostrato
  useEffect(() => {
    if (!user) return;
    hasClaimedStarter(user.id).then(claimed => {
      if (!claimed) setShowStarterChest(true);
    });
  }, [user]);

  /* solo in sviluppo: /lobby?forziere=prova rivede l'apertura con un mazzo di prova, senza salvare niente */
  const [chestPreview, setChestPreview] = useState(() => (import.meta.env.DEV && new URLSearchParams(window.location.search).get('forziere') === 'prova' ? generateStarterDeck() : null));

  const handleStarterChestClosed = useCallback(() => {
    setShowStarterChest(false);
    setChestPreview(null);
    setFirstBattle(true);
    if (refreshProfile) refreshProfile();
  }, [refreshProfile]);

  const handleOpenPack = useCallback((pack) => {
    playMedievalSound('parchment');
    setOpeningPack(pack);
  }, []);

  const handlePackClosed = useCallback(() => {
    setOpeningPack(null);
    // Aggiorna la lista dei pacchetti
    if (user) getPendingPacks(user.id).then(setPendingPacks);
  }, [user]);

  return (
    <div className="min-h-screen bg-fantasy-darker">
      <Navbar />

      <div className="pt-24 pb-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          {/* ── Info Giocatore (compatto, senza paperdoll) ── */}
          <div className="bg-fantasy-card border border-fantasy-border rounded-2xl p-6 sm:p-8 mb-8">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
              {/* Avatar con stemma araldico */}
              <div className="relative shrink-0">
                <div className={`w-24 h-24 rounded-full bg-gradient-to-br from-fantasy-gold/30 to-fantasy-purple/30 flex items-center justify-center text-4xl overflow-hidden ${
                  tier === 'tier-3' ? 'border-3 border-fantasy-purple-light shadow-[0_0_20px_rgba(107,63,160,0.4)]'
                  : tier === 'tier-2' ? 'border-3 border-fantasy-gold shadow-[0_0_20px_rgba(201,168,76,0.3)]'
                  : 'border-2 border-fantasy-border'
                }`}>
                  {avatarUrl
                    ? <img src={avatarUrl} alt="avatar" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    : <GameIcon name="shield" size={44} />
                  }
                </div>
                <HeraldicBadge tier={tier} />
              </div>

              <div className="flex-1 text-center sm:text-left">
                <h1 className="font-display font-bold text-2xl text-white mb-1">{displayName}</h1>
                <p className="text-fantasy-gold text-sm font-semibold mb-1">
                  {t('lobby.rankLine', { rank, level })}
                </p>
                {profile?.faction && (
                  <p className="text-fantasy-silver text-xs mb-3">
                    {t('profile.factions')[profile.faction]}
                  </p>
                )}
                {/* Riga statistiche */}
                <div className="flex flex-wrap justify-center sm:justify-start gap-5 text-sm">
                  <div>
                    <span className="text-fantasy-silver text-xs">{t('lobby.wins')}</span>
                    <p className="text-fantasy-green font-bold text-lg">{wins}</p>
                  </div>
                  <div>
                    <span className="text-fantasy-silver text-xs">{t('lobby.losses')}</span>
                    <p className="text-fantasy-red font-bold text-lg">{losses}</p>
                  </div>
                  <div>
                    <span className="text-fantasy-silver text-xs">{t('lobby.winRate')}</span>
                    <p className="text-white font-bold text-lg">{winRate}%</p>
                  </div>
                  <div>
                    <span className="text-fantasy-silver text-xs">ELO</span>
                    <p className="text-fantasy-purple-light font-bold text-lg">{elo}</p>
                  </div>
                  <div>
                    <span className="text-fantasy-silver text-xs">{t('lobby.coins')}</span>
                    <p className="text-fantasy-gold font-bold text-lg"><GameIcon name="coin" size={18} className="mr-1" />{gold}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ── Dopo il forziere iniziale: la prima battaglia ── */}
          {firstBattle && (
            <div className="mb-8 rounded-2xl border border-fantasy-gold/50 bg-gradient-to-r from-fantasy-gold/10 to-transparent p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
              <div className="flex-1">
                <h2 className="font-display font-bold text-white text-xl">{t('lobby.firstTitle')}</h2>
                <p className="text-fantasy-silver text-sm mt-1">{t('lobby.firstBody')}</p>
              </div>
              <Link to="/fate" className="shrink-0 px-7 py-3 rounded-xl bg-gradient-to-r from-fantasy-gold to-fantasy-gold-light text-fantasy-darker font-display font-bold tracking-wider hover:brightness-110 transition">
                {t('lobby.firstCta')}
              </Link>
            </div>
          )}

          {/* ── Pacchetti in Sospeso (se presenti) ──────── */}
          {pendingPacks.length > 0 && (
            <div className="bg-gradient-to-r from-fantasy-gold/5 to-fantasy-purple/5 border border-fantasy-gold/30 rounded-2xl p-5 mb-8">
              <div className="flex items-center gap-3 mb-4">
                <GameIcon name="chest" size={28} />
                <h2 className="font-display font-bold text-white text-lg">
                  {t('lobby.pendingTitle')}
                </h2>
                <span className="flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-3 w-3 rounded-full bg-red-500 opacity-75" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600" />
                </span>
              </div>
              <div className="flex flex-wrap gap-4">
                {pendingPacks.map(pack => (
                  <button
                    key={pack.id}
                    onClick={() => handleOpenPack(pack)}
                    className="group bg-fantasy-card border border-fantasy-gold/40 rounded-xl p-4 text-center hover:border-fantasy-gold hover:-translate-y-1 transition-all duration-300 w-36"
                  >
                    <GameIcon name="cards" size={40} className="block mx-auto mb-2" />
                    <p className="font-display font-semibold text-fantasy-gold text-xs">
                      {pack.pack_type === 'premium' ? t('lobby.packPremium') : t('lobby.packStandard')}
                    </p>
                    <p className="text-fantasy-silver text-[0.625rem] mt-1 group-hover:text-white transition">
                      {t('lobby.tapToOpen')}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ── Griglia Azioni Rapide ──────────────────── */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {QUICK_ACTIONS.map((action) => (
              <Link
                key={action.to}
                to={action.to}
                className="group bg-fantasy-card border border-fantasy-border rounded-2xl p-5 text-center hover:border-fantasy-gold/40 hover:-translate-y-1 transition-all duration-300"
              >
                <GameIcon name={action.icon} size={40} className="block mx-auto mb-3 transition-transform duration-300 group-hover:scale-110" />
                <h3 className="font-display font-semibold text-white text-sm group-hover:text-fantasy-gold transition">
                  {t('lobby.actions')[action.key][0]}
                </h3>
                <p className="text-fantasy-silver text-xs mt-1">{t('lobby.actions')[action.key][1]}</p>
              </Link>
            ))}
          </div>

          {/* ── Pulsanti Gioca ──────────────────────────── */}
          <div className="mt-10 flex flex-col items-center gap-4">
            <Link
              to="/fate"
              className="inline-block px-14 py-4 rounded-xl bg-gradient-to-r from-fantasy-gold to-fantasy-gold-light text-fantasy-darker font-display font-bold text-xl tracking-wider hover:brightness-110 hover:shadow-[0_0_50px_rgba(201,168,76,0.3)] transition-all duration-300"
            >
              <GameIcon name="swords" size={22} tone="#1a1206" className="mr-2" />{t('lobby.playAi')}
            </Link>
            <FriendMatch userId={user?.id} />
          </div>
        </div>
      </div>

      {/* ── Overlay Apertura Pacchetto ──────────── */}
      <AnimatePresence>
        {openingPack && (
          <BoosterOpening
            pack={ownedPacks[openingPack.pack_type === 'premium' ? 'premium' : 'standard']}
            packId={openingPack.id}
            allowCancel
            onClose={handlePackClosed}
            onCardsAdded={() => {}}
          />
        )}
      </AnimatePresence>

      {/* ── Overlay Forziere Iniziale ──────────────── */}
      <AnimatePresence>
        {(showStarterChest || chestPreview) && (
          <ChestOpening
            preview={chestPreview}
            onClose={handleStarterChestClosed}
            onCardsAdded={() => {}}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

