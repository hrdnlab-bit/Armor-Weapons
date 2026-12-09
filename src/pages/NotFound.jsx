import { Link } from 'react-router-dom';
import { t } from '../i18n';
import GameIcon from '../components/GameIcon';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-fantasy-darker flex items-center justify-center px-4">
      <div className="text-center">
        <GameIcon name="swords" size={110} className="block mx-auto mb-4" />
        <h1 className="font-display font-bold text-5xl text-white mb-4">404</h1>
        <p className="text-fantasy-silver text-lg mb-8">
          {t('notFound.body')}
        </p>
        <Link
          to="/"
          className="inline-block px-8 py-3 rounded-xl bg-gradient-to-r from-fantasy-gold to-fantasy-gold-light text-fantasy-darker font-display font-bold text-sm tracking-wider hover:brightness-110 transition"
        >
          {t('notFound.home')}
        </Link>
      </div>
    </div>
  );
}
