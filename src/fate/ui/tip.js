/**
 * fate/ui/tip.js — Spiegazione del buff o debuff sotto il mouse (o toccato, sul telefono).
 * Uno stato a parte: cambia a ogni movimento del mouse e non deve ridisegnare il resto della partita.
 */
import { create } from 'zustand';

const useTip = create(() => ({ tip: null }));     // { buff, x, y, tap }
export const setTip = (tip) => { if (tip || useTip.getState().tip) useTip.setState({ tip }); };
export default useTip;
