import { describe, it, expect } from 'vitest';
import { generatePack, effectiveOdds, dealOfTheDay, PACK_SIZE, msToMidnight } from '../packOdds';

function seeded(seed = 3) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) % 2 ** 32; return s / 2 ** 32; };
}
const TYPES = ['knight', 'weapon', 'shield', 'item', 'terrain', null];

describe('packOdds', () => {
  it('le probabilità mostrate sommano a 100 per ogni pacchetto', () => {
    for (const tier of ['standard', 'premium']) {
      for (const ty of TYPES) {
        const sum = effectiveOdds(tier, ty).reduce((s, o) => s + o.pct, 0);
        expect(sum).toBeCloseTo(100, 6);
      }
    }
  });

  it('premium non mostra mai le comuni se il tema ha carte delle altre rarità', () => {
    for (const ty of TYPES) {
      const odds = effectiveOdds('premium', ty);
      const hasHigher = odds.some((o) => o.id !== 'comune');
      if (hasHigher) expect(odds.find((o) => o.id === 'comune')?.pct ?? 0).toBeLessThan(100);
    }
    expect(effectiveOdds('premium', null).some((o) => o.id === 'comune')).toBe(false);
  });

  it('un pacchetto ha 5 carte del tema scelto', () => {
    const rng = seeded();
    for (const ty of TYPES.filter(Boolean)) {
      const p = generatePack('standard', ty, rng);
      expect(p).toHaveLength(PACK_SIZE);
      expect(p.every((c) => c.type === ty)).toBe(true);
    }
  });

  it('le estrazioni seguono le probabilità mostrate (misto standard)', () => {
    const rng = seeded(11);
    const n = 4000;
    const hits = {};
    for (let i = 0; i < n / PACK_SIZE; i++) for (const c of generatePack('standard', null, rng)) hits[c.rarity.id] = (hits[c.rarity.id] ?? 0) + 1;
    for (const o of effectiveOdds('standard', null)) expect(Math.abs((hits[o.id] ?? 0) / n * 100 - o.pct)).toBeLessThan(2.5);
  });

  it("l'offerta del giorno è stabile nella giornata e scontata", () => {
    const packs = [{ id: 'a', price: 100 }, { id: 'b', price: 400 }, { id: 'c', price: 500 }];
    const d1 = dealOfTheDay(packs, new Date(2026, 11, 8, 9));
    const d2 = dealOfTheDay(packs, new Date(2026, 11, 8, 23));
    expect(d1.pack.id).toBe(d2.pack.id);
    expect(d1.price).toBeLessThan(d1.pack.price);
    expect(msToMidnight(new Date(2026, 11, 8, 23, 0, 0))).toBe(3600000);
  });

  it('bustina singola: una carta sola, 80% Epica e 20% Leggendaria', () => {
    const odds = effectiveOdds('single', null);
    expect(odds.map((o) => [o.id, Math.round(o.pct)]).sort()).toEqual([['epica', 80], ['leggendaria', 20]]);
    const n = { epica: 0, leggendaria: 0 };
    for (let k = 0; k < 2000; k++) {
      const pack = generatePack('single', null, Math.random, 1);
      expect(pack).toHaveLength(1);
      n[pack[0].rarity.id] += 1;
    }
    expect(n.epica + n.leggendaria).toBe(2000);
    expect(n.leggendaria / 2000).toBeGreaterThan(0.15);
    expect(n.leggendaria / 2000).toBeLessThan(0.25);
  });
});
