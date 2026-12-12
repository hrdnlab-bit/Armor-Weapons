/** Credits.jsx — /crediti: opere di altri usate nel sito con licenza che chiede l'attribuzione. */
import Navbar from '../components/layout/Navbar';
import { useSeo } from '../i18n/Seo';
import { t } from '../i18n';

const A = 'text-fantasy-gold underline underline-offset-4 hover:text-fantasy-gold-light';

export default function Credits() {
  useSeo('credits');
  return (
    <div className="min-h-screen bg-fantasy-darker">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 pb-20 pt-28 sm:px-6">
        <h1 className="font-display text-3xl font-bold text-white">{t('credits.title')}</h1>
        <p className="mt-4 text-[0.9375rem] leading-relaxed text-fantasy-silver">{t('credits.intro')}</p>
        <h2 className="mt-10 font-display text-xl font-bold text-white">{t('credits.booster')}</h2>
        <p className="mt-2 text-[0.9375rem] leading-relaxed text-[#d9d3e4]">
          «<a className={A} href="https://sketchfab.com/3d-models/trading-card-pack-26d1a87e47814d0ea3a710d169e3a671" target="_blank" rel="noopener noreferrer">Trading Card Pack</a>», Mhew2 Creations (goonmize1),{' '}
          <a className={A} href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. {t('credits.boosterChanges')}
        </p>
        <h2 className="mt-10 font-display text-xl font-bold text-white">{t('credits.free')}</h2>
        <p className="mt-2 text-[0.9375rem] leading-relaxed text-[#d9d3e4]">{t('credits.freeBody')}</p>
      </main>
    </div>
  );
}
