import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from './api';

interface MemberUser {
  id: number;
  phone: string;
  nickname: string;
  balance: number;
  points: number;
  tier: string;
}

interface MemberAuthContextType {
  member: MemberUser | null;
  token: string | null;
  login: (phone: string, code: string) => Promise<void>;
  logout: () => void;
  refresh: () => void;
}

const MemberAuthContext = createContext<MemberAuthContextType | null>(null);

export function MemberAuthProvider({ children }: { children: ReactNode }) {
  const [member, setMember] = useState<MemberUser | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('member_token'));

  const fetchMember = () => {
    if (token) {
      api.get('/member-auth/me').then(res => {
        setMember(res.data);
      }).catch(() => {
        localStorage.removeItem('member_token');
        setToken(null);
      });
    }
  };

  useEffect(() => { fetchMember(); }, [token]);

  const login = async (phone: string, code: string) => {
    const res = await api.post('/member-auth/login', { phone, code });
    const t = res.data.token;
    localStorage.setItem('member_token', t);
    setToken(t);
    setMember(res.data.member);
  };

  const logout = () => {
    localStorage.removeItem('member_token');
    setToken(null);
    setMember(null);
  };

  return (
    <MemberAuthContext.Provider value={{ member, token, login, logout, refresh: fetchMember }}>
      {children}
    </MemberAuthContext.Provider>
  );
}

export function useMemberAuth() {
  const ctx = useContext(MemberAuthContext);
  if (!ctx) throw new Error('useMemberAuth must be used within MemberAuthProvider');
  return ctx;
}
