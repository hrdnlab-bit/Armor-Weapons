/**
 * Support.jsx — /supporto: chat con l'operatore (pallino verde se è online), nuove richieste con
 * problemi tipici e schermate, elenco delle proprie richieste. Vi si arriva da Impostazioni.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import PageBackdrop from '../components/layout/PageBackdrop';
import Conversation, { ErrorNote, fmtDate, ShotButton, ShotList, StatusChip, useShots } from '../components/support/Conversation';
import { CATEGORIES, clientInfo, closeTicket, errorKey, myTickets, onSupportChange, openTicket, unreadForUser, useOperatorOnline, useSupportState } from '../services/support';
import { useAuth } from '../context/AuthContext';
import { useSeo } from '../i18n/Seo';
import { t } from '../i18n';

const FIELD = 'w-full rounded-xl border border-fantasy-border bg-black/40 px-4 py-3 text-[1rem] text-white placeholder:text-fantasy-silver/70 focus:border-fantasy-gold/60 focus:outline-none';
const PRIMARY = 'rounded-xl bg-gradient-to-r from-fantasy-gold to-fantasy-gold-light px-6 py-3 font-display text-sm font-bold text-fantasy-darker transition hover:brightness-110 disabled:opacity-40';

export function OperatorStatus({ online }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-[#ece6f5]" role="status">
      <span className="relative flex h-3 w-3" aria-hidden="true">
        {online && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />}
        <span className={`relative inline-flex h-3 w-3 rounded-full ${online ? 'bg-emerald-400' : 'bg-[#5b5666]'}`} />
      </span>
      {online ? t('support.online') : t('support.offline')}
    </span>
  );
}

function TechNote() {
  const c = useMemo(clientInfo, []);
  return <p className="text-xs leading-relaxed text-fantasy-silver">{t('support.techNote')} {[c.browser, c.os, c.screen, c.lang.toUpperCase()].filter(Boolean).join(' · ')}</p>;
}

function TicketForm({ user, onDone, onBack }) {
  const [category, setCategory] = useState(null);
  const [problems, setProblems] = useState([]);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const { shots, add, remove, onPaste, error: shotError } = useShots();
  const ok = category && subject.trim().length > 2 && body.trim().length > 4;

  const submit = async (e) => {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true); setError(null);
    try { onDone(await openTicket(user.id, { subject, category, problems, body, shots })); }
    catch (err) { console.error('Supporto:', err); setError(errorKey(err)); setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="h-full space-y-6 overflow-y-auto p-5 sm:p-7">
      <div className="flex items-center gap-3">
        <BackButton onClick={onBack} />
        <h2 className="font-display text-xl font-bold text-white">{t('support.newTicket')}</h2>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-white">{t('support.about')}</legend>
        <div className="flex flex-wrap gap-2">
          {Object.keys(CATEGORIES).map((c) => (
            <button
              key={c} type="button" aria-pressed={category === c} onClick={() => { setCategory(c); setProblems([]); }}
              className={`min-h-11 rounded-full border px-4 text-sm transition ${category === c ? 'border-fantasy-gold bg-fantasy-gold/15 text-fantasy-gold-light' : 'border-fantasy-border text-fantasy-silver hover:border-fantasy-gold/50 hover:text-white'}`}
            >
              {t(`support.cat.${c}`)}
            </button>
          ))}
        </div>
      </fieldset>
      {category && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-white">{t('support.problems')}</legend>
          <div className="grid gap-x-6 sm:grid-cols-2">
            {CATEGORIES[category].map((p) => (
              <label key={p} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-[#d9d3e4] hover:text-white">
                <input type="checkbox" className="h-[1.125rem] w-[1.125rem] accent-[#c9a84c]" checked={problems.includes(p)} onChange={(e) => setProblems((l) => (e.target.checked ? [...l, p] : l.filter((x) => x !== p)))} />
                {t(`support.prob.${p}`)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className="block">
        <span className="mb-2 block text-sm font-semibold text-white">{t('support.subject')}</span>
        <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} placeholder={t('support.subjectHint')} className={FIELD} />
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-semibold text-white">{t('support.description')}</span>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} onPaste={onPaste} rows={6} maxLength={4000} placeholder={t('support.descriptionHint')} className={`${FIELD} resize-y`} />
      </label>
      <div className="space-y-3">
        <ShotList shots={shots} onRemove={remove} />
        <ShotButton onAdd={add} className="min-h-11 rounded-xl border border-dashed border-fantasy-gold/40 px-5 text-sm text-fantasy-gold-light hover:bg-fantasy-gold/10">{t('support.addShot')}</ShotButton>
        <p className="text-xs text-fantasy-silver">{t('support.shotHint')}</p>
      </div>
      <TechNote />
      <ErrorNote error={error ?? shotError} />
      <button type="submit" disabled={!ok || busy} className={`${PRIMARY} w-full sm:w-auto`}>{busy ? t('support.sending') : t('support.submit')}</button>
    </form>
  );
}

function ChatStart({ user, online, onDone, onBack }) {
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true); setError(null);
    try { onDone(await openTicket(user.id, { kind: 'chat', subject: 'Chat', body })); }
    catch (err) { console.error('Supporto:', err); setError(errorKey(err)); setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="flex h-full flex-col gap-5 p-5 sm:p-7">
      <div className="flex items-center gap-3">
        <BackButton onClick={onBack} />
        <h2 className="font-display text-xl font-bold text-white">{t('support.chat')}</h2>
      </div>
      <OperatorStatus online={online} />
      <p className="max-w-[60ch] text-[0.9375rem] leading-relaxed text-[#d9d3e4]">{online ? t('support.chatOnline') : t('support.chatOffline')}</p>
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} maxLength={4000} placeholder={t('support.write')} aria-label={t('support.write')} className={`${FIELD} resize-y`} />
      <TechNote />
      <ErrorNote error={error} />
      <button type="submit" disabled={!body.trim() || busy} className={`${PRIMARY} self-start`}>{busy ? t('support.sending') : t('support.startChat')}</button>
    </form>
  );
}

export function BackButton({ onClick }) {
  return (
    <button type="button" onClick={onClick} aria-label={t('support.back')} className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-fantasy-silver hover:bg-white/5 hover:text-white lg:hidden">
      <svg width="1.25rem" height="1.25rem" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  );
}

export default function Support() {
  const { user } = useAuth();
  useSeo('support');
  const { admin } = useSupportState(user);
  const online = useOperatorOnline();
  const [params, setParams] = useSearchParams();
  const view = params.get('v');                       // 'new' | 'chat' | id di una richiesta | null
  const go = useCallback((v) => setParams(v ? { v } : {}), [setParams]);
  const [tickets, setTickets] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    if (!user) return Promise.resolve();
    return myTickets(user.id).then((x) => { setTickets(x); setError(null); }).catch((e) => setError(errorKey(e)));
  }, [user]);
  useEffect(() => { load(); return onSupportChange(load); }, [load]);

  const openChat = tickets?.find((x) => x.kind === 'chat' && x.status !== 'closed');
  const ticket = tickets?.find((x) => x.id === view);
  const done = async (id) => { await load(); go(id); };
  const close = async () => { try { await closeTicket(ticket.id); await load(); } catch (e) { setError(errorKey(e)); } };

  return (
    <div className="isolate min-h-screen bg-fantasy-darker">
      <PageBackdrop name="collezione" />
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 pb-10 pt-24 sm:px-6">
        <div className={`mb-6 flex-wrap items-end justify-between gap-4 ${view ? 'hidden lg:flex' : 'flex'}`}>
          <div>
            <Link to="/profile#settings" className="text-sm text-fantasy-silver hover:text-fantasy-gold">← {t('nav.settings')}</Link>
            <h1 className="mt-2 font-display text-3xl font-bold text-white">{t('support.title')}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <OperatorStatus online={online} />
            {admin && <Link to="/admin/supporto" className="text-sm font-semibold text-fantasy-gold hover:text-fantasy-gold-light">{t('support.adminLink')} →</Link>}
          </div>
        </div>
        <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-fantasy-border bg-[#0d0a12]/95 lg:h-[calc(100dvh-13.500rem)] lg:min-h-[35rem] lg:grid-cols-[21.25rem_1fr]">
          <aside className={`min-h-0 min-w-0 flex-col border-fantasy-border lg:flex lg:border-r ${view ? 'hidden' : 'flex'}`}>
            <div className="grid gap-2 p-4">
              <button type="button" onClick={() => go(openChat?.id ?? 'chat')} className={PRIMARY}>{openChat ? t('support.resumeChat') : t('support.chat')}</button>
              <button type="button" onClick={() => go('new')} className="rounded-xl border border-fantasy-gold/40 px-6 py-3 font-display text-sm font-bold text-fantasy-gold-light transition hover:bg-fantasy-gold/10">{t('support.newTicket')}</button>
            </div>
            <h2 className="border-t border-fantasy-border/70 px-4 pb-2 pt-4 font-display text-sm font-bold text-white">{t('support.mine')}</h2>
            <div className="min-h-[12.5rem] flex-1 overflow-y-auto pb-3">
              {error && <div className="px-4 py-2"><ErrorNote error={error} /></div>}
              {!tickets && !error && <p className="px-4 py-3 text-sm text-fantasy-silver">{t('support.loading')}</p>}
              {tickets?.length === 0 && <p className="px-4 py-3 text-sm leading-relaxed text-fantasy-silver">{t('support.none')}</p>}
              <ul>
                {tickets?.map((x) => (
                  <li key={x.id}>
                    <button type="button" onClick={() => go(x.id)} aria-current={x.id === view ? 'true' : undefined} className={`w-full px-4 py-3 text-left transition ${x.id === view ? 'bg-fantasy-gold/10' : 'hover:bg-white/5'}`}>
                      <span className="flex items-center gap-2">
                        {unreadForUser(x) && <span role="img" aria-label={t('support.unread')} className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-600" />}
                        <span className="flex-1 truncate text-[0.9375rem] font-semibold text-white">{x.kind === 'chat' ? t('support.chatTitle') : x.subject}</span>
                        <span className="text-xs tabular-nums text-fantasy-silver">#{x.number}</span>
                      </span>
                      <span className="mt-1.5 flex items-center justify-between gap-2">
                        <StatusChip status={x.status} /><time className="text-xs text-fantasy-silver" dateTime={x.updated_at}>{fmtDate(x.updated_at)}</time>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
          <section className={`min-h-0 min-w-0 lg:block lg:h-full ${view ? 'block h-[calc(100dvh-8rem)]' : 'hidden'}`}>
            {view === 'new' && <TicketForm user={user} onDone={done} onBack={() => go(null)} />}
            {view === 'chat' && <ChatStart user={user} online={online} onDone={done} onBack={() => go(null)} />}
            {ticket && (
              <Conversation
                key={ticket.id} ticket={ticket} user={user} onSent={load}
                header={(
                  <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 sm:flex-nowrap border-b border-fantasy-border/70 px-4 py-3 sm:px-6">
                    <BackButton onClick={() => go(null)} />
                    <div className="min-w-0 flex-1 basis-[70%] sm:basis-0">
                      <h2 className="truncate font-display text-lg font-bold text-white">{ticket.kind === 'chat' ? t('support.chatTitle') : ticket.subject}</h2>
                      {ticket.kind === 'chat'
                        ? <OperatorStatus online={online} />
                        : <p className="truncate text-xs text-fantasy-silver">#{ticket.number} · {[t(`support.cat.${ticket.category}`), ...ticket.problems.map((p) => t(`support.prob.${p}`))].join(' · ')}</p>}
                    </div>
                    <StatusChip status={ticket.status} />
                    {ticket.status !== 'closed' && <button type="button" onClick={close} className="ml-auto min-h-11 whitespace-nowrap rounded-lg border border-fantasy-border px-3 text-sm text-fantasy-silver hover:text-white sm:ml-0">{t('support.close')}</button>}
                  </header>
                )}
              />
            )}
            {!ticket && !['new', 'chat'].includes(view) && (
              <div className="grid h-full place-items-center p-10 text-center">
                <p className="max-w-[44ch] text-[0.9375rem] leading-relaxed text-fantasy-silver">{tickets || error ? t('support.welcome') : t('support.loading')}</p>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
