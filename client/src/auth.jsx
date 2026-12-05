import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = still checking

  useEffect(() => {
    api.me().then(setUser).catch(() => setUser(null));
    const onExpired = () => setUser(null);
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  const login = useCallback(async (username, password) => {
    const u = await api.login(username, password);
    setUser(u);
    return u;
  }, []);
  const register = useCallback(async (data) => {
    const u = await api.register(data);
    setUser(u);
    return u;
  }, []);
  const logout = useCallback(async () => {
    await api.logout().catch(() => {});
    setUser(null);
  }, []);

  const role = user?.role;
  const value = {
    user, login, register, logout,
    isAdmin: role === 'admin',
    isStaff: role === 'admin' || role === 'teacher',
    isStudent: role === 'student',
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
