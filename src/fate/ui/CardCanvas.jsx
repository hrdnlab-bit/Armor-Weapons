/** fate/ui/CardCanvas.jsx — Copia a schermo della faccia di una carta: dalla tela già dipinta, senza codificare immagini. */
import { useLayoutEffect, useRef } from 'react';

export default function CardCanvas({ source, title, style, className }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c || !source) return;
    c.width = source.width; c.height = source.height;
    c.getContext('2d').drawImage(source, 0, 0);
  }, [source]);
  return <canvas ref={ref} role="img" aria-label={title} className={className} style={style} />;
}
