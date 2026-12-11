/**
 * campaign/ui/MapOverlay.jsx — Strato della campagna sopra la mappa (coordinate del mondo 7680×4320).
 *
 *  - nebbia sui territori nemici non ancora raggiungibili;
 *  - bordo che pulsa sui territori attaccabili, freccia che rimbalza sul consigliato;
 *  - segnalino di ogni territorio: tipo, pallini della guarnigione, fortificazione;
 *  - onda di conquista: il colore della tua fazione si allarga dal centro del territorio appena preso.
 */
import { memo, useMemo } from 'react';
import { hexToPixel, hexPath, hexKey, hexEdge, DIRS } from '../../kingdom/hex';
import { TERRITORIES } from '../engine';
import { TYPE_ICON, FORT_ICON, PLAYER_COLOR } from './common';
import { TERRITORY_TYPES, enemyOf } from '../config';

const ICON_PATHS = {
  campfire: 'M12 3.2c3 3.4 4.8 5.8 4.8 8.6a4.8 4.8 0 0 1-9.6 0c0-1.9.9-3.3 1.9-4.3 0 1.9 1 2.9 1.9 2.9-.9-2.8 0-5.2 1-7.2z M4.5 20.5l15-3.4 M4.5 17.1l15 3.4',
  swords: 'M4 4l10.2 10.2 M4 4h2.6l9 9 M13 16.6l3.6-3.6 M15.4 15.4L20 20 M20 4L9.8 14.2 M20 4h-2.6l-9 9 M11 16.6L7.4 13 M8.6 15.4L4 20',
  tower: 'M7.6 21V9.4h8.8V21z M6.6 9.4V4.6h2.2v2h2.1v-2h2.2v2h2.1v-2h2.2v4.8 M10.8 21v-4.2h2.4V21 M11 12h2',
  crown: 'M4 17.5L5.4 8l4.2 4.2L12 5.6l2.4 6.6L18.6 8 20 17.5z M4 20.5h16',
  forge: 'M3.5 13.5h12.5c0 2.2-1.8 3.4-4.2 3.6V19h3v1.8H7.2V19h3v-1.9c-3.2-.3-5.4-1.6-6.7-3.6z M14.2 3.2l4.6 4.6-2.1 2.1-4.6-4.6z M14.8 8.5l-4.4 4.4',
  chapel: 'M12 2.6v4.2 M10.2 4.4h3.6 M5.8 21v-9.6L12 7.2l6.2 4.2V21z M10.2 21v-4.8a1.8 1.8 0 0 1 3.6 0V21',
  stall: 'M3.6 9.4l2.2-5h12.4l2.2 5z M5.2 11.6V20h13.6v-8.4 M9.6 20v-5h4.8v5',
};

const CSS = `
@keyframes cmp-pulse { 0%,100% { stroke-opacity: .95 } 50% { stroke-opacity: .35 } }
@keyframes cmp-glow { 0%,100% { fill-opacity: .10 } 50% { fill-opacity: .26 } }
@keyframes cmp-bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-38px) } }
.cmp-attack { animation: cmp-pulse 1.6s ease-in-out infinite; }
.cmp-attack-fill { animation: cmp-glow 1.6s ease-in-out infinite; }
.cmp-bob { animation: cmp-bob 1.1s ease-in-out infinite; transform-box: fill-box; }
@media (prefers-reduced-motion: reduce) { .cmp-attack, .cmp-attack-fill, .cmp-bob { animation: none; } }
`;

function cellsPath(t, hexSize) {
  return t.cells.map((c) => { const p = hexToPixel(c.q, c.r, hexSize); return hexPath(p.x, p.y, hexSize); }).join('');
}
function outline(t, byCell, hexSize) {
  let d = '';
  for (const c of t.cells) {
    const p = hexToPixel(c.q, c.r, hexSize);
    for (let k = 0; k < 6; k++) {
      if (byCell.get(hexKey(c.q + DIRS[k].q, c.r + DIRS[k].r)) === t.id) continue;
      const [a, b] = hexEdge(p.x, p.y, hexSize, k);
      d += `M${a.x.toFixed(0)} ${a.y.toFixed(0)}L${b.x.toFixed(0)} ${b.y.toFixed(0)}`;
    }
  }
  return d;
}

function Icon({ name, x, y, size, color }) {
  const k = size / 24;
  return (
    <path
      d={ICON_PATHS[name]} transform={`translate(${x - size / 2} ${y - size / 2}) scale(${k})`}
      fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"
    />
  );
}

