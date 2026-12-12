import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { STANDARD_PACKS, PREMIUM_PACKS, MIX_PACK, SINGLE_PACK, CHESTS, ownedPacks, PRICE } from '../shopPacks';
import { generatePack } from '../packOdds';
import it_ from '../../i18n/it.json';
import en from '../../i18n/en.json';

const BOOSTERS = [...STANDARD_PACKS, ...PREMIUM_PACKS, MIX_PACK, SINGLE_PACK, ...Object.values(ownedPacks)];

describe('shopPacks', () => {
  it('1 carta nella singola, 5 nelle buste a tema e miste, 10 nei forzieri', () => {
    expect(SINGLE_PACK.count).toBe(1);
    for (const p of [...STANDARD_PACKS, ...PREMIUM_PACKS, MIX_PACK]) expect(p.count).toBe(5);
    for (const p of CHESTS) expect(p.count).toBe(10);
    for (const p of [...BOOSTERS, ...CHESTS]) expect(generatePack(p.tier, p.typeFilter, Math.random, p.count)).toHaveLength(p.count);
  });

  it('il forziere comune usa le probabilità standard, il leggendario quelle premium (mai comuni)', () => {
    expect(CHESTS.map((c) => c.tier)).toEqual(['standard', 'premium']);
    for (let i = 0; i < 50; i++) expect(generatePack('premium', null, Math.random, 10).some((c) => c.rarity.id === 'comune')).toBe(false);
  });

  it('ogni busta ha la sua grafica, grande e piccola', () => {
    for (const p of BOOSTERS) for (const f of [p.front, `${p.front}-480`]) expect(existsSync(`public/fate/models/busta/${f}.webp`), f).toBe(true);
  });

  it('id unici, forzieri più convenienti di due buste, nomi in italiano e inglese', () => {
    const ids = [...STANDARD_PACKS, ...PREMIUM_PACKS, MIX_PACK, SINGLE_PACK, ...CHESTS].map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(PRICE.chest).toBeLessThan(2 * PRICE.standard);
    expect(PRICE.legendaryChest).toBeLessThan(2 * PRICE.mix);
    for (const l of [it_, en]) for (const c of CHESTS) expect(l.shop.chests[c.id]).toHaveLength(2);
  });
});
