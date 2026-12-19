// Which hostel the hostel pages are working on.
//   Owner:      their own hostel; paths stay as they are (/rooms, /residents/5, ...).
//   Superadmin: inside /admin/hostels/:hostelId/... -> that hostel. The API client sends
//               "X-Hostel-Id" for these URLs, and path() keeps every link inside them.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from './AuthContext.jsx';
import { buildHostelPath, managedHostelIdFromPath } from '../utils/hostelPath';

const HostelContext = createContext({ hostelId: null, hostel: null, error: '', path: (p) => p, reload: () => {} });

export function HostelProvider({ children }) {
  const { profile } = useAuth();
  const location = useLocation();
  const hostelId = profile?.role === 'superadmin' ? managedHostelIdFromPath(location.pathname) : null;

  const [hostel, setHostel] = useState(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    if (!hostelId) return;
    try {
      const res = await api.get(`/admin/hostels/${hostelId}`);
      setHostel(res.data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, [hostelId]);

  useEffect(() => {
    setHostel(null);
    setError('');
    reload();
  }, [reload]);

  const value = useMemo(
    () => ({
      hostelId,
      hostel: hostelId && hostel?.id === hostelId ? hostel : null,
      error: hostelId ? error : '',
      path: (p) => buildHostelPath(hostelId, p),
      reload,
    }),
    [hostelId, hostel, error, reload]
  );

  return <HostelContext.Provider value={value}>{children}</HostelContext.Provider>;
}

export function useHostel() {
  return useContext(HostelContext);
}
