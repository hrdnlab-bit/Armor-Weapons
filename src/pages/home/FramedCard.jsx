/**
 * home/FramedCard.jsx — Carta del catalogo con la cornice vera del gioco (fronte_carta),
 * illustrazione nella finestra e nome nella targa. Inclinazione 3D e riflesso olografico
 * sono guidati da variabili CSS (--rx, --ry, --mx, --my) impostate da chi la contiene.
 *
 * Le zone vengono da fate/scene/cardLayout.js (cornice 1610×2449), qui in percentuale.
 */
import { artUrl } from '../../services/cardArt';
import { useCardArt, ArtImage } from '../../components/CardArt';
import TypeEmblem from '../../components/TypeEmblem';
import { t } from '../../i18n';

const WIN = { left: 176 / 1610, right: 1 - 1436 / 1610, top: 247 / 2449, bottom: 1 - 2260 / 2449 };
const NAME = { left: 460 / 1610, width: (1150 - 460) / 1610, top: 285 / 2449, height: (420 - 285) / 2449 };
const pct = (v) => `${(v * 100).toFixed(2)}%`;

export const RARITY_GLOW = {
  comune: '138,138,154',
  rara: '58,117,216',
  epica: '160,112,224',
  leggendaria: '232,192,80',
};

export default function FramedCard({ card, className = '', eager = false, sizes }) {
  useCardArt(card.catalogId);                 // si aggiorna quando il manifest è pronto
  const url = artUrl(card.catalogId);
  const rarity = card.rarity?.id ?? 'comune';
  const legendary = rarity === 'leggendaria';
  return (
    <div
      className={`aw-card relative select-none ${className}`}
      style={{ aspectRatio: '1610 / 2449', '--glow': RARITY_GLOW[rarity] }}
      role="img"
      aria-label={`${card.name} — ${card.rarity?.label ?? ''} · ${t(`types.${card.type}.one`)}`}
    >
      <div className="aw-card-inner absolute inset-0">
        {/* illustrazione nella finestra della cornice */}
        <div
          className="absolute overflow-hidden"
          style={{ left: pct(WIN.left), right: pct(WIN.right), top: pct(WIN.top), bottom: pct(WIN.bottom), background: '#0b0907' }}
        >
          {/* parallasse sul contenitore, inquadratura (focus/zoom del manifest) sull'immagine */}
          {url && <div className="aw-card-art absolute inset-0"><ArtImage catalogId={card.catalogId} url={url} eager={eager} sizes={sizes} /></div>}
          {/* riflesso olografico: solo le leggendarie, le epiche hanno una lucentezza leggera */}
          <div className={`aw-holo absolute inset-0 pointer-events-none ${legendary ? 'aw-holo-legend' : 'aw-holo-epic'}`} />
          <div className="absolute inset-x-0 bottom-0 h-1/3 pointer-events-none" style={{ background: 'linear-gradient(0deg, rgba(5,4,3,0.85), transparent)' }} />
        </div>
        {/* cornice */}
        <img src="/home/card-frame.webp" alt="" draggable={false} loading={eager ? 'eager' : 'lazy'} decoding="async" className="absolute inset-0 w-full h-full pointer-events-none" />
        {/* nome nella targa */}
        <div
          className="absolute flex items-center justify-center text-center px-1"
          style={{ left: pct(NAME.left), width: pct(NAME.width), top: pct(NAME.top), height: pct(NAME.height) }}
        >
          <span className="aw-card-name font-display font-bold leading-tight text-[#f3e2b8]">{card.name}</span>
        </div>
        {/* tipo e rarità in basso, dentro la finestra */}
        <div className="absolute flex items-center justify-center gap-1.5" style={{ left: pct(WIN.left), right: pct(WIN.right), bottom: `calc(${pct(WIN.bottom)} + 8.5%)` }}>
          <TypeEmblem type={card.type} size={22} decorative />
          <span className="aw-card-meta font-display font-semibold uppercase" style={{ color: `rgb(${RARITY_GLOW[rarity]})` }}>
            {card.rarity?.label}
          </span>
        </div>
      </div>
    </div>
  );
}
