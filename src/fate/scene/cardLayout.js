/**
 * fate/scene/cardLayout.js — Zone della cornice (src/assets/fronte_carta.png, 1610×2449).
 * Le stesse misure sono documentate in docs/CARTE-INVENTARIO.md e docs/img/cornice-zone.png:
 * chi genera le illustrazioni lavora su queste coordinate.
 */
export const FRAME = { w: 1610, h: 2449 };

export const ZONES = {
  window: { x0: 176, x1: 1436, y0: 247, y1: 2260 },   // finestra trasparente (illustrazione)
  clean: { x0: 335, x1: 1275, y0: 480, y1: 1940 },    // nessun ornamento sopra
  name: { x0: 460, x1: 1150, y0: 285, y1: 420 },
  subject: { x0: 400, x1: 1210, y0: 560, y1: 1560 },
  text: { x0: 300, x1: 1310, y0: 1600, y1: 1880 },
  stats: { y: 2030, r: 85, atk: 560, def: 805, pa: 1050 },
};

/** Percorso dell'illustrazione di una carta del catalogo (vedi services/cardArt.js) */
export { artPath } from '../../services/cardArt';
