import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { apiRequest } from '../lib/api.js';

const TenantContext = createContext(null);
const STORAGE_KEY = 'campusdrive.activeTenantId';

export function TenantProvider({ children }) {
  const { tenants, refreshMe, session } = useAuth();
  const [storedId, setStoredId] = useState(() => localStorage.getItem(STORAGE_KEY) || '');
  const [usage, setUsage] = useState(null);
  const [usageLoading, setUsageLoading] = useState(false);

  const activeTenant =
    tenants.find((t) => t.id === storedId) || tenants[0] || null;
  const activeTenantId = activeTenant?.id || null;

  // Remember the selected tenant and drop it when the user leaves.
  useEffect(() => {
    if (activeTenantId) {
      if (activeTenantId !== storedId) {
        setStoredId(activeTenantId);
        localStorage.setItem(STORAGE_KEY, activeTenantId);
      }
    } else if (!session && storedId) {
      setStoredId('');
      localStorage.removeItem(STORAGE_KEY);
    }
  }, [activeTenantId, storedId, session]);

  const refreshUsage = useCallback(async () => {
    if (!activeTenantId) {
      setUsage(null);
      return null;
    }
    setUsageLoading(true);
    try {
      const data = await apiRequest(`/api/tenants/${activeTenantId}/usage`);
      setUsage(data.usage);
      return data.usage;
    } finally {
      setUsageLoading(false);
    }
  }, [activeTenantId]);

  useEffect(() => {
    let active = true;
    if (!activeTenantId) {
      setUsage(null);
      return undefined;
    }
    setUsageLoading(true);
    apiRequest(`/api/tenants/${activeTenantId}/usage`)
      .then((data) => {
        if (active) setUsage(data.usage);
      })
      .catch(() => {
        if (active) setUsage(null);
      })
      .finally(() => {
        if (active) setUsageLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTenantId]);

  const setActiveTenant = useCallback((tenantId) => {
    setStoredId(tenantId);
    localStorage.setItem(STORAGE_KEY, tenantId);
  }, []);

  const value = useMemo(
    () => ({
      tenants,
      activeTenant,
      activeTenantId,
      role: activeTenant?.role || null,
      isOwner: activeTenant?.role === 'owner',
      setActiveTenant,
      refreshTenants: refreshMe,
      usage,
      usageLoading,
      refreshUsage,
      setUsage,
    }),
    [tenants, activeTenant, activeTenantId, setActiveTenant, refreshMe, usage, usageLoading, refreshUsage],
  );

  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error('useTenant must be used inside TenantProvider');
  return ctx;
}
