/**
 * pages/Mappa.jsx — La campagna della mappa (/mappa): conquista il regno territorio dopo territorio.
 *
 * Sopra la mappa del regno (kingdom/KingdomMap, immagine 8K a tile) ci sono i 40 territori della
 * campagna (campaign/). Regole e numeri: campaign/engine.js e campaign/config.js.
 * Flusso: scelta della fazione → tutorial → territorio → briefing → tavolo /fate → resoconto.
 * Computer: mappa e barra laterale. Telefono: mappa a tutto schermo e cassetto in basso.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import BackToLobby from '../components/layout/BackToLobby';
import { usePresence } from '../services/presence';
import GameIcon from '../components/GameIcon';
import KingdomMap from '../kingdom/KingdomMap';
import { indexTerritories } from '../services/territories';
import { useAuth } from '../context/AuthContext';
import useCampaign from '../campaign/store';
import * as E from '../campaign/engine';
import { enemyOf, TUTORIAL_STEPS } from '../campaign/config';
import MapOverlay from '../campaign/ui/MapOverlay';
import Briefing from '../campaign/ui/Briefing';
import Aftermath from '../campaign/ui/Aftermath';
import BannerChest from '../campaign/ui/BannerChest';
import { FactionPick, Tutorial } from '../campaign/ui/Tutorial';
import { ResourceBar, TerritoryCard, Diary } from '../campaign/ui/Panels';
import { placeName, GoldButton, Modal, PLAYER_COLOR, ResAmount } from '../campaign/ui/common';
import { t, getLang } from '../i18n';
import { useSeo } from '../i18n/Seo';

const TILE_BASE = '/kingdom';

function MapButton({ label, onClick, children }) {
  return (
    <button
      type="button" onClick={onClick} title={label} aria-label={label}
      className="h-11 min-w-11 lg:h-9 lg:min-w-9 px-2 rounded-md border border-fantasy-gold/50 bg-black/70 text-sm font-semibold text-fantasy-gold-light backdrop-blur-sm hover:bg-fantasy-gold/15"
    >
      {children}
    </button>
  );
}

/** Persone vere sul sito e in partita, in tempo reale (services/presence.js). Nascosto se il collegamento non c'è */
function OnlineNow({ className = '' }) {
  const p = usePresence();
  if (!p) return null;
  return (
    <div
      role="status" aria-label={t('presence.aria', p)} title={t('presence.aria', p)}
      className={`inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-black/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm whitespace-nowrap ${className}`}
    >
      <span className="relative flex h-2 w-2">
        <span className="animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
      </span>
      {t('presence.online', { n: p.online })}
      <span className="text-fantasy-gold/60">·</span>
      <span className="text-fantasy-gold-light">{t('presence.playing', { n: p.playing })}</span>
    </div>
  );
}

function Tooltip({ s, ter }) {
  const owned = E.isOwned(s, ter.id);
  const atk = E.attackable(s).includes(ter.id);
  return (
    <div className="min-w-[11.25rem] rounded-lg border border-fantasy-border bg-black/85 px-3 py-2 shadow-xl backdrop-blur-sm">
      <div className="font-display text-sm font-bold text-white">{placeName(ter.id)}</div>
      <div className="text-xs text-fantasy-silver">{t(`campaign.type.${ter.type}`)}{ter.rule ? ` · ${t(`campaign.rule.${ter.rule}.name`)}` : ''}</div>
      <div className="mt-1 text-xs" style={{ color: owned ? PLAYER_COLOR[s.faction] : atk ? '#ffd98a' : '#a89a88' }}>
        {owned ? t('campaign.tip.owned') : atk ? t('campaign.tip.attackable', { count: s.garrison[ter.id] }) : t('campaign.tip.far')}
      </div>
    </div>
  );
}

