import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Navbar from '../components/layout/Navbar';
import BackToLobby from '../components/layout/BackToLobby';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabase';
import { upsertProfile } from '../services/profiles';
import { Link, useLocation } from 'react-router-dom';
import { useSupportState } from '../services/support';
import { t } from '../i18n';
import { useSeo } from '../i18n/Seo';
import { LanguageSwitch } from '../components/layout/Navbar';
import TypeEmblem from '../components/TypeEmblem';

export default function Profile() {
  const { user, profile, gold, refreshProfile } = useAuth();
  const support = useSupportState(user);
  const location = useLocation();
  useSeo('profile');
  useEffect(() => {
    if (location.hash === '#settings') document.getElementById('settings')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [location.hash]);
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState(profile?.username ?? '');
  const [saving, setSaving] = useState(false);
  const [showDeletePopup, setShowDeletePopup] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const avatarUrl = user?.user_metadata?.avatar_url;

  async function handleLogout() {
    try {
      await supabase.auth.signOut({ scope: 'global' });
    } catch (err) {
      console.error('[Profile] signOut error:', err);
    }
    // Forza il ricaricamento completo della pagina per azzerare lo stato in memoria
    window.location.href = '/login';
  }

  async function handleDeleteAccount() {
    if (!user) return;
    setDeleting(true);
    try {
      // Chiama RPC per eliminare l'utente da auth.users (a cascata su tutti i dati)
      const { error } = await supabase.rpc('delete_own_account');
      if (error) throw error;
      // Disconnetti e reindirizza
      await supabase.auth.signOut({ scope: 'global' });
      window.location.href = '/login';
    } catch (err) {
      console.error('[Profile] deleteAccount error:', err);
      setDeleting(false);
      setShowDeletePopup(false);
    }
  }

  async function handleSaveName() {
    const trimmed = newName.trim();
    if (!trimmed || trimmed.length < 2 || !user) return;
    setSaving(true);
    try {
      await upsertProfile(user.id, { username: trimmed });
      refreshProfile();
      setEditingName(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-fantasy-darker">
      <Navbar />
      <div className="pt-24 pb-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mx-auto">
          <BackToLobby />
          <h1 className="font-display font-bold text-3xl text-white mb-8">
            {t('profile.titleA')} <span className="text-gold-gradient">{t('profile.titleB')}</span>
          </h1>

          <div className="bg-fantasy-card border border-fantasy-border rounded-2xl p-6 sm:p-8">
            {/* Avatar */}
            <div className="flex flex-col items-center mb-8">
              <div className="w-28 h-28 rounded-full bg-gradient-to-br from-fantasy-gold/30 to-fantasy-purple/30 border-2 border-fantasy-gold flex items-center justify-center mb-4 overflow-hidden">
                {avatarUrl
                  ? <img src={avatarUrl} alt="avatar" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  : <TypeEmblem type="knight" size={88} decorative />
                }
              </div>
              {/* Nome modificabile */}
              {editingName ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    maxLength={20}
                    className="px-3 py-1.5 bg-fantasy-darker border border-fantasy-border rounded-lg text-white text-sm focus:outline-none focus:border-fantasy-gold"
                  />
                  <button onClick={handleSaveName} disabled={saving} aria-label={t('profile.saveName')} className="text-fantasy-gold text-sm font-bold hover:underline">
                    {saving ? '…' : '✓'}
                  </button>
                  <button onClick={() => setEditingName(false)} aria-label={t('common.cancel')} className="text-fantasy-silver text-sm hover:text-white">
                    ✕
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h2 className="font-display font-bold text-xl text-white">
                    {profile?.username ?? user?.user_metadata?.full_name ?? t('profile.player')}
                  </h2>
                  <button onClick={() => { setNewName(profile?.username ?? ''); setEditingName(true); }} aria-label={t('profile.editName')} className="text-fantasy-gold/80 hover:text-fantasy-gold">
                    <svg width="0.9375rem" height="0.9375rem" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z" /><path d="M13.5 6.5l4 4" /></svg>
                  </button>
                </div>
              )}
              <p className="text-fantasy-silver text-sm">{user?.email}</p>
            </div>

            {/* Impostazioni */}
            <div className="space-y-4">
              <div className="flex items-center justify-between py-3 border-b border-fantasy-border/50">
                <span className="text-fantasy-silver text-sm">{t('profile.faction')}</span>
                <span className="text-white text-sm font-semibold">{t('profile.factions')[profile?.faction] ?? '—'}</span>
              </div>
              <div className="flex items-center justify-between py-3 border-b border-fantasy-border/50">
                <span className="text-fantasy-silver text-sm">{t('profile.gender')}</span>
                <span className="text-white text-sm">{profile?.gender === 'female' ? t('profile.female') : t('profile.male')}</span>
              </div>
              <div className="flex items-center justify-between py-3 border-b border-fantasy-border/50">
                <span className="text-fantasy-silver text-sm">{t('profile.plan')}</span>
                <span className="text-white text-sm font-semibold">{t('profile.tiers')[profile?.subscription_tier] ?? t('profile.none')}</span>
              </div>
              <div className="flex items-center justify-between py-3 border-b border-fantasy-border/50">
                <span className="text-fantasy-silver text-sm">{t('profile.level')}</span>
                <span className="text-white text-sm font-semibold">{profile?.level ?? 1}</span>
              </div>
              <div className="flex items-center justify-between py-3 border-b border-fantasy-border/50">
                <span className="text-fantasy-silver text-sm">ELO</span>
                <span className="text-fantasy-purple-light text-sm font-semibold">{profile?.elo ?? 100}</span>
              </div>
              <div className="flex items-center justify-between py-3 border-b border-fantasy-border/50">
                <span className="text-fantasy-silver text-sm">{t('profile.coins')}</span>
                <span className="text-fantasy-gold text-sm font-semibold">{gold}</span>
              </div>
              <div className="flex items-center justify-between py-3 border-b border-fantasy-border/50">
                <span className="text-fantasy-silver text-sm">{t('profile.record')}</span>
                <span className="text-white text-sm font-semibold">{profile?.wins ?? 0} / {profile?.losses ?? 0}</span>
              </div>
            </div>

            {/* Impostazioni: la lingua vale per sito e gioco */}
            <section id="settings" className="mt-8 scroll-mt-28 rounded-xl border border-fantasy-border/60 p-4">
              <h3 className="font-display font-bold text-white mb-3">{t('profile.settings')}</h3>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-white text-sm">{t('common.language')}</p>
                  <p className="text-fantasy-silver text-xs">{t('profile.languageHint')}</p>
                </div>
                <LanguageSwitch userId={user?.id} />
              </div>
              <div className="mt-4 flex items-center justify-between gap-4 border-t border-fantasy-border/50 pt-4">
                <div>
                  <p className="text-white text-sm">{t('support.title')}</p>
                  <p className="text-fantasy-silver text-xs">{support.unread > 0 ? t('nav.supportNew') : t('support.settingsHint')}</p>
                </div>
                <Link to="/supporto" className="relative shrink-0 rounded-lg border border-fantasy-gold/40 px-4 py-2.5 font-display text-sm font-bold text-fantasy-gold-light transition hover:bg-fantasy-gold/10">
                  {t('support.openPage')}
                  {support.unread > 0 && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-red-600" aria-hidden="true" />}
                </Link>
              </div>
              {support.admin && (
                <Link to="/admin/supporto" className="mt-4 block border-t border-fantasy-border/50 pt-4 text-sm font-semibold text-fantasy-gold hover:text-fantasy-gold-light">{t('support.adminLink')} →</Link>
              )}
            </section>

            {/* Disconnessione */}
            <button
              onClick={handleLogout}
              className="w-full mt-8 py-3 rounded-xl border border-fantasy-red text-fantasy-red font-display font-bold text-sm hover:bg-fantasy-red/10 transition"
            >
              {t('profile.logout')}
            </button>

            {/* Elimina Account */}
            <button
              onClick={() => setShowDeletePopup(true)}
              className="w-full mt-3 py-3 rounded-xl border border-red-800/50 text-red-500/70 font-display font-bold text-xs hover:bg-red-900/10 hover:text-red-400 transition"
            >
              {t('profile.delete')}
            </button>
          </div>
        </div>
      </div>

      {/* Popup di Conferma Eliminazione Account */}
      <AnimatePresence>
        {showDeletePopup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm px-4"
            onClick={() => !deleting && setShowDeletePopup(false)}
          >
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-fantasy-card border-2 border-red-900/60 rounded-2xl p-8 max-w-md w-full text-center shadow-[0_0_60px_rgba(160,0,0,0.3)]"
            >
              <h2 className="font-display font-bold text-2xl text-red-500 mb-3">
                {t('profile.deleteTitle')}
              </h2>
              <p className="text-fantasy-silver text-sm mb-6 leading-relaxed">
                {t('profile.deleteBodyA')} <strong className="text-red-400">{t('profile.deleteIrreversible')}</strong>{t('profile.deleteBodyB')}
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowDeletePopup(false)}
                  disabled={deleting}
                  className="flex-1 py-3 rounded-xl border border-fantasy-border text-fantasy-silver font-display font-bold text-sm hover:bg-white/5 transition disabled:opacity-50"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={handleDeleteAccount}
                  disabled={deleting}
                  className="flex-1 py-3 rounded-xl bg-red-800 text-white font-display font-bold text-sm hover:bg-red-700 transition disabled:opacity-50"
                >
                  {deleting ? t('profile.deleting') : t('profile.deleteForever')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
