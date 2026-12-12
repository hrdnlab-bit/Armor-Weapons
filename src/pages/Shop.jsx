/**
 * pages/Shop.jsx — Negozio dei pacchetti (solo monete di gioco: nessun pagamento reale).
 *
 * Sezioni:
 *   - Offerta del giorno: un pacchetto scontato, lo stesso per tutti nella giornata, con il conto alla rovescia;
 *   - In evidenza: il pacchetto misto;
 *   - Pacchetti a tema (Standard e Premium): i 5 stemmi dei tipi, contenuto e probabilità per rarità
 *     (quelle vere, da services/packOdds.js, le stesse usate per estrarre le carte);
 *   - Monete: mostrate ma non acquistabili (pagamenti reali non attivi).
 * Ogni acquisto passa da una finestra di conferma con prezzo, saldo prima/dopo e probabilità.
 */
import { useEffect, useMemo, useState } from 'react';
import Navbar from '../components/layout/Navbar';
import BackToLobby from '../components/layout/BackToLobby';
import PageBackdrop from '../components/layout/PageBackdrop';
import { useAuth } from '../context/AuthContext';
import PackOpening from '../components/PackOpening';
import BoosterOpening from '../components/pack/BoosterOpening';
import TypeEmblem, { typeColor } from '../components/TypeEmblem';
import GameIcon from '../components/GameIcon';
import { effectiveOdds, fmtPct, dealOfTheDay, msToMidnight, DEAL_DISCOUNT, PACK_SIZE } from '../services/packOdds';
import { playMedievalSound } from '../game/data/medievalAudio';
import { t, getLang } from '../i18n';
import { useSeo } from '../i18n/Seo';

const TYPES = ['knight', 'weapon', 'shield', 'item', 'terrain'];

/* prezzi in monete di gioco */
const PRICE = { standard: 100, premium: 400, mix: 500, single: 300 };

const STANDARD_PACKS = TYPES.map((ty) => ({ id: `std-${ty}`, tier: 'standard', typeFilter: ty, price: PRICE.standard, name: t(`shop.std.${ty}`)[0], desc: t(`shop.std.${ty}`)[1] }));
const PREMIUM_PACKS = TYPES.map((ty) => ({ id: `prm-${ty}`, tier: 'premium', typeFilter: ty, price: PRICE.premium, name: t(`shop.prm.${ty}`)[0], desc: t(`shop.prm.${ty}`)[1] }));
const MIX_PACK = { id: 'prm-mix', tier: 'premium', typeFilter: null, price: PRICE.mix, name: t('shop.prm.mix')[0], desc: t('shop.prm.mix')[1] };
const SINGLE_PACK = { id: 'single', tier: 'single', typeFilter: null, price: PRICE.single, name: t('booster.name'), desc: t('booster.desc') };
const ALL_PACKS = [...STANDARD_PACKS, ...PREMIUM_PACKS, MIX_PACK];

const COIN_BUNDLES = [
  { id: 'coins-1', price: 2.99, coins: 300, bonus: '+5%', icon: 'pouch' },
  { id: 'coins-2', price: 4.99, coins: 550, bonus: '+10%', icon: 'chest' },
  { id: 'coins-3', price: 9.99, coins: 1200, bonus: '+20%', icon: 'crown' },
  { id: 'coins-4', price: 19.99, coins: 2500, bonus: '+25%', icon: 'trophy' },
].map((b) => ({ ...b, name: t('shop.coins')[b.id] }));

const lang = getLang();
const num = (n) => n.toLocaleString(lang === 'it' ? 'it-IT' : 'en-GB');
const euro = (n) => new Intl.NumberFormat(lang === 'it' ? 'it-IT' : 'en-IE', { style: 'currency', currency: 'EUR' }).format(n);