export default function Mappa() {
  useSeo('campaign');
  const { user, gold, refreshProfile } = useAuth();
  const userId = user?.id ?? null;
  const navigate = useNavigate();
  const location = useLocation();
  const c = useCampaign();
  const s = c.s;
  const [manifest, setManifest] = useState(null);
  const [selected, setSelected] = useState(null);
  const [briefing, setBriefing] = useState(null);
  const [chestOpen, setChestOpen] = useState(false);
  const [drawer, setDrawer] = useState(null);       // telefono: 'info' | 'diary' | null
  const [tab, setTab] = useState('info');           // computer: 'info' | 'diary'
  const [waveId, setWaveId] = useState(null);
  const [toast, setToast] = useState(null);
  const mapRef = useRef(null);
  const lang = getLang();

  useEffect(() => { c.load(userId); }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!c.payouts.length) refreshProfile?.(); }, [c.payouts.length, refreshProfile]);
  useEffect(() => {
    fetch(`${TILE_BASE}/manifest.json`).then((r) => (r.ok ? r.json() : null)).then(setManifest).catch(() => setManifest(null));
  }, []);

  /* territori nel formato della mappa: proprietario = tu o il nemico, nomi nella lingua scelta */
  const data = useMemo(() => {
    if (!s) return null;
    const enemy = enemyOf(s.faction);
    return {
      world: E.MAP_DATA.world, hexSize: E.MAP_DATA.hexSize,
      territories: E.TERRITORIES.map((ter) => ({
        id: ter.id, name: ter.name[lang] ?? ter.name.it, owner: s.owned[ter.id] ? s.faction : enemy,
        reward: { gold: 0, cards: 0 }, cells: ter.cells,
      })),
    };
  }, [s, lang]);
  const index = useMemo(() => (data ? indexTerritories(data) : null), [data]);
  const tiles = useMemo(() => (manifest ? { baseUrl: TILE_BASE, manifest } : null), [manifest]);
  const attackableIds = useMemo(() => (s ? E.attackable(s) : []), [s]);
  const recommendedId = s && !s.battle ? E.recommended(s) : null;
  const chestReady = s ? E.chestReady(s) : false;
  const chestFull = s ? E.chestBlocked(s) : false;
  const tutorialOn = s && s.tutorial < TUTORIAL_STEPS;

  /* arrivo dalla notifica "Cassa di Stendardi" */
  useEffect(() => {
    if (!s || !new URLSearchParams(location.search).has('cassa')) return;
    if (chestReady && !chestFull) setChestOpen(true);
    navigate(location.pathname, { replace: true });
  }, [s, location.search, location.pathname, chestReady, chestFull, navigate]);

  /* dopo una conquista: onda di colore sul territorio e mappa centrata lì */
  useEffect(() => {
    if (!c.lastResult?.conquered) return undefined;
    const id = c.lastResult.territoryId;
    setWaveId(id);
    setSelected(id);
    const f = setTimeout(() => mapRef.current?.focus(id), 300);
    const w = setTimeout(() => setWaveId(null), 3200);
    return () => { clearTimeout(f); clearTimeout(w); };
  }, [c.lastResult?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  /* produzione dei giorni passati */
  useEffect(() => {
    if (!c.production) return;
    setToast(t('campaign.production', { ferro: c.production.ferro, oro: c.production.oro, count: c.production.days }));
    c.dismissProduction();
  }, [c.production]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  /* all'apertura la mappa si porta sulla tua frontiera (senza ingrandire) */
  const framed = useRef(false);
  const mapReady = !!(data && tiles);
  useEffect(() => {
    if (!mapReady || framed.current || !s) return undefined;
    framed.current = true;
    const target = s.battle?.territoryId ?? E.recommended(s) ?? E.capitalOf(s.faction).id;
    /* niente pulizia del timer: lo stato può cambiare subito dopo (produzione del giorno) e la
       inquadratura iniziale deve avvenire comunque, una volta sola */
    setTimeout(() => mapRef.current?.focus(target, false, { zoom: false }), 350);
    return undefined;
  }, [mapReady, s]);

  const onSelect = useCallback((id) => {
    setSelected(id);
    if (id) setDrawer('info');
  }, []);
  const focus = (id) => mapRef.current?.focus(id);

  const openBrief = (id) => { setSelected(id); setBriefing(id); };
  const toggleFort = (f) => {
    const list = s.activeForts.includes(f) ? s.activeForts.filter((x) => x !== f) : [...s.activeForts, f];
    c.setActiveForts(list);
  };
  const goBattle = (deck) => {
    const r = c.attack(briefing);
    if (!r.ok) { setToast(t(`campaign.block.${r.reason}`)); return; }
    setBriefing(null);
    navigate('/fate', { state: { campaign: { nonce: r.battle.nonce, deck: deck ? { knights: deck.knights, cards: deck.cards } : null, deckName: deck?.name ?? null } } });
  };
  const resume = () => navigate('/fate', { state: { campaign: { nonce: s.battle.nonce } } });
  const retreat = () => {
    if (!window.confirm(t('campaign.battle.retreatQ'))) return;
    try { localStorage.removeItem(`aw.fate.match.v1.${userId ?? 'anon'}`); } catch { /* niente */ }
    c.resolve('loss', s.battle.nonce);
  };
  const fortify = (id, f) => {
    const r = c.fortify(id, f);
    if (r.ok) setToast(t('campaign.fortBuilt', { fort: t(`campaign.fort.${f}.name`), place: placeName(id) }));
  };

  /* ── telaio della pagina ── */
  const shell = (children) => (
    <div className="min-h-[100dvh] bg-fantasy-darker">
      <Navbar />
      {children}
    </div>
  );

  if (!c.loaded) return shell(<div className="pt-28 text-center text-fantasy-silver font-display tracking-widest">{t('campaign.loading')}</div>);

  const mapBox = (
    <div className="relative flex-1 min-w-0 overflow-hidden lg:rounded-xl lg:border lg:border-fantasy-gold/25 shadow-[0_0_60px_rgba(0,0,0,0.6)]">
      {data && index && tiles ? (
        <KingdomMap
          ref={mapRef} data={data} index={index} tiles={tiles}
          selectedId={selected} onSelect={onSelect} showGrid={false} showCoords={false}
          labels={{ map: t('campaign.aria'), roledescription: t('kingdom.roledescription') }}
          renderTooltip={(ter) => <Tooltip s={s} ter={E.territory(ter.id)} />}
          className="absolute inset-0"
        >
          <MapOverlay world={data.world} hexSize={data.hexSize} campaign={s} attackableIds={attackableIds} recommendedId={recommendedId} waveId={waveId} selectedId={selected} />
        </KingdomMap>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-fantasy-silver font-display tracking-widest">
          {s ? t('kingdom.loading') : ''}
        </div>
      )}
      {!s && <div className="absolute inset-0" style={{ background: `url(${TILE_BASE}/base.webp) center/cover` }} />}

      {s && data && (
        <>
          <div className="absolute right-2 top-2 lg:right-3 lg:top-3 flex flex-col gap-1.5">
            <MapButton label={t('kingdom.zoomIn')} onClick={() => mapRef.current?.zoomIn()}>+</MapButton>
            <MapButton label={t('kingdom.zoomOut')} onClick={() => mapRef.current?.zoomOut()}>−</MapButton>
            <MapButton label={t('kingdom.reset')} onClick={() => mapRef.current?.reset()}>⤢</MapButton>
          </div>
          {/* telefono: risorse in alto, fra il tasto Lobby e lo zoom */}
          <div className="lg:hidden absolute left-[3.75rem] top-2 right-[3.75rem] rounded-lg border border-fantasy-border bg-black/75 px-3 py-1.5 backdrop-blur-sm">
            <ResourceBar s={s} gold={gold} compact />
          </div>
          {recommendedId && !tutorialOn && !s.battle && (
            <button type="button" onClick={() => { onSelect(recommendedId); focus(recommendedId); }}
              className="absolute left-3 bottom-3 max-lg:bottom-20 inline-flex items-center gap-2 rounded-md border border-[#f3c65a]/70 bg-black/75 px-3 py-2 text-xs text-[#f3c65a] backdrop-blur-sm hover:bg-black/90">
              <GameIcon name="arrowDown" size={14} tone="#f3c65a" />{t('campaign.recommended', { place: placeName(recommendedId) })}
            </button>
          )}
        </>
      )}

      <BackToLobby icon className="absolute left-2 top-2 lg:left-3 lg:top-3 z-30" />
      <OnlineNow className="absolute left-2 top-[3.75rem] lg:left-[4.25rem] lg:top-4 z-30" />

      {s?.battle && (
        <div className="absolute inset-x-0 top-[10.25rem] lg:top-3 mx-auto w-fit max-w-[92%] rounded-xl border border-red-400/50 bg-[#1a0b09]/92 px-4 py-2.5 text-center shadow-xl">
          <p className="text-sm text-white">{t('campaign.battle.pending', { place: placeName(s.battle.territoryId) })}</p>
          <div className="mt-2 flex justify-center gap-2">
            <GoldButton onClick={resume}>{t('campaign.battle.resume')}</GoldButton>
            <GoldButton kind="danger" onClick={retreat}>{t('campaign.battle.retreat')}</GoldButton>
          </div>
        </div>
      )}

      {!s && <FactionPick onPick={(f) => c.begin(f)} />}
      {tutorialOn && (
        <Tutorial
          s={s}
          onNext={() => { c.nextTutorial(); if (s.tutorial + 1 === 2 && recommendedId) focus(recommendedId); }}
          onSkip={() => c.skipTutorial()}
          onFinish={() => { c.skipTutorial(); if (recommendedId) { focus(recommendedId); openBrief(recommendedId); } }}
        />
      )}
      {toast && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-24 lg:bottom-6 z-20 rounded-lg border border-fantasy-gold/40 bg-black/85 px-4 py-2 text-sm text-white shadow-xl aw-fade" role="status">{toast}</div>
      )}
    </div>
  );

  const sideInfo = s && (
    selected ? (
      <TerritoryCard s={s} id={selected} onBrief={openBrief} onFortify={fortify} onFocus={focus} />
    ) : (
      <div className="text-sm text-fantasy-silver">
        <p>{t('campaign.selectHint')}</p>
        <ul className="mt-3 grid gap-1 text-xs">
          <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: PLAYER_COLOR[s.faction] }} />{t('campaign.legend.yours')}</li>
          <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm border-2 border-[#ffd98a]" />{t('campaign.legend.attackable')}</li>
          <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm bg-black/60" />{t('campaign.legend.far')}</li>
          <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-[#c2453b] border border-[#e8c46a]" />{t('campaign.legend.garrison')}</li>
        </ul>
      </div>
    )
  );

  const complete = s && E.isComplete(s);

  return shell(
    <>
      <div className="fixed inset-x-0 top-16 bottom-0 flex lg:gap-5 lg:p-5">
        {mapBox}
        {s && (
          <aside className="hidden lg:flex w-[22.5rem] shrink-0 flex-col gap-4 overflow-y-auto">
            <section className="rounded-xl border border-fantasy-border bg-fantasy-card/80 p-4">
              <div className="flex items-center justify-between">
                <h1 className="font-display text-lg font-bold text-fantasy-gold">{t('campaign.title')}</h1>
                <span className="text-xs" style={{ color: PLAYER_COLOR[s.faction] }}>{t(`campaign.faction.${s.faction}.name`)}</span>
              </div>
              <div className="mt-3"><ResourceBar s={s} gold={gold} chestReady={chestReady} chestFull={chestFull} onChest={() => setChestOpen(true)} /></div>
            </section>
            {complete && (
              <section className="rounded-xl border border-fantasy-gold/60 bg-fantasy-gold/10 p-4 text-sm text-white">
                <p className="font-display font-bold text-fantasy-gold">{t('campaign.complete.title')}</p>
                <p className="mt-1">{t('campaign.complete.body')}</p>
                <GoldButton className="mt-3 w-full" onClick={() => { if (window.confirm(t('campaign.complete.confirm'))) c.startLegendary(); }}>{t('campaign.complete.cta')}</GoldButton>
              </section>
            )}
            <section className="rounded-xl border border-fantasy-border bg-fantasy-card/80 p-4 flex-1 min-h-0" aria-live="polite">
              <div className="mb-3 flex gap-1 rounded-lg bg-black/30 p-1 text-xs">
                {['info', 'diary'].map((k) => (
                  <button key={k} type="button" onClick={() => setTab(k)} aria-pressed={tab === k}
                    className={`flex-1 rounded-md px-2 py-1.5 font-semibold ${tab === k ? 'bg-fantasy-gold/15 text-white' : 'text-fantasy-silver hover:text-white'}`}>
                    {t(`campaign.tab.${k}`)}
                  </button>
                ))}
              </div>
              {tab === 'info' ? sideInfo : <Diary s={s} />}
            </section>
          </aside>
        )}
      </div>

      {/* telefono: cassetto in basso */}
      {s && (
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-40">
          {drawer && (
            <div className="max-h-[58dvh] overflow-y-auto rounded-t-2xl border-t border-fantasy-gold/30 bg-[#110d0a]/97 p-4 pb-20 shadow-[0_-20px_60px_rgba(0,0,0,0.6)] aw-fade">
              <div className="mb-2 flex justify-between items-center">
                <span className="cmp-h">{t(`campaign.tab.${drawer}`)}</span>
                <button type="button" onClick={() => setDrawer(null)} className="-mr-2 -mt-2 h-11 w-11 text-fantasy-silver text-2xl leading-none" aria-label={t('campaign.close')}>×</button>
              </div>
              {drawer === 'info' && (
                <>
                  {/* territorio toccato: prima lui, le risorse sono già in alto */}
                  {selected && <div className="mb-4">{sideInfo}</div>}
                  <ResourceBar s={s} gold={gold} chestReady={chestReady} chestFull={chestFull} onChest={() => setChestOpen(true)} />
                  {!selected && <div className="mt-4">{sideInfo}</div>}
                </>
              )}
              {drawer === 'diary' && <Diary s={s} />}
            </div>
          )}
          <div className="absolute bottom-0 inset-x-0 flex gap-2 border-t border-white/10 bg-black/85 px-3 py-2 backdrop-blur">
            <GoldButton kind={drawer === 'info' ? 'primary' : 'ghost'} className="flex-1" onClick={() => setDrawer(drawer === 'info' ? null : 'info')}>{t('campaign.tab.info')}</GoldButton>
            <GoldButton kind={drawer === 'diary' ? 'primary' : 'ghost'} className="flex-1" onClick={() => setDrawer(drawer === 'diary' ? null : 'diary')}>{t('campaign.tab.diary')}</GoldButton>
            {chestReady && !chestFull && (
              <GoldButton className="px-3" onClick={() => setChestOpen(true)} aria-label={t('campaign.chest.cta', { n: 3 })}><GameIcon name="chest" size={18} /></GoldButton>
            )}
          </div>
        </div>
      )}

      {briefing && s && (
        <Briefing s={s} id={briefing} userId={userId} onCancel={() => setBriefing(null)} onConfirm={goBattle} onToggleFort={toggleFort} />
      )}
      {c.lastResult && s && !briefing && (
        <Aftermath
          result={c.lastResult} s={s} onClose={() => c.dismissResult()}
          onNext={E.attackable(s).includes(c.lastResult.territoryId) ? () => { const id = c.lastResult.territoryId; c.dismissResult(); openBrief(id); } : null}
        />
      )}
      {chestOpen && s && (
        <BannerChest current={s.res.stendardi} onOpen={() => c.openChest()} onClose={() => setChestOpen(false)} />
      )}
      {complete && !c.lastResult && (
        <div className="lg:hidden fixed inset-x-3 top-20 z-30 rounded-xl border border-fantasy-gold/60 bg-[#110d0a]/95 p-3 text-sm text-white">
          <p className="font-display font-bold text-fantasy-gold">{t('campaign.complete.title')}</p>
          <GoldButton className="mt-2 w-full" onClick={() => { if (window.confirm(t('campaign.complete.confirm'))) c.startLegendary(); }}>{t('campaign.complete.cta')}</GoldButton>
        </div>
      )}
      {/* mai lasciare il giocatore senza Stendardi senza spiegare come riaverli */}
      {s && !s.battle && !tutorialOn && s.res.stendardi === 0 && !chestOpen && !c.lastResult && !briefing && (
        <NoBanners chestReady={chestReady} onChest={() => setChestOpen(true)} />
      )}
    </>,
  );
}

function NoBanners({ chestReady, onChest }) {
  const [closed, setClosed] = useState(false);
  if (closed) return null;
  return (
    <Modal onClose={() => setClosed(true)} labelledBy="cmp-nob">
      <div className="p-5 text-center">
        <ResAmount res="stendardi" n={0} size={28} className="text-2xl text-white" />
        <h2 id="cmp-nob" className="font-display text-xl font-bold text-white mt-2">{t('campaign.noBanners.title')}</h2>
        <p className="text-sm text-fantasy-silver mt-2">{t('campaign.noBanners.body')}</p>
        <div className="mt-4 flex justify-center gap-2">
          {chestReady && <GoldButton onClick={() => { setClosed(true); onChest(); }}>{t('campaign.chest.cta', { n: 3 })}</GoldButton>}
          <GoldButton kind="ghost" onClick={() => setClosed(true)}>{t('campaign.close')}</GoldButton>
        </div>
      </div>
    </Modal>
  );
}
