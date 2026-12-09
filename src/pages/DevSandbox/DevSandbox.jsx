/**
 * DevSandbox.jsx — Pagina wrapper per /dev-game.
 * Renderizza GameBoard3D (R3F) a schermo intero.
 * Le regole vivono nel motore (src/engine), collegato al 3D tramite useGameStore.
 *
 * Modalità:
 *  - /dev-game?run=1 → battaglia della run roguelike salvata (a fine partita si torna alla mappa);
 *  - /dev-game con route state { deckId } → mazzo salvato contro un avversario casuale;
 *  - /dev-game → mazzi casuali.
 */
import { useState, useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import GameBoard3D from './GameBoard3D';
import { useAuth } from '../../context/AuthContext';
import { getUserDecks } from '../../services/decks';
import { loadRun, saveRun } from '../../services/runStorage';
import { buildBattleSides, resolveBattle, NODE_INFO } from '../../engine';
import useGameStore from './useGameStore';

export default function DevSandbox() {
    const [deckLoaded, setDeckLoaded] = useState(false);
    const location = useLocation();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const { user } = useAuth();
    const initGame = useGameStore(s => s.initGame);
    const initBattle = useGameStore(s => s.initBattle);
    const deckId = location.state?.deckId;   // dichiarato a livello componente per le dipendenze dell'effect
    const runMode = params.get('run') === '1';

    useEffect(() => {
        if (deckLoaded) return;

        /* ── Battaglia della run roguelike ── */
        if (runMode) {
            if (!user?.id) return;   // aspetta l'utente: la run è salvata per utente
            const run = loadRun(user.id);
            const sides = run && buildBattleSides(run);
            if (!sides) {
                navigate('/map', { replace: true });
                return;
            }
            const { enemy } = sides;
            const exit = () => {
                const s = useGameStore.getState();
                const res = resolveBattle(run, { outcome: s.outcome, p1: s.p1 });
                if (res.ok) saveRun(user.id, res.run);
                navigate('/map');
            };
            initBattle({
                p1: sides.p1, p2: sides.p2,
                title: `Atto ${run.act} · ${NODE_INFO[enemy.kind].label} — ${enemy.name}`,
                onExit: exit, exitLabel: 'Torna alla mappa',
            });
            setDeckLoaded(true);
            return;
        }

        /* Carica il deck dal DB se deckId è presente nel route state */
        if (deckId && user?.id) {
            getUserDecks(user.id).then(decks => {
                const selected = decks.find(d => d.id === deckId);
                if (selected?.knights?.length && selected?.cards?.length) {
                    initGame(selected.knights, selected.cards);
                } else {
                    /* Fallback: deck random se il deck selezionato non è valido */
                    initGame();
                }
                setDeckLoaded(true);
            }).catch(() => {
                initGame();
                setDeckLoaded(true);
            });
        } else {
            /* Nessun deck selezionato: avvia con deck random */
            initGame();
            setDeckLoaded(true);
        }
    }, [deckId, user?.id, deckLoaded, initGame, initBattle, runMode, navigate]);

    return (
        <div className="h-screen flex overflow-hidden bg-black">
            {/* Scena 3D — viewport a schermo intero */}
            <div className="flex-1 min-w-0 overflow-hidden h-full">
                <GameBoard3D />
            </div>
        </div>
    );
}
