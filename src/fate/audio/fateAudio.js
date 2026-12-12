import { t } from '../../i18n';
/**
 * fate/audio/fateAudio.js — Audio di /fate: mixer centrale con volume generale e per categoria.
 *
 * Suoni CC0 in public/fate/audio (Kenney Casino Audio, RPG Audio, Impact Sounds,
 * Interface Sounds). Vedi docs/ASSET-FATE.md.
 *
 * Regole: volumi bassi di predefinito; ogni campione viene normalizzato (stesso volume
 * percepito per tutti i file); a ogni evento si sceglie una variante a caso, mai la stessa
 * di prima, con una piccola variazione di intonazione. Gli effetti partono solo da un'azione
 * del giocatore o dell'IA; l'unico loop è la musica di sottofondo (startMusic), su un bus a parte.
 * Mixer: master → { musica, effetti → (carte, combattimento, interfaccia) }.
 * Lo usano sia il gioco (/fate) sia il sito (menu, forziere, buste). Le impostazioni restano nel browser.
 */

const BASE = '/fate/audio';
const range = (pre, from, to, pad = 0, ext = 'ogg') => {
  const out = [];
  for (let i = from; i <= to; i++) out.push(`${pre}${pad ? String(i).padStart(pad, '0') : i}.${ext}`);
  return out;
};

