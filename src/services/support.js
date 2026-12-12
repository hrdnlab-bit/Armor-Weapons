/**
 * services/support.js — Supporto: richieste, chat con l'operatore, schermate, gestione admin.
 * Il database è descritto in supabase/support.sql: qui si legge soltanto dalle tabelle e si scrive
 * chiamando le funzioni del server, che decidono autore, stato e permessi.
 */
import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getLang } from '../i18n';

/** categorie e problemi tipici (testi in i18n: support.cat.* e support.prob.*) */
export const CATEGORIES = {
  game: ['stuck', 'rules', 'card', 'online', 'result'],
  graphics: ['slow', 'effects', 'layout', 'audio'],
  collection: ['missingCard', 'missingCoins', 'chest', 'deck'],
  shop: ['notReceived', 'coinsTaken', 'opening'],
  account: ['login', 'name', 'language', 'delete'],
  other: ['idea', 'text', 'else'],
};
export const STATUSES = ['open', 'progress', 'waiting', 'closed'];
export const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
export const MAX_SHOTS = 5;
const BUCKET = 'support';
const KNOWN = ['too_long', 'too_many_files', 'empty', 'bad_file', 'too_fast', 'too_many_open', 'login', 'not_found', 'forbidden'];

/** codice d'errore da mostrare (support.err.*) */
export function errorKey(e) {
  if (['PGRST202', 'PGRST205', '42P01', '42883'].includes(e?.code)) return 'not_ready';
  const k = /support:(\w+)/.exec(e?.message ?? '')?.[1];
  return KNOWN.includes(k) ? k : 'generic';
}
async function rpc(name, args) {
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

/** dati tecnici allegati alla richiesta (mostrati a chi scrive prima dell'invio) */
export function clientInfo() {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const version = /(?:Edg|OPR|Firefox|Chrome|Version)\/(\d+)/.exec(ua)?.[1] ?? '';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  return { browser: `${browser} ${version}`.trim(), os, screen: `${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio || 1}x`, lang: getLang() };
}

/* ── Schermate: ridisegnate e ricompresse (via dati nascosti come la posizione), poi caricate in privato ── */
export async function prepareShot(file) {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type) || file.size > 25e6) throw new Error('support:bad_file');
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('support:bad_file'); });
  const k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  for (const q of [0.88, 0.7, 0.5]) {
    const blob = await new Promise((r) => { c.toBlob(r, 'image/webp', q); });
    if (blob && blob.size < 4e6) return { blob, url: URL.createObjectURL(blob), id: crypto.randomUUID() };
  }
  throw new Error('support:bad_file');
}
async function uploadShots(userId, shots) {
  return Promise.all(shots.map(async (s) => {
    if (s.path) return s.path;                 // già caricata in un tentativo precedente
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg' }[s.blob.type] ?? 'webp';
    const path = `${userId}/${s.id}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, s.blob, { contentType: s.blob.type });
    if (error && !/exists|duplicate/i.test(error.message)) throw error;
    s.path = path;
    return path;
  }));
}
const signed = new Map();
/** collegamenti a tempo (1 ora) per vedere le schermate */
export async function shotUrls(paths) {
  const miss = paths.filter((p) => !(signed.get(p)?.until > Date.now()));
  if (miss.length) {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(miss, 3600);
    if (error) throw error;
    data.forEach((d) => { if (d.signedUrl) signed.set(d.path, { url: d.signedUrl, until: Date.now() + 3.4e6 }); });
  }
  return paths.map((p) => signed.get(p)?.url ?? null);
}

/* ── Richieste ── */
export async function openTicket(userId, { kind = 'ticket', subject, category, problems, body, shots = [] }) {
  const files = await uploadShots(userId, shots);
  return rpc('support_open', { p_kind: kind, p_subject: subject ?? '', p_category: category ?? 'other', p_problems: problems ?? [], p_body: body, p_files: files, p_client: clientInfo() });
}
export async function reply(userId, ticketId, body, shots = []) {
  const files = await uploadShots(userId, shots);
  return rpc('support_reply', { p_ticket: ticketId, p_body: body, p_files: files });
}
/** segna come letta e aggiorna subito elenchi e pallini, senza aspettare il tempo reale */
export async function markRead(id) {
  await rpc('support_mark_read', { p_ticket: id });
  changeListeners.forEach((f) => f({ table: 'read' }));
  if (state.userId) recountSoon(state.userId);
}
export const closeTicket = (id) => rpc('support_close', { p_ticket: id });
export async function myTickets(userId) {
  const { data, error } = await supabase.from('support_tickets').select('*').eq('user_id', userId).order('updated_at', { ascending: false }).limit(100);
  if (error) throw error;
  return data;
}
export async function messages(ticketId) {
  const { data, error } = await supabase.from('support_messages').select('*').eq('ticket_id', ticketId).order('created_at', { ascending: false }).limit(300);
  if (error) throw error;
  return data.reverse();
}
export const unreadForUser = (x) => !!x.last_admin_at && (!x.user_read_at || x.last_admin_at > x.user_read_at);
export const unreadForAdmin = (x) => !!x.last_user_at && (!x.admin_read_at || x.last_user_at > x.admin_read_at);

/* ── Admin ── */
export const adminTickets = () => rpc('support_admin_tickets');
export const adminUser = (id) => rpc('support_admin_user', { p_user: id });
export const adminSet = (id, { status = null, priority = null }) => rpc('support_admin_set', { p_ticket: id, p_status: status, p_priority: priority });

/* ── Aggiornamenti in tempo reale (RLS: arrivano solo le righe che posso leggere) ── */
const changeListeners = new Set();
export function onSupportChange(fn) { changeListeners.add(fn); return () => changeListeners.delete(fn); }

const EMPTY = { userId: null, admin: false, unread: 0 };
let state = EMPTY;
let channel = null;
const stateListeners = new Set();
const setState = (s) => { state = { ...state, ...s }; stateListeners.forEach((f) => f(state)); };
let countTimer = 0;
async function recount(userId) {
  try {
    const n = state.admin
      ? (await adminTickets()).filter((x) => x.user_id !== userId && unreadForAdmin(x)).length
      : (await myTickets(userId)).filter(unreadForUser).length;
    if (state.userId === userId) setState({ unread: n });
  } catch { /* supporto non raggiungibile: nessun pallino */ }
}
const recountSoon = (userId) => { clearTimeout(countTimer); countTimer = setTimeout(() => recount(userId), 400); };

async function start(userId) {
  if (state.userId === userId) return;
  if (channel) { supabase.removeChannel(channel); channel = null; }
  state = { ...EMPTY, userId }; setState({});
  if (!userId) return;
  const admin = await rpc('is_support_admin').catch(() => null);
  if (state.userId !== userId || admin === null) return;        // null = supporto non ancora attivo
  setState({ admin: admin === true });
  recount(userId);
  const hit = (p) => { changeListeners.forEach((f) => f(p)); recountSoon(userId); };
  channel = supabase.channel(`support-${userId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_messages' }, hit)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'support_tickets' }, hit)
    .subscribe();
}
/** { admin, unread } per chi ha fatto l'accesso; avvia il collegamento la prima volta */
export function useSupportState(user) {
  const [s, set] = useState(state);
  const id = user?.id ?? null;
  useEffect(() => { stateListeners.add(set); set(state); return () => stateListeners.delete(set); }, []);
  useEffect(() => { if (supabase) start(id); }, [id]);
  return s;
}

/* ── Operatore online: canale privato, solo l'admin può risultare presente (regole in support.sql) ── */
let opChannel = null;
let opJoined = false;
let opOnline = false;
let iAmOperator = false;
let opUsers = 0;
const opListeners = new Set();
const opPublish = (v) => { opOnline = v; opListeners.forEach((f) => f(v)); };
async function opStart() {
  await supabase.realtime.setAuth();
  if (opChannel || !opUsers) return;
  opChannel = supabase.channel('support-operators', { config: { private: true, presence: { key: crypto.randomUUID() } } });
  opChannel
    .on('presence', { event: 'sync' }, () => opPublish(Object.keys(opChannel?.presenceState() ?? {}).length > 0))
    .subscribe((st) => {
      opJoined = st === 'SUBSCRIBED';
      if (opJoined && iAmOperator) opChannel?.track({ op: 1 }).catch(() => {});
      if (!opJoined) opPublish(false);
    });
}
function opStop() {
  if (opUsers || !opChannel) return;
  supabase.removeChannel(opChannel);
  opChannel = null; opJoined = false; opPublish(false);
}
/** true se l'operatore è online; con `operator` mi presento io come operatore finché la pagina è aperta */
export function useOperatorOnline(operator = false) {
  const [on, setOn] = useState(opOnline);
  useEffect(() => {
    if (!supabase) return undefined;
    opUsers += 1; opListeners.add(setOn); setOn(opOnline);
    opStart().catch(() => {});
    return () => { opUsers -= 1; opListeners.delete(setOn); setTimeout(opStop, 500); };
  }, []);
  useEffect(() => {
    if (!operator) return undefined;
    iAmOperator = true;
    if (opJoined) opChannel?.track({ op: 1 }).catch(() => {});
    return () => { iAmOperator = false; if (opJoined) opChannel?.untrack().catch(() => {}); };
  }, [operator]);
  return on;
}