/* ── Prezzo in monete ── */
function Coins({ n, size = 15, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 tabular-nums ${className}`}>
      <GameIcon name="coin" size={size} />{num(n)}
    </span>
  );
}

/* ── La bustina singola: la stessa grafica del modello 3D ── */
function BoosterArt({ className = '' }) {
  return (
    <img
      src="/fate/models/busta/fronte-480.webp" alt="" width="480" height="862" loading="lazy" decoding="async" draggable={false}
      className={`mx-auto h-auto rounded-[3px] ${className}`}
      style={{ filter: 'drop-shadow(0 16px 26px rgba(0,0,0,0.65)) drop-shadow(0 0 26px rgba(150,80,255,0.28))' }}
    />
  );
}

/* ── Il pacchetto disegnato: involucro scuro del colore del tipo, stemma, sigillo, lamina per i premium ── */
function PackArt({ pack, size = 'md' }) {
  const big = size === 'lg';
  if (pack.tier === 'single') return <BoosterArt className={big ? 'w-44 sm:w-52' : 'w-28 sm:w-32'} />;
  const accent = pack.typeFilter ? typeColor(pack.typeFilter) : '#c9a84c';
  const premium = pack.tier === 'premium';
  return (
    <div
      className={`shop-pack relative mx-auto rounded-xl overflow-hidden ${big ? 'w-44 sm:w-52' : 'w-28 sm:w-32'} aspect-[5/7] ${premium ? 'shop-pack-foil' : ''}`}
      style={{
        background: `linear-gradient(160deg, ${accent}55 0%, #14101a 42%, #08070b 100%)`,
        border: `1.5px solid ${premium ? '#c9a84c' : `${accent}aa`}`,
        boxShadow: `0 14px 30px rgba(0,0,0,0.6), 0 0 ${premium ? 26 : 14}px ${accent}33, inset 0 0 30px rgba(0,0,0,0.6)`,
      }}
      aria-hidden="true"
    >
      {/* lembo superiore con la dentellatura */}
      <div className="absolute inset-x-0 top-0 h-[11%] border-b border-dashed" style={{ borderColor: `${accent}66`, background: 'rgba(0,0,0,0.35)' }} />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 pt-[8%]">
        {pack.typeFilter
          ? <TypeEmblem type={pack.typeFilter} size={big ? 112 : 72} decorative />
          : (
            <div className="grid grid-cols-3 gap-0.5 place-items-center">
              {TYPES.map((ty, i) => <TypeEmblem key={ty} type={ty} size={big ? 54 : 34} decorative className={i === 3 ? 'col-start-1 translate-x-1/2' : i === 4 ? 'translate-x-1/2' : ''} />)}
            </div>
          )}
        <span className={`font-display font-bold tracking-[0.2em] uppercase ${big ? 'text-[11px]' : 'text-[8px]'}`} style={{ color: premium ? '#e4c96a' : '#bfb8a8' }}>
          {premium ? 'Premium' : 'Standard'}
        </span>
      </div>
      {/* sigillo di cera */}
      <div className={`absolute left-1/2 -translate-x-1/2 bottom-[6%] rounded-full flex items-center justify-center ${big ? 'w-10 h-10' : 'w-7 h-7'}`}
        style={{ background: 'radial-gradient(circle at 35% 30%, #b01c1c, #5a0606 70%)', boxShadow: '0 2px 6px rgba(0,0,0,0.6)' }}>
        <span className={`font-display font-black ${big ? 'text-[10px]' : 'text-[7px]'}`} style={{ color: '#e8c87a' }}>A&amp;W</span>
      </div>
    </div>
  );
}

