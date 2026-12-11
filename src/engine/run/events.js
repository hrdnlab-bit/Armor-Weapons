/**
 * engine/run/events.js — Eventi della mappa.
 * Ogni opzione: { label, desc, can?(run) → bool, apply(run, h) → messaggio }.
 * `apply` lavora su una copia della run (la modifica direttamente); `h` offre gli aiuti:
 * rng, hurt, heal, aliveKnights, addCard, randomCard(tier, type?), catalogCard, canUpgrade.
 * Il danno degli eventi non uccide mai (DEF minima 1).
 */
import { t } from '../../i18n';

const E = (id) => t(`run.events.${id}`);   // testi dell'evento nella lingua attuale
const M = (id, k, vars) => t(`run.events.${id}.m.${k}`, vars);

const healthiest = (h, run) => [...h.aliveKnights(run)].sort((a, b) => b.def - a.def)[0];
const tierOf = (run) => run.act - 1;

export const EVENTS = [
  {
    id: 'altare',
    title: E('altare').title,
    text: E('altare').text,
    options: [
      {
        label: E('altare').o[0][0],
        desc: E('altare').o[0][1],
        apply: (run, h) => {
          const k = healthiest(h, run);
          h.hurt(k, 3);
          const id = h.randomCard(tierOf(run) + 2);
          h.addCard(id);
          return M('altare', 'gain', { name: k.name, card: h.catalogCard(id).name });
        },
      },
      { label: E('altare').o[1][0], desc: E('altare').o[1][1], apply: () => M('altare', 'none') },
    ],
  },
  {
    id: 'viandante',
    title: E('viandante').title,
    text: E('viandante').text,
    options: [
      {
        label: E('viandante').o[0][0],
        desc: E('viandante').o[0][1],
        can: (run) => run.gold >= 25,
        apply: (run, h) => {
          run.gold -= 25;
          const id = h.randomCard(tierOf(run) + 1);
          h.addCard(id);
          return M('viandante', 'gain', { card: h.catalogCard(id).name });
        },
      },
      {
        label: E('viandante').o[1][0],
        desc: E('viandante').o[1][1],
        apply: (run, h) => {
          run.gold += 30;
          const k = h.aliveKnights(run)[0];
          h.hurt(k, 2);
          return M('viandante', 'rob', { name: k.name });
        },
      },
      { label: E('viandante').o[2][0], desc: E('viandante').o[2][1], apply: () => M('viandante', 'none') },
    ],
  },
  {
    id: 'fonte',
    title: E('fonte').title,
    text: E('fonte').text,
    options: [
      {
        label: E('fonte').o[0][0],
        desc: E('fonte').o[0][1],
        apply: (run, h) => { h.aliveKnights(run).forEach((k) => h.heal(k, 3)); return M('fonte', 'drink'); },
      },
      {
        label: E('fonte').o[1][0],
        desc: E('fonte').o[1][1],
        apply: (run, h) => { h.addCard('I037'); return M('fonte', 'vial', { card: h.catalogCard('I037').name }); },
      },
    ],
  },
  {
    id: 'forziere',
    title: E('forziere').title,
    text: E('forziere').text,
    options: [
      {
        label: E('forziere').o[0][0],
        desc: E('forziere').o[0][1],
        apply: (run, h) => {
          if (h.rng() < 0.5) { run.gold += 60; return M('forziere', 'gold'); }
          const k = healthiest(h, run);
          h.hurt(k, 4);
          return M('forziere', 'trap', { name: k.name });
        },
      },
      { label: E('forziere').o[1][0], desc: E('forziere').o[1][1], apply: () => M('forziere', 'none') },
    ],
  },
  {
    id: 'armaiolo',
    title: E('armaiolo').title,
    text: E('armaiolo').text,
    options: [
      {
        label: E('armaiolo').o[0][0],
        desc: E('armaiolo').o[0][1],
        apply: (run, h) => {
          const ok = run.rack.filter(h.canUpgrade);
          if (!ok.length) return M('armaiolo', 'nothing');
          const c = ok[Math.floor(h.rng() * ok.length)];
          c.upgrades = (c.upgrades ?? 0) + 1;
          return M('armaiolo', 'up', { card: h.catalogCard(c.catalogId).name });
        },
      },
      { label: E('armaiolo').o[1][0], desc: E('armaiolo').o[1][1], apply: () => M('armaiolo', 'none') },
    ],
  },
  {
    id: 'tomba',
    title: E('tomba').title,
    text: E('tomba').text,
    options: [
      {
        label: E('tomba').o[0][0],
        desc: E('tomba').o[0][1],
        apply: (run, h) => {
          h.aliveKnights(run).forEach((k) => h.hurt(k, 2));
          const id = h.randomCard(Math.max(3, tierOf(run) + 3));
          h.addCard(id);
          return M('tomba', 'gain', { card: h.catalogCard(id).name });
        },
      },
      { label: E('tomba').o[1][0], desc: E('tomba').o[1][1], apply: () => M('tomba', 'none') },
    ],
  },
];
