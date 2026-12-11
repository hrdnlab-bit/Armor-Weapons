import { useNavigate } from 'react-router-dom';
import { signInWithGoogle, signInWithEmail, signUpWithEmail } from '../services/auth';
import { useAuth } from '../context/AuthContext';
import { useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { t } from '../i18n';
import { useSeo } from '../i18n/Seo';

export default function Login() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);
  const [mode, setMode] = useState(() => (new URLSearchParams(window.location.search).get('mode') === 'signup' ? 'signup' : 'login')); // 'login' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  useSeo('login');

  // Messaggi di errore Supabase più comuni, tradotti
  function traduciErrore(err) {
    const msg = err?.message ?? '';
    if (/invalid login credentials/i.test(msg)) return t('login.errCredentials');
    if (/email not confirmed/i.test(msg)) return t('login.errConfirm');
    if (/already registered|already exists/i.test(msg)) return t('login.errExists');
    if (/password should be at least/i.test(msg)) return t('login.errPassword');
    if (/provider is not enabled/i.test(msg)) return t('login.errGoogle');
    if (/rate limit/i.test(msg)) return t('login.errRate');
    return msg || t('login.errGeneric');
  }

  async function handleEmailSubmit(e) {
    e.preventDefault();
    if (!supabase) {
      setError(t('login.errConfig'));
      return;
    }
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'login') {
        await signInWithEmail(email.trim(), password);
        // Il redirect avviene nell'useEffect quando `user` diventa disponibile
      } else {
        const data = await signUpWithEmail(email.trim(), password);
        if (!data.session) {
          setInfo(t('login.signedUp'));
          setMode('login');
        }
      }
    } catch (err) {
      console.error('Auth error:', err);
      setError(traduciErrore(err));
    } finally {
      setLoading(false);
    }
  }

  // Se già loggato, redirect
  useEffect(() => {
    if (user) navigate('/onboarding', { replace: true });
  }, [user, navigate]);

  async function handleGoogleLogin() {
    if (!supabase) {
      setError(t('login.errConfig'));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
      // La pagina viene reindirizzata da Supabase — il codice sotto non verrà eseguito
    } catch (err) {
      console.error('Login error:', err);
      setError(traduciErrore(err));
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-fantasy-darker flex items-center justify-center px-4">
      {/* Ambient background — pointer-events-none per non bloccare i click */}
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_center,_rgba(201,168,76,0.06)_0%,_transparent_60%)]" />

      <div className="relative z-10 w-full max-w-md">
        <div className="bg-fantasy-card border border-fantasy-border rounded-2xl p-8 sm:p-10 shadow-2xl">
          {/* Logo */}
          <div className="text-center mb-8">
            <h1 className="text-gold-gradient font-display font-bold text-3xl mb-2">
              Armor&nbsp;&amp;&nbsp;Weapons
            </h1>
            <p className="text-fantasy-silver text-sm">
              {t('login.subtitle')}
            </p>
          </div>

          {/* Messaggio errore */}
          {error && (
            <div className="mb-4 px-4 py-3 rounded-lg bg-red-900/30 border border-red-700/50 text-red-300 text-sm text-center">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-4 px-4 py-3 rounded-lg bg-emerald-900/30 border border-emerald-700/50 text-emerald-300 text-sm text-center">
              {info}
            </div>
          )}

          {/* Selettore Accedi / Registrati */}
          <div className="flex mb-5 rounded-xl bg-fantasy-darker p-1 border border-fantasy-border">
            {[
              ['login', t('login.tabLogin')],
              ['signup', t('login.tabSignup')],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => { setMode(key); setError(null); setInfo(null); }}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  mode === key
                    ? 'bg-fantasy-gold text-fantasy-darker'
                    : 'text-fantasy-silver hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Form email + password */}
          <form onSubmit={handleEmailSubmit} className="space-y-3">
            <input
              type="email"
              required
              autoComplete="email"
              placeholder={t('login.email')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-fantasy-darker border border-fantasy-border text-white text-sm placeholder:text-fantasy-silver/60 focus:outline-none focus:border-fantasy-gold"
            />
            <input
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder={mode === 'login' ? t('login.password') : t('login.passwordNew')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-fantasy-darker border border-fantasy-border text-white text-sm placeholder:text-fantasy-silver/60 focus:outline-none focus:border-fantasy-gold"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full px-6 py-3.5 rounded-xl bg-fantasy-gold text-fantasy-darker font-semibold text-sm hover:brightness-110 transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? t('login.wait') : mode === 'login' ? t('login.submitLogin') : t('login.submitSignup')}
            </button>
          </form>

          {/* Separatore */}
          <div className="flex items-center gap-3 my-5">
            <div className="flex-1 h-px bg-fantasy-border" />
            <span className="text-fantasy-silver text-xs">{t('login.or')}</span>
            <div className="flex-1 h-px bg-fantasy-border" />
          </div>

          {/* Pulsante Login con Google */}
          <button
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 px-6 py-3.5 rounded-xl bg-white text-gray-800 font-semibold text-sm hover:bg-gray-100 active:bg-gray-200 transition-colors shadow-md disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <svg className="animate-spin w-5 h-5 text-gray-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
                {t('login.redirect')}
              </>
            ) : (
              <>
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
                {t('login.google')}
              </>
            )}
          </button>

          {/* Disclaimer */}
          <p className="text-fantasy-silver text-xs text-center mt-6 leading-relaxed">
            {t('login.termsA')}{' '}
            <a href="#" className="text-fantasy-gold hover:underline">
              {t('login.terms')}
            </a>{' '}
            {t('login.termsB')}{' '}
            <a href="#" className="text-fantasy-gold hover:underline">
              {t('login.privacy')}
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
