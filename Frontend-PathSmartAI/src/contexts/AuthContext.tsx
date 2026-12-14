import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { api } from '@/lib/api';

interface AuthContextType {
  user: { id?: string; email?: string; name?: string } | null;
  loading: boolean;
  signUp: (name: string, email: string, password: string, confirmPassword: string) => Promise<{ error?: any }>;
  signIn: (email: string, password: string) => Promise<{ error?: any }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<{ id?: string; email?: string; name?: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('auth_token');
    if (token) {
      const storedEmail = localStorage.getItem('auth_email') || undefined;
      const storedName = localStorage.getItem('auth_name') || undefined;
      const storedId = localStorage.getItem('auth_user_id') || undefined;
      setUser({ id: storedId, email: storedEmail, name: storedName });
    } else {
      setUser(null);
    }
    setLoading(false);
  }, []);

  const signUp = async (name: string, email: string, password: string, confirmPassword: string) => {
    try {
      const res = await api.post('/auth/signup', { name, email, password, confirmPassword });
      const payload = res.data;
      const data = payload?.data || {};
      const userId = data?.user_id;
      const secret = data?.secret_key;
      if (userId) localStorage.setItem('auth_user_id', userId);
      if (secret) localStorage.setItem('secret_key', secret);
      localStorage.setItem('auth_email', email);
      localStorage.setItem('auth_name', name);
      return {};
    } catch (error: any) {
      return { error };
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      const res = await api.post('/auth/login', { email, password });
      const payload = res.data;
      const data = payload?.data || {};
      const token = data?.jwt;
      const userId = data?.user_id;
      const name = data?.full_name;
      const secret = data?.secret_key;
      if (token) {
        localStorage.setItem('auth_token', token);
        localStorage.setItem('auth_email', data?.email || email);
        if (userId) localStorage.setItem('auth_user_id', userId);
        if (name) localStorage.setItem('auth_name', name);
        if (secret) localStorage.setItem('secret_key', secret);
        setUser({ id: userId, email: data?.email || email, name });
        return {};
      }
      return { error: { message: 'Invalid login response' } };
    } catch (error: any) {
      return { error };
    }
  };

  const signOut = async () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_email');
    localStorage.removeItem('auth_name');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, signUp, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
