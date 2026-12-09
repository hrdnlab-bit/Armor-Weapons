/**
 * fate/scene/Warmup.jsx — Prepara la scena prima di mostrarla.
 *
 * Fasi (si ripetono quando cambia `warmKey`, cioè a ogni nuova partita):
 *  1. load    — aspetta che i caricatori di three (modelli GLTF, texture, HDR) restino fermi
 *  2. compile — compila tutti gli shader della scena (renderer.compileAsync)
 *  3. frames  — disegna finché 12 fotogrammi di fila stanno sotto i 34 ms (max 4 s)
 * Poi chiama onReady(). onProgress(frazione 0..1) dà l'avanzamento reale della fase.
 *
 * In sviluppo registra i tempi dei fotogrammi in window.__fateLag per misurare gli scatti.
 */
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useProgress } from '@react-three/drei';

const STABLE_FRAMES = 12;
const STABLE_MS = 34;
const FRAMES_TIMEOUT = 4000;
const LOAD_TIMEOUT = 15000;

const lag = import.meta.env.DEV && typeof window !== 'undefined'
  ? (window.__fateLag = { t0: performance.now(), reveals: [], frames: [] })
  : null;
export function markReveal() { lag?.reveals.push(performance.now()); }

export default function Warmup({ warmKey, onProgress, onReady, quietMs = 500 }) {
  const { gl, scene, camera } = useThree();
  const st = useRef(null);
  const cb = useRef({ onProgress, onReady });
  cb.current = { onProgress, onReady };

  useEffect(() => {
    st.current = { phase: 'load', start: performance.now(), quietSince: 0, stable: 0, last: 0, sent: -1 };
  }, [warmKey]);

  useFrame(() => {
    const now = performance.now();
    if (lag && lag.frames.length < 4000) {
      const prev = lag.frames.length ? lag.frames[lag.frames.length - 1].t : now;
      lag.frames.push({ t: now, dt: now - prev });
    }
    const s = st.current;
    if (!s || s.phase === 'done' || s.phase === 'compile') return;
    const report = (v) => {
      const r = Math.round(v * 100) / 100;
      if (r !== s.sent) { s.sent = r; cb.current.onProgress?.(r); }
    };
    if (s.phase === 'load') {
      /* letto a ogni fotogramma, senza abbonarsi: i caricatori aggiornano lo stato durante il render */
      const l = useProgress.getState();
      report(l.total ? 0.7 * (l.loaded / l.total) : 0.7);
      if (l.active) s.quietSince = 0;
      else if (!s.quietSince) s.quietSince = now;
      if ((s.quietSince && now - s.quietSince > quietMs) || now - s.start > LOAD_TIMEOUT) {
        s.phase = 'compile';
        report(0.75);
        const compile = gl.compileAsync ? gl.compileAsync(scene, camera) : Promise.resolve(gl.compile(scene, camera));
        compile.catch(() => {}).then(() => {
          s.phase = 'frames';
          s.framesStart = performance.now();
          s.last = s.framesStart;
        });
      }
      return;
    }
    /* frames: la scena gira (dietro il velo) finché è fluida */
    const ft = now - s.last;
    s.last = now;
    s.stable = ft < STABLE_MS ? s.stable + 1 : 0;
    report(0.8 + 0.2 * Math.max(s.stable / STABLE_FRAMES, (now - s.framesStart) / FRAMES_TIMEOUT));
    if (s.stable >= STABLE_FRAMES || now - s.framesStart > FRAMES_TIMEOUT) {
      s.phase = 'done';
      cb.current.onProgress?.(1);
      cb.current.onReady?.();
    }
  });
  return null;
}
