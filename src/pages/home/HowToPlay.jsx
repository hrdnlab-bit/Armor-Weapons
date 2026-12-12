/**
 * home/HowToPlay.jsx — "Come si combatte" in tre passi.
 * Computer: tre colonne unite da un filo d'oro che si disegna scorrendo.
 * Telefono: percorso verticale con il filo a sinistra.
 */
import { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { t } from '../../i18n';
import TypeEmblem from '../../components/TypeEmblem';
import { prefersReducedMotion } from './motion';

gsap.registerPlugin(ScrollTrigger);

const STEP_EMBLEMS = [['knight'], ['weapon', 'shield', 'item'], ['terrain']];
const NUMERALS = ['I', 'II', 'III'];

export default function HowToPlay() {
  const root = useRef(null);
  const steps = t('home.how.steps');

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion()) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo('[data-how-head] > *', { y: 30, opacity: 0 }, {
        y: 0, opacity: 1, duration: 0.9, stagger: 0.1, ease: 'power3.out',
        scrollTrigger: { trigger: '[data-how-head]', start: 'top 82%' },
      });
      gsap.utils.toArray('[data-how-step]').forEach((s, i) => {
        gsap.fromTo(s, { y: 60, opacity: 0 }, {
          y: 0, opacity: 1, duration: 1, ease: 'power3.out', delay: i * 0.08,
          scrollTrigger: { trigger: s, start: 'top 85%' },
        });
        gsap.fromTo(s.querySelector('[data-how-medal]'), { scale: 0.6, rotate: -25 }, {
          scale: 1, rotate: 0, duration: 1.1, ease: 'back.out(1.6)',
          scrollTrigger: { trigger: s, start: 'top 85%' },
        });
      });
      /* il filo d'oro si disegna mentre la sezione attraversa lo schermo */
      gsap.utils.toArray('[data-how-path]').forEach((p) => {
        gsap.fromTo(p, { '--draw': 1 }, {
          '--draw': 0, ease: 'none',
          scrollTrigger: { trigger: el, start: 'top 70%', end: 'bottom 70%', scrub: 0.6 },
        });
      });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section id="how" ref={root} className="relative py-24 sm:py-32 overflow-hidden" aria-labelledby="how-title">
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true" style={{ background: 'radial-gradient(60% 50% at 50% 0%, rgba(201,168,76,0.08), transparent 70%)' }} />
      <div className="relative max-w-6xl mx-auto px-5 sm:px-8">
        <div data-how-head className="text-center max-w-2xl mx-auto">
          <p className="aw-eyebrow">{t('home.how.eyebrow')}</p>
          <h2 id="how-title" className="aw-h2 mt-4">{t('home.how.title')}</h2>
          <p className="aw-lead mt-4">{t('home.how.lead')}</p>
        </div>

        <div className="relative mt-16 md:mt-20">
          {/* filo d'oro: orizzontale sul computer, verticale sul telefono */}
          <div className="hidden md:block absolute left-[16.6%] w-[66.8%] top-[3.25rem] h-6" aria-hidden="true">
            <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 6" preserveAspectRatio="none">
              <path d="M0 3 C 25 0, 25 6, 50 3 S 75 0, 100 3" fill="none" stroke="rgba(201,168,76,0.18)" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
            </svg>
            <svg data-how-path className="aw-path-h absolute inset-0 w-full h-full" viewBox="0 0 100 6" preserveAspectRatio="none">
              <path d="M0 3 C 25 0, 25 6, 50 3 S 75 0, 100 3" fill="none" stroke="#d9b866" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
            </svg>
          </div>
          <div className="md:hidden absolute left-[2.125rem] top-10 bottom-10 w-2" aria-hidden="true">
            <span className="absolute left-[3px] top-0 bottom-0 w-px bg-[#c9a84c]/20" />
            <span data-how-path className="aw-path-v absolute left-[3px] top-0 bottom-0 w-[2px] bg-gradient-to-b from-[#e8c870] to-[#b48a3c]" />
          </div>

          <ol className="relative grid gap-12 md:grid-cols-3 md:gap-10">
            {steps.map((s, i) => (
              <li key={s.title} data-how-step className="flex md:flex-col items-start md:items-center gap-5 md:gap-0 md:text-center">
                <div data-how-medal className="relative shrink-0 w-[4.75rem] h-[4.75rem] md:w-[6.5rem] md:h-[6.5rem] flex items-center justify-center">
                  <span className="absolute inset-0 rounded-full" style={{ background: 'radial-gradient(circle, rgba(201,168,76,0.25), transparent 70%)' }} />
                  {STEP_EMBLEMS[i].length === 1 ? (
                    <TypeEmblem type={STEP_EMBLEMS[i][0]} size={104} className="relative" fluid decorative />
                  ) : (
                    <span className="relative w-full h-full">
                      <TypeEmblem type={STEP_EMBLEMS[i][1]} size={64} className="absolute left-0 top-[18%]" style={{ width: '62%', height: 'auto' }} decorative />
                      <TypeEmblem type={STEP_EMBLEMS[i][2]} size={64} className="absolute right-0 top-[18%]" style={{ width: '62%', height: 'auto' }} decorative />
                      <TypeEmblem type={STEP_EMBLEMS[i][0]} size={80} className="absolute left-[16%] top-0 drop-shadow-[0_8px_14px_rgba(0,0,0,0.8)]" style={{ width: '68%', height: 'auto' }} decorative />
                    </span>
                  )}
                </div>
                <div className="md:mt-7">
                  <p className="font-display text-sm tracking-[0.3em] text-[#c9a84c]/70">{NUMERALS[i]}</p>
                  <h3 className="font-display font-bold text-xl sm:text-2xl text-white mt-1">{s.title}</h3>
                  <p className="text-[#a9a3b3] mt-3 leading-relaxed max-w-sm md:mx-auto">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
