/**
 * FatePage.jsx — Terza versione del gioco (/fate): la partita al tavolo.
 *
 * Oggi /fate è una partita singola contro un avversario (match/, scene/MatchScene, ui/MatchHUD).
 * La modalità "run" (mappa, cibo, atti, eventi…) è in pausa dietro FATE_FEATURES.runMode
 * (src/fate/config.js): il suo codice resta in store.js, scene/FateScene.jsx, ui/FateHUD.jsx.
 */
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FATE_FEATURES } from './config';
import useFateStore from './store';
import FateScene from './scene/FateScene';
import FateHUD from './ui/FateHUD';
import useMatchStore from './match/matchStore';
import MatchScene from './scene/MatchScene';
import MatchHUD from './ui/MatchHUD';
import { loadCardAssets } from './scene/cardFaces';
import { preloadFateAudio } from './audio/fateAudio';
import { setCursor, cursorStyle } from './ui/cursor';
import { isValidDeck } from './logic/players';
import LoadingScreen from './ui/LoadingScreen';
import { markReveal } from './scene/Warmup';
import { t } from '../i18n';
import { useSeo } from '../i18n/Seo';
import { setInGame } from '../services/presence';
import { useUiScale } from '../services/uiScale';
import { resumeRoom, pauseRoom } from './online/room';
import { parseCode, dropInvite } from './online/code';
import { readCampaign } from '../campaign/store';
import { campaignOpponent, battleMods, matchCampaignInfo } from '../campaign/battle';

/* Partite già avviate da "Inizia partita" del Deck Builder: lo stato della rotta
   sopravvive al doppio effetto di StrictMode, quindi ogni richiesta vale una volta sola. */
const startedFromBuilder = new Set();

const shell = { position: 'fixed', inset: 0, background: '#070405', overflow: 'hidden', userSelect: 'none' };

function RunMode() {
  const { user } = useAuth();
  const load = useFateStore((s) => s.load);
  const unload = useFateStore((s) => s.unload);
  useEffect(() => {
    load(user?.id);
    return () => unload();
  }, [user?.id, load, unload]);
  return (
    <div style={shell}>
      <FateScene />
      <FateHUD />
    </div>
  );
}

/* caratteri usati dall'interfaccia e dalle facce delle carte (disegnate su canvas) */
const FONTS = ['600 20px Cinzel', '700 20px Cinzel', '400 16px "IM Fell English"', 'italic 400 16px "IM Fell English"'];
function loadFonts() {
  if (typeof document === 'undefined' || !document.fonts?.load) return Promise.resolve();
  return Promise.all(FONTS.map((f) => document.fonts.load(f).catch(() => {}))).then(() => document.fonts.ready);
}

/** Peso del caricamento file (carte, audio, caratteri) nella barra; il resto è la scena */
const ASSET_WEIGHT = 0.4;