/** Eventi → varianti, categoria, volume relativo, intonazione */
const EVENTS = {
  /* carte (Kenney Casino Audio, solo fruscii e pose pulite) */
  deal: { cat: 'cards', vol: 0.45, pitch: 0.06, files: range('cards/card-slide-', 1, 8) },
  place: { cat: 'cards', vol: 0.5, pitch: 0.05, files: range('cards/card-place-', 1, 4) },
  discard: { cat: 'cards', vol: 0.45, pitch: 0.05, files: range('cards/card-shove-', 1, 4) },
  shuffle: { cat: 'cards', vol: 0.35, pitch: 0.02, files: ['cards/card-shuffle.ogg'] },
  /* uso delle carte: un tocco realistico sopra la posa (Kenney RPG / Impact) */
  weapon: { cat: 'combat', vol: 0.32, pitch: 0.06, files: range('combat/drawKnife', 1, 3) },
  shield: { cat: 'combat', vol: 0.3, pitch: 0.06, files: range('combat/impactMetal_light_', 0, 4, 3) },
  item: { cat: 'combat', vol: 0.35, pitch: 0.06, files: ['combat/handleSmallLeather.ogg', 'combat/handleSmallLeather2.ogg'] },
  /* pergamena / tela che si sposta: aprire un pannello del sito */
  parchment: { cat: 'ui', vol: 0.22, pitch: 0.06, rate: 1.15, files: range('combat/cloth', 1, 4) },
  terrain: { cat: 'combat', vol: 0.3, pitch: 0.05, files: range('combat/cloth', 1, 4) },
  quake: { cat: 'combat', vol: 0.4, pitch: 0.04, files: range('combat/impactMining_', 0, 2, 3) },
  /* combattimento (Kenney Impact Sounds: colpi su piastre d'armatura) */
  hit: { cat: 'combat', vol: 0.5, pitch: 0.05, files: range('combat/impactPlate_medium_', 0, 4, 3) },
  hitHeavy: { cat: 'combat', vol: 0.55, pitch: 0.04, files: range('combat/impactPlate_heavy_', 0, 4, 3) },
  fall: { cat: 'combat', vol: 0.55, pitch: 0.03, files: range('combat/impactMetal_heavy_', 0, 4, 3) },
  /* cambio turno: un colpo leggero di nocche sul legno del tavolo */
  turn: { cat: 'combat', vol: 0.28, pitch: 0.06, files: range('combat/impactWood_light_', 0, 4, 3) },
  /* moneta sul tavolo: tintinnio breve di metallo leggero, intonato in alto (varianti casuali) */
  coinClink: { cat: 'combat', vol: 0.22, pitch: 0.12, rate: 2.3, files: range('combat/impactMetal_light_', 0, 4, 3) },
  coins: { cat: 'combat', vol: 0.35, pitch: 0.03, files: ['combat/handleCoins.ogg', 'combat/handleCoins2.ogg'] },
  defeat: { cat: 'combat', vol: 0.4, pitch: 0.02, files: ['combat/impactBell_heavy_000.ogg', 'combat/impactBell_heavy_001.ogg'] },
  /* interfaccia: solo clic minimali (Kenney Interface Sounds) */
  click: { cat: 'ui', vol: 0.35, pitch: 0.04, files: range('ui/click_', 1, 5, 3) },
  toggle: { cat: 'ui', vol: 0.35, pitch: 0.02, files: ['ui/toggle_001.ogg', 'ui/toggle_002.ogg'] },
  deny: { cat: 'ui', vol: 0.4, pitch: 0.05, files: range('combat/impactSoft_medium_', 0, 2, 3) },
  /* forziere: apertura (scatto della serratura + legno, rallentati = cigolio pesante)
     e apparizione del contenuto (campana alta e leggera = rintocco cristallino) */
  chestUnlock: { cat: 'ui', vol: 0.45, pitch: 0.03, rate: 0.9, files: ['combat/metalLatch.ogg', 'combat/metalClick.ogg'] },
  chestOpen: { cat: 'ui', vol: 0.5, pitch: 0.03, rate: 0.85, files: range('combat/creak', 1, 3) },
  chestReveal: { cat: 'ui', vol: 0.22, pitch: 0.01, rate: 1.9, files: ['combat/impactBell_heavy_000.ogg'] },
  /* apertura dei pacchetti (Kenney Impact Sounds e RPG Audio, CC0: vedi docs/ASSET-FATE.md) */
  packCrack: { cat: 'ui', vol: 0.26, pitch: 0.06, rate: 1.5, files: range('combat/impactGlass_medium_', 0, 4, 3) },
  packShatter: { cat: 'ui', vol: 0.36, pitch: 0.06, rate: 1.25, files: range('combat/impactGlass_heavy_', 0, 4, 3) },
  /* forziere dei pacchetti: caduta, lucchetto, coperchio (stessi campioni Kenney) */
  chestHitWood: { cat: 'ui', vol: 0.95, pitch: 0.03, rate: 0.55, files: range('combat/impactWood_heavy_', 0, 4, 3) },
  chestHitStone: { cat: 'ui', vol: 0.8, pitch: 0.05, rate: 0.6, files: range('combat/impactMining_', 0, 2, 3) },
  chestRattle: { cat: 'ui', vol: 0.5, pitch: 0.05, rate: 0.8, files: ['combat/handleCoins.ogg', 'combat/handleCoins2.ogg'] },
  chestKnock: { cat: 'ui', vol: 0.55, pitch: 0.07, rate: 0.85, files: range('combat/impactMetal_medium_', 0, 4, 3) },
  chestSnap: { cat: 'ui', vol: 0.85, pitch: 0.03, rate: 0.75, files: range('combat/impactMetal_heavy_', 0, 4, 3) },
  chestLatch: { cat: 'ui', vol: 0.7, pitch: 0.04, rate: 0.75, files: ['combat/metalLatch.ogg'] },
  chestLockDrop: { cat: 'ui', vol: 0.45, pitch: 0.08, rate: 0.9, files: range('combat/impactMetal_light_', 0, 4, 3) },
  chestCreak: { cat: 'ui', vol: 0.6, pitch: 0.05, rate: 1.7, files: range('combat/creak', 1, 3) },
  chestOpen: { cat: 'ui', vol: 0.7, pitch: 0.03, rate: 0.9, files: ['combat/openChest.wav'] },
  packFoil: { cat: 'ui', vol: 0.5, pitch: 0.05, files: ['pack/foilGrab1.wav', 'pack/foilGrab2.wav'] },
  packCrinkle: { cat: 'ui', vol: 0.5, pitch: 0.06, files: ['pack/foilCrinkle.wav'] },
  packRip: { cat: 'ui', vol: 0.85, pitch: 0.03, files: ['pack/foilRip.wav'] },
  packCard: { cat: 'ui', vol: 0.3, pitch: 0.05, files: ['pack/magicWhoosh.wav'] },
  packSparkle: { cat: 'ui', vol: 0.4, pitch: 0.03, files: ['pack/sparkleBurst.wav'] },
  packSlice: { cat: 'ui', vol: 0.3, pitch: 0.04, rate: 1.1, files: ['combat/knifeSlice.ogg', 'combat/knifeSlice2.ogg'] },
  packWhoosh: { cat: 'ui', vol: 0.34, pitch: 0.05, rate: 0.55, files: range('combat/cloth', 1, 4) },
  packRare: { cat: 'ui', vol: 0.22, pitch: 0.04, rate: 1.6, files: range('combat/impactTin_medium_', 0, 4, 3) },
  packEpic: { cat: 'ui', vol: 0.26, pitch: 0.02, rate: 1.5, files: range('combat/impactBell_heavy_', 2, 4, 3) },
  packLegend: { cat: 'ui', vol: 0.5, pitch: 0.01, rate: 0.82, files: ['combat/impactBell_heavy_000.ogg', 'combat/impactBell_heavy_001.ogg'] },
  packBoom: { cat: 'ui', vol: 0.42, pitch: 0.02, rate: 0.6, files: range('combat/impactWood_heavy_', 0, 4, 3) },
  cardReveal: { cat: 'cards', vol: 0.35, pitch: 0.08, rate: 1.1, files: range('combat/bookFlip', 1, 3) },
  /* sequenze cinematiche delle carte (Kenney, CC0) */
  glass: { cat: 'combat', vol: 0.4, pitch: 0.06, files: range('combat/impactGlass_heavy_', 0, 4, 3) },
  glassLight: { cat: 'combat', vol: 0.3, pitch: 0.08, files: range('combat/impactGlass_medium_', 0, 4, 3) },
  slice: { cat: 'combat', vol: 0.4, pitch: 0.06, files: ['combat/knifeSlice.ogg', 'combat/knifeSlice2.ogg'] },
  chop: { cat: 'combat', vol: 0.45, pitch: 0.06, files: ['combat/chop.ogg'] },
  latch: { cat: 'combat', vol: 0.4, pitch: 0.05, files: ['combat/metalLatch.ogg', 'combat/metalClick.ogg'] },
  metalMid: { cat: 'combat', vol: 0.45, pitch: 0.05, files: range('combat/impactMetal_medium_', 0, 4, 3) },
  woodHeavy: { cat: 'combat', vol: 0.5, pitch: 0.04, files: range('combat/impactWood_heavy_', 0, 4, 3) },
  punch: { cat: 'combat', vol: 0.5, pitch: 0.05, files: range('combat/impactPunch_heavy_', 0, 4, 3) },
  thud: { cat: 'combat', vol: 0.45, pitch: 0.05, files: range('combat/impactSoft_heavy_', 0, 4, 3) },
  bell: { cat: 'combat', vol: 0.35, pitch: 0.02, files: range('combat/impactBell_heavy_', 0, 4, 3) },
  pot: { cat: 'combat', vol: 0.35, pitch: 0.06, files: range('combat/metalPot', 1, 3) },
  leather: { cat: 'combat', vol: 0.35, pitch: 0.06, files: ['combat/dropLeather.ogg', 'combat/beltHandle1.ogg', 'combat/beltHandle2.ogg'] },
  bookPlace: { cat: 'cards', vol: 0.4, pitch: 0.06, files: range('combat/bookPlace', 1, 3) },
};

