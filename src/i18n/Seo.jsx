/**
 * i18n/Seo.jsx — Titolo, descrizione, lingua e versioni alternative (hreflang) di ogni pagina.
 * <Seo page="home" /> oppure useSeo('collection').
 * Le due lingue stanno sullo stesso indirizzo con ?lang=it / ?lang=en, così i motori di ricerca
 * possono indicizzarle separatamente.
 */
import { useEffect } from 'react';
import { t, getLang, LANGS } from './index';

function meta(attr, key, content) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function link(rel, hreflang, href) {
  const sel = hreflang ? `link[rel="${rel}"][hreflang="${hreflang}"]` : `link[rel="${rel}"]`;
  let el = document.head.querySelector(sel);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    if (hreflang) el.setAttribute('hreflang', hreflang);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function useSeo(page = 'default') {
  useEffect(() => {
    const lang = getLang();
    const title = t(`seo.${page}.title`) === `seo.${page}.title` ? t('seo.default.title') : t(`seo.${page}.title`);
    const descKey = `seo.${page}.description`;
    const description = t(descKey) === descKey ? t('seo.default.description') : t(descKey);
    document.title = title;
    document.documentElement.lang = lang;
    meta('name', 'description', description);
    meta('property', 'og:title', title);
    meta('property', 'og:description', description);
    meta('property', 'og:locale', lang === 'it' ? 'it_IT' : 'en_GB');
    const base = `${window.location.origin}${window.location.pathname}`;
    link('canonical', null, `${base}?lang=${lang}`);
    LANGS.forEach((l) => link('alternate', l, `${base}?lang=${l}`));
    link('alternate', 'x-default', base);
  }, [page]);
}

export default function Seo({ page }) {
  useSeo(page);
  return null;
}
