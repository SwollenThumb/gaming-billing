import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from './api';

interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: string;
}

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('staff_token'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (token) {
      api.get('/auth/me').then(res => {
        setUser({
          id: res.data.id,
          username: res.data.username,
          displayName: res.data.display_name,
          role: res.data.role,
        });
      }).catch(() => {
        localStorage.removeItem('staff_token');
        setToken(null);
      }).finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [token]);

  const login = async (username: string, password: string) => {
    const res = await api.post('/auth/login', { username, password });
    const t = res.data.token;
    localStorage.setItem('staff_token', t);
    setToken(t);
    setUser({
      id: res.data.user.id,
      username: res.data.user.username,
      displayName: res.data.user.displayName,
      role: res.data.user.role,
    });
  };

  const logout = () => {
    localStorage.removeItem('staff_token');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
