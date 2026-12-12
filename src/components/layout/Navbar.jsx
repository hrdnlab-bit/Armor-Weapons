/**
 * Navbar.jsx — Barra in alto del sito.
 *  - Computer: logo, link, campana delle notifiche, lingua IT/EN, cerchio del profilo con menu a tendina.
 *  - Telefono: logo, campana, cerchio del profilo e menu che entra da destra (MobileMenu).
 *  - Non loggato: "Accedi" e "Registrati" al posto del profilo.
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { countPendingPacks } from '../../services/packs';
import { supabase } from '../../services/supabase';
import { t, getLang, setLang, LANGS, fmt } from '../../i18n';
import { chestStatus } from '../../campaign/chestStatus';
import { getNewCards, COLLECTION_EVENT } from '../../services/collection';
import { scrollToId, scrollToY } from '../../services/smoothScroll';
import { useSupportState } from '../../services/support';
import MobileMenu from './MobileMenu';
import { BellIcon } from './NavIcons';

const NAV_LINKS = [
  { key: 'home', to: '/' },
  { key: 'cards', to: '/#cards' },
  { key: 'modes', to: '/#modes' },
  { key: 'leaderboard', to: '/leaderboard' },
];

const AUTH_LINKS = [
  { key: 'map', to: '/mappa' },
  { key: 'collection', to: '/collection' },
  { key: 'deck', to: '/deck-builder' },
  { key: 'shop', to: '/shop' },
];

/** Salva la lingua nel profilo (se la colonna `language` esiste: vedi supabase/language.sql) */
async function saveLangToProfile(userId, lang) {
  const { error } = await supabase.from('profiles').update({ language: lang }).eq('id', userId);
  if (error) throw error;
}

/** Pallino rosso: carte nuove in Collezione */
function NewDot({ count }) {
  if (!count) return null;
  return (
    <span className="relative flex h-2.5 w-2.5 shrink-0" role="img" aria-label={t('nav.newCards', { count })} title={t('nav.newCards', { count })}>
      <span className="animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-70" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-600 border border-[#ffb4a8]/60" />
    </span>
  );
}

/** Pallino rosso: risposte del supporto da leggere */
function SupportDot({ count }) {
  if (!count) return null;
  return <span role="img" aria-label={t('nav.supportNew')} className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-red-600 border border-[#ffb4a8]/60" />;
}

async function signOutHome() {
  try { await supabase.auth.signOut({ scope: 'global' }); } catch (err) { console.error('[Navbar] signOut', err); }
  window.location.href = '/';
}

/** Chiude un pannello al clic fuori o con Esc */
function useDismiss(ref, open, onClose) {
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); };
  }, [ref, open, onClose]);
}

