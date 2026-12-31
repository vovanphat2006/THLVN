import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem('sqas_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('sqas_token'));
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [currentSemester, setCurrentSemester] = useState(null);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('sqas_token')));

  const clearSession = useCallback(() => {
    localStorage.removeItem('sqas_token');
    localStorage.removeItem('sqas_user');
    setToken(null);
    setUser(null);
    setUnreadNotifications(0);
    setCurrentSemester(null);
  }, []);

  const refreshMe = useCallback(async () => {
    if (!localStorage.getItem('sqas_token')) {
      setLoading(false);
      return null;
    }
    try {
      const res = await api.get('/auth/me');
      const nextUser = res.data.data.user;
      setUser(nextUser);
      setUnreadNotifications(res.data.data.unreadNotifications || 0);
      setCurrentSemester(res.data.data.currentSemester || null);
      localStorage.setItem('sqas_user', JSON.stringify(nextUser));
      return nextUser;
    } catch {
      clearSession();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshMe();
    const onUnauthorized = () => clearSession();
    window.addEventListener('sqas:unauthorized', onUnauthorized);
    return () => window.removeEventListener('sqas:unauthorized', onUnauthorized);
  }, [refreshMe, clearSession]);

  const login = async (username, password) => {
    const res = await api.post('/auth/login', { username, password });
    const { token: nextToken, user: nextUser } = res.data.data;
    localStorage.setItem('sqas_token', nextToken);
    localStorage.setItem('sqas_user', JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
    await refreshMe();
    return nextUser;
  };

  const logout = async () => {
    try {
      if (token) {
        await api.post('/auth/logout');
      }
    } catch {
      // ignore logout error
    } finally {
      clearSession();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        unreadNotifications,
        currentSemester,
        setUnreadNotifications,
        login,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
