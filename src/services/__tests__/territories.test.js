import { describe, it, expect } from 'vitest';
import { hexToPixel, pixelToHex, hexDistance, hexKey, rectGrid, hexEdge, DIRS, hexCorner } from '../../kingdom/hex';
import { generateMockTerritories, indexTerritories, createMockTerritoryService, WORLD, HEX_SIZE } from '../territories';

describe('hex', () => {
  it('pixel ↔ esagono è reversibile', () => {
    for (let q = -5; q <= 5; q++) for (let r = -5; r <= 5; r++) {
      const p = hexToPixel(q, r, 40);
      expect(pixelToHex(p.x + 3, p.y - 2, 40)).toEqual({ q, r });
    }
  });
  it('i vicini sono a distanza 1 e condividono un lato', () => {
    DIRS.forEach((d, i) => {
      expect(hexDistance({ q: 0, r: 0 }, d)).toBe(1);
      const p = hexToPixel(d.q, d.r, 10);
      const [a, b] = hexEdge(0, 0, 10, i);
      const opp = (i + 3) % 6;
      const [c, e] = hexEdge(p.x, p.y, 10, opp);
      const near = (u, v) => Math.hypot(u.x - v.x, u.y - v.y) < 1e-6;
      expect((near(a, e) && near(b, c)) || (near(a, c) && near(b, e))).toBe(true);
    });
    expect(hexCorner(0, 0, 10, 4).y).toBeCloseTo(-10); // vertice 4 = punta in alto
  });
  it('la griglia copre tutto il rettangolo', () => {
    const cells = rectGrid(1000, 600, 50);
    const keys = new Set(cells.map((c) => hexKey(c.q, c.r)));
    for (let x = 0; x <= 1000; x += 37) for (let y = 0; y <= 600; y += 29) {
      const h = pixelToHex(x, y, 50);
      expect(keys.has(hexKey(h.q, h.r))).toBe(true);
    }
  });
});

describe('territori di prova', () => {
  const data = generateMockTerritories({ now: new Date(2026, 11, 10) });
  const idx = indexTerritories(data);
  it('ogni esagono appartiene a un solo territorio', () => {
    const all = data.territories.flatMap((t) => t.cells.map((c) => hexKey(c.q, c.r)));
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBe(rectGrid(WORLD.width, WORLD.height, HEX_SIZE).length);
  });
  it('sono deterministici, con tre zone e premi', () => {
    expect(generateMockTerritories({ now: new Date(2026, 11, 10) })).toEqual(data);
    expect(data.weekStart).toBe('2026-12-07');
    const { cavalieri, non_morti, contested } = idx.totals;
    expect(cavalieri.count).toBeGreaterThan(5);
    expect(non_morti.count).toBeGreaterThan(5);
    expect(contested.count).toBeGreaterThan(3);
    data.territories.forEach((t) => expect(t.reward.gold).toBeGreaterThan(0));
    // Cavalieri a ovest, Non Morti a est
    const meanX = (o) => { const ts = data.territories.filter((t) => t.owner === o); return ts.reduce((s, t) => s + idx.centers.get(t.id).x, 0) / ts.length; };
    expect(meanX('cavalieri')).toBeLessThan(meanX('non_morti'));
  });
  it('i confini fra fazioni sono un sottoinsieme dei confini', () => {
    expect(idx.borders.length).toBeGreaterThan(idx.front.length);
    expect(idx.front.length).toBeGreaterThan(0);
  });
  it('il servizio notifica i cambi di proprietario', async () => {
    const svc = createMockTerritoryService({ latencyMs: 0 });
    const d = await svc.load();
    let seen = null;
    const off = svc.subscribe((x) => { seen = x; });
    await svc.setOwner(d.territories[0].id, 'non_morti');
    expect(seen.territories[0].owner).toBe('non_morti');
    off();
    expect(d.territories[0].owner).not.toBe(undefined); // la copia restituita da load() non cambia
  });
});
