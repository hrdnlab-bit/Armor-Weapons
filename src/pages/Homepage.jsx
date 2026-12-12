/**
 * Homepage.jsx — Pagina d'ingresso.
 * Sezioni: Hero in parallasse · Come si combatte · I 5 tipi di carta · Carte in evidenza ·
 * Modalità di gioco · Il mondo (fazioni) · Gioca ovunque · Chiamata finale.
 * Le animazioni usano GSAP + ScrollTrigger e rispettano "riduci movimento".
 */
import { useEffect } from 'react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import { useAuth } from '../context/AuthContext';
import { useSeo } from '../i18n/Seo';
import { scrollToId } from '../services/smoothScroll';
import Hero from './home/Hero';
import HowToPlay from './home/HowToPlay';
import CardTypes from './home/CardTypes';
import FeaturedCards from './home/FeaturedCards';
import { GameModes, Lore, Platforms, FinalCta } from './home/Sections';
import './home/home.css';

/** Separatore inciso tra le sezioni */
function Divider() {
  return (
    <div className="relative max-w-5xl mx-auto px-8" aria-hidden="true">
      <div className="h-px bg-gradient-to-r from-transparent via-[#c9a84c]/30 to-transparent" />
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rotate-45 border border-[#c9a84c]/50 bg-[#07060a]" />
    </div>
  );
}

export default function Homepage() {
  const { user } = useAuth();
  useSeo('home');

  /* le immagini caricate dopo cambiano le altezze: ScrollTrigger ricalcola */
  useEffect(() => {
    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener('load', refresh);
    const id = setTimeout(refresh, 1200);
    return () => { window.removeEventListener('load', refresh); clearTimeout(id); };
  }, []);

  /* arrivando con #sezione nell'indirizzo, si scorre lì */
  useEffect(() => {
    if (!window.location.hash) return;
    const id = setTimeout(() => scrollToId(window.location.hash.slice(1)), 300);
    return () => clearTimeout(id);
  }, []);

  return (
    <div className="aw-home min-h-screen bg-[#07060a] text-white overflow-x-clip">
      <Navbar />
      <main>
        <Hero user={user} />
        <HowToPlay />
        <Divider />
        <CardTypes />
        <FeaturedCards />
        <Divider />
        <GameModes user={user} />
        <Lore user={user} />
        <Divider />
        <Platforms />
        <FinalCta user={user} />
      </main>
      <Footer />
    </div>
  );
}
