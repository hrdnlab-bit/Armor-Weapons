/**
 * SupportAdmin.jsx — /admin/supporto: tutte le richieste e le chat, con stato, priorità, dati di chi scrive.
 * La pagina è solo l'interfaccia: i dati li concede il server, che controlla la tabella support_admins.
 * Finché questa pagina è aperta gli utenti vedono «Operatore online».
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import Conversation, { ErrorNote, fmtDate, StatusChip } from '../components/support/Conversation';
import { BackButton, OperatorStatus } from './Support';
import { adminSet, adminTickets, adminUser, errorKey, onSupportChange, PRIORITIES, STATUSES, unreadForAdmin, useOperatorOnline, useSupportState } from '../services/support';
import { useAuth } from '../context/AuthContext';
import { useSeo } from '../i18n/Seo';
import { fmt, t } from '../i18n';

const SELECT = 'min-h-11 rounded-lg border border-fantasy-border bg-[#15111c] px-3 text-sm text-white focus:border-fantasy-gold/60 focus:outline-none';
const PRIORITY_COLOR = { low: 'text-fantasy-silver', normal: 'text-[#d9d3e4]', high: 'text-[#ffb45c]', urgent: 'text-[#ff8474]' };

function Row({ label, children }) {
  return <div className="flex justify-between gap-4 py-1.5 text-sm"><dt className="shrink-0 text-fantasy-silver">{label}</dt><dd className="min-w-0 break-words text-right text-white">{children ?? '—'}</dd></div>;
}

function Details({ ticket, info }) {
  const c = ticket.client ?? {};
  return (
    <div className="space-y-6 p-5">
      <section>
        <h3 className="mb-2 font-display text-sm font-bold text-white">{t('support.admin.who')}</h3>
        {info === undefined ? <p className="text-sm text-fantasy-silver">{t('support.loading')}</p> : info === null ? <p className="text-sm text-fantasy-silver">{t('support.err.generic')}</p> : (
          <dl>
            <Row label={t('support.admin.name')}>{info.username}</Row>
            <Row label="Email">{info.email}</Row>
            <Row label={t('support.admin.access')}>{info.provider}</Row>
            <Row label={t('support.admin.registered')}>{fmtDate(info.registered_at, false)}</Row>
            <Row label={t('support.admin.lastSeen')}>{fmtDate(info.last_sign_in_at)}</Row>
            <Row label={t('support.admin.level')}>{info.level}</Row>
            <Row label={t('support.admin.gold')}>{info.gold == null ? null : fmt(info.gold)}</Row>
            <Row label="Elo">{info.elo}</Row>
            <Row label={t('support.admin.record')}>{info.wins ?? 0} / {info.losses ?? 0}</Row>
            <Row label={t('support.admin.cards')}>{info.cards} · {info.decks}</Row>
            <Row label={t('support.admin.tickets')}>{info.tickets}</Row>
            <Row label="ID"><span className="select-all text-xs">{info.id}</span></Row>
          </dl>
        )}
      </section>
      <section>
        <h3 className="mb-2 font-display text-sm font-bold text-white">{t('support.admin.request')}</h3>
        <dl>
          <Row label={t('support.admin.opened')}>{fmtDate(ticket.created_at)}</Row>
          <Row label={t('support.admin.category')}>{t(`support.cat.${ticket.category}`)}</Row>
          <Row label={t('support.admin.problems')}>{ticket.problems.map((p) => t(`support.prob.${p}`)).join(', ') || '—'}</Row>
          <Row label={t('support.admin.device')}>{[c.browser, c.os].filter(Boolean).join(' · ') || '—'}</Row>
          <Row label={t('support.admin.screen')}>{String(c.screen ?? '—')}</Row>
          <Row label={t('common.language')}>{String(c.lang ?? '—').toUpperCase()}</Row>
        </dl>
      </section>
    </div>
  );
}

function Panel({ user }) {
  const online = useOperatorOnline(true);
  const [params, setParams] = useSearchParams();
  const id = params.get('v');
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState('active');
  const [q, setQ] = useState('');
  const [infos, setInfos] = useState({});
  const [showInfo, setShowInfo] = useState(false);

  const load = useCallback(() => adminTickets().then((x) => { setList(x); setError(null); }).catch((e) => setError(errorKey(e))), []);
  useEffect(() => {
    let timer = 0;
    load();
    const off = onSupportChange(() => { clearTimeout(timer); timer = setTimeout(load, 250); });
    return () => { off(); clearTimeout(timer); };
  }, [load]);
  const ticket = list?.find((x) => x.id === id);
  const uid = ticket?.user_id;
  useEffect(() => {
    if (!uid) return;
    adminUser(uid).then((v) => setInfos((m) => ({ ...m, [uid]: v }))).catch(() => setInfos((m) => ({ ...m, [uid]: null })));
  }, [uid]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list ?? []).filter((x) => (status === 'all' || (status === 'active' ? x.status !== 'closed' : x.status === status))
      && (!s || `${x.number} ${x.username ?? ''} ${x.subject} ${x.preview ?? ''}`.toLowerCase().includes(s)));
  }, [list, status, q]);
  const set = async (patch) => {
    try { await adminSet(ticket.id, patch); await load(); } catch (e) { console.error('Supporto:', e); setError(errorKey(e)); }
  };
  const select = (v) => { setShowInfo(false); setParams(v ? { v } : {}); };

  return (
    <>
      <div className={`mb-5 flex-wrap items-end justify-between gap-4 ${id ? 'hidden lg:flex' : 'flex'}`}>
        <h1 className="font-display text-3xl font-bold text-white">{t('support.admin.title')}</h1>
        <OperatorStatus online={online} />
      </div>
      {error && <div className="mb-4"><ErrorNote error={error} /></div>}
      <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-fantasy-border bg-[#0d0a12] lg:h-[calc(100dvh-11.500rem)] lg:min-h-[35rem] lg:grid-cols-[20.625rem_1fr] xl:grid-cols-[20.625rem_1fr_19.375rem]">
        <aside className={`min-h-0 min-w-0 flex-col border-fantasy-border lg:flex lg:border-r ${id ? 'hidden' : 'flex'}`}>
          <div className="grid grid-cols-[1fr_auto] gap-2 p-3">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('support.admin.search')} aria-label={t('support.admin.search')} className={`${SELECT} w-full min-w-0`} />
            <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('support.admin.filter')} className={SELECT}>
              <option value="active">{t('support.admin.active')}</option>
              {STATUSES.map((s) => <option key={s} value={s}>{t(`support.status.${s}`)}</option>)}
              <option value="all">{t('support.admin.all')}</option>
            </select>
          </div>
          <div className="min-h-[15rem] flex-1 overflow-y-auto border-t border-fantasy-border/70">
            {!list && !error && <p className="p-4 text-sm text-fantasy-silver">{t('support.loading')}</p>}
            {list && shown.length === 0 && <p className="p-4 text-sm text-fantasy-silver">{t('support.admin.empty')}</p>}
            <ul>
              {shown.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => select(x.id)} aria-current={x.id === id ? 'true' : undefined} className={`w-full px-4 py-3 text-left transition ${x.id === id ? 'bg-fantasy-gold/10' : 'hover:bg-white/5'}`}>
                    <span className="flex items-center gap-2 text-xs text-fantasy-silver">
                      {unreadForAdmin(x) && <span role="img" aria-label={t('support.unread')} className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-600" />}
                      <span className="flex-1 truncate">{x.username || t('support.user')} · #{x.number}</span>
                      <time dateTime={x.updated_at}>{fmtDate(x.updated_at)}</time>
                    </span>
                    <span className="mt-1 block truncate text-[0.9375rem] font-semibold text-white">{x.kind === 'chat' ? t('support.chatTitle') : x.subject}</span>
                    <span className="mt-0.5 block truncate text-sm text-fantasy-silver">{x.preview || t('support.shot')}</span>
                    <span className="mt-2 flex items-center gap-3">
                      <StatusChip status={x.status} />
                      {x.priority !== 'normal' && <span className={`text-xs font-semibold ${PRIORITY_COLOR[x.priority]}`}>{t(`support.priority.${x.priority}`)}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>
        <section className={`min-h-0 min-w-0 lg:block lg:h-full ${id ? 'block h-[calc(100dvh-7rem)]' : 'hidden'}`}>
          {ticket ? (
            <Conversation
              key={ticket.id} ticket={ticket} user={user} asAdmin={ticket.user_id !== user.id} onSent={load}
              header={(
                <header className="shrink-0 border-b border-fantasy-border/70 px-4 py-3 sm:px-5">
                  <div className="flex items-center gap-3">
                    <BackButton onClick={() => select(null)} />
                    <h2 className="min-w-0 flex-1 truncate font-display text-lg font-bold text-white">{ticket.kind === 'chat' ? t('support.chatTitle') : ticket.subject}</h2>
                    <button type="button" aria-expanded={showInfo} onClick={() => setShowInfo((v) => !v)} className="min-h-11 px-2 text-sm text-fantasy-gold xl:hidden">{t('support.admin.info')}</button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <select value={ticket.status} onChange={(e) => set({ status: e.target.value })} aria-label={t('support.admin.status')} className={SELECT}>{STATUSES.map((s) => <option key={s} value={s}>{t(`support.status.${s}`)}</option>)}</select>
                    <select value={ticket.priority} onChange={(e) => set({ priority: e.target.value })} aria-label={t('support.admin.priority')} className={SELECT}>{PRIORITIES.map((s) => <option key={s} value={s}>{t('support.admin.priority')}: {t(`support.priority.${s}`)}</option>)}</select>
                  </div>
                  {showInfo && <div className="mt-2 max-h-[45vh] overflow-y-auto border-t border-fantasy-border/70 xl:hidden"><Details ticket={ticket} info={infos[uid]} /></div>}
                </header>
              )}
            />
          ) : <div className="grid h-full place-items-center p-10 text-center text-[0.9375rem] text-fantasy-silver">{t('support.admin.pick')}</div>}
        </section>
        <aside className="hidden min-h-0 overflow-y-auto border-l border-fantasy-border xl:block">
          {ticket && <Details ticket={ticket} info={infos[uid]} />}
        </aside>
      </div>
    </>
  );
}

export default function SupportAdmin() {
  const { user } = useAuth();
  useSeo('support');
  const { admin } = useSupportState(user);
  return (
    <div className="min-h-screen bg-fantasy-darker">
      <Navbar />
      <main className="mx-auto max-w-[93.75rem] px-4 pb-8 pt-24 sm:px-6">
        {admin ? <Panel user={user} /> : (
          <div className="py-24 text-center">
            <p className="mb-4 text-fantasy-silver">{t('support.admin.denied')}</p>
            <Link to="/supporto" className="text-fantasy-gold hover:text-fantasy-gold-light">{t('support.title')} →</Link>
          </div>
        )}
      </main>
    </div>
  );
}
