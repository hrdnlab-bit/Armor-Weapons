/**
 * support/Conversation.jsx — Messaggi di una richiesta e casella di risposta, uguale per utente e admin.
 * Esporta anche i pezzi comuni: schermate da allegare, stato, errori, date.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { errorKey, markRead, messages, onSupportChange, prepareShot, reply, shotUrls, MAX_SHOTS } from '../../services/support';
import { getLang, t } from '../../i18n';

export const fmtDate = (d, time = true) => (d ? new Intl.DateTimeFormat(getLang(), { day: 'numeric', month: 'short', ...(time ? { hour: '2-digit', minute: '2-digit' } : { year: 'numeric' }) }).format(new Date(d)) : '—');
const STATUS_STYLE = {
  open: 'border-[#e0b04a]/50 text-[#f0cd7c] bg-[#e0b04a]/10',
  progress: 'border-[#6aa3e8]/50 text-[#a9cdfa] bg-[#6aa3e8]/10',
  waiting: 'border-[#b18af0]/50 text-[#d3bcff] bg-[#b18af0]/10',
  closed: 'border-white/15 text-fantasy-silver bg-white/5',
};
export function StatusChip({ status }) {
  return <span className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-semibold ${STATUS_STYLE[status]}`}>{t(`support.status.${status}`)}</span>;
}
export function ErrorNote({ error }) {
  return error ? <p role="alert" className="rounded-lg border border-[#b3422f]/50 bg-[#8a0303]/15 px-3 py-2 text-sm text-[#ffb3a4]">{t(`support.err.${error}`)}</p> : null;
}

/** schermate scelte, incollate o trascinate; si caricano solo all'invio */
export function useShots() {
  const [shots, setShots] = useState([]);
  const [error, setError] = useState(null);
  const all = useRef([]);
  all.current = shots;
  useEffect(() => () => all.current.forEach((s) => URL.revokeObjectURL(s.url)), []);
  const add = useCallback(async (files) => {
    setError(null);
    for (const f of files) {
      if (all.current.length >= MAX_SHOTS) { setError('too_many_files'); return; }
      try {
        const s = await prepareShot(f);
        all.current = [...all.current, s];
        setShots(all.current);
      } catch (e) { setError(errorKey(e)); }
    }
  }, []);
  const remove = useCallback((id) => setShots((l) => l.filter((s) => { if (s.id === id) URL.revokeObjectURL(s.url); return s.id !== id; })), []);
  const clear = useCallback(() => setShots((l) => { l.forEach((s) => URL.revokeObjectURL(s.url)); return []; }), []);
  /* incolla una schermata direttamente dagli appunti */
  const onPaste = useCallback((e) => {
    const f = [...(e.clipboardData?.files ?? [])].filter((x) => x.type.startsWith('image/'));
    if (f.length) { e.preventDefault(); add(f); }
  }, [add]);
  return { shots, add, remove, clear, onPaste, error };
}
export function ShotList({ shots, onRemove }) {
  if (!shots.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {shots.map((s) => (
        <li key={s.id} className="relative h-20 w-28 overflow-hidden rounded-lg border border-fantasy-border">
          <img src={s.url} alt={t('support.shot')} className="h-full w-full object-cover" />
          <button type="button" onClick={() => onRemove(s.id)} aria-label={t('support.removeShot')} className="absolute right-0 top-0 grid h-8 w-8 place-items-center rounded-bl-lg bg-black/75 text-white hover:bg-[#8a0303]">×</button>
        </li>
      ))}
    </ul>
  );
}
export function ShotButton({ onAdd, children, className }) {
  const input = useRef(null);
  return (
    <>
      <button type="button" onClick={() => input.current?.click()} className={className} aria-label={t('support.addShot')}>{children}</button>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { onAdd([...e.target.files]); e.target.value = ''; }} />
    </>
  );
}

