/**
 * fate/audio/cineSynth.js — Suoni sintetizzati delle sequenze cinematiche (Web Audio, niente file).
 *
 * Strati brevi e precisi che si sommano ai campioni CC0 già presenti (colpi, metallo, frane):
 * fruscio d'aria, botto profondo, raschio di ferro, bolle, sfrigolio acido, ruggito, salita di
 * tensione, rombo, frantumi, battito, tinnito. Passano dal bus "combattimento" del mixer,
 * quindi rispettano volume e silenzio. Tutto è provvisorio finché non arrivano i suoni approvati
 * (vedi docs/ANIMAZIONI-CARTE.md): basta sostituire la ricetta con un campione.
 */
import { audioBus, siteBus } from './fateAudio';

let noise = null;
let brown = null;
function buffers(ctx) {
  if (noise) return;
  const len = ctx.sampleRate * 2;
  noise = ctx.createBuffer(1, len, ctx.sampleRate);
  brown = ctx.createBuffer(1, len, ctx.sampleRate);
  const w = noise.getChannelData(0);
  const b = brown.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    w[i] = Math.random() * 2 - 1;
    last = (last + 0.02 * w[i]) / 1.02;
    b[i] = last * 3.5;
  }
}

/** Prepara il rumore di base durante il caricamento (2 s di campioni: al primo uso si sentirebbe uno scatto) */
export function primeSynth() {
  const bus = audioBus('combat');
  if (bus) { try { buffers(bus.ctx); } catch { /* audio non disponibile */ } }
}

let curve = null;
function drive(ctx, amount = 2.5) {
  const ws = ctx.createWaveShaper();
  if (!curve) {
    curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * amount); }
  }
  ws.curve = curve;
  return ws;
}

/** Inviluppo: 0 → picco in a secondi → 0 in d secondi (esponenziale) */
function env(param, t, a, peak, d) {
  param.cancelScheduledValues(t);
  param.setValueAtTime(0.0001, t);
  param.linearRampToValueAtTime(peak, t + a);
  param.exponentialRampToValueAtTime(0.0001, t + a + d);
}

function src(ctx, buf, t, dur, rate = 1) {
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  s.playbackRate.value = rate;
  s.start(t, Math.random() * 1.5);
  s.stop(t + dur + 0.05);
  return s;
}

