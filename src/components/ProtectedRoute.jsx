import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { keepInvite } from '../fate/online/code';

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-fantasy-darker">
        <div className="animate-pulse text-fantasy-gold font-display text-2xl">
          Caricamento…
        </div>
      </div>
    );
  }

  if (!user) {
    /* link di un amico aperto senza accesso: dopo il login la Lobby ripropone il codice */
    keepInvite(new URLSearchParams(window.location.search).get('room'));
    return <Navigate to="/login" replace />;
  }

  return children;
}
