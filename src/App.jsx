import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';
import ProtectedRoute from './components/ProtectedRoute';
import { MusicDirector } from './components/AudioSettings';
import { startPresence } from './services/presence';
import { LEGACY_PATH_MAP } from './campaign/config';

// Pages — Pubbliche
import Homepage from './pages/Homepage';
import Login from './pages/Login';
import NotFound from './pages/NotFound';

// Pages — Protette (post-login): caricate solo quando servono, così la Home non scarica motore e pagine di gioco
const CharacterCreation = lazy(() => import('./pages/CharacterCreation'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const Lobby = lazy(() => import('./pages/Lobby'));
const DeckBuilder = lazy(() => import('./pages/DeckBuilder'));
const Collection = lazy(() => import('./pages/Collection'));
const Shop = lazy(() => import('./pages/Shop'));
const Leaderboard = lazy(() => import('./pages/Leaderboard'));
const Profile = lazy(() => import('./pages/Profile'));
const Support = lazy(() => import('./pages/Support'));
const SupportAdmin = lazy(() => import('./pages/SupportAdmin'));
const Credits = lazy(() => import('./pages/Credits'));
/* vecchia mappa a percorso: codice tenuto, fuori dal menu (LEGACY_PATH_MAP in campaign/config.js) */
const Map = lazy(() => import('./pages/Map'));
/* campagna della mappa (/mappa). L'anteprima della guerra fra fazioni (pages/Kingdom.jsx) resta nel
   codice per la fase "guerra" e non ha più una rotta: /regno porta alla campagna. */
const Mappa = lazy(() => import('./pages/Mappa'));

// Game
const GameBoard = lazy(() => import('./game/GameBoard'));

// Dev Sandbox — lazy: la pipeline 3D (R3F + Three.js + GSAP) non si carica al boot
const DevSandbox = lazy(() => import('./pages/DevSandbox/DevSandbox'));
// Terza versione (roguelike al tavolo) — lazy come il dev-game
const FatePage = lazy(() => import('./fate/FatePage'));

/* Loader generico per i lazy chunk */
function PageLoader() {
  return (
    <div style={{ minHeight: '100vh', background: '#060609', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ color: '#c9a84c', fontFamily: 'Cinzel, serif', letterSpacing: '0.2em' }}>
        Caricamento…
      </div>
    </div>
  );
}

/* Musica di sottofondo e pulsante impostazioni audio per tutto il sito.
   Nel gioco (/fate) l'ingranaggio sta nell'HUD; il vecchio tavolo (/play, /dev-game) ha il suo audio. */
/** Musica di sottofondo solo nel gioco (/fate); il sito non ha musica né impostazioni audio */
function GameMusic() {
  const { pathname } = useLocation();
  return pathname.startsWith('/fate') ? <MusicDirector /> : null;
}

export default function App() {
  useEffect(() => { startPresence(); }, []);
  return (
    <>
    <GameMusic />
    <Suspense fallback={<PageLoader />}>
    <Routes>
      {/* ── Rotte Pubbliche ──────────────────────── */}
      <Route path="/" element={<Homepage />} />
      <Route path="/login" element={<Login />} />

      {/* ── Rotte Protette ───────────────────────── */}
      <Route
        path="/character-creation"
        element={
          <ProtectedRoute>
            <CharacterCreation />
          </ProtectedRoute>
        }
      />
      <Route
        path="/onboarding"
        element={
          <ProtectedRoute>
            <Onboarding />
          </ProtectedRoute>
        }
      />
      <Route
        path="/lobby"
        element={
          <ProtectedRoute>
            <Lobby />
          </ProtectedRoute>
        }
      />
      <Route
        path="/play"
        element={
          <ProtectedRoute>
            <GameBoard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/collection"
        element={
          <ProtectedRoute>
            <Collection />
          </ProtectedRoute>
        }
      />
      <Route
        path="/deck-builder"
        element={
          <ProtectedRoute>
            <DeckBuilder />
          </ProtectedRoute>
        }
      />
      <Route
        path="/shop"
        element={
          <ProtectedRoute>
            <Shop />
          </ProtectedRoute>
        }
      />
      <Route
        path="/leaderboard"
        element={
          <ProtectedRoute>
            <Leaderboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <Profile />
          </ProtectedRoute>
        }
      />
      {/* Supporto: pagina utente e gestione (i dati admin li concede solo il server) */}
      <Route path="/supporto" element={<ProtectedRoute><Support /></ProtectedRoute>} />
      <Route path="/admin/supporto" element={<ProtectedRoute><SupportAdmin /></ProtectedRoute>} />
      <Route path="/crediti" element={<Credits />} />
      {/* Campagna della mappa */}
      <Route
        path="/mappa"
        element={
          <ProtectedRoute>
            <Mappa />
          </ProtectedRoute>
        }
      />
      <Route path="/regno" element={<Navigate to="/mappa" replace />} />
      <Route
        path="/map"
        element={LEGACY_PATH_MAP ? (
          <ProtectedRoute>
            <Map />
          </ProtectedRoute>
        ) : <Navigate to="/mappa" replace />}
      />

      {/* ── Dev Sandbox (nascosto) ──────────── */}
      <Route
        path="/dev-game"
        element={
          <ProtectedRoute>
            <Suspense fallback={<PageLoader />}>
              <DevSandbox />
            </Suspense>
          </ProtectedRoute>
        }
      />

      {/* ── Terza versione: roguelike al tavolo ──── */}
      <Route
        path="/fate"
        element={
          <ProtectedRoute>
            <Suspense fallback={<PageLoader />}>
              <FatePage />
            </Suspense>
          </ProtectedRoute>
        }
      />

      {/* ── 404 ──────────────────────────────────── */}
      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
    </>
  );
}