/** Musica di sottofondo (CC0, vedi docs/ASSET-FATE.md): un loop senza stacchi */
const MUSIC = { file: 'music/old_tower_inn_loop.ogg', vol: 1 };

export const CATEGORIES = ['cards', 'combat', 'ui'];
export const CATEGORY_LABEL = t('audio.cats');
/* volumi bassi di predefinito: musica al 30% del generale */
const DEFAULTS = { master: 0.6, muted: false, musicOn: true, music: 0.3, sfx: 0.85, cards: 0.8, combat: 0.7, ui: 0.6 };
const STORE_KEY = 'aw.fate.audio.v1';
const TARGET_RMS = 0.08;   // volume percepito comune a tutti i campioni

let settings = { ...DEFAULTS };
try { settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') }; } catch { /* niente */ }

let ctx = null;
let master = null;
const buses = {};
const buffers = new Map();     // file → { buffer, norm } | Promise
const lastPick = {};
const listeners = new Set();

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.connect(ctx.destination);
  buses.music = ctx.createGain();
  buses.music.connect(master);
  buses.sfx = ctx.createGain();
  buses.sfx.connect(master);
  for (const c of CATEGORIES) {
    buses[c] = ctx.createGain();
    buses[c].connect(buses.sfx);
  }
  applySettings();
  /* i browser avviano l'audio solo dopo un gesto dell'utente */
  const resume = () => { if (ctx.state === 'suspended') ctx.resume(); };
  window.addEventListener('pointerdown', resume, { passive: true });
  window.addEventListener('keydown', resume);
  return ctx;
}

