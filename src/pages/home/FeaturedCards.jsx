/**
 * home/FeaturedCards.jsx — Carte in evidenza: solo Epiche e Leggendarie con illustrazione.
 *  - Computer: griglia a colonne sfalsate; le carte entrano girandosi allo scroll,
 *    le colonne scorrono a velocità diverse (parallasse) e ogni carta si inclina col cursore.
 *    Le Leggendarie hanno il riflesso olografico.
 *  - Telefono: carosello a scorrimento orizzontale; le carte si inclinano col giroscopio
 *    (su iPhone dopo il tocco su "Attiva il movimento"), altrimenti fluttuano piano.
 */
import { useLayoutEffect, useMemo, useRef, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { t } from '../../i18n';
import { CARD_CATALOG } from '../../game/data/cardCatalog';
import { artUrl } from '../../services/cardArt';
import { useCardArt } from '../../components/CardArt';
import FramedCard from './FramedCard';
import { usePointerTilt, useGyroTilt, prefersReducedMotion, isTouch } from './motion';

gsap.registerPlugin(ScrollTrigger);

const TYPE_ORDER = ['knight', 'weapon', 'shield', 'item'];

/** 8 carte: prima le Leggendarie, poi le Epiche, alternando i tipi */
function pickFeatured(max = 8) {
  const ok = (c) => artUrl(c.catalogId) && (c.rarity.id === 'leggendaria' || c.rarity.id === 'epica');
  const pools = {};
  for (const type of TYPE_ORDER) {
    pools[type] = CARD_CATALOG.filter((c) => c.type === type && ok(c))
      .sort((a, b) => (b.rarity.id === 'leggendaria') - (a.rarity.id === 'leggendaria')
        || (b.baseAtk ?? b.atkBonus ?? b.defBonus ?? 0) - (a.baseAtk ?? a.atkBonus ?? a.defBonus ?? 0));
  }
  const out = [];
  for (let round = 0; out.length < max && round < 10; round++) {
    for (const type of TYPE_ORDER) {
      const c = pools[type][round];
      if (c && out.length < max) out.push(c);
    }
  }
  return out;
}

export default function FeaturedCards() {
  const root = useRef(null);
  const grid = useRef(null);
  const rail = useRef(null);
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
  useCardArt('K000');
  const ready = Boolean(artUrl('K000'));
  const cards = useMemo(() => (ready ? pickFeatured(8) : []), [ready]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const on = () => setMobile(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  usePointerTilt(grid);
  const gyro = useGyroTilt(rail, mobile && cards.length > 0);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !cards.length || prefersReducedMotion()) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo('[data-feat-head] > *', { y: 30, opacity: 0 }, {
        y: 0, opacity: 1, duration: 0.9, stagger: 0.1, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 75%' },
      });
      const mm = gsap.matchMedia();
      mm.add('(min-width: 768px)', () => {
        /* entrata: le carte arrivano dal basso girandosi, una dopo l'altra */
        ScrollTrigger.batch('[data-feat-card]', {
          start: 'top 88%',
          once: true,
          onEnter: (batch) => gsap.fromTo(batch,
            { opacity: 0, y: 120, rotateY: -95, rotateX: 18, scale: 0.86 },
            { opacity: 1, y: 0, rotateY: 0, rotateX: 0, scale: 1, duration: 1.15, stagger: 0.09, ease: 'power3.out', clearProps: 'transform' }),
        });
        /* parallasse delle colonne: le dispari salgono, le pari scendono */
        gsap.utils.toArray('[data-feat-col]').forEach((col, i) => {
          gsap.fromTo(col, { y: i % 2 ? 70 : -20 }, {
            y: i % 2 ? -50 : 30, ease: 'none',
            scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true },
          });
        });
      });
      mm.add('(max-width: 767px)', () => {
        gsap.fromTo('[data-feat-card]', { opacity: 0, x: 80, rotateY: -40 }, {
          opacity: 1, x: 0, rotateY: 0, duration: 1, stagger: 0.08, ease: 'power3.out', clearProps: 'transform',
          scrollTrigger: { trigger: rail.current, start: 'top 85%' },
        });
      });
    }, el);
    return () => ctx.revert();
  }, [cards.length]);

  /* colonne sfalsate per il computer */
  const cols = [[], [], [], []];
  cards.forEach((c, i) => cols[i % 4].push(c));

  return (
    <section id="cards" ref={root} className="relative py-24 sm:py-32 overflow-hidden" aria-labelledby="feat-title">
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true"
        style={{ background: 'radial-gradient(50% 40% at 50% 45%, rgba(122,70,180,0.12), transparent 70%), radial-gradient(40% 30% at 50% 60%, rgba(201,168,76,0.08), transparent 70%)' }} />
      <div className="relative max-w-7xl mx-auto px-5 sm:px-8">
        <div data-feat-head className="text-center max-w-2xl mx-auto">
          <p className="aw-eyebrow">{t('home.featured.eyebrow')}</p>
          <h2 id="feat-title" className="aw-h2 mt-4">{t('home.featured.title')}</h2>
          <p className="aw-lead mt-4">{t('home.featured.lead')}</p>
          <p className="mt-3 text-xs uppercase tracking-[0.25em] text-[#8f889a]">
            {mobile || isTouch() ? t('home.featured.tiltMobile') : t('home.featured.tilt')}
          </p>
          {mobile && gyro.needsPermission && (
            <button type="button" onClick={gyro.request} className="aw-btn-ghost mt-4 text-sm py-2.5">{t('home.featured.enableMotion')}</button>
          )}
        </div>

        {/* computer */}
        <div ref={grid} className="hidden md:grid grid-cols-4 gap-6 lg:gap-8 mt-16 max-w-[67.5rem] mx-auto" style={{ perspective: 1400 }}>
          {cols.map((col, ci) => (
            <div key={ci} data-feat-col className={`flex flex-col gap-6 lg:gap-8 ${ci % 2 ? 'pt-16' : ''}`}>
              {col.map((c) => (
                <div key={c.catalogId} data-feat-card style={{ transformStyle: 'preserve-3d' }}>
                  <FramedCard card={c} />
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* telefono */}
        <div
          ref={rail}
          className={`md:hidden aw-snap -mx-5 px-[15vw] mt-12 flex gap-5 overflow-x-auto pb-6 ${gyro.floating && !gyro.live ? 'aw-floating' : ''}`}
          style={{ perspective: 1000 }}
        >
          {cards.map((c) => (
            <div key={c.catalogId} data-feat-card className="shrink-0 w-[70vw] max-w-[18.75rem]">
              <FramedCard card={c} />
            </div>
          ))}
        </div>

        <div className="text-center mt-12 md:mt-20">
          <Link to="/collection" className="aw-btn-ghost">{t('home.featured.all')} →</Link>
        </div>
      </div>
    </section>
  );
}
