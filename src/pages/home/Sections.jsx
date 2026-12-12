/**
 * home/Sections.jsx — Modalità di gioco, Mondo (fazioni), Gioca ovunque, Chiamata finale.
 */
import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { t } from '../../i18n';
import { artPath, artSrcSet } from '../../services/cardArt';
import TypeEmblem from '../../components/TypeEmblem';
import { prefersReducedMotion } from './motion';

gsap.registerPlugin(ScrollTrigger);

/** Entrata standard allo scroll per gli elementi con data-reveal dentro `ref` */
function useReveal(ref, extra) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return undefined;
    const ctx = gsap.context(() => {
      gsap.utils.toArray('[data-reveal]').forEach((n) => {
        gsap.fromTo(n, { y: 48, opacity: 0 }, {
          y: 0, opacity: 1, duration: 1, ease: 'power3.out', delay: Number(n.dataset.reveal || 0),
          scrollTrigger: { trigger: n, start: 'top 88%' },
        });
      });
      extra?.(el);
    }, el);
    return () => ctx.revert();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

function SectionHead({ k, id }) {
  return (
    <div className="text-center max-w-2xl mx-auto">
      <p data-reveal className="aw-eyebrow">{t(`home.${k}.eyebrow`)}</p>
      <h2 data-reveal="0.05" id={id} className="aw-h2 mt-4">{t(`home.${k}.title`)}</h2>
      <p data-reveal="0.1" className="aw-lead mt-4">{t(`home.${k}.lead`)}</p>
    </div>
  );
}

/* ═══════ Modalità di gioco (al posto di "Ultime notizie") ═══════ */
const MODES = [
  { key: 'ai', art: 'K013', emblem: 'weapon', live: true, to: '/lobby' },
  { key: 'ranked', art: 'K012', emblem: 'knight', live: false, to: '/leaderboard' },
  { key: 'war', art: 'K008', emblem: 'terrain', live: false, to: '/mappa' },
];

