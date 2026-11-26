import { createContext, useContext, useState, useCallback } from 'react';
import { api } from './api.js';

// Session token is held in sessionStorage (cleared when the tab closes) rather
// than localStorage — a safer default for PHI than a token that lingers on disk
// indefinitely. It is never written to logs.
const KEY = 'pp.session';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(KEY)) || null; } catch { return null; }
  });

  const login = useCallback((token, patient, lookup) => {
    const s = { token, patient, lookup };
    sessionStorage.setItem(KEY, JSON.stringify(s));
    setSession(s);
  }, []);

  const logout = useCallback(async () => {
    try { if (session?.token) await api.logout(session.token); } catch { /* best effort */ }
    sessionStorage.removeItem(KEY);
    setSession(null);
  }, [session]);

  return (
    <AuthContext.Provider value={{ session, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
