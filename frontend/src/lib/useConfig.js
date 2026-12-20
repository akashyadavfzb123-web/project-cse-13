import { useEffect, useState } from 'react';
import { apiRequest } from './api.js';

// GET /api/config once per page load. The values come from backend system.js.
let cached = null;
let pending = null;

export function useConfig() {
  const [config, setConfig] = useState(cached);

  useEffect(() => {
    if (cached) return undefined;
    if (!pending) {
      pending = apiRequest('/api/config', { auth: false }).then((data) => {
        cached = data;
        return data;
      });
      pending.catch(() => {
        pending = null;
      });
    }
    let active = true;
    pending
      .then((data) => {
        if (active) setConfig(data);
      })
      .catch(() => {
        // Upload and forms still work. The backend enforces all limits.
      });
    return () => {
      active = false;
    };
  }, []);

  return config;
}