function MatchMode() {
  const { user } = useAuth();
  useSeo('game');
  const load = useMatchStore((s) => s.load);
  const unload = useMatchStore((s) => s.unload);
  const matchId = useMatchStore((s) => s.match?.id ?? null);
  const playing = useMatchStore((s) => s.match?.status === 'playing');
  useEffect(() => { setInGame(playing); return () => setInGame(false); }, [playing]);
  const [ready, setReady] = useState(false);
  const [assetPct, setAssetPct] = useState(0);
  const [warmPct, setWarmPct] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [warmed, setWarmed] = useState(null);        // warmKey già pronta
  const location = useLocation();
  const navigate = useNavigate();
  const startDeck = location.state?.startDeck;
  const nonce = location.state?.nonce;
  const warmKey = matchId ?? 'idle';
  /* partita con un amico: /fate?room=new oppure /fate?room=CODICE (fate/online) */
  const [params] = useSearchParams();
  const room = params.get('room');

  useEffect(() => {
    let alive = true;
    let cards = 0;
    let rest = 0;
    const update = () => { if (alive) setAssetPct(cards * 0.8 + rest * 0.2); };
    const others = [preloadFateAudio(), loadFonts()];
    others.forEach((p) => Promise.resolve(p).finally(() => { rest += 1 / others.length; update(); }));
    Promise.all([
      loadCardAssets((done, total) => { cards = total ? done / total : 0; update(); }),
      ...others,
    ]).then(() => { if (alive) setReady(true); });
    setCursor();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!ready || room) return undefined;
    load(user?.id);
    return () => unload();
  }, [ready, room, user?.id, load, unload]);

  /* stanza online: chi ha ricaricato rientra da solo, gli altri scelgono il mazzo (OnlinePanel) */
  useEffect(() => {
    if (!ready || !room) return undefined;
    unload();
    const code = parseCode(room);
    if (code) { dropInvite(); resumeRoom(code, user?.id); }
  }, [ready, room, user?.id, unload]);
  useEffect(() => (room ? () => pauseRoom() : undefined), [!!room]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* arrivo da "Inizia partita" del Deck Builder: il mazzo è già selezionato, si sceglie la
     difficoltà nel pannello d'inizio. Una partita in corso non si butta via: si finisce o si abbandona. */
  useEffect(() => {
    if (!ready || room) return;
    if (startDeck && nonce && !startedFromBuilder.has(nonce)) {
      startedFromBuilder.add(nonce);
      const st = useMatchStore.getState();
      if (st.match?.status === 'playing') {
        useMatchStore.setState({ notice: t('game.busyDeck') });
      } else if (isValidDeck(startDeck)) {
        st.leave();
      }
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [ready, room, startDeck, nonce, navigate, location.pathname]);

  /* arrivo dalla Mappa ("In battaglia"): la battaglia è già pagata nella campagna, qui si siede al tavolo
     con l'avversario a tema e la regola del luogo. Dopo un ricaricamento la partita salvata riprende da sola. */
  const campaignReq = location.state?.campaign;
  useEffect(() => {
    if (!ready || !campaignReq?.nonce || startedFromBuilder.has(campaignReq.nonce)) return;
    startedFromBuilder.add(campaignReq.nonce);
    const st = useMatchStore.getState();
    const camp = readCampaign(user?.id ?? null);
    const b = camp?.battle;
    if (st.match?.campaign?.nonce !== campaignReq.nonce && b?.nonce === campaignReq.nonce) {
      const deck = isValidDeck(campaignReq.deck) ? campaignReq.deck : undefined;
      st.start({
        deck, deckName: campaignReq.deckName,
        opponent: campaignOpponent(b, camp.faction), mods: battleMods(b), campaign: matchCampaignInfo(b),
      });
    }
    navigate(location.pathname, { replace: true, state: null });
  }, [ready, campaignReq, user?.id, navigate, location.pathname]);

  const onWarmReady = useCallback(() => {
    setWarmed(warmKey); setRevealed(true); markReveal();
    useMatchStore.getState().reveal(warmKey);     // ora si vede il tavolo: parte la distribuzione
  }, [warmKey]);
  const first = !revealed;
  const warming = ready && warmed !== warmKey && (first || warmKey !== 'idle');
  /* nuova partita: velo breve mentre si compilano carte e cavalieri (non quando si torna al menu) */
  const veil = !ready || warming;
  const progress = first ? ASSET_WEIGHT * assetPct + (ready ? (1 - ASSET_WEIGHT) * warmPct : 0) : warmPct;

  return (
    <div style={{ ...shell, cursor: cursorStyle }}>
      {ready && (
        <>
          <MatchScene warmKey={warmKey} onWarmProgress={setWarmPct} onWarmReady={onWarmReady} warmQuietMs={first ? 500 : 150} />
          <MatchHUD room={room} />
        </>
      )}
      <LoadingScreen
        visible={veil}
        progress={progress}
        label={!ready ? t('game.loadAssets') : first ? t('game.loadCandles') : t('game.loadShuffle')}
      />
    </div>
  );
}

export default function FatePage() {
  /* oltre 1080p l'interfaccia della partita (in pixel) si ingrandisce con `zoom`: classe .fate-z in index.css */
  const k = useUiScale();
  useLayoutEffect(() => {
    const h = document.documentElement;
    h.classList.add('aw-game');
    h.style.setProperty('--fate-k', k.toFixed(3));
    return () => { h.classList.remove('aw-game'); h.style.removeProperty('--fate-k'); };
  }, [k]);
  return FATE_FEATURES.runMode ? <RunMode /> : <MatchMode />;
}
