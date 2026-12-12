/**
 * fate/scene/Warmup.jsx — Prepara la scena prima di mostrarla: il velo si alza solo a lavoro finito.
 *
 * Fasi (si ripetono quando cambia `warmKey`, cioè a ogni nuova partita):
 *  1. load     — aspetta che i caricatori di three (modelli GLTF, texture, HDR) restino fermi
 *  2. textures — dipinge le carte della partita e carica ogni texture sulla GPU, pochi ms per fotogramma
 *  3. compile  — compila gli shader di scena ed effetti per le due strade: schermo e post-produzione
 *  4. draw     — disegna davvero ogni effetto, in entrambe le strade (buffer, ombre, passaggi)
 *  5. frames   — aspetta 12 fotogrammi di fila sotto i 34 ms (max 4 s)
 * Poi chiama onReady(). onProgress(frazione 0..1) dà l'avanzamento reale della fase.
 * Il perché è spiegato in cine/Prewarm.jsx.
 *
 * In sviluppo registra i tempi dei fotogrammi in window.__fateLag per misurare gli scatti.
 */
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useProgress } from '@react-three/drei';
import * as THREE from 'three';
import useMatchStore from '../match/matchStore';
import { prewarmKit, texturesFor, sceneTextures, primeSynth } from './cine/Prewarm';
import { CINE } from './cine/runtime';

const STABLE_FRAMES = 12;
const STABLE_MS = 34;
const FRAMES_TIMEOUT = 4000;
const LOAD_TIMEOUT = 15000;
const COMPILE_TIMEOUT = 20000;
const SLICE_MS = 14;             // lavoro per fotogramma mentre il velo è su (la barra resta viva)
const DRAW_FRAMES = 3;           // per ogni strada

const lag = import.meta.env.DEV && typeof window !== 'undefined'
  ? (window.__fateLag = { t0: performance.now(), reveals: [], frames: [], phases: [] })
  : null;
export function markReveal() { lag?.reveals.push(performance.now()); }

const limit = (p, ms) => Promise.race([p, new Promise((r) => { setTimeout(r, ms); })]);

export default function Warmup({ warmKey, onProgress, onReady, quietMs = 500 }) {
  const { gl, scene, camera } = useThree();
  const st = useRef(null);
  const cb = useRef({ onProgress, onReady });
  cb.current = { onProgress, onReady };

  useEffect(() => {
    st.current = { phase: 'load', start: performance.now(), quietSince: 0, stable: 0, last: 0, sent: -1 };
    return () => { CINE.prewarm = false; const k = scene.getObjectByName('prewarm'); if (k) k.visible = false; };
  }, [warmKey, scene]);

  /** Compila per lo schermo e per la post-produzione (stessi materiali, programmi diversi) */
  async function compileBoth(s) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    const run = () => (gl.compileAsync ? gl.compileAsync(scene, camera) : Promise.resolve(gl.compile(scene, camera)));
    try {
      const prev = gl.getRenderTarget();
      gl.setRenderTarget(rt);
      const a = run();
      gl.setRenderTarget(prev);
      await limit(a, COMPILE_TIMEOUT);
      if (st.current !== s) return;
      cb.current.onProgress?.(0.72);
      await limit(run(), COMPILE_TIMEOUT);
    } catch { /* senza compilazione parallela ci pensano i fotogrammi di prova */ } finally { rt.dispose(); }
  }

  useFrame(() => {
    const now = performance.now();
    if (lag && lag.frames.length < 8000) {
      const prev = lag.frames.length ? lag.frames[lag.frames.length - 1].t : now;
      lag.frames.push({ t: now, dt: now - prev });
    }
    const s = st.current;
    if (!s || s.phase === 'done' || s.phase === 'compile') return;
    const report = (v) => {
      const r = Math.round(v * 100) / 100;
      if (r !== s.sent) { s.sent = r; cb.current.onProgress?.(r); }
    };
    const enter = (phase) => { s.phase = phase; lag?.phases.push({ phase, t: now, key: warmKey }); };

    if (s.phase === 'load') {
      /* letto a ogni fotogramma, senza abbonarsi: i caricatori aggiornano lo stato durante il render */
      const l = useProgress.getState();
      report(l.total ? 0.35 * (l.loaded / l.total) : 0.35);
      if (l.active) s.quietSince = 0;
      else if (!s.quietSince) s.quietSince = now;
      if ((s.quietSince && now - s.quietSince > quietMs) || now - s.start > LOAD_TIMEOUT) {
        primeSynth();
        const kit = prewarmKit();
        if (kit.group.parent !== scene) scene.add(kit.group);
        s.kit = kit;
        s.jobs = texturesFor(useMatchStore.getState().match);
        s.total = s.jobs.length;
        s.collected = false;
        enter('textures');
      }
      return;
    }

    if (s.phase === 'textures') {
      const until = performance.now() + SLICE_MS;
      while (s.jobs.length && performance.now() < until) {
        try { const t = s.jobs.shift()(); if (t) gl.initTexture(t); } catch { /* texture non pronta: la carica il primo disegno */ }
      }
      report(0.35 + 0.25 * (1 - s.jobs.length / Math.max(1, s.total)));
      if (s.jobs.length) return;
      if (!s.collected) {
        s.collected = true;
        s.jobs = sceneTextures(scene).map((t) => () => t);
        if (s.jobs.length) return;
      }
      enter('compile');
      compileBoth(s).then(() => { if (st.current === s) { s.phase = 'draw'; s.n = 0; } });
      return;
    }

    if (s.phase === 'draw') {
      /* prima tutto dalla post-produzione, poi dallo schermo */
      s.n++;
      s.kit.group.visible = s.n <= DRAW_FRAMES * 2;
      CINE.prewarm = s.n <= DRAW_FRAMES;
      report(0.8 + 0.1 * Math.min(1, s.n / (DRAW_FRAMES * 2)));
      if (s.n > DRAW_FRAMES * 2) {
        enter('frames');
        s.framesStart = now; s.last = now; s.stable = 0;
      }
      return;
    }

    /* frames: la scena gira (dietro il velo) finché è fluida */
    const ft = now - s.last;
    s.last = now;
    s.stable = ft < STABLE_MS ? s.stable + 1 : 0;
    report(0.9 + 0.1 * Math.max(s.stable / STABLE_FRAMES, (now - s.framesStart) / FRAMES_TIMEOUT));
    if (s.stable >= STABLE_FRAMES || now - s.framesStart > FRAMES_TIMEOUT) {
      enter('done');
      cb.current.onProgress?.(1);
      cb.current.onReady?.();
    }
  }, -2);
  return null;
}