/* ═══════ Ricette ═══════ */
const R = {
  /** fruscio d'aria: rumore filtrato che sale (o scende) di tono */
  whoosh(ctx, out, t, { dur = 0.45, from = 300, to = 2400, vol = 0.35 } = {}) {
    const n = src(ctx, noise, t, dur);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain(); env(g.gain, t, dur * 0.6, vol, dur * 0.5);
    n.connect(f).connect(g).connect(out);
  },
  /** botto profondo: sinusoide che precipita + schiocco di rumore + saturazione */
  boom(ctx, out, t, { vol = 0.8, depth = 1, tail = 1.2 } = {}) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(110 * depth, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.5);
    const g = ctx.createGain(); env(g.gain, t, 0.008, vol, tail);
    const d = drive(ctx, 3);
    o.connect(d).connect(g).connect(out);
    o.start(t); o.stop(t + tail + 0.1);
    const n = src(ctx, noise, t, 0.4);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(180, t + 0.35);
    const gn = ctx.createGain(); env(gn.gain, t, 0.004, vol * 0.7, 0.35);
    n.connect(lp).connect(gn).connect(out);
  },
  /** rombo lungo (terra che trema) */
  rumble(ctx, out, t, { dur = 1.6, vol = 0.5 } = {}) {
    const n = src(ctx, brown, t, dur, 0.6);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 140;
    const g = ctx.createGain(); env(g.gain, t, 0.15, vol, dur);
    n.connect(lp).connect(g).connect(out);
  },
  /** raschio di ferro: rumore stretto che sobbalza + parziali metalliche inarmoniche */
  scrape(ctx, out, t, { dur = 0.4, vol = 0.22, pitch = 1 } = {}) {
    const n = src(ctx, noise, t, dur);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 9;
    bp.frequency.setValueAtTime(2600 * pitch, t);
    for (let i = 1; i < 8; i++) bp.frequency.linearRampToValueAtTime((2200 + Math.random() * 1800) * pitch, t + (dur * i) / 8);
    const g = ctx.createGain(); env(g.gain, t, 0.03, vol, dur);
    n.connect(bp).connect(g).connect(out);
    for (const f of [1720, 2630, 3910]) {
      const o = ctx.createOscillator(); o.frequency.value = f * pitch * (0.98 + Math.random() * 0.04);
      const go = ctx.createGain(); env(go.gain, t + 0.02, 0.005, vol * 0.12, 0.6);
      o.connect(go).connect(out); o.start(t); o.stop(t + 0.8);
    }
  },
  /** affondo: colpo secco e sordo (carne/cuoio), con un crocchio */
  stab(ctx, out, t, { vol = 0.6 } = {}) {
    const n = src(ctx, noise, t, 0.18);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2400, t); lp.frequency.exponentialRampToValueAtTime(300, t + 0.12);
    const g = ctx.createGain(); env(g.gain, t, 0.003, vol, 0.16);
    n.connect(lp).connect(g).connect(out);
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.15);
    const go = ctx.createGain(); env(go.gain, t, 0.004, vol * 0.8, 0.2);
    o.connect(go).connect(out); o.start(t); o.stop(t + 0.3);
  },
  /** tinnito: nota acuta che svanisce piano (il "segno" del tetano) */
  ring(ctx, out, t, { f = 3150, vol = 0.05, dur = 1.4 } = {}) {
    const o = ctx.createOscillator(); o.frequency.value = f;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.5;
    const lg = ctx.createGain(); lg.gain.value = f * 0.004; lfo.connect(lg).connect(o.frequency);
    const g = ctx.createGain(); env(g.gain, t, 0.05, vol, dur);
    o.connect(g).connect(out); o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
  },
  /** calore: accordo basso e morbido che si gonfia e svanisce, con un soffio d'aria (cure, energia, benedizioni).
      Sostituisce le note pure sopra i 1000 Hz, che si sentivano come un "din" staccato dal resto */
  glow(ctx, out, t, { f = 330, vol = 0.05, dur = 1.4 } = {}) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.4;
    lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(850, t + 0.25); lp.frequency.exponentialRampToValueAtTime(260, t + dur);
    const g = ctx.createGain(); env(g.gain, t, 0.16, vol, dur);
    for (const [m, v] of [[0.5, 0.8], [1, 1], [1.004, 0.7], [1.5, 0.5]]) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f * m;
      const a = ctx.createGain(); a.gain.value = v; o.connect(a).connect(lp); o.start(t); o.stop(t + dur + 0.3);
    }
    lp.connect(g).connect(out);
    R.whoosh(ctx, out, t, { dur: dur * 0.5, from: 500, to: 1600, vol: vol * 0.7 });
  },
  /** bolle: brevi "blop" con il tono che sale, a tempi casuali */
  bubbles(ctx, out, t, { n = 10, dur = 0.9, vol = 0.12, low = 1 } = {}) {
    for (let i = 0; i < n; i++) {
      const t0 = t + Math.random() * dur;
      const f0 = (180 + Math.random() * 380) * low;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f0 * (2.2 + Math.random()), t0 + 0.06);
      const g = ctx.createGain(); env(g.gain, t0, 0.004, vol * (0.5 + Math.random() * 0.5), 0.07);
      o.connect(g).connect(out); o.start(t0); o.stop(t0 + 0.12);
    }
  },
  /** sfrigolio acido: rumore acuto che crepita */
  hiss(ctx, out, t, { dur = 1.0, vol = 0.12 } = {}) {
    const n = src(ctx, noise, t, dur);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4200;
    const g = ctx.createGain(); env(g.gain, t, 0.05, vol, dur);
    /* crepitio: tremolo veloce e irregolare */
    const am = ctx.createGain(); am.gain.value = 0.6;
    const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 23;
    const lg = ctx.createGain(); lg.gain.value = 0.4; lfo.connect(lg).connect(am.gain);
    n.connect(hp).connect(am).connect(g).connect(out); lfo.start(t); lfo.stop(t + dur + 0.1);
  },
  /** schizzo bagnato: rumore filtrato basso e corto + bolle */
  splash(ctx, out, t, { vol = 0.45 } = {}) {
    const n = src(ctx, noise, t, 0.4);
    const bp = ctx.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.setValueAtTime(1800, t); bp.frequency.exponentialRampToValueAtTime(260, t + 0.3);
    const g = ctx.createGain(); env(g.gain, t, 0.006, vol, 0.32);
    n.connect(bp).connect(g).connect(out);
    R.bubbles(ctx, out, t + 0.05, { n: 14, dur: 0.6, vol: 0.14 });
  },
  /** battito sordo (doppio colpo) */
  heartbeat(ctx, out, t, { vol = 0.5 } = {}) {
    for (const [dt, v] of [[0, 1], [0.17, 0.7]]) {
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(62, t + dt); o.frequency.exponentialRampToValueAtTime(38, t + dt + 0.18);
      const g = ctx.createGain(); env(g.gain, t + dt, 0.01, vol * v, 0.22);
      o.connect(g).connect(out); o.start(t + dt); o.stop(t + dt + 0.3);
    }
  },
  /** ruggito: sega grave con vibrato e ruvidità, due formanti che passano da "a" a "o", più sub */
  roar(ctx, out, t, { dur = 1.25, vol = 0.55 } = {}) {
    const mix = ctx.createGain(); mix.gain.value = 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.12);
    g.gain.setValueAtTime(vol, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const det of [0, 7, -9]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(92 + det, t); o.frequency.linearRampToValueAtTime(118 + det, t + 0.25); o.frequency.exponentialRampToValueAtTime(64 + det, t + dur);
      const vib = ctx.createOscillator(); vib.frequency.value = 6 + Math.random() * 2;
      const vg = ctx.createGain(); vg.gain.value = 4; vib.connect(vg).connect(o.frequency);
      o.connect(mix); o.start(t); vib.start(t); o.stop(t + dur + 0.1); vib.stop(t + dur + 0.1);
    }
    const n = src(ctx, noise, t, dur);
    const ng = ctx.createGain(); ng.gain.value = 0.35; n.connect(ng).connect(mix);
    /* ruvidità: modulazione d'ampiezza a 28 Hz (gola) */
    const am = ctx.createGain(); am.gain.value = 0.55;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 28;
    const lg = ctx.createGain(); lg.gain.value = 0.45; lfo.connect(lg).connect(am.gain); lfo.start(t); lfo.stop(t + dur + 0.1);
    const d = drive(ctx, 2.2);
    mix.connect(am).connect(d);
    const sum = ctx.createGain(); sum.gain.value = 0.6;
    for (const [f0, f1, q] of [[620, 420, 5], [1250, 820, 6], [2600, 2300, 8]]) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
      bp.frequency.setValueAtTime(f0, t); bp.frequency.linearRampToValueAtTime(f1, t + dur);
      d.connect(bp).connect(sum);
    }
    sum.connect(g).connect(out);
    R.boom(ctx, out, t, { vol: vol * 0.6, depth: 0.7, tail: dur * 0.8 });
  },
  /** salita di tensione: rumore e nota che salgono insieme */
  riser(ctx, out, t, { dur = 1.0, vol = 0.22 } = {}) {
    R.whoosh(ctx, out, t, { dur, from: 200, to: 5200, vol: vol * 0.8 });
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(880, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 0.35, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.1);
  },
  /** bordone cupo: seghe scordate filtrate, per l'attesa delle carte rare */
  drone(ctx, out, t, { dur = 2.0, vol = 0.14, f = 55 } = {}) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(220, t); lp.frequency.linearRampToValueAtTime(700, t + dur * 0.7);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const m of [1, 1.006, 1.5, 0.5]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * m;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.1);
    }
    lp.connect(g).connect(out);
  },
  /** frantumi: tanti tic acuti + qualche parziale vetrosa */
  shatter(ctx, out, t, { vol = 0.3 } = {}) {
    for (let i = 0; i < 18; i++) {
      const t0 = t + Math.pow(Math.random(), 2) * 0.45;
      const n = src(ctx, noise, t0, 0.05);
      const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.Q.value = 3; hp.frequency.value = 2500 + Math.random() * 5000;
      const g = ctx.createGain(); env(g.gain, t0, 0.002, vol * (0.4 + Math.random() * 0.6), 0.04);
      n.connect(hp).connect(g).connect(out);
    }
    R.boom(ctx, out, t, { vol: vol * 0.8, depth: 1.4, tail: 0.5 });
  },
};

/**
 * Suona una ricetta. at: ritardo in secondi (tempo reale) · opts: parametri della ricetta.
 * Non fa nulla se l'audio non è disponibile o è silenziato.
 */
export function synth(name, at = 0, opts = {}) {
  const bus = opts.site ? siteBus() : audioBus('combat');      // site: volume fisso, fuori dalla partita
  const fn = R[name];
  if (!bus || !fn) return;
  const { ctx, out } = bus;
  if (ctx.state !== 'running') return;
  buffers(ctx);
  try { fn(ctx, out, ctx.currentTime + 0.01 + at, opts); } catch { /* nodo non supportato: silenzio */ }
}
