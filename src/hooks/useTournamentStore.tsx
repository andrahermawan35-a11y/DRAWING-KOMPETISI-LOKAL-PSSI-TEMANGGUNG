import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase/client';
import {
  INITIAL_MATCHES,
  INITIAL_TEAMS,
  INITIAL_TOURNAMENT_META,
  INITIAL_VENUES,
  makeShortCode,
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

interface TournamentContextValue {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  isSyncing: boolean;
  isSeededInDb: boolean;
  loadingData: boolean;
  teams: Team[];
  venues: Venue[];
  matches: Match[];
  meta: TournamentMeta;
  activities: ActivityLog[];
  toasts: ToastItem[];
  loginModalOpen: boolean;
  setLoginModalOpen: (open: boolean) => void;
  showToast: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  syncSeedToFirestore: () => Promise<void>;
  addTeam: (leagueId: LeagueId, name: string, shortCode?: string) => Promise<void>;
  updateTeam: (teamId: string, updates: Partial<Pick<Team, 'name' | 'shortCode' | 'seedNumber' | 'drawnSlot'>>) => Promise<void>;
  deleteTeam: (teamId: string) => Promise<void>;
  addVenue: (name: string, district: string, status: Venue['status']) => Promise<void>;
  updateVenue: (venueId: string, updates: Partial<Pick<Venue, 'name' | 'district' | 'status' | 'order'>>) => Promise<void>;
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
}

const TournamentContext = createContext<TournamentContextValue | null>(null);

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export const TournamentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  const [dbTeams, setDbTeams] = useState<Team[]>([]);
  const [dbVenues, setDbVenues] = useState<Venue[]>([]);
  const [dbMatches, setDbMatches] = useState<Match[]>([]);
  const [dbMeta, setDbMeta] = useState<TournamentMeta | null>(null);
  const [activities, setActivities] = useState<ActivityLog[]>([]);

  const [loadingData, setLoadingData] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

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

  // 1. Auth Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser && currentUser.emailVerified) {
        if (currentUser.email === BOOTSTRAPPED_ADMIN_EMAIL) {
          setIsAdminDoc(true);
        } else {
          try {
            const snap = await getDoc(doc(db, 'admins', currentUser.uid));
            setIsAdminDoc(snap.exists() && snap.data()?.role === 'admin');
          } catch {
            setIsAdminDoc(false);
          }
        }
      } else {
        setIsAdminDoc(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      (user.email === BOOTSTRAPPED_ADMIN_EMAIL || isAdminDoc)
  );

  // 2. Public Tournament Firestore Listeners (bounded + scoped with isPublic == true)
  useEffect(() => {
    let loadedCount = 0;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 4) setLoadingData(false);
    };

    const qTeams = query(collection(db, 'teams'), where('isPublic', '==', true), limit(150));
    const unsubTeams = onSnapshot(
      qTeams,
      (snap) => {
        const list: Team[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<Team, 'id'>),
          id: d.id,
        }));
        setDbTeams(list);
        markLoaded();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'teams');
      }
    );

    const qVenues = query(collection(db, 'venues'), where('isPublic', '==', true), limit(50));
    const unsubVenues = onSnapshot(
      qVenues,
      (snap) => {
        const list: Venue[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<Venue, 'id'>),
          id: d.id,
        }));
        setDbVenues(list);
        markLoaded();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'venues');
      }
    );

    const qMatches = query(collection(db, 'matches'), where('isPublic', '==', true), limit(150));
    const unsubMatches = onSnapshot(
      qMatches,
      (snap) => {
        const list: Match[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<Match, 'id'>),
          id: d.id,
        }));
        setDbMatches(list);
        markLoaded();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'matches');
      }
    );

    const qMeta = query(collection(db, 'tournament_meta'), where('isPublic', '==', true), limit(5));
    const unsubMeta = onSnapshot(
      qMeta,
      (snap) => {
        if (!snap.empty) {
          const d = snap.docs[0];
          setDbMeta({ ...(d.data() as Omit<TournamentMeta, 'id'>), id: d.id });
        } else {
          setDbMeta(null);
        }
        markLoaded();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'tournament_meta');
      }
    );

    const qLogs = query(
      collection(db, 'activity_logs'),
      where('isPublic', '==', true),
      orderBy('createdAt', 'desc'),
      limit(12)
    );
    const unsubLogs = onSnapshot(
      qLogs,
      (snap) => {
        const list: ActivityLog[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<ActivityLog, 'id'>),
          id: d.id,
        }));
        setActivities(list);
      },
      (err) => {
        // If composite index is still warming up or missing, fall back silently without crashing UI
        console.warn('Activity logs listener notice:', err);
      }
    );

    return () => {
      unsubTeams();
      unsubVenues();
      unsubMatches();
      unsubMeta();
      unsubLogs();
    };
  }, []);

  const isSeededInDb = Boolean(dbMeta?.seeded) || dbTeams.length > 0;

  // Fallback gracefully to initial 2026 dataset until seeded in Firestore
  const teams = useMemo(() => {
    const raw = isSeededInDb ? dbTeams : INITIAL_TEAMS;
    return [...raw].sort((a, b) => a.seedNumber - b.seedNumber || a.name.localeCompare(b.name));
  }, [isSeededInDb, dbTeams]);

  const venues = useMemo(() => {
    const raw = dbVenues.length > 0 || isSeededInDb ? dbVenues : INITIAL_VENUES;
    return [...raw].sort((a, b) => a.order - b.order);
  }, [dbVenues, isSeededInDb]);

  const matches = useMemo(() => {
    const raw = dbMatches.length > 0 || isSeededInDb ? dbMatches : INITIAL_MATCHES;
    return resolveBracketMatches(raw, teams);
  }, [dbMatches, isSeededInDb, teams]);

  const meta = useMemo(() => {
    return dbMeta ?? INITIAL_TOURNAMENT_META;
  }, [dbMeta]);

  const requireAdmin = useCallback((): boolean => {
    if (!isAdmin) {
      setLoginModalOpen(true);
      showToast('Silakan login sebagai Admin terlebih dahulu untuk menyimpan perubahan.', 'info');
      return false;
    }
    return true;
  }, [isAdmin, showToast]);

  const logActivity = useCallback(async (action: string, leagueId: LeagueId | 'all') => {
    if (!auth.currentUser) return;
    const logId = sanitizeId(`log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
    try {
      await setDoc(doc(db, 'activity_logs', logId), {
        action: action.slice(0, 140),
        leagueId,
        actorUid: auth.currentUser.uid,
        isPublic: true,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Activity log skipped:', err);
    }
  }, []);

  // Seeds initial data into Firestore if not yet persisted
  const ensureSeeded = useCallback(async (): Promise<{
    currentTeams: Team[];
    currentVenues: Venue[];
    currentMatches: Match[];
    currentMeta: TournamentMeta;
  }> => {
    if (isSeededInDb) {
      return {
        currentTeams: teams,
        currentVenues: venues,
        currentMatches: matches,
        currentMeta: meta,
      };
    }

    const batch = writeBatch(db);
    INITIAL_TEAMS.forEach((t) => {
      batch.set(doc(db, 'teams', t.id), {
        leagueId: t.leagueId,
        name: t.name.slice(0, 80),
        shortCode: t.shortCode.slice(0, 10),
        seedNumber: t.seedNumber,
        drawnSlot: t.drawnSlot,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
    });

    INITIAL_VENUES.forEach((v) => {
      batch.set(doc(db, 'venues', v.id), {
        order: v.order,
        name: v.name.slice(0, 80),
        district: v.district.slice(0, 80),
        status: v.status,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
    });

    INITIAL_MATCHES.forEach((m) => {
      batch.set(doc(db, 'matches', m.id), {
        leagueId: m.leagueId,
        roundKey: m.roundKey,
        roundLabel: m.roundLabel.slice(0, 50),
        matchCode: m.matchCode.slice(0, 20),
        order: m.order,
        homeSourceType: m.homeSourceType,
        homeSlot: m.homeSlot,
        homeFromMatch: m.homeFromMatch,
        homeTeamId: m.homeTeamId,
        homeTeamName: m.homeTeamName.slice(0, 80),
        awaySourceType: m.awaySourceType,
        awaySlot: m.awaySlot,
        awayFromMatch: m.awayFromMatch,
        awayTeamId: m.awayTeamId,
        awayTeamName: m.awayTeamName.slice(0, 80),
        date: m.date,
        time: m.time.slice(0, 16),
        venueId: m.venueId,
        venueName: m.venueName.slice(0, 80),
        homeScore: m.homeScore,
        awayScore: m.awayScore,
        winnerSide: m.winnerSide,
        status: m.status,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
    });

    batch.set(doc(db, 'tournament_meta', INITIAL_TOURNAMENT_META.id), {
      title: INITIAL_TOURNAMENT_META.title,
      season: INITIAL_TOURNAMENT_META.season,
      scheduleDates: INITIAL_TOURNAMENT_META.scheduleDates,
      seeded: true,
      isPublic: true,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'batch_seed');
    }

    return {
      currentTeams: INITIAL_TEAMS,
      currentVenues: INITIAL_VENUES,
      currentMatches: INITIAL_MATCHES,
      currentMeta: { ...INITIAL_TOURNAMENT_META, seeded: true },
    };
  }, [isSeededInDb, teams, venues, matches, meta]);

  const syncSeedToFirestore = useCallback(async () => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      await ensureSeeded();
      await logActivity('Sinkronisasi awal data turnamen PSSI Temanggung 2026 ke database.', 'all');
      showToast('Data turnamen berhasil disinkronkan ke database.');
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  const loginWithGoogle = useCallback(async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user.email === BOOTSTRAPPED_ADMIN_EMAIL) {
        showToast(`Selamat datang, Admin (${cred.user.email})`);
        setLoginModalOpen(false);
      } else {
        const snap = await getDoc(doc(db, 'admins', cred.user.uid));
        if (snap.exists() && snap.data()?.role === 'admin') {
          setIsAdminDoc(true);
          showToast(`Selamat datang, Admin (${cred.user.email})`);
          setLoginModalOpen(false);
        } else {
          showToast('Akun login berhasil, namun email ini tidak memiliki izin Admin edit.', 'info');
          setLoginModalOpen(false);
        }
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Gagal login Google';
      showToast(msg, 'error');
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setIsAdminDoc(false);
    showToast('Anda telah keluar dari mode Admin.', 'info');
  }, [showToast]);

  // Helper to commit resolved matches after team or match updates
  const commitResolvedMatches = async (updatedMatches: Match[], updatedTeams: Team[]) => {
    const resolved = resolveBracketMatches(updatedMatches, updatedTeams);
    const batch = writeBatch(db);
    resolved.forEach((m) => {
      batch.set(doc(db, 'matches', m.id), {
        leagueId: m.leagueId,
        roundKey: m.roundKey,
        roundLabel: m.roundLabel.slice(0, 50),
        matchCode: m.matchCode.slice(0, 20),
        order: m.order,
        homeSourceType: m.homeSourceType,
        homeSlot: m.homeSlot,
        homeFromMatch: m.homeFromMatch,
        homeTeamId: m.homeTeamId,
        homeTeamName: m.homeTeamName.slice(0, 80),
        awaySourceType: m.awaySourceType,
        awaySlot: m.awaySlot,
        awayFromMatch: m.awayFromMatch,
        awayTeamId: m.awayTeamId,
        awayTeamName: m.awayTeamName.slice(0, 80),
        date: m.date,
        time: m.time.slice(0, 16),
        venueId: m.venueId,
        venueName: m.venueName.slice(0, 80),
        homeScore: m.homeScore,
        awayScore: m.awayScore,
        winnerSide: m.winnerSide,
        status: m.status,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  };

  // --- TEAM CRUD ---
  const addTeam = useCallback(async (leagueId: LeagueId, name: string, shortCode?: string) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      const { currentTeams } = await ensureSeeded();
      const leagueTeams = currentTeams.filter((t) => t.leagueId === leagueId);
      const nextSeed = leagueTeams.reduce((max, t) => Math.max(max, t.seedNumber), 0) + 1;
      const cleanName = name.trim().slice(0, 80);
      const cleanCode = (shortCode?.trim() || makeShortCode(cleanName)).slice(0, 10).toUpperCase();
      const id = sanitizeId(`${leagueId}_t_${Date.now()}`);

      await setDoc(doc(db, 'teams', id), {
        leagueId,
        name: cleanName,
        shortCode: cleanCode,
        seedNumber: nextSeed,
        drawnSlot: null,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });

      await logActivity(`Menambahkan tim "${cleanName}" ke ${leagueId.toUpperCase()}.`, leagueId);
      showToast(`Tim "${cleanName}" berhasil ditambahkan.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'teams');
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  const updateTeam = useCallback(async (
    teamId: string,
    updates: Partial<Pick<Team, 'name' | 'shortCode' | 'seedNumber' | 'drawnSlot'>>
  ) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      const { currentTeams, currentMatches } = await ensureSeeded();
      const target = currentTeams.find((t) => t.id === teamId);
      if (!target) return;

      const nextName = (updates.name ?? target.name).trim().slice(0, 80);
      const nextCode = (updates.shortCode ?? target.shortCode).trim().slice(0, 10).toUpperCase();
      const nextSlot = updates.drawnSlot !== undefined ? updates.drawnSlot : target.drawnSlot;

      // Reorder seedNumber across the league when seedNumber changes
      const leagueOrdered = currentTeams
        .filter((t) => t.leagueId === target.leagueId)
        .sort((a, b) => a.seedNumber - b.seedNumber || a.name.localeCompare(b.name));

      const withoutTarget = leagueOrdered.filter((t) => t.id !== teamId);
      const desiredOrder =
        updates.seedNumber !== undefined
          ? Math.max(1, Math.min(leagueOrdered.length, Math.round(updates.seedNumber)))
          : target.seedNumber;

      const updatedTarget: Team = {
        ...target,
        name: nextName,
        shortCode: nextCode,
        drawnSlot: nextSlot,
      };

      const insertIdx = Math.max(0, Math.min(withoutTarget.length, desiredOrder - 1));
      withoutTarget.splice(insertIdx, 0, updatedTarget);

      const reindexedLeagueTeams = withoutTarget.map((t, idx) => ({
        ...t,
        seedNumber: idx + 1,
      }));

      const batch = writeBatch(db);
      reindexedLeagueTeams.forEach((t) => {
        const prev = currentTeams.find((p) => p.id === t.id);
        if (
          t.id === teamId ||
          !prev ||
          prev.seedNumber !== t.seedNumber ||
          prev.name !== t.name ||
          prev.shortCode !== t.shortCode
        ) {
          batch.set(doc(db, 'teams', t.id), {
            leagueId: t.leagueId,
            name: t.name.slice(0, 80),
            shortCode: t.shortCode.slice(0, 10),
            seedNumber: t.seedNumber,
            drawnSlot: t.drawnSlot,
            isPublic: true,
            updatedAt: serverTimestamp(),
          });
        }
      });
      await batch.commit();

      const reindexedMap = new Map(reindexedLeagueTeams.map((t) => [t.id, t]));
      const updatedTeams = currentTeams.map((t) => reindexedMap.get(t.id) ?? t);

      await commitResolvedMatches(currentMatches, updatedTeams);
      await logActivity(`Memperbarui data & urutan (#${desiredOrder}) tim "${nextName}".`, target.leagueId);
      showToast(`Tim "${nextName}" diperbarui (Urutan #${desiredOrder}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `teams/${teamId}`);
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  const deleteTeam = useCallback(async (teamId: string) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      const { currentTeams, currentMatches } = await ensureSeeded();
      const target = currentTeams.find((t) => t.id === teamId);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'teams', teamId));

      let updatedTeams = currentTeams.filter((t) => t.id !== teamId);
      if (target) {
        const remainingLeague = updatedTeams
          .filter((t) => t.leagueId === target.leagueId)
          .sort((a, b) => a.seedNumber - b.seedNumber || a.name.localeCompare(b.name))
          .map((t, idx) => ({ ...t, seedNumber: idx + 1 }));

        remainingLeague.forEach((t) => {
          batch.set(doc(db, 'teams', t.id), {
            leagueId: t.leagueId,
            name: t.name.slice(0, 80),
            shortCode: t.shortCode.slice(0, 10),
            seedNumber: t.seedNumber,
            drawnSlot: t.drawnSlot,
            isPublic: true,
            updatedAt: serverTimestamp(),
          });
        });

        const map = new Map(remainingLeague.map((t) => [t.id, t]));
        updatedTeams = updatedTeams.map((t) => map.get(t.id) ?? t);
      }

      await batch.commit();
      await commitResolvedMatches(currentMatches, updatedTeams);
      if (target) {
        await logActivity(`Menghapus tim "${target.name}" dari ${target.leagueId.toUpperCase()}.`, target.leagueId);
      }
      showToast('Tim berhasil dihapus & nomor urut disesuaikan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `teams/${teamId}`);
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  // --- VENUE CRUD ---
  const addVenue = useCallback(async (name: string, district: string, status: Venue['status']) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      const { currentVenues } = await ensureSeeded();
      const nextOrder = currentVenues.reduce((max, v) => Math.max(max, v.order), 0) + 1;
      const cleanName = name.trim().slice(0, 80);
      const cleanDistrict = district.trim().slice(0, 80);
      const id = sanitizeId(`v_${Date.now()}`);
      await setDoc(doc(db, 'venues', id), {
        order: nextOrder,
        name: cleanName,
        district: cleanDistrict,
        status,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
      await logActivity(`Menambahkan lapangan "${cleanName}".`, 'all');
      showToast(`Lapangan "${cleanName}" ditambahkan.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'venues');
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  const updateVenue = useCallback(async (
    venueId: string,
    updates: Partial<Pick<Venue, 'name' | 'district' | 'status' | 'order'>>
  ) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      const { currentVenues, currentMatches } = await ensureSeeded();
      const target = currentVenues.find((v) => v.id === venueId);
      if (!target) return;
      const nextName = (updates.name ?? target.name).trim().slice(0, 80);
      const nextDistrict = (updates.district ?? target.district).trim().slice(0, 80);
      const nextStatus = updates.status ?? target.status;
      const nextOrder = updates.order ?? target.order;

      const batch = writeBatch(db);
      batch.set(doc(db, 'venues', venueId), {
        order: nextOrder,
        name: nextName,
        district: nextDistrict,
        status: nextStatus,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });

      // Sync venueName in linked matches
      currentMatches
        .filter((m) => m.venueId === venueId)
        .forEach((m) => {
          batch.update(doc(db, 'matches', m.id), {
            venueName: nextName,
            updatedAt: serverTimestamp(),
          });
        });

      await batch.commit();
      await logActivity(`Memperbarui lapangan "${nextName}".`, 'all');
      showToast(`Lapangan "${nextName}" diperbarui.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `venues/${venueId}`);
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  const deleteVenue = useCallback(async (venueId: string) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      await ensureSeeded();
      await deleteDoc(doc(db, 'venues', venueId));
      await logActivity('Menghapus data lapangan.', 'all');
      showToast('Lapangan berhasil dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `venues/${venueId}`);
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  // --- DRAWING OPERATIONS ---
  const applyAutoDrawing = useCallback(async (
    leagueId: LeagueId,
    assignments: { teamId: string; slot: number }[]
  ) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      const { currentTeams, currentMatches } = await ensureSeeded();
      const slotByTeam = new Map(assignments.map((a) => [a.teamId, a.slot]));

      const batch = writeBatch(db);
      const updatedTeams = currentTeams.map((t) => {
        if (t.leagueId !== leagueId) return t;
        const slot = slotByTeam.get(t.id) ?? null;
        batch.set(doc(db, 'teams', t.id), {
          leagueId: t.leagueId,
          name: t.name.slice(0, 80),
          shortCode: t.shortCode.slice(0, 10),
          seedNumber: t.seedNumber,
          drawnSlot: slot,
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
        return { ...t, drawnSlot: slot };
      });

      const resolved = resolveBracketMatches(currentMatches, updatedTeams).filter(
        (m) => m.leagueId === leagueId
      );

      resolved.forEach((m) => {
        batch.set(doc(db, 'matches', m.id), {
          leagueId: m.leagueId,
          roundKey: m.roundKey,
          roundLabel: m.roundLabel.slice(0, 50),
          matchCode: m.matchCode.slice(0, 20),
          order: m.order,
          homeSourceType: m.homeSourceType,
          homeSlot: m.homeSlot,
          homeFromMatch: m.homeFromMatch,
          homeTeamId: m.homeTeamId,
          homeTeamName: m.homeTeamName.slice(0, 80),
          awaySourceType: m.awaySourceType,
          awaySlot: m.awaySlot,
          awayFromMatch: m.awayFromMatch,
          awayTeamId: m.awayTeamId,
          awayTeamName: m.awayTeamName.slice(0, 80),
          date: m.date,
          time: m.time.slice(0, 16),
          venueId: m.venueId,
          venueName: m.venueName.slice(0, 80),
          homeScore: m.homeScore,
          awayScore: m.awayScore,
          winnerSide: m.winnerSide,
          status: m.status,
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
      });

      await batch.commit();
      await logActivity(`Drawing otomatis ${leagueId.toUpperCase()} selesai & bagan terisi penuh.`, leagueId);
      showToast(`Drawing ${leagueId.toUpperCase()} berhasil disimpan ke bagan!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'drawing_auto');
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  const assignManualDrawingSlot = useCallback(async (
    leagueId: LeagueId,
    teamId: string,
    slot: number | null
  ) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      const { currentTeams, currentMatches } = await ensureSeeded();
      const batch = writeBatch(db);
      const updatedTeams = currentTeams.map((t) => {
        if (t.leagueId !== leagueId) return t;
        let nextSlot = t.drawnSlot;
        if (t.id === teamId) {
          nextSlot = slot;
        } else if (slot !== null && t.drawnSlot === slot) {
          // Clear previous occupant of that slot
          nextSlot = null;
        }
        if (nextSlot !== t.drawnSlot) {
          batch.set(doc(db, 'teams', t.id), {
            leagueId: t.leagueId,
            name: t.name.slice(0, 80),
            shortCode: t.shortCode.slice(0, 10),
            seedNumber: t.seedNumber,
            drawnSlot: nextSlot,
            isPublic: true,
            updatedAt: serverTimestamp(),
          });
        }
        return { ...t, drawnSlot: nextSlot };
      });

      const resolved = resolveBracketMatches(currentMatches, updatedTeams).filter(
        (m) => m.leagueId === leagueId
      );
      resolved.forEach((m) => {
        batch.set(doc(db, 'matches', m.id), {
          leagueId: m.leagueId,
          roundKey: m.roundKey,
          roundLabel: m.roundLabel.slice(0, 50),
          matchCode: m.matchCode.slice(0, 20),
          order: m.order,
          homeSourceType: m.homeSourceType,
          homeSlot: m.homeSlot,
          homeFromMatch: m.homeFromMatch,
          homeTeamId: m.homeTeamId,
          homeTeamName: m.homeTeamName.slice(0, 80),
          awaySourceType: m.awaySourceType,
          awaySlot: m.awaySlot,
          awayFromMatch: m.awayFromMatch,
          awayTeamId: m.awayTeamId,
          awayTeamName: m.awayTeamName.slice(0, 80),
          date: m.date,
          time: m.time.slice(0, 16),
          venueId: m.venueId,
          venueName: m.venueName.slice(0, 80),
          homeScore: m.homeScore,
          awayScore: m.awayScore,
          winnerSide: m.winnerSide,
          status: m.status,
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
      });

      await batch.commit();
      const team = currentTeams.find((t) => t.id === teamId);
      if (team) {
        await logActivity(
          slot !== null
            ? `Drawing manual: "${team.name}" menempati nomor [${slot}].`
            : `Mengosongkan nomor undian "${team.name}".`,
          leagueId
        );
      }
      showToast(slot !== null ? `Slot [${slot}] berhasil ditetapkan.` : 'Slot undian dikosongkan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'drawing_manual');
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  const resetLeagueDrawing = useCallback(async (leagueId: LeagueId) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      const { currentTeams, currentMatches } = await ensureSeeded();
      const batch = writeBatch(db);

      const updatedTeams = currentTeams.map((t) => {
        if (t.leagueId !== leagueId) return t;
        batch.set(doc(db, 'teams', t.id), {
          leagueId: t.leagueId,
          name: t.name.slice(0, 80),
          shortCode: t.shortCode.slice(0, 10),
          seedNumber: t.seedNumber,
          drawnSlot: null,
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
        return { ...t, drawnSlot: null };
      });

      const updatedMatches = currentMatches.map((m) =>
        m.leagueId === leagueId
          ? {
              ...m,
              homeTeamId: null,
              awayTeamId: null,
              homeScore: null,
              awayScore: null,
              winnerSide: null,
              status: 'scheduled' as const,
            }
          : m
      );

      const resolved = resolveBracketMatches(updatedMatches, updatedTeams).filter(
        (m) => m.leagueId === leagueId
      );

      resolved.forEach((m) => {
        batch.set(doc(db, 'matches', m.id), {
          leagueId: m.leagueId,
          roundKey: m.roundKey,
          roundLabel: m.roundLabel.slice(0, 50),
          matchCode: m.matchCode.slice(0, 20),
          order: m.order,
          homeSourceType: m.homeSourceType,
          homeSlot: m.homeSlot,
          homeFromMatch: m.homeFromMatch,
          homeTeamId: m.homeTeamId,
          homeTeamName: m.homeTeamName.slice(0, 80),
          awaySourceType: m.awaySourceType,
          awaySlot: m.awaySlot,
          awayFromMatch: m.awayFromMatch,
          awayTeamId: m.awayTeamId,
          awayTeamName: m.awayTeamName.slice(0, 80),
          date: m.date,
          time: m.time.slice(0, 16),
          venueId: m.venueId,
          venueName: m.venueName.slice(0, 80),
          homeScore: m.homeScore,
          awayScore: m.awayScore,
          winnerSide: m.winnerSide,
          status: m.status,
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
      });

      await batch.commit();
      await logActivity(`Mereset hasil drawing ${leagueId.toUpperCase()}.`, leagueId);
      showToast(`Drawing ${leagueId.toUpperCase()} telah direset.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'drawing_reset');
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  // --- MATCH & SCHEDULE CRUD ---
  const updateMatch = useCallback(async (matchId: string, updates: Partial<Match>) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      const { currentTeams, currentMatches } = await ensureSeeded();
      const updatedMatches = currentMatches.map((m) =>
        m.id === matchId ? { ...m, ...updates } : m
      );
      await commitResolvedMatches(updatedMatches, currentTeams);
      const target = updatedMatches.find((m) => m.id === matchId);
      if (target) {
        await logActivity(
          `Memperbarui pertandingan ${target.leagueId.toUpperCase()} Match ${target.matchCode}.`,
          target.leagueId
        );
      }
      showToast('Pertandingan & bagan berhasil diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `matches/${matchId}`);
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  const addMatch = useCallback(async (matchInput: Omit<Match, 'id' | 'isPublic' | 'updatedAt'>) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      const { currentTeams, currentMatches } = await ensureSeeded();
      const id = sanitizeId(`${matchInput.leagueId}_${matchInput.roundKey}_${Date.now()}`);
      const newMatch: Match = {
        ...matchInput,
        id,
        isPublic: true,
      };
      await commitResolvedMatches([...currentMatches, newMatch], currentTeams);
      await logActivity(
        `Menambahkan pertandingan baru ${matchInput.leagueId.toUpperCase()} (${matchInput.matchCode}).`,
        matchInput.leagueId
      );
      showToast('Pertandingan baru berhasil ditambahkan ke bagan & jadwal.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'matches');
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  const deleteMatch = useCallback(async (matchId: string) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      await ensureSeeded();
      await deleteDoc(doc(db, 'matches', matchId));
      await logActivity('Menghapus slot pertandingan dari bagan.', 'all');
      showToast('Pertandingan dihapus dari bagan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `matches/${matchId}`);
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  const addScheduleDate = useCallback(async (isoDate: string) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      const { currentMeta } = await ensureSeeded();
      if (currentMeta.scheduleDates.includes(isoDate)) {
        showToast('Tanggal tersebut sudah ada di matriks jadwal.', 'info');
        return;
      }
      const nextDates = [...currentMeta.scheduleDates, isoDate].sort().slice(0, 30);
      await setDoc(doc(db, 'tournament_meta', currentMeta.id), {
        title: currentMeta.title,
        season: currentMeta.season,
        scheduleDates: nextDates,
        seeded: true,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
      await logActivity(`Menambahkan kolom tanggal jadwal ${isoDate}.`, 'all');
      showToast('Kolom tanggal berhasil ditambahkan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'tournament_meta');
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  const updateScheduleDate = useCallback(async (oldDate: string, newDate: string) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      const { currentMeta, currentMatches, currentTeams } = await ensureSeeded();
      const nextDates = Array.from(
        new Set(currentMeta.scheduleDates.map((d) => (d === oldDate ? newDate : d)))
      )
        .sort()
        .slice(0, 30);

      const batch = writeBatch(db);
      batch.set(doc(db, 'tournament_meta', currentMeta.id), {
        title: currentMeta.title,
        season: currentMeta.season,
        scheduleDates: nextDates,
        seeded: true,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });

      const updatedMatches = currentMatches.map((m) =>
        m.date === oldDate ? { ...m, date: newDate } : m
      );
      await batch.commit();
      await commitResolvedMatches(updatedMatches, currentTeams);
      await logActivity(`Mengubah tanggal jadwal ${oldDate} menjadi ${newDate}.`, 'all');
      showToast('Tanggal jadwal diperbarui dan disinkronkan ke bagan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'tournament_meta');
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  const removeScheduleDate = useCallback(async (isoDate: string) => {
    if (!requireAdmin()) return;
    setIsSyncing(true);
    try {
      const { currentMeta } = await ensureSeeded();
      const nextDates = currentMeta.scheduleDates.filter((d) => d !== isoDate);
      if (nextDates.length === 0) {
        showToast('Minimal harus ada 1 kolom tanggal pada jadwal.', 'error');
        return;
      }
      await setDoc(doc(db, 'tournament_meta', currentMeta.id), {
        title: currentMeta.title,
        season: currentMeta.season,
        scheduleDates: nextDates,
        seeded: true,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
      await logActivity(`Menghapus kolom tanggal jadwal ${isoDate}.`, 'all');
      showToast('Kolom tanggal dihapus dari matriks.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'tournament_meta');
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdmin, ensureSeeded, logActivity, showToast]);

  const value: TournamentContextValue = {
    authReady,
    user,
    isAdmin,
    isSyncing,
    isSeededInDb,
    loadingData,
    teams,
    venues,
    matches,
    meta,
    activities,
    toasts,
    loginModalOpen,
    setLoginModalOpen,
    showToast,
    dismissToast,
    loginWithGoogle,
    logout,
    syncSeedToFirestore,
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
  };

  return <TournamentContext.Provider value={value}>{children}</TournamentContext.Provider>;
};

export function useTournamentStore(): TournamentContextValue {
  const ctx = useContext(TournamentContext);
  if (!ctx) throw new Error('useTournamentStore must be used inside TournamentProvider');
  return ctx;
}
