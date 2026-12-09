import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  INITIAL_MATCHES,
  INITIAL_TEAMS,
  INITIAL_TOURNAMENT_META,
  INITIAL_VENUES,
  resolveBracketMatches,
} from '../data/seedData';
import {
  ActivityLog,
  LeagueId,
  Match,
  Team,
  TournamentMeta,
  Venue,
} from '../types/tournament';

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface TournamentStatePayload {
  teams: Team[];
  venues: Venue[];
  matches: Match[];
  meta: TournamentMeta;
  activities: ActivityLog[];
  storagePersistent?: boolean;
  storageMode?: string;
  isModified?: boolean;
}

const PUBLIC_SNAPSHOT_KEY = 'pssi_tmg_public_snapshot_v1';

function readPublicSnapshot(): TournamentStatePayload | null {
  try {
    const raw = window.localStorage.getItem(PUBLIC_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TournamentStatePayload;
    if (Array.isArray(parsed?.teams) && Array.isArray(parsed?.venues) && Array.isArray(parsed?.matches)) {
      return parsed;
    }
  } catch {
    // Ignore storage read issues
  }
  return null;
}

function writePublicSnapshot(data: TournamentStatePayload): void {
  try {
    window.localStorage.setItem(
      PUBLIC_SNAPSHOT_KEY,
      JSON.stringify({
        teams: data.teams,
        venues: data.venues,
        matches: data.matches,
        meta: data.meta,
        activities: data.activities || [],
      })
    );
  } catch {
    // Ignore storage quota issues
  }
}

function clearPublicSnapshot(): void {
  try {
    window.localStorage.removeItem(PUBLIC_SNAPSHOT_KEY);
  } catch {
    // Ignore
  }
}

interface AuthStatusPayload {
  authenticated: boolean;
  needsSetup: boolean;
  hasCustomPassword: boolean;
  envConfigured: boolean;
}

interface TournamentContextValue {
  authReady: boolean;
  isAdmin: boolean;
  needsAuthSetup: boolean;
  envConfigured: boolean;
  isSyncing: boolean;
  loadingData: boolean;
  teams: Team[];
  venues: Venue[];
  matches: Match[];
  meta: TournamentMeta;
  activities: ActivityLog[];
  toasts: ToastItem[];
  loginModalOpen: boolean;
  setLoginModalOpen: (open: boolean) => void;
  changePasswordModalOpen: boolean;
  setChangePasswordModalOpen: (open: boolean) => void;
  resetModalOpen: boolean;
  setResetModalOpen: (open: boolean) => void;
  showToast: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;
  setupAdminPassword: (password: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithPassword: (password: string) => Promise<{ ok: boolean; error?: string }>;
  changeAdminPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  addTeam: (leagueId: LeagueId, name: string, shortCode?: string) => Promise<void>;
  updateTeam: (
    teamId: string,
    updates: Partial<Pick<Team, 'name' | 'shortCode' | 'seedNumber' | 'drawnSlot'>>
  ) => Promise<void>;
  deleteTeam: (teamId: string) => Promise<void>;
  addVenue: (name: string, district: string, status: Venue['status']) => Promise<void>;
  updateVenue: (
    venueId: string,
    updates: Partial<Pick<Venue, 'name' | 'district' | 'status' | 'order'>>
  ) => Promise<void>;
  deleteVenue: (venueId: string) => Promise<void>;
  applyAutoDrawing: (leagueId: LeagueId, assignments: { teamId: string; slot: number }[]) => Promise<void>;
  assignManualDrawingSlot: (leagueId: LeagueId, teamId: string, slot: number | null) => Promise<void>;
  resetLeagueDrawing: (leagueId: LeagueId) => Promise<void>;
  updateMatch: (matchId: string, updates: Partial<Match>) => Promise<void>;
  addMatch: (match: Omit<Match, 'id' | 'isPublic' | 'updatedAt'>) => Promise<void>;
  deleteMatch: (matchId: string) => Promise<void>;
  addScheduleDate: (isoDate: string) => Promise<void>;
  updateScheduleDate: (oldDate: string, newDate: string) => Promise<void>;
  removeScheduleDate: (isoDate: string) => Promise<void>;
  resetTournamentData: (scope?: 'all' | 'drawing') => Promise<void>;
}

const TournamentContext = createContext<TournamentContextValue | null>(null);

export const TournamentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Admin Bearer session kept strictly in JS memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = adminToken;

  const [authReady, setAuthReady] = useState(false);
  const [needsAuthSetup, setNeedsAuthSetup] = useState(false);
  const [envConfigured, setEnvConfigured] = useState(false);

  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [changePasswordModalOpen, setChangePasswordModalOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const [dbTeams, setDbTeams] = useState<Team[]>(INITIAL_TEAMS);
  const [dbVenues, setDbVenues] = useState<Venue[]>(INITIAL_VENUES);
  const [dbMatches, setDbMatches] = useState<Match[]>(INITIAL_MATCHES);
  const [dbMeta, setDbMeta] = useState<TournamentMeta>(INITIAL_TOURNAMENT_META);
  const [activities, setActivities] = useState<ActivityLog[]>([]);

  const [loadingData, setLoadingData] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const isAdmin = Boolean(adminToken);

  const showToast = useCallback((message: string, type: ToastItem['type'] = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const [storagePersistent, setStoragePersistent] = useState(true);
  const storagePersistentRef = useRef(true);
  storagePersistentRef.current = storagePersistent;
  const ephemeralNeedsHydrateRef = useRef(false);

  const applyServerState = useCallback(
    (data: TournamentStatePayload, saveSnapshot = false) => {
      if (typeof data.storagePersistent === 'boolean') {
        setStoragePersistent(data.storagePersistent);
        storagePersistentRef.current = data.storagePersistent;
      }
      setDbTeams(data.teams);
      setDbVenues(data.venues);
      setDbMatches(data.matches);
      setDbMeta(data.meta);
      setActivities(data.activities || []);

      if (data.storagePersistent === false) {
        if (saveSnapshot) {
          writePublicSnapshot(data);
          ephemeralNeedsHydrateRef.current = false;
        }
      } else if (data.storagePersistent === true) {
        clearPublicSnapshot();
        ephemeralNeedsHydrateRef.current = false;
      }
    },
    []
  );

  const refreshAuthStatus = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (tokenRef.current) {
        headers.Authorization = `Bearer ${tokenRef.current}`;
      }
      const res = await fetch('/api/auth/status', { headers });
      if (res.ok) {
        const status = (await res.json().catch(() => null)) as AuthStatusPayload | null;
        if (status) {
          setNeedsAuthSetup(status.needsSetup);
          setEnvConfigured(status.envConfigured);
          if (!status.authenticated && tokenRef.current) {
            setAdminToken(null);
          }
        }
      }
    } catch (err) {
      console.warn('Auth status notice:', err);
    } finally {
      setAuthReady(true);
    }
  }, []);

  const fetchTournamentState = useCallback(async () => {
    try {
      const res = await fetch('/api/tournament/state');
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as TournamentStatePayload | null;
        if (!data) return;

        if (data.storagePersistent === false && data.isModified === false) {
          const cached = readPublicSnapshot();
          if (cached) {
            setStoragePersistent(false);
            storagePersistentRef.current = false;
            ephemeralNeedsHydrateRef.current = true;
            setDbTeams(cached.teams);
            setDbVenues(cached.venues);
            setDbMatches(cached.matches);
            setDbMeta(cached.meta);
            setActivities(cached.activities || []);
            return;
          }
        }

        applyServerState(data, data.storagePersistent === false && data.isModified === true);
      }
    } catch (err) {
      console.warn('Tournament fetch notice:', err);
    } finally {
      setLoadingData(false);
    }
  }, [applyServerState]);

  useEffect(() => {
    void refreshAuthStatus();
    void fetchTournamentState();
  }, [refreshAuthStatus, fetchTournamentState]);

  useEffect(() => {
    if (loginModalOpen) {
      void refreshAuthStatus();
    }
  }, [loginModalOpen, refreshAuthStatus]);

  const teams = useMemo(() => {
    return [...dbTeams].sort((a, b) => a.seedNumber - b.seedNumber || a.name.localeCompare(b.name));
  }, [dbTeams]);

  const venues = useMemo(() => {
    return [...dbVenues].sort((a, b) => a.order - b.order);
  }, [dbVenues]);

  const matches = useMemo(() => {
    return resolveBracketMatches(dbMatches, teams);
  }, [dbMatches, teams]);

  const meta = dbMeta;

  const requireAdmin = useCallback((): boolean => {
    if (!tokenRef.current) {
      setLoginModalOpen(true);
      showToast('Silakan login Admin terlebih dahulu untuk mengubah data.', 'info');
      return false;
    }
    return true;
  }, [showToast]);

  const mutateApi = useCallback(
    async (
      url: string,
      method: 'POST' | 'PATCH' | 'DELETE',
      body?: unknown,
      successMsg?: string
    ): Promise<boolean> => {
      if (!requireAdmin()) return false;
      setIsSyncing(true);
      try {
        // On ephemeral serverless containers without KV/Firestore, restore client snapshot before mutating
        if (!storagePersistentRef.current && ephemeralNeedsHydrateRef.current) {
          const cached = readPublicSnapshot();
          if (cached) {
            await fetch('/api/tournament/hydrate', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${tokenRef.current}`,
              },
              body: JSON.stringify(cached),
            }).catch(() => undefined);
          }
          ephemeralNeedsHydrateRef.current = false;
        }

        const res = await fetch(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokenRef.current}`,
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });

        const payload = (await res.json().catch(() => ({}))) as TournamentStatePayload & {
          error?: string;
        };

        if (res.status === 401) {
          setAdminToken(null);
          setLoginModalOpen(true);
          showToast(payload.error || 'Sesi Admin berakhir. Silakan login kembali.', 'error');
          return false;
        }

        if (!res.ok) {
          showToast(payload.error || 'Gagal menyimpan perubahan.', 'error');
          return false;
        }

        if (payload.teams && payload.venues && payload.matches) {
          applyServerState(payload, true);
        }
        if (successMsg) {
          showToast(successMsg);
        }
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gangguan koneksi ke server.', 'error');
        return false;
      } finally {
        setIsSyncing(false);
      }
    },
    [requireAdmin, applyServerState, showToast]
  );

  // --- AUTH ACTIONS ---
  const setupAdminPassword = useCallback(
    async (password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        });
        const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
        if (!res.ok || !data.token) {
          const msg = data.error || 'Gagal mengaktifkan password Admin.';
          await refreshAuthStatus();
          showToast(msg, 'error');
          return { ok: false, error: msg };
        }
        setAdminToken(data.token);
        setNeedsAuthSetup(false);
        setLoginModalOpen(false);
        showToast('Password Admin aktif & Anda telah masuk ke mode Admin.');
        await fetchTournamentState();
        return { ok: true };
      } catch {
        const msg = 'Gagal menghubungi server.';
        showToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [showToast, fetchTournamentState, refreshAuthStatus]
  );

  const loginWithPassword = useCallback(
    async (password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        });
        const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
        if (!res.ok || !data.token) {
          const msg = data.error || 'Password Admin salah.';
          await refreshAuthStatus();
          showToast(msg, 'error');
          return { ok: false, error: msg };
        }
        setAdminToken(data.token);
        setLoginModalOpen(false);
        showToast('Berhasil login sebagai Admin PSSI Temanggung.');
        return { ok: true };
      } catch {
        const msg = 'Gagal menghubungi server.';
        showToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [showToast, refreshAuthStatus]
  );

  const changeAdminPassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!requireAdmin()) return { ok: false, error: 'Sesi Admin tidak aktif.' };
      try {
        const res = await fetch('/api/auth/change-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokenRef.current}`,
          },
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          token?: string;
          message?: string;
          error?: string;
        };
        if (!res.ok || !data.token) {
          const msg = data.error || 'Gagal mengubah password Admin.';
          showToast(msg, 'error');
          return { ok: false, error: msg };
        }
        setAdminToken(data.token);
        setChangePasswordModalOpen(false);
        showToast(data.message || 'Password Admin berhasil diubah.');
        await fetchTournamentState();
        return { ok: true };
      } catch {
        const msg = 'Gagal menghubungi server.';
        showToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [requireAdmin, showToast, fetchTournamentState]
  );

  const logout = useCallback(() => {
    setAdminToken(null);
    showToast('Anda telah keluar dari mode Admin.', 'info');
  }, [showToast]);

  // --- TEAM CRUD ---
  const addTeam = useCallback(
    async (leagueId: LeagueId, name: string, shortCode?: string) => {
      await mutateApi(
        '/api/teams',
        'POST',
        { leagueId, name, shortCode },
        `Tim "${name.trim().toUpperCase()}" berhasil ditambahkan.`
      );
    },
    [mutateApi]
  );

  const updateTeam = useCallback(
    async (
      teamId: string,
      updates: Partial<Pick<Team, 'name' | 'shortCode' | 'seedNumber' | 'drawnSlot'>>
    ) => {
      await mutateApi(
        `/api/teams/${encodeURIComponent(teamId)}`,
        'PATCH',
        updates,
        updates.seedNumber !== undefined
          ? `Data & urutan (#${updates.seedNumber}) tim diperbarui.`
          : 'Data tim diperbarui.'
      );
    },
    [mutateApi]
  );

  const deleteTeam = useCallback(
    async (teamId: string) => {
      await mutateApi(
        `/api/teams/${encodeURIComponent(teamId)}`,
        'DELETE',
        undefined,
        'Tim berhasil dihapus & nomor urut disesuaikan.'
      );
    },
    [mutateApi]
  );

  // --- VENUE CRUD ---
  const addVenue = useCallback(
    async (name: string, district: string, status: Venue['status']) => {
      await mutateApi('/api/venues', 'POST', { name, district, status }, `Lapangan "${name}" ditambahkan.`);
    },
    [mutateApi]
  );

  const updateVenue = useCallback(
    async (
      venueId: string,
      updates: Partial<Pick<Venue, 'name' | 'district' | 'status' | 'order'>>
    ) => {
      await mutateApi(
        `/api/venues/${encodeURIComponent(venueId)}`,
        'PATCH',
        updates,
        'Data lapangan diperbarui & disinkronkan ke jadwal.'
      );
    },
    [mutateApi]
  );

  const deleteVenue = useCallback(
    async (venueId: string) => {
      await mutateApi(
        `/api/venues/${encodeURIComponent(venueId)}`,
        'DELETE',
        undefined,
        'Lapangan dihapus & jadwal terkait dialihkan.'
      );
    },
    [mutateApi]
  );

  // --- DRAWING OPERATIONS ---
  const applyAutoDrawing = useCallback(
    async (leagueId: LeagueId, assignments: { teamId: string; slot: number }[]) => {
      await mutateApi(
        `/api/drawing/${leagueId}/auto`,
        'POST',
        { assignments },
        `Drawing ${leagueId.toUpperCase()} berhasil disimpan ke bagan!`
      );
    },
    [mutateApi]
  );

  const assignManualDrawingSlot = useCallback(
    async (leagueId: LeagueId, teamId: string, slot: number | null) => {
      await mutateApi(
        `/api/drawing/${leagueId}/manual`,
        'POST',
        { teamId, slot },
        slot !== null ? `Slot [${slot}] berhasil ditetapkan.` : 'Slot undian dikosongkan.'
      );
    },
    [mutateApi]
  );

  const resetLeagueDrawing = useCallback(
    async (leagueId: LeagueId) => {
      await mutateApi(
        `/api/drawing/${leagueId}/reset`,
        'POST',
        {},
        `Drawing ${leagueId.toUpperCase()} telah direset.`
      );
    },
    [mutateApi]
  );

  // --- MATCH & SCHEDULE CRUD ---
  const updateMatch = useCallback(
    async (matchId: string, updates: Partial<Match>) => {
      await mutateApi(
        `/api/matches/${encodeURIComponent(matchId)}`,
        'PATCH',
        updates,
        'Pertandingan, bagan & jadwal berhasil diperbarui.'
      );
    },
    [mutateApi]
  );

  const addMatch = useCallback(
    async (matchInput: Omit<Match, 'id' | 'isPublic' | 'updatedAt'>) => {
      await mutateApi(
        '/api/matches',
        'POST',
        matchInput,
        'Pertandingan baru ditambahkan ke bagan, jadwal & lapangan.'
      );
    },
    [mutateApi]
  );

  const deleteMatch = useCallback(
    async (matchId: string) => {
      await mutateApi(
        `/api/matches/${encodeURIComponent(matchId)}`,
        'DELETE',
        undefined,
        'Pertandingan dihapus dari bagan & jadwal.'
      );
    },
    [mutateApi]
  );

  const addScheduleDate = useCallback(
    async (isoDate: string) => {
      await mutateApi('/api/schedule/dates', 'POST', { isoDate }, 'Kolom tanggal ditambahkan.');
    },
    [mutateApi]
  );

  const updateScheduleDate = useCallback(
    async (oldDate: string, newDate: string) => {
      await mutateApi(
        '/api/schedule/dates',
        'PATCH',
        { oldDate, newDate },
        'Tanggal jadwal diperbarui & disinkronkan ke bagan.'
      );
    },
    [mutateApi]
  );

  const removeScheduleDate = useCallback(
    async (isoDate: string) => {
      await mutateApi(
        `/api/schedule/dates/${encodeURIComponent(isoDate)}`,
        'DELETE',
        undefined,
        'Kolom tanggal dihapus dari matriks.'
      );
    },
    [mutateApi]
  );

  const resetTournamentData = useCallback(
    async (scope: 'all' | 'drawing' = 'all') => {
      const ok = await mutateApi(
        '/api/tournament/reset',
        'POST',
        { scope },
        scope === 'drawing'
          ? 'Hasil drawing & skor berhasil direset.'
          : 'Seluruh data turnamen berhasil dikembalikan ke data awal 2026.'
      );
      if (ok) {
        setResetModalOpen(false);
      }
    },
    [mutateApi]
  );

  const value: TournamentContextValue = {
    authReady,
    isAdmin,
    needsAuthSetup,
    envConfigured,
    isSyncing,
    loadingData,
    teams,
    venues,
    matches,
    meta,
    activities,
    toasts,
    loginModalOpen,
    setLoginModalOpen,
    changePasswordModalOpen,
    setChangePasswordModalOpen,
    resetModalOpen,
    setResetModalOpen,
    showToast,
    dismissToast,
    setupAdminPassword,
    loginWithPassword,
    changeAdminPassword,
    logout,
    addTeam,
    updateTeam,
    deleteTeam,
    addVenue,
    updateVenue,
    deleteVenue,
    applyAutoDrawing,
    assignManualDrawingSlot,
    resetLeagueDrawing,
    updateMatch,
    addMatch,
    deleteMatch,
    addScheduleDate,
    updateScheduleDate,
    removeScheduleDate,
    resetTournamentData,
  };

  return <TournamentContext.Provider value={value}>{children}</TournamentContext.Provider>;
};

export function useTournamentStore(): TournamentContextValue {
  const ctx = useContext(TournamentContext);
  if (!ctx) throw new Error('useTournamentStore must be used inside TournamentProvider');
  return ctx;
}
