/**
 * home/Hero.jsx — Apertura a tutto schermo.
 *  - Un'unica illustrazione dipinta (public/home/v2/: hero-desktop*.webp sul computer,
 *    hero-mobile.webp sul telefono, composta in verticale con il cavaliere in alto).
 *  - Movimento minimo: uno zoom lentissimo e le braci. Niente parallasse.
 *  - Computer: testo a sinistra. Telefono: testo in basso e pulsante a tutta larghezza.
 */
import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { t } from '../../i18n';
import { onHashClick } from '../../services/smoothScroll';
import Embers from './Embers';
import { prefersReducedMotion } from './motion';

/* due ritagli dello stesso logo: solo scritta, oppure scritta con l'emblema dietro */
const LOGOS = { scritta: { name: 'scritta', w: 1600, h: 596 }, emblema: { name: 'emblema', w: 1500, h: 1170 } };
const LOGO = (import.meta.env.DEV && LOGOS[new URLSearchParams(window.location.search).get('logo')]) || LOGOS.scritta;

export default function Hero({ user }) {
  const root = useRef(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return undefined;
    const ctx = gsap.context(() => {
      const reduce = prefersReducedMotion();
      /* entrata: titolo, frase e pulsanti in sequenza */
      const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
      if (reduce) {
        gsap.set('[data-hero-in]', { opacity: 1 });
      } else {
        intro
          /* l'illustrazione è visibile da subito (serve al primo disegno, LCP): si muovono solo scala e luce */
          /* niente filtri: un velo nero che sfuma costa molto meno a ogni fotogramma */
          .fromTo('[data-hero-bg]', { scale: 1.08 }, { scale: 1, duration: 1.8, ease: 'power2.out' })
          .fromTo('[data-hero-veil]', { opacity: 0.65 }, { opacity: 0, duration: 1.8, ease: 'power2.out' }, 0)
          .fromTo('[data-hero-in]', { y: 34, opacity: 0.15, filter: 'blur(6px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', duration: 1, stagger: 0.12 }, 0.35);
      }
    }, el);
    return () => ctx.revert();
  }, []);

  const playTo = user ? '/lobby' : '/login?mode=signup';
  const stats = [
    { value: '160+', label: t('home.hero.stats.cards') },
    { value: '50K+', label: t('home.hero.stats.players') },
    { value: '∞', label: t('home.hero.stats.strategies') },
  ];

  return (
    <section ref={root} className="relative min-h-[100svh] overflow-hidden bg-[#07060a]" aria-labelledby="hero-title">
      {/* ── sfondo: una sola illustrazione, zoom lentissimo (aw-hero-drift) ── */}
      <div className="absolute inset-0" aria-hidden="true">
        <div data-hero-bg className="absolute inset-0">
          <picture className="aw-hero-drift absolute inset-0 block">
            <source media="(max-width: 767px)" srcSet="/home/v2/hero-mobile.webp 1170w, /home/v2/hero-mobile-1440.webp 1440w" sizes="100vw" />
            <img
              src="/home/v2/hero-desktop.webp" alt="" fetchPriority="high" decoding="async"
              srcSet="/home/v2/hero-desktop-1280.webp 1280w, /home/v2/hero-desktop.webp 1920w, /home/v2/hero-desktop-2560.webp 2560w"
              sizes="100vw"
              className="w-full h-full object-cover object-top md:object-[70%_50%]"
            />
          </picture>
        </div>
        <div data-hero-veil className="absolute inset-0 bg-black opacity-0 pointer-events-none" />
        <Embers className="absolute inset-0 w-full h-full" />
        {/* velature per la leggibilità: a sinistra sul computer, in basso sul telefono */}
        <div className="absolute inset-0 hidden md:block" style={{ background: 'linear-gradient(90deg, rgba(7,6,10,0.94) 0%, rgba(7,6,10,0.72) 30%, rgba(7,6,10,0.15) 58%, rgba(7,6,10,0.35) 100%)' }} />
        <div className="absolute inset-0 md:hidden" style={{ background: 'linear-gradient(180deg, rgba(7,6,10,0.4) 0%, rgba(7,6,10,0) 14%, rgba(7,6,10,0.15) 34%, rgba(7,6,10,0.82) 50%, #07060a 66%)' }} />
        <div className="absolute inset-x-0 bottom-0 h-40" style={{ background: 'linear-gradient(0deg, #07060a, transparent)' }} />
      </div>

      {/* ── contenuto ── */}
      <div className="relative z-10 min-h-[100svh] max-w-7xl mx-auto px-5 sm:px-8 flex flex-col justify-start md:justify-center pb-10 pt-[86vw] sm:pt-[70vw] md:py-24">
        <div className="max-w-2xl text-center md:text-left mx-auto md:mx-0">
          <p data-hero-in className="aw-eyebrow aw-left justify-center md:justify-start opacity-[0.15]">{t('home.hero.eyebrow').split(' · ').map((part, i) => (<span key={i} className="aw-eyebrow-part">{i > 0 && <span className="aw-eyebrow-dot" aria-hidden="true">·</span>}{part}</span>))}</p>
          {/* il titolo resta testo per chi legge con la voce e per i motori di ricerca; a schermo c'è il logo */}
          <h1 id="hero-title" data-hero-in className={`aw-logo aw-logo-${LOGO.name} mt-5 opacity-[0.15]`}>
            <span className="sr-only">{t('home.hero.title1')} &amp; {t('home.hero.title2')}</span>
            <img
              src={`/home/v2/logo-${LOGO.name}.webp`} srcSet={`/home/v2/logo-${LOGO.name}-800.webp 800w, /home/v2/logo-${LOGO.name}.webp ${LOGO.w}w`}
              sizes="(max-width: 767px) 90vw, 640px" width={LOGO.w} height={LOGO.h} alt="" draggable={false} decoding="async"
            />
          </h1>
          <p data-hero-in className="mt-6 text-[#d9d1c1] text-lg sm:text-xl leading-relaxed max-w-xl mx-auto md:mx-0 opacity-[0.15]" style={{ textWrap: 'balance' }}>
            {t('home.hero.tagline')}
          </p>
          <div data-hero-in className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 justify-center md:justify-start opacity-[0.15]">
            <Link to={playTo} className="aw-btn text-lg w-full sm:w-auto">
              {t('home.hero.cta')}
              <svg width="1.125rem" height="1.125rem" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11m-4-4 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </Link>
            <a href="#how" onClick={onHashClick} className="aw-btn-ghost justify-center">{t('home.hero.secondary')}</a>
          </div>
          {!user && <p data-hero-in className="mt-3 text-xs tracking-wide text-[#a9a3b3] opacity-[0.15]">{t('home.hero.ctaNote')}</p>}

          <dl data-hero-in className="mt-10 md:mt-14 grid grid-cols-3 gap-2 max-w-md mx-auto md:mx-0 opacity-[0.15]">
            {stats.map((s, i) => (
              <div key={s.label} className={`text-center md:text-left ${i ? 'md:pl-6 md:border-l md:border-[#c9a84c]/20' : ''}`}>
                <dt className="sr-only">{s.label}</dt>
                <dd className="font-display font-bold text-2xl sm:text-3xl text-[#e8c870]">{s.value}</dd>
                <dd className="text-[0.6875rem] sm:text-xs uppercase tracking-[0.2em] text-[#8f8899] mt-1">{s.label}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* indicazione scroll (solo computer) */}
      <a href="#how" onClick={onHashClick} aria-label={t('home.hero.scroll')} className="hidden md:flex absolute bottom-7 left-1/2 -translate-x-1/2 z-10 flex-col items-center gap-2 text-[0.625rem] uppercase tracking-[0.35em] text-[#8f8899] hover:text-[#e8c870] transition">
        {t('home.hero.scroll')}
        <span className="block w-px h-10 bg-gradient-to-b from-[#c9a84c] to-transparent animate-pulse" />
      </a>
    </section>
  );
}