export function LanguageSwitch({ userId, compact = false, large = false }) {
  const current = getLang();
  return (
    <div
      role="group"
      aria-label={t('common.language')}
      className={`inline-flex items-center rounded-full border border-fantasy-gold/25 bg-black/30 p-0.5 ${compact ? 'text-[0.625rem]' : large ? 'text-sm' : 'text-[0.6875rem]'}`}
    >
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={l === current}
          onClick={() => setLang(l, { saveToProfile: userId ? (v) => saveLangToProfile(userId, v) : null })}
          className={`${large ? 'min-h-11 min-w-12 px-4' : 'px-2.5 py-1'} rounded-full font-display font-bold tracking-widest transition-colors
            ${l === current ? 'bg-fantasy-gold text-fantasy-darker' : 'text-fantasy-silver hover:text-white'}`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

function Avatar({ user, profile, size = 36 }) {
  const url = user?.user_metadata?.avatar_url;
  const name = profile?.username || user?.user_metadata?.name || user?.email || '?';
  return (
    <span
      className="relative inline-flex items-center justify-center rounded-full overflow-hidden shrink-0"
      style={{
        width: `${size / 16}rem`, height: `${size / 16}rem`,
        background: 'radial-gradient(circle at 35% 30%, #3a2c16, #120d07)',
        boxShadow: 'inset 0 0 0 1.5px #c9a84c, 0 0 0 3px rgba(201,168,76,0.12)',
      }}
    >
      {url
        ? <img src={url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
        : <span className="font-display font-black text-fantasy-gold" style={{ fontSize: `${(size * 0.42) / 16}rem` }}>{name.trim().charAt(0).toUpperCase()}</span>}
    </span>
  );
}

function NotificationBell({ pending, chest }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={t('nav.notifications')}
        aria-expanded={open}
        className="relative flex items-center justify-center w-10 h-10 rounded-full hover:bg-white/5 transition"
      >
        <BellIcon size={24} ringing={pending + (chest === 'ready' ? 1 : 0) > 0} />
        {pending + (chest === 'ready' ? 1 : 0) > 0 && (
          <span className="absolute top-1 right-1 min-w-[1rem] h-4 px-1 rounded-full bg-[#8a0303] border border-[#e4c96a]/60 text-[0.5625rem] font-bold text-white flex items-center justify-center">
            {pending + (chest === 'ready' ? 1 : 0)}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 w-72 rounded-xl border border-fantasy-gold/25 bg-[#100d0a]/95 backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,0.6)] overflow-hidden aw-pop">
          <p className="px-4 py-3 border-b border-white/5 font-display text-[0.6875rem] font-bold tracking-[0.2em] uppercase text-fantasy-gold">
            {t('nav.notifications')}
          </p>
          {chest && (
            <Link to="/mappa?cassa=1" onClick={close} className="block px-4 py-3 border-b border-white/5 hover:bg-white/5 transition">
              <p className="text-sm text-white font-semibold">{t('nav.bannerChest')}</p>
              <p className="text-xs text-fantasy-silver mt-0.5">{chest === 'full' ? t('nav.bannerChestFull') : t('nav.bannerChestBody')}</p>
              <p className="text-xs text-fantasy-gold mt-2">{t('nav.bannerChestCta')} →</p>
            </Link>
          )}
          {pending > 0 ? (
            <Link to="/lobby" onClick={close} className="block px-4 py-3 hover:bg-white/5 transition">
              <p className="text-sm text-white font-semibold">{t('nav.giftPacks')}</p>
              <p className="text-xs text-fantasy-silver mt-0.5">{t('nav.giftPacksBody', { count: pending })}</p>
              <p className="text-xs text-fantasy-gold mt-2">{t('nav.giftPacksCta')} →</p>
            </Link>
          ) : !chest && (
            <p className="px-4 py-5 text-sm text-fantasy-silver">{t('nav.noNotifications')}</p>
          )}
        </div>
      )}
    </div>
  );
}

function ProfileMenu({ user, profile, gold, newCards, support }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);

  const items = [
    { to: '/profile', label: t('nav.profile') },
    { to: '/profile#settings', label: t('nav.settings') },
    { to: support.admin ? '/admin/supporto' : '/supporto', label: t(support.admin ? 'nav.supportAdmin' : 'nav.support'), support: true },
    { divider: true },
    { to: '/lobby', label: t('nav.lobby') },
    { to: '/mappa', label: t('nav.map') },
    { to: '/collection', label: t('nav.collection'), dot: true },
    { to: '/deck-builder', label: t('nav.deck') },
    { to: '/shop', label: t('nav.shop') },
    { to: '/leaderboard', label: t('nav.leaderboard') },
  ];
  const name = profile?.username || user?.user_metadata?.name || t('nav.guest');

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={t('nav.profileMenu')}
        aria-haspopup="menu"
        aria-expanded={open}
        className="relative rounded-full transition hover:brightness-125 focus-visible:outline-2 focus-visible:outline-fantasy-gold"
      >
        <Avatar user={user} profile={profile} />
        {/* tra 1024 e 1280 px "Collezione" sta solo qui dentro */}
        <span className="hidden lg:block xl:hidden absolute -top-0.5 -right-0.5"><NewDot count={newCards} /></span>
        <span className="absolute -bottom-0.5 -right-0.5 flex"><SupportDot count={support.unread} /></span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-2 w-64 rounded-xl border border-fantasy-gold/25 bg-[#100d0a]/95 backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,0.6)] overflow-hidden aw-pop">
          <div className="flex items-center gap-3 px-4 py-4 border-b border-white/5">
            <Avatar user={user} profile={profile} size={42} />
            <div className="min-w-0">
              <p className="text-white font-display font-bold text-sm truncate">{name}</p>
              <p className="text-fantasy-gold text-xs mt-0.5">{t('nav.coins', { n: fmt(gold ?? profile?.coins ?? 0) })}</p>
            </div>
          </div>
          <ul className="py-1.5">
            {items.map((it, i) => (it.divider
              ? <li key={`d${i}`} className="my-1.5 mx-4 h-px bg-gradient-to-r from-transparent via-fantasy-gold/25 to-transparent" />
              : (
                <li key={it.to}>
                  <Link role="menuitem" to={it.to} onClick={close} className="flex items-center justify-between px-4 py-2 text-sm text-fantasy-silver hover:text-white hover:bg-white/5 transition">
                    {it.label}{it.dot && <NewDot count={newCards} />}{it.support && <SupportDot count={support.unread} />}
                  </Link>
                </li>
              )))}
          </ul>
          <div className="flex items-center justify-between px-4 py-3 border-t border-white/5">
            <span className="text-xs text-fantasy-silver">{t('common.language')}</span>
            <LanguageSwitch userId={user?.id} compact />
          </div>
          <button role="menuitem" type="button" onClick={signOutHome} className="w-full text-left px-4 py-3 border-t border-white/5 text-sm text-[#e07a6a] hover:bg-[#8a0303]/15 transition">
            {t('nav.logout')}
          </button>
        </div>
      )}
    </div>
  );
}

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pendingPacks, setPendingPacks] = useState(0);
  const [chest, setChest] = useState(null);
  const [scrolled, setScrolled] = useState(false);
  const [newCards, setNewCards] = useState(0);
  const closeMenu = useCallback(() => setMobileOpen(false), []);
  const { user, profile, gold } = useAuth();
  const support = useSupportState(user);
  const location = useLocation();
  const navigate = useNavigate();

  const links = user ? [...NAV_LINKS, ...AUTH_LINKS] : NAV_LINKS;

  const handleLinkClick = useCallback((e, to) => {
    const hashIndex = to.indexOf('#');
    if (hashIndex !== -1) {
      e.preventDefault();
      const hash = to.slice(hashIndex + 1);
      const go = () => scrollToId(hash);
      if (location.pathname === '/') go();
      else { navigate('/'); setTimeout(go, 120); }
      return;
    }
    if (to === '/' && location.pathname === '/') {
      e.preventDefault();
      scrollToY(0);
    }
  }, [location.pathname, navigate]);

  useEffect(() => {
    if (!user) return;
    countPendingPacks(user.id).then(setPendingPacks);
  }, [user]);

  /* carte nuove: al cambio di pagina e quando la collezione cambia (pacchetto aperto, carta vista) */
  useEffect(() => {
    if (!user) { setNewCards(0); return undefined; }
    let alive = true;
    const load = () => getNewCards(user.id).then((s) => { if (alive) setNewCards(s.size); });
    load();
    window.addEventListener(COLLECTION_EVENT, load);
    return () => { alive = false; window.removeEventListener(COLLECTION_EVENT, load); };
  }, [user, location.pathname]);

  /* cassa di Stendardi del giorno (campagna della mappa): si ricontrolla a ogni cambio di pagina */
  useEffect(() => {
    if (!user) { setChest(null); return; }
    setChest(chestStatus(user.id));
  }, [user, location.pathname, location.search]);

  /* la barra diventa piena quando si scorre */
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  const linkClass = (active) => `px-3 py-2 rounded-md text-sm font-medium transition-colors ${active
    ? 'text-fantasy-gold'
    : 'text-fantasy-silver hover:text-white'}`;

  const menuItems = [...(user ? [{ key: 'home', to: '/' }, { key: 'lobby', to: '/lobby' }, ...AUTH_LINKS, ...NAV_LINKS.slice(1), { key: support.admin ? 'supportAdmin' : 'support', to: support.admin ? '/admin/supporto' : '/supporto' }] : links)].map((l) => ({
    to: l.to, label: t(`nav.${l.key}`),
    onClick: (e) => handleLinkClick(e, l.to),
    badge: l.key === 'collection' ? <NewDot count={newCards} /> : l.key.startsWith('support') ? <SupportDot count={support.unread} /> : null,
  }));
  const menuFooter = (
    <>
      <div className="flex items-center justify-between">
        <span className="text-[0.9375rem] text-fantasy-silver">{t('common.language')}</span>
        <LanguageSwitch userId={user?.id} large />
      </div>
      {user ? (
        <button type="button" onClick={signOutHome} className="min-h-12 rounded-lg border border-[#8a0303]/60 text-[#e88a7a] font-display font-semibold text-[0.9375rem] active:bg-[#8a0303]/20">
          {t('nav.logout')}
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Link to="/login" onClick={closeMenu} className="min-h-12 grid place-items-center rounded-lg border border-fantasy-gold/30 text-white font-display font-bold text-[0.9375rem]">{t('nav.login')}</Link>
          <Link to="/login?mode=signup" onClick={closeMenu} className="min-h-12 grid place-items-center rounded-lg bg-gradient-to-r from-fantasy-gold to-fantasy-gold-light text-fantasy-darker font-display font-bold text-[0.9375rem]">{t('nav.signup')}</Link>
        </div>
      )}
    </>
  );

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-[background,border-color,backdrop-filter] duration-300 border-b
        ${scrolled ? 'bg-[#07060a]/85 backdrop-blur-xl border-fantasy-gold/10' : 'bg-transparent border-transparent'}`}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 h-16">
        <Link to="/" className="flex items-center gap-2 shrink-0" onClick={(e) => handleLinkClick(e, '/')}>
          <span className="text-gold-gradient font-display font-bold text-lg sm:text-2xl tracking-wide">
            Armor&nbsp;&amp;&nbsp;Weapons
          </span>
        </Link>

        {/* ── Computer: link ── */}
        <ul className="hidden lg:flex items-center gap-0.5">
          {links.map((l) => {
            const active = location.pathname === l.to;
            // tra 1024 e 1280 px i link del giocatore restano solo nel menu del profilo
            return (
              <li key={l.to} className={AUTH_LINKS.includes(l) ? 'hidden xl:block' : undefined}>
                <Link to={l.to} onClick={(e) => handleLinkClick(e, l.to)} aria-current={active ? 'page' : undefined} className={`${linkClass(active)} whitespace-nowrap inline-flex items-center gap-1.5`}>
                  {t(`nav.${l.key}`)}{l.key === 'collection' && <NewDot count={newCards} />}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* ── Azioni a destra ── */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {user ? (
            <>
              <NotificationBell pending={pendingPacks} chest={chest} />
              <div className="hidden lg:block"><LanguageSwitch userId={user.id} /></div>
              <ProfileMenu user={user} profile={profile} gold={gold} newCards={newCards} support={support} />
            </>
          ) : (
            <>
              <div className="hidden sm:block"><LanguageSwitch /></div>
              <Link to="/login" className="hidden sm:inline-flex px-3 py-2 text-sm font-medium text-fantasy-silver hover:text-white transition">
                {t('nav.login')}
              </Link>
              <Link
                to="/login?mode=signup"
                className="px-4 sm:px-5 py-2 rounded-lg bg-gradient-to-r from-fantasy-gold to-fantasy-gold-light text-fantasy-darker font-display font-bold text-xs sm:text-sm tracking-wider hover:brightness-110 transition"
              >
                {t('nav.signup')}
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="relative lg:hidden w-11 h-11 -mr-2 flex items-center justify-center text-fantasy-silver hover:text-white"
            aria-label={t('nav.menu')}
            aria-haspopup="dialog"
            aria-expanded={mobileOpen}
          >
            <svg width="1.5rem" height="1.5rem" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            <span className="absolute top-1.5 right-1"><NewDot count={newCards} /></span>
          </button>
        </div>
      </div>

      <MobileMenu open={mobileOpen} onClose={closeMenu} items={menuItems} pathname={location.pathname} footer={menuFooter} />
    </nav>
  );
}
