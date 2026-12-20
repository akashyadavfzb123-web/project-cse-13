import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, supabaseConfigured } from '../lib/supabase.js';
import { apiRequest } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);

  // Keep the Supabase session in sync. Login and signup go through the backend.
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      if (!data.session) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'SIGNED_OUT') {
        setSession(null);
        setProfile(null);
        setTenants([]);
        setLoading(false);
      } else if (newSession) {
        setSession(newSession);
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const fetchMe = useCallback(async () => {
    const data = await apiRequest('/api/me');
    setProfile(data.profile);
    setTenants(data.tenants || []);
    return data;
  }, []);

  const userId = session?.user?.id || null;

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    setLoading(true);
    fetchMe()
      .catch(async (err) => {
        if (!active) return;
        setProfile(null);
        setTenants([]);
        if (err.status === 401) await supabase.auth.signOut();
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId, fetchMe]);

  const signUp = useCallback(
    async ({ email, password, full_name }) => {
      const data = await apiRequest('/api/auth/signup', {
        method: 'POST',
        body: { email, password, full_name },
        auth: false,
      });
      if (data.session) {
        await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
        await fetchMe();
      }
      return data;
    },
    [fetchMe],
  );

  const signIn = useCallback(
    async ({ email, password }) => {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        auth: false,
      });
      await supabase.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });
      await fetchMe();
      return data;
    },
    [fetchMe],
  );

  const signOut = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // The local session is cleared below even if the server call fails.
    }
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setTenants([]);
  }, []);

  const updateProfileState = useCallback((nextProfile) => {
    setProfile(nextProfile);
  }, []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user || null,
      profile,
      tenants,
      loading,
      supabaseConfigured,
      signUp,
      signIn,
      signOut,
      refreshMe: fetchMe,
      updateProfileState,
    }),
    [session, profile, tenants, loading, signUp, signIn, signOut, fetchMe, updateProfileState],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
