/** fate/online/savedRoom.js — La stanza salvata in questo browser (per rientrare dopo una ricarica o dalla Lobby). */

const RECORD_HOURS = 3;
export const recordKey = (userId) => `aw.fate.room.v1.${userId ?? 'anon'}`;

export function readRecord(userId) {
  try {
    const r = JSON.parse(localStorage.getItem(recordKey(userId)) ?? 'null');
    if (!r?.code || !r.key || Date.now() - r.at > RECORD_HOURS * 3600e3) return null;
    return r;
  } catch { return null; }
}

/** Stanza ancora aperta, oppure null */
export function savedRoom(userId) {
  const r = readRecord(userId);
  return r && !r.closed ? { code: r.code, role: r.role } : null;
}
