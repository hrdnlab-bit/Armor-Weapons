/**
 * home/Hero.jsx — Apertura a tutto schermo.
 *  - Strati in parallasse (sfondo dipinto, nebbia, braci) che si muovono con lo scroll e col mouse.
 *  - Computer: testo a sinistra, castello e cavaliere a destra.
 *    Telefono: illustrazione verticale, testo in basso e pulsante a tutta larghezza.
 *  I 4 strati (cielo, castello, nebbia, cavaliere) sono in public/home/hero/,
 *  generati da docs/assets-src/hero/make_hero.py a partire dai prompt di docs/PROMPT-HERO.md.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { t } from '../../i18n';
import Embers from './Embers';
import { prefersReducedMotion, isTouch } from './motion';

gsap.registerPlugin(ScrollTrigger);

/** Uno strato della hero: 9:16 sul telefono, 16:9 a 1280 o 1920 px sul computer (public/home/hero/). */
function HeroLayer({ name, priority = false, className = '', bg = false, deferred = false }) {
  // Nebbia e cavaliere arrivano dopo il caricamento della pagina: decodificarli subito
  // ritarderebbe il primo disegno del testo sui telefoni lenti. Entrano con una dissolvenza.
  const [show, setShow] = useState(!deferred);
  const [loaded, setLoaded] = useState(!deferred);
  useEffect(() => {
    if (!deferred) return undefined;
    let t = 0;
    const go = () => { t = window.setTimeout(() => setShow(true), 1500); };
    if (document.readyState === 'complete') go();
    else window.addEventListener('load', go, { once: true });
    return () => { window.removeEventListener('load', go); window.clearTimeout(t); };
  }, [deferred]);
  if (!show) return null;
  return (
    <picture data-hero-bg={bg ? '' : undefined} style={deferred ? { opacity: loaded ? 1 : 0, transition: 'opacity 900ms ease-out' } : undefined}>
      <source media="(max-width: 767px)" srcSet={`/home/hero/${name}-m.webp`} />
      <source media="(max-width: 1400px)" srcSet={`/home/hero/${name}-1280.webp`} />
      <img
        src={`/home/hero/${name}-1920.webp`}
        alt=""
        fetchPriority={priority ? 'high' : 'low'}
        decoding="async"
        onLoad={deferred ? () => setLoaded(true) : undefined}
        className={`w-full h-full object-cover ${className}`}
      />
    </picture>
  );
}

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
      if (reduce) return;
      /* scroll: lo sfondo scende piano, la nebbia più in fretta, il testo sale e sfuma */
      const st = { trigger: el, start: 'top top', end: 'bottom top', scrub: true };
      gsap.to('[data-depth="sky"]', { yPercent: 22, ease: 'none', scrollTrigger: st });
      gsap.to('[data-depth="castle"]', { yPercent: 14, ease: 'none', scrollTrigger: st });
      gsap.to('[data-depth="fog"]', { yPercent: 26, ease: 'none', scrollTrigger: st });
      gsap.to('[data-depth="knight"]', { yPercent: 5, ease: 'none', scrollTrigger: st });
      gsap.to('[data-depth="front"]', { yPercent: -18, opacity: 0, ease: 'none', scrollTrigger: { ...st, end: '70% top' } });
    }, el);

    /* mouse: ogni strato si sposta di poco, in proporzione alla sua profondità */
    let off = () => {};
    if (!isTouch() && !prefersReducedMotion()) {
      const layers = [...el.querySelectorAll('[data-mouse]')].map((n) => ({
        n, k: Number(n.dataset.mouse),
        x: gsap.quickTo(n, 'x', { duration: 1.2, ease: 'power3.out' }),
        y: gsap.quickTo(n, 'y', { duration: 1.2, ease: 'power3.out' }),
      }));
      const move = (e) => {
        const dx = e.clientX / window.innerWidth - 0.5;
        const dy = e.clientY / window.innerHeight - 0.5;
        layers.forEach((l) => { l.x(-dx * l.k); l.y(-dy * l.k * 0.6); });
      };
      window.addEventListener('pointermove', move, { passive: true });
      off = () => window.removeEventListener('pointermove', move);
    }
    return () => { off(); ctx.revert(); };
  }, []);

  const playTo = user ? '/lobby' : '/login?mode=signup';
  const stats = [
    { value: '160+', label: t('home.hero.stats.cards') },
    { value: '50K+', label: t('home.hero.stats.players') },
    { value: '∞', label: t('home.hero.stats.strategies') },
  ];

  return (
    <section ref={root} className="relative min-h-[100svh] overflow-hidden bg-[#07060a]" aria-labelledby="hero-title">
      {/* ── strati di sfondo: cielo, castello, nebbia, cavaliere (docs/PROMPT-HERO.md) ── */}
      <div className="absolute inset-0" aria-hidden="true">
        <div data-depth="sky" className="absolute inset-0">
          <div data-mouse="10" className="aw-hero-layer">
            <HeroLayer name="cielo" priority className="object-[50%_30%]" bg />
          </div>
        </div>
        <div data-depth="castle" className="absolute inset-0">
          <div data-mouse="22" className="aw-hero-layer">
            <HeroLayer name="castello" priority className="object-[60%_100%] md:object-center" />
          </div>
        </div>
        <div data-depth="fog" className="absolute inset-0">
          <div data-mouse="38" className="aw-hero-layer" style={{ opacity: 0.55 }}>
            <HeroLayer name="nebbia" deferred className="object-bottom" />
          </div>
        </div>
        <div data-depth="knight" className="absolute inset-0">
          <div data-mouse="56" className="aw-hero-layer">
            <HeroLayer name="cavaliere" deferred className="aw-hero-knight object-[50%_100%] md:object-[100%_100%]" />
          </div>
        </div>
        <div data-hero-veil className="absolute inset-0 bg-black opacity-0 pointer-events-none" />
        <div data-mouse="70" className="absolute inset-0">
          <Embers className="absolute inset-0 w-full h-full" />
        </div>
        {/* velature per la leggibilità: a sinistra sul computer, in basso sul telefono */}
        <div className="absolute inset-0 hidden md:block" style={{ background: 'linear-gradient(90deg, rgba(7,6,10,0.94) 0%, rgba(7,6,10,0.72) 30%, rgba(7,6,10,0.15) 58%, rgba(7,6,10,0.35) 100%)' }} />
        <div className="absolute inset-0 md:hidden" style={{ background: 'linear-gradient(180deg, rgba(7,6,10,0.55) 0%, rgba(7,6,10,0.05) 30%, rgba(7,6,10,0.7) 58%, #07060a 88%)' }} />
        <div className="absolute inset-x-0 bottom-0 h-40" style={{ background: 'linear-gradient(0deg, #07060a, transparent)' }} />
      </div>

      {/* ── contenuto ── */}
      <div data-depth="front" className="relative z-10 min-h-[100svh] max-w-7xl mx-auto px-5 sm:px-8 flex flex-col justify-end md:justify-center pb-10 pt-24 md:py-24">
        <div className="max-w-2xl text-center md:text-left mx-auto md:mx-0">
          <p data-hero-in className="aw-eyebrow aw-left justify-center md:justify-start opacity-[0.15]">{t('home.hero.eyebrow').split(' · ').map((part, i) => (<span key={i} className="aw-eyebrow-part">{i > 0 && <span className="aw-eyebrow-dot" aria-hidden="true">·</span>}{part}</span>))}</p>
          <h1 id="hero-title" data-hero-in className="aw-title mt-5 opacity-[0.15]">
            <span className="aw-gold">{t('home.hero.title1')}</span>
            <span className="block md:inline text-white/90 text-[0.55em] align-middle md:mx-3">&amp;</span>
            <span className="aw-gold md:block">{t('home.hero.title2')}</span>
          </h1>
          <p data-hero-in className="mt-6 text-[#d9d1c1] text-lg sm:text-xl leading-relaxed max-w-xl mx-auto md:mx-0 opacity-[0.15]" style={{ textWrap: 'balance' }}>
            {t('home.hero.tagline')}
          </p>
          <div data-hero-in className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 justify-center md:justify-start opacity-[0.15]">
            <Link to={playTo} className="aw-btn text-lg w-full sm:w-auto">
              {t('home.hero.cta')}
              <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11m-4-4 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </Link>
            <a href="#how" className="aw-btn-ghost justify-center">{t('home.hero.secondary')}</a>
          </div>
          {!user && <p data-hero-in className="mt-3 text-xs tracking-wide text-[#a9a3b3] opacity-[0.15]">{t('home.hero.ctaNote')}</p>}

          <dl data-hero-in className="mt-10 md:mt-14 grid grid-cols-3 gap-2 max-w-md mx-auto md:mx-0 opacity-[0.15]">
            {stats.map((s, i) => (
              <div key={s.label} className={`text-center md:text-left ${i ? 'md:pl-6 md:border-l md:border-[#c9a84c]/20' : ''}`}>
                <dt className="sr-only">{s.label}</dt>
                <dd className="font-display font-bold text-2xl sm:text-3xl text-[#e8c870]">{s.value}</dd>
                <dd className="text-[11px] sm:text-xs uppercase tracking-[0.2em] text-[#8f8899] mt-1">{s.label}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* indicazione scroll (solo computer) */}
      <a href="#how" aria-label={t('home.hero.scroll')} className="hidden md:flex absolute bottom-7 left-1/2 -translate-x-1/2 z-10 flex-col items-center gap-2 text-[10px] uppercase tracking-[0.35em] text-[#8f8899] hover:text-[#e8c870] transition">
        {t('home.hero.scroll')}
        <span className="block w-px h-10 bg-gradient-to-b from-[#c9a84c] to-transparent animate-pulse" />
      </a>
    </section>
  );
}
