/** FriendMatch.jsx — Lobby: gioca con un amico (crea una stanza, entra con un codice, rientra in quella aperta). */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import GameIcon from '../../components/GameIcon';
import { savedRoom } from '../../fate/online/savedRoom';
import { parseCode, takeInvite } from '../../fate/online/code';
import { t } from '../../i18n';

const primary = 'min-h-12 px-5 grid place-items-center rounded-xl bg-gradient-to-r from-fantasy-gold to-fantasy-gold-light text-fantasy-darker font-display font-bold tracking-wide hover:brightness-110 transition';
const ghost = 'min-h-12 px-5 rounded-xl border border-fantasy-gold/50 text-fantasy-gold-light font-display font-bold tracking-wide hover:bg-fantasy-gold/10 transition';

export default function FriendMatch({ userId }) {
  const navigate = useNavigate();
  const [invite] = useState(takeInvite);            // link dell'amico aperto prima di accedere
  const [code, setCode] = useState(invite ?? '');
  const [bad, setBad] = useState(false);
  const open = savedRoom(userId);
  const enter = (e) => {
    e.preventDefault();
    const c = parseCode(code);
    if (c) navigate(`/fate?room=${c}`); else setBad(true);
  };
  return (
    <section className="w-full max-w-2xl rounded-2xl border border-fantasy-gold/35 bg-fantasy-card p-5 sm:p-6 text-center" aria-labelledby="friend-title">
      <h2 id="friend-title" className="font-display font-bold text-white text-xl"><GameIcon name="shield" size={20} className="mr-2" />{t('online.title')}</h2>
      <p className="text-fantasy-silver text-sm mt-1 mb-5">{invite ? t('online.invited', { code: invite }) : t('online.lead')}</p>
      {open && (
        <Link to={`/fate?room=${open.code}`} className={`${primary} mb-4`}>{t('online.resume', { code: open.code })}</Link>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link to="/fate?room=new" className={invite || open ? `${ghost} grid place-items-center` : primary}>{t('online.create')}</Link>
        <form onSubmit={enter} className="flex min-w-0 gap-2">
          <input
            value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setBad(false); }}
            placeholder={t('online.codePlaceholder')} aria-label={t('online.codePlaceholder')} aria-invalid={bad}
            maxLength={9} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
            className={`w-0 min-w-0 flex-1 min-h-12 rounded-xl bg-fantasy-darker border px-3 text-center text-white font-display font-bold tracking-[0.15em] text-base placeholder:tracking-normal placeholder:font-normal placeholder:text-fantasy-silver/70 ${bad ? 'border-red-500' : 'border-fantasy-border focus:border-fantasy-gold'}`}
          />
          <button type="submit" className={ghost}>{t('online.enter')}</button>
        </form>
      </div>
      {bad && <p className="text-red-300 text-sm mt-3" role="alert">{t('online.badCode')}</p>}
      <p className="text-fantasy-silver text-xs mt-4">{t('online.friendly')}</p>
    </section>
  );
}