/* ── Probabilità: barra divisa per rarità + legenda ── */
function OddsBar({ pack, compact = false }) {
  const odds = useMemo(() => effectiveOdds(pack.tier, pack.typeFilter), [pack]);
  return (
    <div className="w-full">
      <div className="flex h-1.5 rounded-full overflow-hidden bg-black/40" role="img" aria-label={odds.map((o) => `${o.label} ${fmtPct(o.pct, lang)}`).join(', ')}>
        {odds.map((o) => <span key={o.id} style={{ width: `${o.pct}%`, background: o.color, minWidth: 2 }} />)}
      </div>
      <ul className={`mt-2 grid ${compact ? 'grid-cols-1 gap-y-0.5 text-[11px]' : 'grid-cols-2 gap-x-4 gap-y-1 text-xs'}`}>
        {odds.map((o) => (
          <li key={o.id} className="flex items-center justify-between gap-1">
            <span className="flex items-center gap-1 truncate" style={{ color: o.color }}><span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: o.color }} />{o.label}</span>
            <span className="text-fantasy-silver tabular-nums">{fmtPct(o.pct, lang)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function contentsLine(pack) {
  if (pack.tier === 'single') return t('booster.contents');
  return pack.typeFilter
    ? t('shop.contents', { n: PACK_SIZE, type: t(`types.${pack.typeFilter}.other`) })
    : t('shop.contentsMix', { n: PACK_SIZE });
}

/* ── Scheda di un pacchetto a tema ── */
function PackCard({ pack, onPick, price = pack.price }) {
  return (
    <article className="shop-card group h-full">
      <div className="shop-card-inner">
        <div className={`shop-card-glow ${pack.tier === 'premium' ? 'shop-card-glow-premium' : ''}`} />
        <div className="shop-card-content gap-3">
          <div className="transition-transform duration-300 group-hover:-translate-y-1 group-hover:rotate-[-2deg]"><PackArt pack={pack} /></div>
          <div>
            <h3 className="font-display font-semibold text-white text-sm leading-tight">{pack.name}</h3>
            <p className="text-fantasy-silver text-[11px] mt-1">{contentsLine(pack)}</p>
          </div>
          <OddsBar pack={pack} compact />
          <button
            type="button"
            onClick={() => onPick(pack, price)}
            className="mt-auto w-full py-2 rounded-lg border border-fantasy-gold/60 text-fantasy-gold font-display font-bold text-xs transition hover:bg-fantasy-gold hover:text-fantasy-darker"
          >
            <Coins n={price} size={14} />
          </button>
        </div>
      </div>
    </article>
  );
}

/* ── Conto alla rovescia fino al cambio dell'offerta ── */
function useCountdown() {
  const [ms, setMs] = useState(() => msToMidnight());
  useEffect(() => {
    const id = setInterval(() => setMs(msToMidnight()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.floor(ms / 1000);
  const pad = (v) => String(v).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

function DealCard({ deal, onPick }) {
  const left = useCountdown();
  const { pack, price } = deal;
  return (
    <section className="relative overflow-hidden rounded-2xl border border-fantasy-gold/50 p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6 lg:col-span-2"
      style={{ background: 'radial-gradient(ellipse at 20% 30%, rgba(201,168,76,0.16), transparent 60%), linear-gradient(135deg, #17120a, #0d0b12 60%)' }}>
      <span className="absolute top-4 right-4 px-2.5 py-1 rounded-full text-[11px] font-bold bg-fantasy-red/80 text-white tracking-wider">−{Math.round(DEAL_DISCOUNT * 100)}%</span>
      <PackArt pack={pack} size="lg" />
      <div className="flex-1 w-full text-center sm:text-left">
        <p className="font-display text-fantasy-gold text-xs tracking-[0.3em] uppercase">{t('shop.dealTitle')}</p>
        <h2 className="font-display font-bold text-white text-2xl mt-1">{pack.name}</h2>
        <p className="text-fantasy-silver text-sm mt-1">{contentsLine(pack)}</p>
        <div className="mt-4 max-w-sm mx-auto sm:mx-0"><OddsBar pack={pack} /></div>
        <div className="mt-5 flex flex-wrap items-center justify-center sm:justify-start gap-4">
          <button type="button" onClick={() => onPick(pack, price)}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-fantasy-gold to-fantasy-gold-light text-fantasy-darker font-display font-bold tracking-wider hover:brightness-110 transition">
            <span className="inline-flex items-center gap-2">{t('shop.buy')} · <Coins n={price} size={16} /></span>
          </button>
          <span className="text-fantasy-silver/60 line-through text-sm"><Coins n={pack.price} size={13} /></span>
          <span className="text-fantasy-silver text-xs">{t('shop.dealEnds', { time: left })}</span>
        </div>
      </div>
    </section>
  );
}

function FeaturedMix({ onPick }) {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-fantasy-purple-light/40 p-6 flex flex-col items-center text-center gap-4"
      style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(139,95,191,0.18), transparent 65%), #0e0c14' }}>
      <p className="font-display text-fantasy-purple-light text-xs tracking-[0.3em] uppercase">{t('shop.featured')}</p>
      <PackArt pack={MIX_PACK} />
      <div>
        <h2 className="font-display font-bold text-white text-lg">{MIX_PACK.name}</h2>
        <p className="text-fantasy-silver text-xs mt-1 max-w-[18rem]">{MIX_PACK.desc}</p>
      </div>
      <OddsBar pack={MIX_PACK} compact />
      <button type="button" onClick={() => onPick(MIX_PACK, MIX_PACK.price)}
        className="w-full py-2 rounded-lg border border-fantasy-gold/60 text-fantasy-gold font-display font-bold text-xs transition hover:bg-fantasy-gold hover:text-fantasy-darker">
        <Coins n={MIX_PACK.price} size={14} />
      </button>
    </section>
  );
}

/* ── Bustina singola ── */
function SingleSection({ onPick }) {
  return (
    <section
      className="relative overflow-hidden rounded-2xl border border-fantasy-purple-light/40 px-6 py-8 sm:px-10 flex flex-col sm:flex-row items-center gap-8 sm:gap-12"
      style={{ background: 'radial-gradient(ellipse at 22% 50%, rgba(139,60,230,0.24), transparent 58%), #0e0a16' }}
    >
      <div className="shrink-0 transition-transform duration-500 hover:-translate-y-1 hover:rotate-[-2deg]"><BoosterArt className="w-44 sm:w-52" /></div>
      <div className="flex-1 w-full max-w-lg text-center sm:text-left">
        <h3 className="font-display font-bold text-white text-2xl">{SINGLE_PACK.name}</h3>
        <p className="text-fantasy-silver text-sm mt-2 leading-relaxed">{SINGLE_PACK.desc}</p>
        <div className="mt-5"><OddsBar pack={SINGLE_PACK} /></div>
        <button
          type="button" onClick={() => onPick(SINGLE_PACK, SINGLE_PACK.price)}
          className="mt-6 w-full sm:w-auto sm:min-w-[14rem] px-8 py-3 rounded-xl bg-gradient-to-r from-fantasy-gold to-fantasy-gold-light text-fantasy-darker font-display font-bold text-sm transition hover:brightness-110"
        >
          <Coins n={SINGLE_PACK.price} size={16} />
        </button>
      </div>
    </section>
  );
}

/* ── Conferma d'acquisto ── */
function ConfirmBuy({ pick, gold, busy, onCancel, onConfirm }) {
  const { pack, price } = pick;
  const after = gold - price;
  const enough = after >= 0;
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="buy-title">
      <button type="button" aria-label={t('common.close')} className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative w-full max-w-md rounded-2xl border border-fantasy-gold/40 bg-fantasy-card p-6 shadow-[0_20px_60px_rgba(0,0,0,0.7)]">
        <div className="flex gap-5 items-center">
          <PackArt pack={pack} />
          <div className="flex-1 min-w-0">
            <p className="font-display text-fantasy-gold text-[11px] tracking-[0.25em] uppercase">{t('shop.confirmTitle')}</p>
            <h2 id="buy-title" className="font-display font-bold text-white text-xl leading-tight mt-1">{pack.name}</h2>
            <p className="text-fantasy-silver text-xs mt-1">{contentsLine(pack)}</p>
          </div>
        </div>
        <div className="mt-5">
          <p className="text-fantasy-silver text-[11px] uppercase tracking-widest mb-2">{t('shop.odds')}</p>
          <OddsBar pack={pack} />
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-y-1.5 text-sm">
          <dt className="text-fantasy-silver">{t('shop.price')}</dt>
          <dd className="text-right text-fantasy-gold font-bold"><Coins n={price} />{price < pack.price && <span className="ml-2 text-fantasy-silver/60 line-through font-normal text-xs"><Coins n={pack.price} size={11} /></span>}</dd>
          <dt className="text-fantasy-silver">{t('shop.balance')}</dt>
          <dd className="text-right text-white"><Coins n={gold} /></dd>
          <dt className="text-fantasy-silver">{t('shop.after')}</dt>
          <dd className={`text-right font-bold ${enough ? 'text-white' : 'text-fantasy-red'}`}><Coins n={Math.max(0, after)} /></dd>
        </dl>
        {!enough && <p className="mt-3 text-fantasy-red text-xs text-center">{t('shop.missing', { n: num(-after) })}</p>}
        <p className="mt-3 text-fantasy-silver/70 text-[11px] text-center">{t('shop.noRefund')}</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" onClick={onCancel} className="py-2.5 rounded-xl border border-fantasy-border text-fantasy-silver font-display text-sm hover:text-white hover:border-fantasy-silver transition">{t('pack.cancel')}</button>
          <button type="button" onClick={onConfirm} disabled={!enough || busy}
            className="py-2.5 rounded-xl bg-gradient-to-r from-fantasy-gold to-fantasy-gold-light text-fantasy-darker font-display font-bold text-sm hover:brightness-110 transition disabled:opacity-40 disabled:cursor-not-allowed">
            {busy ? t('pack.saving') : t('shop.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ children, sub }) {
  return (
    <div className="mt-14 mb-6 flex items-end justify-between gap-4 flex-wrap">
      <h2 className="font-display font-bold text-white text-xl tracking-wide">{children}</h2>
      {sub && <p className="text-fantasy-silver text-xs">{sub}</p>}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════ */
export default function Shop() {
  const { user, gold, refreshProfile, updateUserGold } = useAuth();
  const [pick, setPick] = useState(null);          // { pack, price } in attesa di conferma
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(null);
  const [error, setError] = useState(null);
  const deal = useMemo(() => dealOfTheDay(ALL_PACKS), []);
  useSeo('shop');

  const choose = (pack, price) => { playMedievalSound('click'); setError(null); setPick({ pack, price }); };

  async function confirm() {
    if (!pick || !user || gold < pick.price) return;
    setBusy(true);
    try {
      await updateUserGold(-pick.price);
      playMedievalSound('coins');
      setOpening(pick.pack);
      setPick(null);
    } catch (err) {
      console.error('Errore acquisto:', err);
      setError(t('shop.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="isolate min-h-screen bg-fantasy-darker">
      <PageBackdrop name="negozio" />
      <Navbar />
      <div className="pt-24 pb-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <BackToLobby />
          <header className="flex items-start justify-between gap-4 mb-8 flex-wrap">
            <div>
              <h1 className="font-display font-bold text-3xl text-white"><span className="text-gold-gradient">{t('shop.title')}</span></h1>
              <p className="text-fantasy-silver text-sm mt-1 max-w-xl">{t('shop.lead')}</p>
            </div>
            <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-fantasy-card border border-fantasy-gold/30" title={t('shop.balance')}>
              <Coins n={gold ?? 0} size={20} className="text-fantasy-gold font-display font-bold text-lg" />
            </div>
          </header>

          {error && <p className="mb-4 text-center text-fantasy-red text-sm">{error}</p>}

          <div className="grid lg:grid-cols-3 gap-5">
            <DealCard deal={deal} onPick={choose} />
            <FeaturedMix onPick={choose} />
          </div>

          <SectionTitle sub={t('booster.sub')}>{t('booster.row')}</SectionTitle>
          <SingleSection onPick={choose} />

          <SectionTitle sub={t('shop.stdSub')}>{t('shop.rowStd')}</SectionTitle>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {STANDARD_PACKS.map((p) => <PackCard key={p.id} pack={p} onPick={choose} />)}
          </div>

          <SectionTitle sub={t('shop.prmSub')}>{t('shop.rowPrm')}</SectionTitle>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {PREMIUM_PACKS.map((p) => <PackCard key={p.id} pack={p} onPick={choose} />)}
          </div>

          <SectionTitle sub={t('shop.coinsSub')}>{t('shop.rowCoins')}</SectionTitle>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {COIN_BUNDLES.map((b) => (
              <div key={b.id} className="rounded-2xl border border-fantasy-border bg-fantasy-card p-5 text-center flex flex-col items-center gap-2 opacity-80">
                <GameIcon name={b.icon} size={44} />
                <h3 className="font-display font-semibold text-white text-sm">{b.name}</h3>
                <Coins n={b.coins} size={16} className="text-fantasy-gold font-bold" />
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-fantasy-green/20 text-fantasy-green border border-fantasy-green/30">{t('shop.discount', { n: b.bonus })}</span>
                <button type="button" disabled className="mt-2 w-full py-2 rounded-lg border border-fantasy-border text-fantasy-silver/60 font-display text-xs cursor-not-allowed" title={t('shop.realSoon')}>
                  {euro(b.price)} · {t('shop.soon')}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {pick && <ConfirmBuy pick={pick} gold={gold ?? 0} busy={busy} onCancel={() => setPick(null)} onConfirm={confirm} />}

      {opening?.tier === 'single' && <BoosterOpening onClose={() => { setOpening(null); refreshProfile(); }} />}
      {opening && opening.tier !== 'single' && (
        <PackOpening
          packTier={opening.tier}
          typeFilter={opening.typeFilter}
          title={opening.name}
          allowCancel={false}
          onClose={() => { setOpening(null); refreshProfile(); }}
        />
      )}
    </div>
  );
}
