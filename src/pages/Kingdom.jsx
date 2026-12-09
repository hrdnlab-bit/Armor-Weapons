/**
 * pages/Kingdom.jsx — Mappa del regno (Task 5): territori di Cavalieri e Non Morti, premi settimanali.
 *
 * Pagina di anteprima del componente kingdom/KingdomMap. Oggi usa i territori di prova
 * (services/territories.js) e un'immagine provvisoria; la mappa definitiva si ottiene
 * rigenerando public/kingdom con docs/assets-src/mappa/make_tiles.py.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Navbar from '../components/layout/Navbar';
import GameIcon from '../components/GameIcon';
import KingdomMap, { colorOf } from '../kingdom/KingdomMap';
import { territoryService, indexTerritories } from '../services/territories';
import { t, getLang } from '../i18n';
import { useSeo } from '../i18n/Seo';

const TILE_BASE = '/kingdom';
const FACTION_ICON = { cavalieri: 'shield', non_morti: 'skull', contested: 'swords' };

const factionName = (owner) => (owner ? t('profile.factions')[owner] : t('kingdom.contested'));

function FactionBadge({ owner, size = 'sm' }) {
  const color = colorOf(owner);
  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold ${size === 'sm' ? 'text-xs' : 'text-sm'}`} style={{ color }}>
      <GameIcon name={FACTION_ICON[owner ?? 'contested']} size={size === 'sm' ? 14 : 18} tone={color} />
      {factionName(owner)}
    </span>
  );
}

function Reward({ reward, compact = false }) {
  return (
    <span className={`inline-flex items-center gap-3 ${compact ? 'text-xs' : 'text-sm'} text-white`}>
      <span className="inline-flex items-center gap-1"><GameIcon name="coin" size={compact ? 13 : 16} tone="gold" />{t('kingdom.gold', { n: reward.gold })}</span>
      {reward.cards > 0 && (
        <span className="inline-flex items-center gap-1"><GameIcon name="cards" size={compact ? 13 : 16} tone="silver" />{t('kingdom.cards', { count: reward.cards })}</span>
      )}
    </span>
  );
}

function Tooltip({ territory, cell }) {
  return (
    <div className="min-w-[180px] rounded-lg border border-fantasy-border bg-black/85 px-3 py-2 shadow-xl backdrop-blur-sm">
      <div className="font-display text-sm font-bold text-white">{territory.name}</div>
      <FactionBadge owner={territory.owner} />
      <div className="mt-1"><Reward reward={territory.reward} compact /></div>
      <div className="mt-1 font-mono text-[10px] text-fantasy-silver">{t('kingdom.hex', cell)}</div>
    </div>
  );
}

function MapButton({ label, onClick, children, active }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`h-9 min-w-9 px-2 rounded-md border text-sm font-semibold backdrop-blur-sm transition-colors ${active === false ? 'border-fantasy-border bg-black/60 text-fantasy-silver hover:text-white' : 'border-fantasy-gold/50 bg-black/70 text-fantasy-gold-light hover:bg-fantasy-gold/15'}`}
    >
      {children}
    </button>
  );
}

export default function Kingdom() {
  useSeo('kingdom');
  const lang = getLang();
  const [data, setData] = useState(null);
  const [manifest, setManifest] = useState(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState(null); // { id, cell }
  const [showGrid, setShowGrid] = useState(true);
  const [showCoords, setShowCoords] = useState(true);
  const mapRef = useRef(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      territoryService.load(),
      fetch(`${TILE_BASE}/manifest.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))),
    ])
      .then(([d, m]) => { if (alive) { setData(d); setManifest(m); } })
      .catch(() => { if (alive) setError(true); });
    const off = territoryService.subscribe((d) => { if (alive) setData(d); });
    return () => { alive = false; off(); };
  }, []);

  const index = useMemo(() => (data ? indexTerritories(data) : null), [data]);
  const tiles = useMemo(() => (manifest ? { baseUrl: TILE_BASE, manifest } : null), [manifest]);
  const sorted = useMemo(() => (data ? [...data.territories].sort((a, b) => a.name.localeCompare(b.name)) : []), [data]);
  const sel = selected && index ? index.byId.get(selected.id) : null;

  const onSelect = useCallback((id, cell) => setSelected(id ? { id, cell } : null), []);
  const pickFromList = (tr) => {
    setSelected({ id: tr.id, cell: tr.cells[0] });
    mapRef.current?.focus(tr.id);
  };

  const weekLabel = data
    ? new Date(`${data.weekStart}T12:00:00`).toLocaleDateString(lang === 'it' ? 'it-IT' : 'en-GB', { day: 'numeric', month: 'long' })
    : '';

  return (
    <div className="min-h-screen bg-fantasy-darker">
      <Navbar />
      <div className="pt-24 pb-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1500px] mx-auto">
          <header className="flex flex-wrap items-end justify-between gap-4 mb-5">
            <div className="max-w-2xl">
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-fantasy-gold">{t('kingdom.title')}</h1>
              <p className="text-fantasy-silver text-sm mt-2">{t('kingdom.lead')}</p>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] uppercase tracking-widest">
              {territoryService.source === 'mock' && (
                <span className="rounded-full border border-fantasy-border px-3 py-1 text-fantasy-silver" title={t('kingdom.mockHint')}>{t('kingdom.mock')}</span>
              )}
              {manifest?.provisional && (
                <span className="rounded-full border border-fantasy-red/50 px-3 py-1 text-red-300/90">{t('kingdom.provisional')}</span>
              )}
            </div>
          </header>

          <div className="flex flex-col lg:flex-row gap-5">
            {/* ── mappa ── */}
            <div className="relative flex-1 min-w-0 rounded-xl border border-fantasy-gold/25 overflow-hidden h-[62vh] min-h-[360px] lg:h-[calc(100vh-210px)] lg:min-h-[520px] shadow-[0_0_60px_rgba(0,0,0,0.6)]">
              {data && index && tiles ? (
                <>
                  <KingdomMap
                    ref={mapRef}
                    data={data}
                    index={index}
                    tiles={tiles}
                    selectedId={selected?.id ?? null}
                    onSelect={onSelect}
                    showGrid={showGrid}
                    showCoords={showCoords}
                    labels={{ map: t('kingdom.aria'), roledescription: t('kingdom.roledescription') }}
                    renderTooltip={(territory, cell) => <Tooltip territory={territory} cell={cell} />}
                    className="absolute inset-0"
                  />
                  <div className="absolute right-3 top-3 flex flex-col gap-1.5">
                    <MapButton label={t('kingdom.zoomIn')} onClick={() => mapRef.current?.zoomIn()}>+</MapButton>
                    <MapButton label={t('kingdom.zoomOut')} onClick={() => mapRef.current?.zoomOut()}>−</MapButton>
                    <MapButton label={t('kingdom.reset')} onClick={() => mapRef.current?.reset()}>⤢</MapButton>
                  </div>
                  <div className="absolute left-3 bottom-3 flex gap-1.5">
                    <MapButton label={t('kingdom.grid')} active={showGrid} onClick={() => setShowGrid((v) => !v)}>{t('kingdom.grid')}</MapButton>
                    <MapButton label={t('kingdom.coords')} active={showCoords} onClick={() => setShowCoords((v) => !v)}>{t('kingdom.coords')}</MapButton>
                  </div>
                </>
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-fantasy-silver font-display tracking-widest">
                  {error ? t('kingdom.error') : t('kingdom.loading')}
                </div>
              )}
            </div>

            {/* ── pannello ── */}
            <aside className="lg:w-[340px] shrink-0 flex flex-col gap-4">
              <section className="rounded-xl border border-fantasy-border bg-fantasy-card/80 p-4" aria-live="polite">
                {sel ? (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-display text-xl font-bold text-white">{sel.name}</h2>
                      <span className="font-mono text-[11px] text-fantasy-silver mt-1.5">{sel.id}</span>
                    </div>
                    <div className="mt-1"><FactionBadge owner={sel.owner} size="md" /></div>
                    {!sel.owner && <p className="text-xs text-fantasy-silver mt-1">{t('kingdom.contestedHint')}</p>}
                    <div className="mt-4 text-[11px] uppercase tracking-widest text-fantasy-silver">{t('kingdom.reward')}</div>
                    <div className="mt-1"><Reward reward={sel.reward} /></div>
                    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-fantasy-silver">
                      {selected.cell && <span>{t('kingdom.hex', selected.cell)}</span>}
                      <span>{t('kingdom.cells', { n: sel.cells.length })}</span>
                    </div>
                    <button type="button" onClick={() => mapRef.current?.focus(sel.id)} className="mt-4 w-full rounded-md border border-fantasy-gold/50 py-2 text-sm font-semibold text-fantasy-gold-light hover:bg-fantasy-gold/10">
                      {t('kingdom.center')}
                    </button>
                  </>
                ) : (
                  <p className="text-sm text-fantasy-silver">{t('kingdom.select')}</p>
                )}
              </section>

              {index && (
                <section className="rounded-xl border border-fantasy-border bg-fantasy-card/80 p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="font-display text-sm font-bold text-white uppercase tracking-wider">{t('kingdom.balance')}</h2>
                    <span className="text-[11px] text-fantasy-silver">{t('kingdom.week', { date: weekLabel })}</span>
                  </div>
                  <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-black/40">
                    {['cavalieri', 'contested', 'non_morti'].map((k) => (
                      <span key={k} style={{ width: `${(index.totals[k].count / data.territories.length) * 100}%`, background: colorOf(k === 'contested' ? null : k) }} />
                    ))}
                  </div>
                  <ul className="mt-3 space-y-2">
                    {['cavalieri', 'non_morti', 'contested'].map((k) => (
                      <li key={k} className="flex items-center justify-between gap-2">
                        <FactionBadge owner={k === 'contested' ? null : k} />
                        <span className="text-right text-[11px] text-fantasy-silver leading-tight">
                          {t('kingdom.territories', { count: index.totals[k].count })}<br />
                          {t('kingdom.perWeek', { n: index.totals[k].gold })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {data && (
                <section className="rounded-xl border border-fantasy-border bg-fantasy-card/80 p-4">
                  <h2 className="font-display text-sm font-bold text-white uppercase tracking-wider">{t('kingdom.list')}</h2>
                  <ul className="mt-2 max-h-64 lg:max-h-72 overflow-y-auto pr-1 -mr-1">
                    {sorted.map((tr) => (
                      <li key={tr.id}>
                        <button
                          type="button"
                          onClick={() => pickFromList(tr)}
                          className={`w-full flex items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-sm transition-colors ${selected?.id === tr.id ? 'bg-fantasy-gold/15 text-white' : 'text-fantasy-silver hover:bg-white/5 hover:text-white'}`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: colorOf(tr.owner) }} />
                            {tr.name}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] tabular-nums"><GameIcon name="coin" size={11} tone="gold" />{tr.reward.gold}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </aside>
          </div>
          <p className="mt-3 text-[11px] text-fantasy-silver/80">{t('kingdom.help')}</p>
        </div>
      </div>
    </div>
  );
}