function applySettings() {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(settings.muted ? 0 : settings.master, t, 0.05);
  for (const c of [...CATEGORIES, 'music', 'sfx']) buses[c].gain.setTargetAtTime(settings[c], t, 0.05);
}

/** Volume medio (RMS) del campione → guadagno che lo porta al volume comune */
function normalization(buffer) {
  let sum = 0;
  let n = 0;
  let peak = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const d = buffer.getChannelData(ch);
    for (let i = 0; i < d.length; i += 4) { const v = Math.abs(d[i]); sum += v * v; n++; if (v > peak) peak = v; }
  }
  const rms = Math.sqrt(sum / Math.max(1, n));
  if (rms < 1e-5) return 1;
  /* niente amplificazioni esagerate, e mai oltre la saturazione */
  return Math.min(TARGET_RMS / rms, 3, 0.95 / Math.max(peak, 1e-3));
}

function load(file) {
  const have = buffers.get(file);
  if (have) return have instanceof Promise ? have : Promise.resolve(have);
  const c = ensureContext();
  if (!c) return Promise.resolve(null);
  const p = fetch(`${BASE}/${file}`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
    .then((ab) => c.decodeAudioData(ab))
    .then((buffer) => { const v = { buffer, norm: normalization(buffer) }; buffers.set(file, v); return v; })
    .catch(() => { buffers.set(file, { buffer: null, norm: 0 }); return null; });
  buffers.set(file, p);
  return p;
}

/** Carica in anticipo tutti i suoni (pochi KB ciascuno) */
export function preloadFateAudio() {
  if (!ensureContext()) return Promise.resolve();
  return Promise.all(Object.values(EVENTS).flatMap((ev) => ev.files.map(load)));
}

function pick(name, files) {
  if (files.length === 1) return files[0];
  let i;
  do { i = Math.floor(Math.random() * files.length); } while (i === lastPick[name]);
  lastPick[name] = i;
  return files[i];
}

/**
 * Suona un evento. opts: { delay (s), volume (moltiplicatore) }
 * Non fa nulla se l'evento non esiste o l'audio non è disponibile.
 */
/** Sito (fuori dal gioco): volume fisso basso, indipendente dalle impostazioni audio del gioco */
const siteLevel = (cat) => DEFAULTS.master * DEFAULTS.sfx * (DEFAULTS[cat] ?? 1);

export function play(name, opts = {}) {
  const ev = EVENTS[name];
  const c = ensureContext();
  if (!ev || !c || (settings.muted && !opts.site)) return;
  const file = pick(name, ev.files);
  load(file).then((s) => {
    if (!s?.buffer) return;
    const src = c.createBufferSource();
    src.buffer = s.buffer;
    src.playbackRate.value = (ev.rate ?? 1) * (1 + (Math.random() * 2 - 1) * ev.pitch);
    const g = c.createGain();
    g.gain.value = s.norm * ev.vol * (opts.volume ?? 1) * (0.92 + Math.random() * 0.08) * (opts.site ? siteLevel(ev.cat) : 1);
    src.connect(g).connect(opts.site ? c.destination : buses[ev.cat]);
    src.start(c.currentTime + (opts.delay ?? 0));
  });
}

/** Più carte distribuite una dopo l'altra (es. 3 a inizio mano, +1/+2) */
export function playDeal(count, gap = 0.22, delay = 0, volume = 1) {
  for (let i = 0; i < Math.min(count, 6); i++) play('deal', { delay: delay + i * gap, volume: volume * (1 - i * 0.04) });
}

/* ═══════ Impostazioni ═══════ */
export const getAudioSettings = () => settings;

export function setAudioSettings(patch) {
  settings = { ...settings, ...patch };
  try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch { /* niente */ }
  applySettings();
  listeners.forEach((fn) => fn(settings));
}

export function onAudioSettings(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/* ═══════ Musica di sottofondo ═══════ */
let music = null;              // { src, gain }
let musicWanted = false;

/**
 * Avvia la musica in loop con dissolvenza in entrata. Va chiamata dopo un gesto dell'utente
 * (i browser bloccano l'audio prima): se il contesto è ancora sospeso parte appena si sblocca.
 */
export function startMusic({ fade = 3 } = {}) {
  musicWanted = true;
  const c = ensureContext();
  if (!c || music) return;
  load(MUSIC.file).then((s) => {
    if (!s?.buffer || music || !musicWanted) return;
    const begin = () => {
      if (music || !musicWanted) return;
      const src = c.createBufferSource();
      src.buffer = s.buffer;
      src.loop = true;            // AudioBuffer in loop: nessuno stacco alla giunzione
      const gain = c.createGain();
      gain.gain.setValueAtTime(0, c.currentTime);
      gain.gain.linearRampToValueAtTime(s.norm * MUSIC.vol * 0.9, c.currentTime + fade);
      src.connect(gain).connect(buses.music);
      src.start();
      music = { src, gain };
    };
    if (c.state === 'running') begin();
    else c.resume().then(begin).catch(() => {});
  });
}

/** Ferma la musica con dissolvenza in uscita */
export function stopMusic({ fade = 1.5 } = {}) {
  musicWanted = false;
  if (!music || !ctx) return;
  const { src, gain } = music;
  music = null;
  const t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(gain.gain.value, t);
  gain.gain.linearRampToValueAtTime(0, t + fade);
  src.stop(t + fade + 0.05);
}

export const isMusicPlaying = () => !!music;

/** Volume effettivo degli effetti (per i suoni sintetizzati del sito, fuori da questo mixer) */
export function sfxLevel() {
  return settings.muted ? 0 : settings.master * settings.sfx;
}

/**
 * Uscita per i suoni sintetizzati delle sequenze cinematiche (fate/audio/cineSynth.js):
 * contesto audio e bus della categoria, così rispettano volumi e silenzio del mixer.
 */
/** Uscita per i suoni sintetizzati del sito (pacchetti): volume fisso, come play(…, { site: true }) */
let site = null;
export function siteBus() {
  const c = ensureContext();
  if (!c) return null;
  if (!site) { site = c.createGain(); site.gain.value = siteLevel('ui'); site.connect(c.destination); }
  return { ctx: c, out: site };
}

export function audioBus(cat = 'combat') {
  const c = ensureContext();
  if (!c || settings.muted) return null;
  return { ctx: c, out: buses[cat] };
}
