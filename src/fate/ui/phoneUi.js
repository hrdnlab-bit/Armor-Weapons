/**
 * fate/ui/phoneUi.js — Stato dell'interfaccia del tavolo per telefono (non della partita):
 * la carta aperta a tutto schermo, il cassetto del registro, il menu.
 */
import { create } from 'zustand';

const usePhoneUi = create((set) => ({
  sheet: null,        // { canvas, title, card, slot? } — slot: carta della tua Rastrelliera (si può usare)
  drawer: null,       // 'log' | 'menu' | null
  openedAt: 0,
  openSheet: (sheet) => set({ sheet, drawer: null, openedAt: performance.now() }),
  /* il "clic" che il browser manda dopo il tocco che ha aperto la carta non deve richiuderla */
  closeSheet: (e) => { if (e?.type === 'click' && performance.now() - usePhoneUi.getState().openedAt < 450) return; set({ sheet: null }); },
  openDrawer: (drawer) => set({ drawer, sheet: null }),
  closeDrawer: () => set({ drawer: null }),
}));

export const openCardSheet = (sheet) => usePhoneUi.getState().openSheet(sheet);
export default usePhoneUi;