function Lightbox({ url, onClose }) {
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('support.shot')} onClick={onClose} className="fixed inset-0 z-[300] grid place-items-center bg-black/90 p-4">
      <img src={url} alt={t('support.shot')} className="max-h-full max-w-full object-contain" />
      <button type="button" autoFocus onClick={onClose} aria-label={t('common.close')} className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-black/70 text-2xl text-white">×</button>
    </div>, document.body);
}
function Attachments({ paths }) {
  const [urls, setUrls] = useState([]);
  const [open, setOpen] = useState(null);
  const key = paths.join('|');
  useEffect(() => {
    let on = true;
    shotUrls(key.split('|')).then((u) => { if (on) setUrls(u); }).catch(() => {});
    return () => { on = false; };
  }, [key]);
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {paths.map((p, i) => (
        <button key={p} type="button" disabled={!urls[i]} onClick={() => setOpen(urls[i])} className="h-24 w-36 overflow-hidden rounded-lg border border-white/15 bg-black/40 hover:border-fantasy-gold/60">
          {urls[i] && <img src={urls[i]} alt={t('support.shot')} className="h-full w-full object-cover" />}
        </button>
      ))}
      {open && <Lightbox url={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

export default function Conversation({ ticket, user, asAdmin = false, header, onSent }) {
  const [list, setList] = useState(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const { shots, add, remove, clear, onPaste, error: shotError } = useShots();
  const box = useRef(null);
  const id = ticket.id;

  useEffect(() => {
    let on = true;
    const load = () => messages(id)
      .then((m) => { if (on) { setList(m); if (document.visibilityState === 'visible') markRead(id).catch(() => {}); } })
      .catch((e) => { if (on) setError(errorKey(e)); });
    setList(null); setError(null);
    load();
    const off = onSupportChange((p) => { if (p.table === 'support_messages' && p.new?.ticket_id === id) load(); });
    const vis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { on = false; off(); document.removeEventListener('visibilitychange', vis); };
  }, [id]);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [list]);

  const send = async () => {
    if (sending || (!text.trim() && !shots.length)) return;
    setSending(true); setError(null);
    try {
      await reply(user.id, id, text, shots);
      setText(''); clear();
      setList(await messages(id));
      onSent?.();
    } catch (e) { console.error('Supporto:', e); setError(errorKey(e)); } finally { setSending(false); }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {header}
      <div ref={box} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6" aria-live="polite">
        {list === null && !error && <p className="text-sm text-fantasy-silver">{t('support.loading')}</p>}
        <ol className="flex flex-col gap-4">
          {(list ?? []).map((m) => {
            const mine = m.from_admin === asAdmin;
            return (
              <li key={m.id} className={`max-w-[85%] sm:max-w-[75%] ${mine ? 'self-end' : 'self-start'}`}>
                <p className={`mb-1 text-[0.6875rem] text-fantasy-silver ${mine ? 'text-right' : ''}`}>
                  {mine ? t('support.you') : m.from_admin ? t('support.operator') : (ticket.username || t('support.user'))} · <time dateTime={m.created_at}>{fmtDate(m.created_at)}</time>
                </p>
                <div className={`rounded-2xl px-4 py-2.5 text-[0.9375rem] leading-relaxed ${mine ? 'rounded-tr-sm bg-[#3a2b12] text-[#fbefd2]' : 'rounded-tl-sm bg-[#1c1826] text-[#ece6f5]'}`}>
                  {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                  {m.attachments?.length > 0 && <Attachments paths={m.attachments} />}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="shrink-0 space-y-3 border-t border-fantasy-border/70 p-3 sm:p-4">
        <ErrorNote error={error ?? shotError} />
        <ShotList shots={shots} onRemove={remove} />
        <div className="flex items-end gap-2">
          <ShotButton onAdd={add} className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-fantasy-border text-fantasy-silver hover:border-fantasy-gold/60 hover:text-fantasy-gold">
            <svg width="1.25rem" height="1.25rem" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17M15.500 9.200h.01" /></svg>
          </ShotButton>
          <textarea
            value={text} onChange={(e) => setText(e.target.value)} onPaste={onPaste} rows={Math.min(6, Math.max(1, text.split('\n').length))} maxLength={4000}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); } }}
            placeholder={ticket.status === 'closed' && !asAdmin ? t('support.writeReopen') : t('support.write')} aria-label={t('support.write')}
            className="min-h-12 flex-1 resize-none rounded-xl border border-fantasy-border bg-black/40 px-4 py-3 text-[1rem] text-white placeholder:text-fantasy-silver/70 focus:border-fantasy-gold/60 focus:outline-none"
          />
          <button
            type="button" onClick={send} disabled={sending || (!text.trim() && !shots.length)}
            className="h-12 shrink-0 rounded-xl bg-gradient-to-r from-fantasy-gold to-fantasy-gold-light px-5 font-display text-sm font-bold text-fantasy-darker transition hover:brightness-110 disabled:opacity-40"
          >
            {sending ? t('support.sending') : t('support.send')}
          </button>
        </div>
      </div>
    </div>
  );
}
