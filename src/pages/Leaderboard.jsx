import { useState, useEffect } from 'react';
import Navbar from '../components/layout/Navbar';
import BackToLobby from '../components/layout/BackToLobby';
import PageBackdrop from '../components/layout/PageBackdrop';
import { getLeaderboard } from '../services/elo';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n';
import { useSeo } from '../i18n/Seo';

export default function Leaderboard() {
  const { user } = useAuth();
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  useSeo('leaderboard');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getLeaderboard(50);
        if (!cancelled) {
          setPlayers(data);
        }
      } catch (err) {
        console.error('[Leaderboard] fetch error:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="isolate min-h-screen bg-fantasy-darker">
      <PageBackdrop name="classifica" />
      <Navbar />
      <div className="pt-24 pb-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <BackToLobby />
          <h1 className="font-display font-bold text-3xl text-white mb-8">
            {t('board.titleA')} <span className="text-gold-gradient">{t('board.titleB')}</span>
          </h1>

          {loading ? (
            <div className="text-center text-fantasy-silver py-16 text-lg animate-pulse">{t('board.loading')}</div>
          ) : players.length === 0 ? (
            <div className="text-center text-fantasy-silver py-16 text-lg">{t('board.empty')}</div>
          ) : (
            <div className="bg-fantasy-card border border-fantasy-border rounded-2xl overflow-hidden">
              {/* Intestazione */}
              <div className="grid grid-cols-6 gap-2 px-4 sm:px-6 py-3 bg-fantasy-dark text-fantasy-silver text-xs font-semibold uppercase tracking-wider">
                <div>#</div>
                <div className="col-span-2">{t('board.player')}</div>
                <div className="text-center">{t('board.elo')}</div>
                <div className="text-center">{t('board.wins')}</div>
                <div className="text-center">{t('board.level')}</div>
              </div>

              {/* Righe */}
              {players.map((player, i) => {
                const rank = i + 1;
                const isMe = user && player.id === user.id;
                return (
                  <div
                    key={player.id}
                    className={`grid grid-cols-6 gap-2 px-4 sm:px-6 py-3 border-t border-fantasy-border/50 text-sm ${
                      rank <= 3 ? 'bg-fantasy-gold/5' : ''
                    } ${isMe ? 'ring-1 ring-fantasy-gold/40 bg-fantasy-gold/10' : ''}`}
                  >
                    <div className={`font-bold ${rank <= 3 ? 'text-fantasy-gold' : 'text-fantasy-silver'}`}>
                      {rank <= 3 ? ['\uD83E\uDD47', '\uD83E\uDD48', '\uD83E\uDD49'][rank - 1] : rank}
                    </div>
                    <div className="col-span-2 text-white font-medium truncate">
                      {player.display_name || player.username || t('board.anon')}
                      {isMe && <span className="ml-2 text-xs text-fantasy-gold">{t('board.you')}</span>}
                    </div>
                    <div className="text-center text-fantasy-gold font-semibold">
                      {player.elo ?? 100}
                    </div>
                    <div className="text-center text-green-400">
                      {player.wins ?? 0}
                    </div>
                    <div className="text-center text-fantasy-silver">
                      {t('board.lv', { n: player.level ?? 1 })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