const MapOverlay = memo(function MapOverlay({ world, hexSize, campaign, attackableIds, recommendedId, waveId, selectedId }) {
  const geo = useMemo(() => {
    const byCell = new Map();
    for (const t of TERRITORIES) for (const c of t.cells) byCell.set(hexKey(c.q, c.r), t.id);
    const out = {};
    for (const t of TERRITORIES) out[t.id] = { fill: cellsPath(t, hexSize), outline: outline(t, byCell, hexSize) };
    return out;
  }, [hexSize]);

  const s = campaign;
  const mine = PLAYER_COLOR[s.faction];
  const theirs = PLAYER_COLOR[enemyOf(s.faction)];
  const attackSet = new Set(attackableIds);

  return (
    <svg className="absolute left-0 top-0 overflow-hidden pointer-events-none" width={world.width} height={world.height} viewBox={`0 0 ${world.width} ${world.height}`} aria-hidden="true">
      <style>{CSS}</style>
      <defs>
        {waveId && (
          <clipPath id="cmp-wave-clip"><path d={geo[waveId].fill} /></clipPath>
        )}
      </defs>

      {/* nebbia sui territori lontani */}
      {TERRITORIES.filter((t) => !s.owned[t.id] && !attackSet.has(t.id)).map((t) => (
        <path key={`fog-${t.id}`} d={geo[t.id].fill} fill="#07050a" fillOpacity={0.24} />
      ))}
      {/* i tuoi territori: colore pieno della fazione */}
      {TERRITORIES.filter((t) => s.owned[t.id] && t.id !== waveId).map((t) => (
        <path key={`own-${t.id}`} d={geo[t.id].fill} fill={mine} fillOpacity={0.22} />
      ))}
      {/* attaccabili */}
      {attackableIds.map((id) => (
        <g key={`atk-${id}`}>
          <path d={geo[id].fill} fill={theirs} className="cmp-attack-fill" />
          <path d={geo[id].outline} fill="none" stroke="#ffd98a" strokeWidth={14} strokeLinecap="round" className="cmp-attack" />
        </g>
      ))}
      {/* onda di conquista */}
      {waveId && (() => {
        const t = TERRITORIES.find((x) => x.id === waveId);
        return (
          <g clipPath="url(#cmp-wave-clip)">
            <circle cx={t.center.x} cy={t.center.y} r="0" fill={mine} fillOpacity="0.5">
              <animate attributeName="r" from="0" to="1400" dur="1.6s" fill="freeze" />
              <animate attributeName="fill-opacity" values="0.75;0.5;0.22" dur="3s" fill="freeze" />
            </circle>
          </g>
        );
      })()}

      {/* segnalini */}
      {TERRITORIES.map((t) => {
        const owned = !!s.owned[t.id];
        const total = TERRITORY_TYPES[t.type].garrison;
        const left = owned ? 0 : s.garrison[t.id] ?? total;
        const cx = t.center.x;
        const cy = t.center.y - 135;
        const r = 62;
        const ring = owned ? mine : attackSet.has(t.id) ? '#ffd98a' : '#8a7a68';
        const fort = s.forts[t.id];
        return (
          <g key={`mk-${t.id}`} opacity={owned || attackSet.has(t.id) ? 1 : 0.75}>
            <circle cx={cx} cy={cy} r={r} fill="#120d09" fillOpacity={0.88} stroke={ring} strokeWidth={t.id === selectedId ? 12 : 7} />
            <Icon name={TYPE_ICON[t.type]} x={cx} y={cy} size={80} color={owned ? mine : '#efe0bf'} />
            {!owned && Array.from({ length: total }, (_, i) => {
              const px = cx + (i - (total - 1) / 2) * 44;
              return <circle key={i} cx={px} cy={cy + r + 30} r={16} stroke="#e8c46a" strokeWidth={5} fill={i < left ? '#c2453b' : '#120d09'} />;
            })}
            {fort && (
              <g>
                <circle cx={cx + r} cy={cy - r + 10} r={34} fill="#1d2a1c" stroke={mine} strokeWidth={5} />
                <Icon name={FORT_ICON[fort]} x={cx + r} y={cy - r + 10} size={44} color="#e8f2d0" />
              </g>
            )}
          </g>
        );
      })}

      {/* freccia sul consigliato */}
      {recommendedId && (() => {
        const t = TERRITORIES.find((x) => x.id === recommendedId);
        const x = t.center.x;
        const y = t.center.y - 330;
        return (
          <g className="cmp-bob">
            <path d={`M${x - 46} ${y - 70}h92v70h52l-98 96-98-96h52z`} fill="#f3c65a" stroke="#2a1606" strokeWidth={10} strokeLinejoin="round" />
          </g>
        );
      })()}
    </svg>
  );
});

export default MapOverlay;
