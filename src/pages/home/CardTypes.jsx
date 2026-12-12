/**
 * home/CardTypes.jsx — I 5 tipi di carta con i loro emblemi.
 * Si sceglie un emblema e sotto appaiono descrizione e una carta d'esempio di quel tipo.
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { t } from '../../i18n';
import TypeEmblem, { EMBLEM_TYPES } from '../../components/TypeEmblem';
import { CARD_CATALOG } from '../../game/data/cardCatalog';
import { artUrl } from '../../services/cardArt';
import { useCardArt } from '../../components/CardArt';
import FramedCard from './FramedCard';
import { prefersReducedMotion } from './motion';

gsap.registerPlugin(ScrollTrigger);

const RANK = { leggendaria: 3, epica: 2, rara: 1, comune: 0 };

/** La carta più rara con illustrazione per ogni tipo (i Terreni non ne hanno ancora) */
function useExamples() {
  useCardArt('K000');
  return useMemo(() => {
    const out = {};
    for (const type of EMBLEM_TYPES) {
      const pool = CARD_CATALOG.filter((c) => c.type === type && artUrl(c.catalogId))
        .sort((a, b) => RANK[b.rarity.id] - RANK[a.rarity.id]);
      out[type] = pool[0] ?? null;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artUrl('K000')]);
}

export default function CardTypes() {
  const root = useRef(null);
  const detail = useRef(null);
  const [active, setActive] = useState('knight');
  const examples = useExamples();
  const card = examples[active];

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion()) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo('[data-types-head] > *', { y: 30, opacity: 0 }, {
        y: 0, opacity: 1, duration: 0.9, stagger: 0.1, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 78%' },
      });
      gsap.fromTo('[data-type-btn]', { y: 50, opacity: 0, rotate: -12 }, {
        y: 0, opacity: 1, rotate: 0, duration: 0.9, stagger: 0.08, ease: 'back.out(1.5)',
        scrollTrigger: { trigger: '[data-type-row]', start: 'top 85%' },
      });
    }, el);
    return () => ctx.revert();
  }, []);

  /* cambio tipo: il pannello sfuma e la carta entra ruotando */
  useLayoutEffect(() => {
    if (!detail.current || prefersReducedMotion()) return;
    gsap.fromTo(detail.current.querySelectorAll('[data-swap]'), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.06, ease: 'power2.out' });
    gsap.fromTo(detail.current.querySelector('[data-swap-card]'), { rotateY: -70, opacity: 0 }, { rotateY: 0, opacity: 1, duration: 0.8, ease: 'power3.out' });
  }, [active]);

  return (
    <section id="types" ref={root} className="relative py-24 sm:py-32" aria-labelledby="types-title">
      <div className="max-w-6xl mx-auto px-5 sm:px-8">
        <div data-types-head className="text-center max-w-2xl mx-auto">
          <p className="aw-eyebrow">{t('home.types.eyebrow')}</p>
          <h2 id="types-title" className="aw-h2 mt-4">{t('home.types.title')}</h2>
          <p className="aw-lead mt-4">{t('home.types.lead')}</p>
        </div>

        <div data-type-row role="tablist" aria-label={t('home.types.title')} className="mt-14 grid grid-cols-5 gap-2 sm:gap-6 max-w-3xl mx-auto">
          {EMBLEM_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              role="tab"
              data-type-btn
              aria-selected={active === type}
             
              aria-controls="type-detail"
              onClick={() => setActive(type)}
              className="aw-emblem-btn group flex flex-col items-center gap-2 sm:gap-3 rounded-2xl py-2 focus-visible:outline-2 focus-visible:outline-[#c9a84c]"
            >
              <TypeEmblem type={type} size={120} className="max-w-[7.5rem]" fluid decorative />
              <span className={`font-display font-bold text-[0.625rem] sm:text-sm tracking-wider uppercase transition-colors ${active === type ? 'text-[#e8c870]' : 'text-[#8f8899] group-hover:text-white'}`}>
                {t(`types.${type}.other`)}
              </span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-center text-xs text-[#8f889a] sm:hidden">{t('home.types.hint')}</p>

        <div id="type-detail" role="tabpanel" ref={detail} className="aw-panel mt-10 sm:mt-14 p-6 sm:p-10 grid md:grid-cols-[minmax(0,15rem)_1fr] gap-8 md:gap-12 items-center max-w-4xl mx-auto" style={{ perspective: 1200 }}>
          <div data-swap-card className="mx-auto w-[58%] max-w-[15rem] md:w-full">
            {card
              ? <FramedCard card={card} />
              : <TypeEmblem type={active} size={240} fluid decorative />}
          </div>
          <div className="text-center md:text-left">
            <p data-swap className="aw-eyebrow aw-left justify-center md:justify-start">{t(`types.${active}.other`)}</p>
            <p data-swap className="mt-4 text-[#d9d1c1] text-lg sm:text-xl leading-relaxed">{t(`home.types.list.${active}`)}</p>
            {card && (
              <p data-swap className="mt-5 text-sm text-[#8f8899]">
                <span className="text-white font-display font-semibold">{card.name}</span>
                {' · '}{card.rarity.label}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