export function GameModes({ user }) {
  const root = useRef(null);
  useReveal(root, () => {
    gsap.utils.toArray('[data-mode-art]').forEach((img) => {
      gsap.fromTo(img, { yPercent: -8 }, { yPercent: 8, ease: 'none', scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
  });
  return (
    <section id="modes" ref={root} className="relative py-24 sm:py-32" aria-labelledby="modes-title">
      <div className="max-w-6xl mx-auto px-5 sm:px-8">
        <SectionHead k="modes" id="modes-title" />
        <div className="mt-14 grid gap-5 md:grid-cols-3 md:gap-6">
          {MODES.map((m, i) => {
            const tags = t(`home.modes.${m.key}.tags`);
            const body = (
              <>
                <div className="relative h-44 md:h-56">
                  <div className="absolute inset-0 overflow-hidden rounded-t-[1.25rem]">
                    <img data-mode-art src={artPath(m.art, 'sm')} srcSet={artSrcSet(m.art)} sizes="(max-width: 768px) 90vw, 33vw" alt="" loading="lazy" decoding="async" className="absolute inset-x-0 -top-[12%] w-full h-[124%] object-cover object-[50%_30%] transition-transform duration-700 group-hover:scale-105" />
                    <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(7,6,10,0.1), rgba(12,10,9,0.96))' }} />
                  </div>
                  <TypeEmblem type={m.emblem} size={64} className="absolute left-5 bottom-[-1.125rem] drop-shadow-[0_8px_16px_rgba(0,0,0,0.9)]" decorative />
                  {!m.live && (
                    <span className="absolute right-4 top-4 px-2.5 py-1 rounded-full text-[0.625rem] font-bold uppercase tracking-[0.18em] text-[#1a1206] bg-[#e8c870]">
                      {t('common.soon')}
                    </span>
                  )}
                </div>
                <div className="p-6 pt-8">
                  <h3 className="font-display font-bold text-xl text-white">{t(`home.modes.${m.key}.title`)}</h3>
                  <p className="mt-3 text-[#a9a3b3] leading-relaxed text-[0.9375rem]">{t(`home.modes.${m.key}.body`)}</p>
                  <ul className="mt-5 flex flex-wrap gap-2">
                    {tags.map((tag) => (
                      <li key={tag} className="px-2.5 py-1 rounded-md text-[0.6875rem] tracking-wide text-[#d9c58c] border border-[#c9a84c]/20 bg-[#c9a84c]/5">{tag}</li>
                    ))}
                  </ul>
                </div>
              </>
            );
            const cls = 'aw-panel group flex flex-col h-full transition-transform duration-500 hover:-translate-y-1.5';
            return (
              <div key={m.key} data-reveal={i * 0.08} className="h-full">
                {m.live
                  ? <Link to={user ? m.to : '/login?mode=signup'} className={cls}>{body}</Link>
                  : <div className={`${cls} opacity-95`}>{body}</div>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ═══════ Il mondo: le due fazioni ═══════ */
export function Lore({ user }) {
  const root = useRef(null);
  useReveal(root, (el) => {
    const mm = gsap.matchMedia();
    mm.add('(min-width: 768px)', () => {
      gsap.fromTo(el.querySelector('[data-side="knights"]'), { xPercent: -8, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 70%' } });
      gsap.fromTo(el.querySelector('[data-side="undead"]'), { xPercent: 8, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 70%' } });
    });
    gsap.utils.toArray('[data-lore-art]').forEach((img) => {
      gsap.fromTo(img, { yPercent: -10 }, { yPercent: 10, ease: 'none', scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
  });
  const sides = [
    { key: 'knights', art: 'K004', tint: '201,168,76' },
    { key: 'undead', art: 'K011', tint: '139,95,191' },
  ];
  return (
    <section id="world" ref={root} className="relative py-24 sm:py-32 overflow-hidden" aria-labelledby="lore-title">
      <div className="max-w-6xl mx-auto px-5 sm:px-8">
        <SectionHead k="lore" id="lore-title" />
        <div className="relative mt-14 grid md:grid-cols-2 gap-5 md:gap-0">
          {sides.map((s, i) => (
            <article
              key={s.key}
              data-side={s.key}
              className={`relative overflow-hidden min-h-[26.25rem] md:min-h-[35rem] flex items-end ${i === 0 ? 'rounded-2xl md:rounded-r-none' : 'rounded-2xl md:rounded-l-none'}`}
              style={{ boxShadow: `inset 0 0 0 1px rgba(${s.tint},0.25)` }}
            >
              <img data-lore-art src={artPath(s.art, 'sm')} srcSet={artSrcSet(s.art)} sizes="(max-width: 768px) 90vw, 33vw" alt="" loading="lazy" decoding="async" className="absolute inset-x-0 -top-[12%] w-full h-[124%] object-cover" style={{ objectPosition: '50% 25%' }} />
              <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, rgba(7,6,10,0.05) 20%, rgba(7,6,10,0.92) 78%), radial-gradient(80% 60% at 50% 100%, rgba(${s.tint},0.18), transparent 70%)` }} />
              <div className={`relative p-7 sm:p-10 ${i === 1 ? 'md:text-right' : ''}`}>
                <h3 className="font-display font-black text-3xl sm:text-4xl" style={{ color: `rgb(${s.tint})` }}>{t(`home.lore.${s.key}.name`)}</h3>
                <p className="mt-4 text-[#d9d1c1] leading-relaxed max-w-md md:inline-block">{t(`home.lore.${s.key}.body`)}</p>
                <p className="mt-5 text-xs uppercase tracking-[0.2em] font-bold" style={{ color: `rgba(${s.tint},0.9)` }}>{t(`home.lore.${s.key}.bonus`)}</p>
              </div>
            </article>
          ))}
          {/* sigillo centrale "contro" */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 hidden md:flex items-center justify-center w-24 h-24 rounded-full"
            style={{ background: 'radial-gradient(circle at 40% 35%, #2a1f12, #0b0907)', boxShadow: 'inset 0 0 0 1.5px #c9a84c, 0 0 0 6px rgba(7,6,10,0.85), 0 20px 40px rgba(0,0,0,0.7)' }}>
            <span className="font-display font-bold text-[0.6875rem] uppercase tracking-[0.25em] text-[#e8c870]">{t('home.lore.vs')}</span>
          </div>
        </div>
        {user && (
          <div className="text-center mt-10">
            <Link to="/mappa" className="aw-btn-ghost">{t('home.lore.map')} →</Link>
          </div>
        )}
      </div>
    </section>
  );
}

/* ═══════ Gioca ovunque ═══════ */
function PlatformIcon({ kind }) {
  const common = { fill: 'none', stroke: 'url(#awPlat)', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' };
  return (
    <svg width="3.5rem" height="3.5rem" viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="awPlat" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3dc96" /><stop offset="1" stopColor="#9a7432" />
        </linearGradient>
      </defs>
      {kind === 0 && (<g {...common}>
        <path d="M7 10h34v22H7z" /><path d="M10 13h28v16H10z" opacity="0.5" />
        <path d="M18 38h12M24 32v6" /><path d="M7 10l3 3M41 10l-3 3M7 32l3-3M41 32l-3-3" opacity="0.7" />
      </g>)}
      {kind === 1 && (<g {...common}>
        <path d="M16 5h16a2 2 0 0 1 2 2v34a2 2 0 0 1-2 2H16a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />
        <path d="M17 10h14v26H17z" opacity="0.5" /><path d="M22 39.5h4" />
        <path d="M24 16l3 5-3 5-3-5z" opacity="0.8" />
      </g>)}
      {kind === 2 && (<g {...common}>
        <path d="M6 10h36v28H6z" /><path d="M6 16h36" />
        <circle cx="10" cy="13" r="0.8" /><circle cx="13.5" cy="13" r="0.8" /><circle cx="17" cy="13" r="0.8" />
        <path d="M18 27l4 4 8-9" opacity="0.85" />
      </g>)}
    </svg>
  );
}

export function Platforms() {
  const root = useRef(null);
  useReveal(root);
  const list = t('home.platforms.list');
  return (
    <section ref={root} className="relative py-24 sm:py-28" aria-labelledby="plat-title">
      <div className="max-w-5xl mx-auto px-5 sm:px-8">
        <SectionHead k="platforms" id="plat-title" />
        <ul className="mt-14 grid sm:grid-cols-3 gap-4 sm:gap-6">
          {list.map((p, i) => (
            <li key={p.name} data-reveal={i * 0.08} className="aw-panel flex sm:flex-col items-center sm:text-center gap-5 sm:gap-0 p-6 sm:p-8">
              <PlatformIcon kind={i} />
              <div>
                <h3 className="font-display font-semibold text-white text-lg sm:mt-5">{p.name}</h3>
                <p className="text-[#a9a3b3] text-sm mt-1.5">{p.desc}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ═══════ Chiamata finale ═══════ */
export function FinalCta({ user }) {
  const root = useRef(null);
  useReveal(root, (el) => {
    gsap.fromTo(el.querySelector('[data-chest]'), { y: 60, scale: 0.9, opacity: 0 }, {
      y: 0, scale: 1, opacity: 1, duration: 1.4, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 75%' },
    });
    gsap.to(el.querySelector('[data-chest-glow]'), { opacity: 0.9, scale: 1.08, duration: 2.4, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  });
  return (
    <section ref={root} className="relative py-24 sm:py-32 overflow-hidden" aria-labelledby="cta-title">
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true" style={{ background: 'radial-gradient(55% 55% at 50% 60%, rgba(201,168,76,0.12), transparent 70%)' }} />
      <div className="relative max-w-5xl mx-auto px-5 sm:px-8 grid md:grid-cols-[1fr_1.1fr] gap-10 md:gap-14 items-center">
        <div data-chest className="relative mx-auto w-[78%] max-w-[26.25rem] md:w-full order-first md:order-none">
          <div data-chest-glow className="absolute inset-[8%] rounded-full opacity-50" style={{ background: 'radial-gradient(circle, rgba(255,196,90,0.45), transparent 65%)', filter: 'blur(20px)' }} />
          <img src="/home/chest.webp" alt="" width={743} height={760} loading="lazy" decoding="async" className="relative w-full h-auto drop-shadow-[0_30px_40px_rgba(0,0,0,0.8)]" />
        </div>
        <div className="text-center md:text-left">
          <h2 data-reveal id="cta-title" className="aw-h2">{t('home.cta.title')}</h2>
          <p data-reveal="0.06" className="aw-lead mt-5 max-w-lg mx-auto md:mx-0">{t('home.cta.body')}</p>
          <div data-reveal="0.12" className="mt-9 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-center md:justify-start">
            <Link to={user ? '/lobby' : '/login?mode=signup'} className="aw-btn text-lg">
              {user ? t('home.cta.logged') : t('home.cta.button')}
            </Link>
          </div>
          {!user && (
            <p data-reveal="0.16" className="mt-5 text-sm text-[#8f8899]">
              {t('home.cta.already')}{' '}
              <Link to="/login" className="text-[#e8c870] hover:underline underline-offset-4">{t('home.cta.login')}</Link>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
