import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  INITIAL_MATCHES,
  INITIAL_TEAMS,
  INITIAL_TOURNAMENT_META,
  INITIAL_VENUES,
  reconcileLegacySchedule,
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

const PUBLIC_SNAPSHOT_KEY = 'pssi_tmg_public_snapshot_v3';
const SYNC_CHANNEL_NAME = 'pssi_tmg_sync_v1';

function computeStateSignature(data: Pick<TournamentStatePayload, 'teams' | 'venues' | 'matches' | 'meta' | 'activities'>): string {
  return JSON.stringify({
    teams: data.teams,
    venues: data.venues,
    matches: data.matches,
    meta: data.meta,
    activities: data.activities || [],
  });
}

function readPublicSnapshot(): TournamentStatePayload | null {
  try {
    const raw = window.localStorage.getItem(PUBLIC_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TournamentStatePayload;
    if (Array.isArray(parsed?.teams) && Array.isArray(parsed?.venues) && Array.isArray(parsed?.matches)) {
      const reconciled = reconcileLegacySchedule(
        parsed.venues,
        parsed.matches,
        parsed.meta || INITIAL_TOURNAMENT_META
      );
      return {
        ...parsed,
        venues: reconciled.venues,
        matches: reconciled.matches,
        meta: reconciled.meta,
      };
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

interface TournamentContextValue {
  isSyncing: boolean;
  loadingData: boolean;
  storagePersistent: boolean;
  storageMode: string;
  teams: Team[];
  venues: Venue[];
  matches: Match[];
  meta: TournamentMeta;
  activities: ActivityLog[];
  toasts: ToastItem[];
  resetModalOpen: boolean;
  setResetModalOpen: (open: boolean) => void;
  showToast: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;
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
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const [dbTeams, setDbTeams] = useState<Team[]>(INITIAL_TEAMS);
  const [dbVenues, setDbVenues] = useState<Venue[]>(INITIAL_VENUES);
  const [dbMatches, setDbMatches] = useState<Match[]>(INITIAL_MATCHES);
  const [dbMeta, setDbMeta] = useState<TournamentMeta>(INITIAL_TOURNAMENT_META);
  const [activities, setActivities] = useState<ActivityLog[]>([]);

  const [loadingData, setLoadingData] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [storagePersistent, setStoragePersistent] = useState(true);
  const [storageMode, setStorageMode] = useState('sqlite');
  const storagePersistentRef = useRef(true);
  storagePersistentRef.current = storagePersistent;
  const ephemeralNeedsHydrateRef = useRef(false);
  const isSyncingRef = useRef(false);
  const mutationEpochRef = useRef(0);
  const lastSignatureRef = useRef<string>('');
  const syncChannelRef = useRef<BroadcastChannel | null>(null);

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

  const applyServerState = useCallback(
    (data: TournamentStatePayload, saveSnapshot = false, broadcast = false) => {
      if (typeof data.storagePersistent === 'boolean') {
        setStoragePersistent(data.storagePersistent);
        storagePersistentRef.current = data.storagePersistent;
      }
      if (typeof data.storageMode === 'string') {
        setStorageMode(data.storageMode);
      }

      const nextSig = computeStateSignature(data);
      if (nextSig !== lastSignatureRef.current) {
        lastSignatureRef.current = nextSig;
        setDbTeams(data.teams);
        setDbVenues(data.venues);
        setDbMatches(data.matches);
        setDbMeta(data.meta);
        setActivities(data.activities || []);
      }

      if (data.storagePersistent === false) {
        if (saveSnapshot) {
          writePublicSnapshot(data);
          ephemeralNeedsHydrateRef.current = false;
        }
      } else if (data.storagePersistent === true) {
        clearPublicSnapshot();
        ephemeralNeedsHydrateRef.current = false;
      }

      if (broadcast && syncChannelRef.current) {
        try {
          syncChannelRef.current.postMessage({ type: 'STATE_UPDATED', payload: data });
        } catch {
          // Ignore BroadcastChannel post errors
        }
      }
    },
    []
  );

  const fetchTournamentState = useCallback(async () => {
    if (isSyncingRef.current) return;
    const requestEpoch = mutationEpochRef.current;

    try {
      const res = await fetch('/api/tournament/state', {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
        },
      });
      if (!res.ok) return;

      const data = (await res.json().catch(() => null)) as TournamentStatePayload | null;
      if (!data) return;
      // Ignore stale GET responses if a local mutation happened while fetching
      if (requestEpoch !== mutationEpochRef.current || isSyncingRef.current) return;

      if (data.storagePersistent === false && data.isModified === false) {
        const cached = readPublicSnapshot();
        if (cached) {
          setStoragePersistent(false);
          storagePersistentRef.current = false;
          if (typeof data.storageMode === 'string') setStorageMode(data.storageMode);
          ephemeralNeedsHydrateRef.current = true;
          applyServerState({ ...cached, storagePersistent: false, storageMode: data.storageMode }, false, false);

          // Proactively hydrate cold serverless /tmp container
          void fetch('/api/tournament/hydrate', {
            method: 'POST',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cached),
          })
            .then((hRes) => {
              if (hRes.ok) ephemeralNeedsHydrateRef.current = false;
            })
            .catch(() => undefined);
          return;
        }
      }

      applyServerState(data, data.storagePersistent === false && data.isModified === true, false);
    } catch (err) {
      console.warn('Tournament fetch notice:', err);
    } finally {
      setLoadingData(false);
    }
  }, [applyServerState]);

  useEffect(() => {
    void fetchTournamentState();

    // Cross-tab instant synchronization via BroadcastChannel
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        syncChannelRef.current = channel;
        channel.onmessage = (event: MessageEvent<{ type?: string; payload?: TournamentStatePayload }>) => {
          if (event.data?.type === 'STATE_UPDATED' && event.data.payload) {
            mutationEpochRef.current += 1;
            applyServerState(event.data.payload, false, false);
          }
        };
      } catch {
        syncChannelRef.current = null;
      }
    }

    // Re-sync automatically on focus, tab visibility, online recovery, and localStorage events
    const handleSyncTrigger = () => {
      if (document.visibilityState === 'visible') {
        void fetchTournamentState();
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === PUBLIC_SNAPSHOT_KEY && e.newValue) {
        const cached = readPublicSnapshot();
        if (cached) {
          mutationEpochRef.current += 1;
          applyServerState({ ...cached, storagePersistent: storagePersistentRef.current }, false, false);
        }
      }
    };

    window.addEventListener('focus', handleSyncTrigger);
    window.addEventListener('pageshow', handleSyncTrigger);
    window.addEventListener('online', handleSyncTrigger);
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleSyncTrigger);

    // Background polling every 4 seconds when tab is visible so external updates appear automatically
    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !isSyncingRef.current) {
        void fetchTournamentState();
      }
    }, 4000);

    return () => {
      window.clearInterval(pollInterval);
      window.removeEventListener('focus', handleSyncTrigger);
      window.removeEventListener('pageshow', handleSyncTrigger);
      window.removeEventListener('online', handleSyncTrigger);
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleSyncTrigger);
      if (syncChannelRef.current) {
        syncChannelRef.current.close();
        syncChannelRef.current = null;
      }
    };
  }, [applyServerState, fetchTournamentState]);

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

  const mutateApi = useCallback(
    async (
      url: string,
      method: 'POST' | 'PATCH' | 'DELETE',
      body?: unknown,
      successMsg?: string
    ): Promise<boolean> => {
      mutationEpochRef.current += 1;
      isSyncingRef.current = true;
      setIsSyncing(true);
      try {
        // On ephemeral serverless containers without KV/Firestore, restore client snapshot before mutating
        if (!storagePersistentRef.current && ephemeralNeedsHydrateRef.current) {
          const cached = readPublicSnapshot();
          if (cached) {
            await fetch('/api/tournament/hydrate', {
              method: 'POST',
              cache: 'no-store',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(cached),
            }).catch(() => undefined);
          }
          ephemeralNeedsHydrateRef.current = false;
        }

        const res = await fetch(url, {
          method,
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });

        const payload = (await res.json().catch(() => ({}))) as TournamentStatePayload & {
          error?: string;
        };

        if (!res.ok) {
          showToast(payload.error || 'Gagal menyimpan perubahan.', 'error');
          return false;
        }

        if (payload.teams && payload.venues && payload.matches) {
          applyServerState(payload, true, true);
        }
        if (successMsg) {
          showToast(successMsg);
        }
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gangguan koneksi ke server.', 'error');
        return false;
      } finally {
        isSyncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [applyServerState, showToast]
  );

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
    isSyncing,
    loadingData,
    storagePersistent,
    storageMode,
    teams,
    venues,
    matches,
    meta,
    activities,
    toasts,
    resetModalOpen,
    setResetModalOpen,
    showToast,
    dismissToast,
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
