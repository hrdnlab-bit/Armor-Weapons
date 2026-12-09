/**
 * engine/data/cards.js — Costruzione dei mazzi per il motore.
 * Definizioni base (nomi, oggetti, terreni, pixel art) da src/game/data/gameData.js;
 * catalogo completo da src/game/data/cardCatalog.js.
 * Ogni funzione accetta un `rng` (default Math.random) per partite riproducibili.
 */
import {
  knightNames, weaponNames, shieldNames, itemDefs, terrainDefs, getPixelSVG,
  pixelArtsKnights, pixelArtsWeapons, pixelArtsShields, pixelArtsItems, pixelArtsTerrains,
} from '../../game/data/gameData';
import { CARD_CATALOG } from '../../game/data/cardCatalog';
import { EQUIP_DECK_BLOCKS } from '../rules';

export const ITEM_DEFS = itemDefs;
export const TERRAIN_DEFS = terrainDefs;

const ART = {
  knight: () => getPixelSVG(pixelArtsKnights[0]),
  arma: () => getPixelSVG(pixelArtsWeapons[0]),
  scudo: () => getPixelSVG(pixelArtsShields[0]),
  oggetto: () => getPixelSVG(pixelArtsItems[0]),
  terreno: () => getPixelSVG(pixelArtsTerrains[0]),
};

const randInt = (rng, n) => Math.floor(rng() * n);
const uid = (rng, prefix = '') => prefix + Math.floor(rng() * 36 ** 9).toString(36).padStart(9, '0');

export function shuffle(arr, rng = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function makeKnight({ name, atk, def, pa }, rng = Math.random) {
  return {
    id: uid(rng), name,
    baseAtk: atk, atk, baseDef: def, def, maxDef: def, basePa: pa, pa,
    art: ART.knight(),
  };
}

/** Cavaliere casuale: ATK 3–12, DEF 5–14, PA 2–4 */
export function randomKnight(rng = Math.random) {
  return makeKnight({
    name: knightNames[randInt(rng, knightNames.length)],
    atk: randInt(rng, 10) + 3,
    def: randInt(rng, 10) + 5,
    pa: randInt(rng, 3) + 2,
  }, rng);
}

export function randomKnightDeck(size = 5, rng = Math.random) {
  return Array.from({ length: size }, () => randomKnight(rng));
}

/** Rastrelliera casuale: EQUIP_DECK_SIZE carte a blocchi (vedi EQUIP_DECK_BLOCKS in rules.js) */
export function randomEquipmentDeck(rng = Math.random) {
  const gear = (type, names) => Array.from({ length: 15 }, () => {
    const bonus = randInt(rng, 5) + 1;
    return {
      id: uid(rng, type === 'arma' ? 'w_' : 's_'), type,
      name: names[randInt(rng, names.length)],
      bonus, cu: Math.max(1, bonus - randInt(rng, 2)), art: ART[type](),
    };
  });
  const weapons = gear('arma', weaponNames);
  const shields = gear('scudo', shieldNames);
  const items = shuffle(itemDefs.map((d) => ({
    id: uid(rng, 'i_'), type: 'oggetto', itemId: d.id, name: d.name, cu: d.cu, desc: d.desc, art: ART.oggetto(),
  })), rng);
  const terrains = shuffle(terrainDefs.map((d) => ({
    id: uid(rng, 't_'), type: 'terreno', itemId: d.id, name: d.name, cu: 0, desc: d.desc, art: ART.terreno(),
  })), rng);

  const from = { arma: weapons, scudo: shields, oggetto: items, terreno: terrains };
  const deck = [];
  for (const types of EQUIP_DECK_BLOCKS) {
    deck.push(...shuffle(types.map((t) => from[t].pop()), rng));
  }
  return deck;
}

/** Converte una carta del catalogo (catalogId) in carta di gioco */
export function cardFromCatalog(catalogId, rng = Math.random) {
  const cat = CARD_CATALOG.find((c) => c.catalogId === catalogId);
  if (!cat) return null;
  const base = { id: uid(rng), name: cat.name, catalogId };
  switch (cat.type) {
    case 'knight':
      return { ...makeKnight({ name: cat.name, atk: cat.baseAtk, def: cat.baseDef, pa: cat.basePa }, rng), catalogId };
    case 'weapon': return { ...base, type: 'arma', bonus: cat.atkBonus, cu: cat.cu ?? 1, art: ART.arma() };
    case 'shield': return { ...base, type: 'scudo', bonus: cat.defBonus, cu: cat.cu ?? 1, art: ART.scudo() };
    case 'item': return { ...base, type: 'oggetto', itemId: cat.itemId, desc: cat.desc, cu: cat.cu, art: ART.oggetto() };
    case 'terrain': return { ...base, type: 'terreno', itemId: cat.terrainId, desc: cat.desc, cu: 0, art: ART.terreno() };
    default: return null;
  }
}

/** Mazzo da un deck salvato: Cavalieri nell'ordine dato, Rastrelliera mescolata */
export function deckFromCatalog(knightIds, cardIds, rng = Math.random) {
  const knights = knightIds.map((id) => cardFromCatalog(id, rng) ?? randomKnight(rng));
  const equipment = shuffle(cardIds.map((id) => cardFromCatalog(id, rng)).filter(Boolean), rng);
  return { knights, equipment };
}
