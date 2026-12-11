import { describe, it, expect } from 'vitest';
import useMatchStore from '../matchStore';

/* Simula lo scorrimento veloce del mouse fra le carte in mano: three.js manda l'uscita
   dalla carta precedente dopo (o insieme a) l'entrata nella nuova. */
describe('anteprima della carta sotto il mouse', () => {
  const over = (id) => useMatchStore.getState().setPreview({ url: `u-${id}`, title: id }, id);
  const out = (id) => useMatchStore.getState().setPreview(null, id);

  it('l\'uscita dalla carta precedente non spegne quella nuova', () => {
    over('a'); over('b'); out('a');
    expect(useMatchStore.getState().preview?.title).toBe('b');
  });

  it('scorrimento veloce su 5 carte, uscite in ritardo e in disordine: resta l\'ultima', () => {
    const ids = ['c1', 'c2', 'c3', 'c4', 'c5'];
    for (let round = 0; round < 50; round++) {
      const late = [];
      for (const id of ids) { over(id); late.push(id); }
      late.sort(() => Math.random() - 0.5).filter((id) => id !== 'c5').forEach(out);
      expect(useMatchStore.getState().preview?.title).toBe('c5');
    }
    out('c5');
    expect(useMatchStore.getState().preview).toBeNull();
  });

  it('senza proprietario (reset della partita) si spegne sempre', () => {
    over('x');
    useMatchStore.getState().setPreview(null);
    expect(useMatchStore.getState().preview).toBeNull();
  });
});
