import crypto from 'node:crypto';
import dotenv from 'dotenv';
import express from 'express';
import {
  INITIAL_MATCHES,
  INITIAL_TEAMS,
  INITIAL_TOURNAMENT_META,
  INITIAL_VENUES,
  makeShortCode,
  resolveBracketMatches,
} from '../src/data/seedData.ts';
import type {
  ActivityLog,
  LeagueId,
  Match,
  RoundKey,
  Team,
  Venue,
} from '../src/types/tournament.ts';
import {
  createStorageBackend,
  type AuthRecord,
  type StorageBackend,
  type StoreDocument,
} from './storage.ts';

dotenv.config();

const ENV_SESSION_SECRET = process.env.SESSION_SECRET?.trim() || '';
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function getEnvAdminPassword(): string {
  const raw = process.env.ADMIN_PASSWORD?.trim() || '';
  if (!raw || raw === 'MY_ADMIN_PASSWORD') return '';
  return raw;
}

function nowIso(): string {
  return new Date().toISOString();
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyScryptPassword(password: string, salt: string, expectedHashHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function resolveSigningSecret(authRow: AuthRecord | null): string {
  if (ENV_SESSION_SECRET) return ENV_SESSION_SECRET;
  if (authRow?.sessionSecret) return authRow.sessionSecret;
  return EPHEMERAL_SESSION_SECRET;
}

function signSessionToken(tokenVersion: number, secret: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      v: tokenVersion,
      exp: Date.now() + SESSION_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

async function verifySessionToken(token: string, store: StorageBackend): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const authRow = await store.getAuth();
  const secret = resolveSigningSecret(authRow);
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  if (!safeEqualText(sig, expectedSig)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      v?: number;
      exp?: number;
    };
    if (decoded.role !== 'admin') return false;
    if (typeof decoded.exp !== 'number' || decoded.exp < Date.now()) return false;
    const currentVersion = authRow ? authRow.tokenVersion : 1;
    return decoded.v === currentVersion;
  } catch {
    return false;
  }
}

function extractBearerToken(req: express.Request): string {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
}

function isValidLeague(val: unknown): val is LeagueId {
  return val === 'liga1' || val === 'liga2' || val === 'liga3';
}

function prependLog(
  activities: ActivityLog[],
  action: string,
  leagueId: LeagueId | 'all'
): ActivityLog[] {
  const id = sanitizeId(`log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const entry: ActivityLog = {
    id,
    action: action.slice(0, 140),
    leagueId,
    actorUid: 'admin',
    isPublic: true,
    createdAt: nowIso(),
  };
  return [entry, ...activities].slice(0, 12);
}

type AsyncHandler = (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => Promise<void>;

function asyncRoute(fn: AsyncHandler): express.RequestHandler {
  return (req, res, next) => {
    void fn(req, res, next).catch(next);
  };
}

export function createApp(localFactory?: () => StorageBackend): {
  app: express.Express;
  store: StorageBackend;
} {
  const app = express();
  const store = createStorageBackend(localFactory);

  app.use(express.json({ limit: '1mb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  const requireAdminMiddleware = asyncRoute(async (req, res, next) => {
    const token = extractBearerToken(req);
    if (!token || !(await verifySessionToken(token, store))) {
      res.status(401).json({
        error: 'Sesi Admin tidak valid atau sudah kedaluwarsa. Silakan login kembali.',
      });
      return;
    }
    next();
  });

  // --- AUTH ROUTES ---
  app.get(
    '/api/auth/status',
    asyncRoute(async (req, res) => {
      await store.init();
      const envPass = getEnvAdminPassword();
      const authRow = await store.getAuth();
      const token = extractBearerToken(req);
      const authenticated = token ? await verifySessionToken(token, store) : false;
      res.json({
        authenticated,
        needsSetup: !envPass && !authRow,
        hasCustomPassword: Boolean(authRow),
        envConfigured: Boolean(envPass),
        storagePersistent: store.persistent,
        storageMode: store.mode,
      });
    })
  );

  app.post(
    '/api/auth/setup',
    asyncRoute(async (req, res) => {
      await store.init();
      const envPass = getEnvAdminPassword();
      const existingAuth = await store.getAuth();
      if (envPass || existingAuth) {
        res.status(409).json({
          error: 'Password Admin sudah aktif. Silakan login menggunakan password Anda.',
        });
        return;
      }

      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (password.length < 4 || password.length > 128) {
        res.status(400).json({
          error: 'Password Admin harus terdiri dari 4 hingga 128 karakter.',
        });
        return;
      }

      const { salt, hash } = hashPassword(password);
      const ts = nowIso();
      const sessionSecret = ENV_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
      const authRecord: AuthRecord = {
        salt,
        passwordHash: hash,
        tokenVersion: 1,
        sessionSecret,
        updatedAt: ts,
      };

      await store.mutate((doc) => ({
        doc: {
          ...doc,
          auth: authRecord,
          activities: prependLog(doc.activities, 'Password Admin pertama berhasil diaktifkan.', 'all'),
        },
        result: undefined,
        changed: true,
      }));

      const token = signSessionToken(1, resolveSigningSecret(authRecord));
      res.json({ token, authenticated: true });
    })
  );

  app.post(
    '/api/auth/login',
    asyncRoute(async (req, res) => {
      await store.init();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!password || password.length > 128) {
        res.status(400).json({ error: 'Masukkan password Admin.' });
        return;
      }

      const envPass = getEnvAdminPassword();
      const authRow = await store.getAuth();

      if (!envPass && !authRow) {
        res.status(409).json({
          error: 'Password Admin belum diatur. Silakan buat password pertama terlebih dahulu.',
        });
        return;
      }

      let valid = false;
      if (envPass && safeEqualText(password, envPass)) {
        valid = true;
      } else if (authRow && verifyScryptPassword(password, authRow.salt, authRow.passwordHash)) {
        valid = true;
      }

      if (!valid) {
        res.status(401).json({ error: 'Password Admin salah. Silakan coba lagi.' });
        return;
      }

      let activeAuth = authRow;
      if (activeAuth && !ENV_SESSION_SECRET && !activeAuth.sessionSecret) {
        const generatedSecret = crypto.randomBytes(32).toString('hex');
        activeAuth = { ...activeAuth, sessionSecret: generatedSecret };
        await store.saveAuth(activeAuth);
      }

      const version = activeAuth ? activeAuth.tokenVersion : 1;
      const token = signSessionToken(version, resolveSigningSecret(activeAuth));
      res.json({ token, authenticated: true });
    })
  );

  app.post(
    '/api/auth/change-password',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (newPassword.length < 4 || newPassword.length > 128) {
        res.status(400).json({
          error: 'Password baru minimal 4 karakter dan maksimal 128 karakter.',
        });
        return;
      }

      const envPass = getEnvAdminPassword();
      const authRow = await store.getAuth();

      let currentValid = false;
      if (authRow && verifyScryptPassword(currentPassword, authRow.salt, authRow.passwordHash)) {
        currentValid = true;
      } else if (envPass && safeEqualText(currentPassword, envPass)) {
        currentValid = true;
      }

      if (!currentValid) {
        res.status(401).json({ error: 'Password saat ini tidak sesuai.' });
        return;
      }

      const { salt, hash } = hashPassword(newPassword);
      const nextVersion = (authRow?.tokenVersion ?? 1) + 1;
      const sessionSecret =
        ENV_SESSION_SECRET || authRow?.sessionSecret || crypto.randomBytes(32).toString('hex');
      const ts = nowIso();
      const nextAuth: AuthRecord = {
        salt,
        passwordHash: hash,
        tokenVersion: nextVersion,
        sessionSecret,
        updatedAt: ts,
      };

      await store.mutate((doc) => ({
        doc: {
          ...doc,
          auth: nextAuth,
          activities: prependLog(doc.activities, 'Password Admin diperbarui.', 'all'),
        },
        result: undefined,
        changed: true,
      }));

      const nextToken = signSessionToken(nextVersion, resolveSigningSecret(nextAuth));
      res.json({ token: nextToken, message: 'Password Admin berhasil diubah.' });
    })
  );

  // --- PUBLIC TOURNAMENT STATE ---
  app.get(
    '/api/tournament/state',
    asyncRoute(async (_req, res) => {
      const state = await store.getState();
      const modified = await store.isModified();
      res.json({ ...state, isModified: modified });
    })
  );

  // --- TEAM MUTATIONS ---
  app.post(
    '/api/teams',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const { leagueId, name, shortCode } = req.body ?? {};
      if (!isValidLeague(leagueId)) {
        res.status(400).json({ error: 'Liga tidak valid.' });
        return;
      }
      const cleanName = typeof name === 'string' ? name.trim().slice(0, 80) : '';
      if (!cleanName) {
        res.status(400).json({ error: 'Nama klub wajib diisi.' });
        return;
      }
      const cleanCode = (
        typeof shortCode === 'string' && shortCode.trim()
          ? shortCode.trim()
          : makeShortCode(cleanName)
      )
        .slice(0, 10)
        .toUpperCase();
      const id = sanitizeId(`${leagueId}_t_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`);

      await store.mutate((doc) => {
        const nextSeed =
          doc.teams
            .filter((t) => t.leagueId === leagueId)
            .reduce((max, t) => Math.max(max, t.seedNumber), 0) + 1;
        const newTeam: Team = {
          id,
          leagueId,
          name: cleanName,
          shortCode: cleanCode,
          seedNumber: nextSeed,
          drawnSlot: null,
          isPublic: true,
          updatedAt: nowIso(),
        };
        return {
          doc: {
            ...doc,
            teams: [...doc.teams, newTeam],
            activities: prependLog(
              doc.activities,
              `Menambahkan tim "${cleanName}" ke ${leagueId.toUpperCase()}.`,
              leagueId
            ),
          },
          result: undefined,
          changed: true,
        };
      });

      res.json(await store.getState());
    })
  );

  app.patch(
    '/api/teams/:id',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const teamId = sanitizeId(String(req.params.id || ''));
      const { name, shortCode, seedNumber, drawnSlot } = req.body ?? {};

      const found = await store.mutate((doc) => {
        const target = doc.teams.find((t) => t.id === teamId);
        if (!target) {
          return { doc, result: false, changed: false };
        }

        const nextName =
          typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : target.name;
        const nextCode =
          typeof shortCode === 'string' && shortCode.trim()
            ? shortCode.trim().slice(0, 10).toUpperCase()
            : target.shortCode;
        const nextSlot =
          drawnSlot === null || typeof drawnSlot === 'number' ? drawnSlot : target.drawnSlot;

        const leagueOrdered = doc.teams
          .filter((t) => t.leagueId === target.leagueId)
          .sort((a, b) => a.seedNumber - b.seedNumber || a.name.localeCompare(b.name));

        const withoutTarget = leagueOrdered.filter((t) => t.id !== teamId);
        const desiredOrder =
          typeof seedNumber === 'number' && Number.isFinite(seedNumber)
            ? Math.max(1, Math.min(leagueOrdered.length, Math.round(seedNumber)))
            : target.seedNumber;

        const updatedTarget: Team = {
          ...target,
          name: nextName,
          shortCode: nextCode,
          drawnSlot: nextSlot,
          updatedAt: nowIso(),
        };

        const insertIdx = Math.max(0, Math.min(withoutTarget.length, desiredOrder - 1));
        withoutTarget.splice(insertIdx, 0, updatedTarget);

        const reindexed = withoutTarget.map((t, idx) => ({
          ...t,
          seedNumber: idx + 1,
        }));
        const reindexedMap = new Map(reindexed.map((t) => [t.id, t]));
        const updatedTeams = doc.teams.map((t) => reindexedMap.get(t.id) ?? t);

        return {
          doc: {
            ...doc,
            teams: updatedTeams,
            matches: resolveBracketMatches(doc.matches, updatedTeams),
            activities: prependLog(
              doc.activities,
              `Memperbarui tim "${nextName}" menjadi urutan #${desiredOrder}.`,
              target.leagueId
            ),
          },
          result: true,
          changed: true,
        };
      });

      if (!found) {
        res.status(404).json({ error: 'Tim tidak ditemukan.' });
        return;
      }

      res.json(await store.getState());
    })
  );

  app.delete(
    '/api/teams/:id',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const teamId = sanitizeId(String(req.params.id || ''));

      await store.mutate((doc) => {
        const target = doc.teams.find((t) => t.id === teamId);
        if (!target) {
          return { doc, result: undefined, changed: false };
        }

        const remainingAll = doc.teams.filter((t) => t.id !== teamId);
        const remainingLeague = remainingAll
          .filter((t) => t.leagueId === target.leagueId)
          .sort((a, b) => a.seedNumber - b.seedNumber || a.name.localeCompare(b.name))
          .map((t, idx) => ({ ...t, seedNumber: idx + 1 }));

        const map = new Map(remainingLeague.map((t) => [t.id, t]));
        const updatedTeams = remainingAll.map((t) => map.get(t.id) ?? t);

        return {
          doc: {
            ...doc,
            teams: updatedTeams,
            matches: resolveBracketMatches(doc.matches, updatedTeams),
            activities: prependLog(
              doc.activities,
              `Menghapus tim "${target.name}" dari ${target.leagueId.toUpperCase()}.`,
              target.leagueId
            ),
          },
          result: undefined,
          changed: true,
        };
      });

      res.json(await store.getState());
    })
  );

  // --- VENUE MUTATIONS ---
  app.post(
    '/api/venues',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const { name, district, status } = req.body ?? {};
      const cleanName = typeof name === 'string' ? name.trim().slice(0, 80) : '';
      if (!cleanName) {
        res.status(400).json({ error: 'Nama lapangan wajib diisi.' });
        return;
      }
      const cleanDistrict = typeof district === 'string' ? district.trim().slice(0, 80) : '';
      const cleanStatus: Venue['status'] = status === 'maintenance' ? 'maintenance' : 'active';
      const id = sanitizeId(`v_${Date.now()}`);

      await store.mutate((doc) => {
        const nextOrder = doc.venues.reduce((max, v) => Math.max(max, v.order), 0) + 1;
        const newVenue: Venue = {
          id,
          order: nextOrder,
          name: cleanName,
          district: cleanDistrict,
          status: cleanStatus,
          isPublic: true,
          updatedAt: nowIso(),
        };
        return {
          doc: {
            ...doc,
            venues: [...doc.venues, newVenue],
            activities: prependLog(doc.activities, `Menambahkan lapangan "${cleanName}".`, 'all'),
          },
          result: undefined,
          changed: true,
        };
      });

      res.json(await store.getState());
    })
  );

  app.patch(
    '/api/venues/:id',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const venueId = sanitizeId(String(req.params.id || ''));
      const { name, district, status, order } = req.body ?? {};

      const found = await store.mutate((doc) => {
        const target = doc.venues.find((v) => v.id === venueId);
        if (!target) {
          return { doc, result: false, changed: false };
        }

        const nextName =
          typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : target.name;
        const nextDistrict =
          typeof district === 'string' ? district.trim().slice(0, 80) : target.district;
        const nextStatus: Venue['status'] =
          status === 'maintenance' || status === 'active' ? status : target.status;
        const nextOrder =
          typeof order === 'number' && Number.isFinite(order)
            ? Math.max(1, Math.round(order))
            : target.order;

        const ts = nowIso();
        const updatedVenues = doc.venues.map((v) =>
          v.id === venueId
            ? {
                ...v,
                order: nextOrder,
                name: nextName,
                district: nextDistrict,
                status: nextStatus,
                updatedAt: ts,
              }
            : v
        );
        const updatedMatches = doc.matches.map((m) =>
          m.venueId === venueId ? { ...m, venueName: nextName, updatedAt: ts } : m
        );

        return {
          doc: {
            ...doc,
            venues: updatedVenues,
            matches: updatedMatches,
            activities: prependLog(doc.activities, `Memperbarui lapangan "${nextName}".`, 'all'),
          },
          result: true,
          changed: true,
        };
      });

      if (!found) {
        res.status(404).json({ error: 'Lapangan tidak ditemukan.' });
        return;
      }

      res.json(await store.getState());
    })
  );

  app.delete(
    '/api/venues/:id',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const venueId = sanitizeId(String(req.params.id || ''));

      const statusRes = await store.mutate((doc) => {
        if (doc.venues.length <= 1) {
          return { doc, result: 'too_few' as const, changed: false };
        }
        const target = doc.venues.find((v) => v.id === venueId);
        if (!target) {
          return { doc, result: 'ok' as const, changed: false };
        }
        const fallback = doc.venues.find((v) => v.id !== venueId)!;
        const ts = nowIso();
        const updatedMatches = doc.matches.map((m) =>
          m.venueId === venueId
            ? { ...m, venueId: fallback.id, venueName: fallback.name, updatedAt: ts }
            : m
        );
        const updatedVenues = doc.venues.filter((v) => v.id !== venueId);

        return {
          doc: {
            ...doc,
            venues: updatedVenues,
            matches: updatedMatches,
            activities: prependLog(
              doc.activities,
              `Menghapus lapangan "${target.name}" (jadwal dialihkan ke ${fallback.name}).`,
              'all'
            ),
          },
          result: 'ok' as const,
          changed: true,
        };
      });

      if (statusRes === 'too_few') {
        res.status(400).json({ error: 'Minimal harus tersedia 1 lapangan aktif.' });
        return;
      }

      res.json(await store.getState());
    })
  );

  // --- DRAWING MUTATIONS ---
  app.post(
    '/api/drawing/:leagueId/auto',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const leagueId = req.params.leagueId;
      if (!isValidLeague(leagueId)) {
        res.status(400).json({ error: 'Liga tidak valid.' });
        return;
      }
      const assignments = Array.isArray(req.body?.assignments) ? req.body.assignments : [];
      const slotByTeam = new Map<string, number>();
      for (const item of assignments) {
        if (item && typeof item.teamId === 'string' && typeof item.slot === 'number') {
          slotByTeam.set(item.teamId, item.slot);
        }
      }

      await store.mutate((doc) => {
        const ts = nowIso();
        const updatedTeams = doc.teams.map((t) => {
          if (t.leagueId !== leagueId) return t;
          return { ...t, drawnSlot: slotByTeam.get(t.id) ?? null, updatedAt: ts };
        });
        return {
          doc: {
            ...doc,
            teams: updatedTeams,
            matches: resolveBracketMatches(doc.matches, updatedTeams),
            activities: prependLog(
              doc.activities,
              `Drawing otomatis ${leagueId.toUpperCase()} selesai & bagan terisi penuh.`,
              leagueId
            ),
          },
          result: undefined,
          changed: true,
        };
      });

      res.json(await store.getState());
    })
  );

  app.post(
    '/api/drawing/:leagueId/manual',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const leagueId = req.params.leagueId;
      if (!isValidLeague(leagueId)) {
        res.status(400).json({ error: 'Liga tidak valid.' });
        return;
      }
      const teamId = typeof req.body?.teamId === 'string' ? req.body.teamId : '';
      const slot =
        req.body?.slot === null || typeof req.body?.slot === 'number' ? req.body.slot : null;

      await store.mutate((doc) => {
        const ts = nowIso();
        let changedTeamName = '';
        const updatedTeams = doc.teams.map((t) => {
          if (t.leagueId !== leagueId) return t;
          let nextSlot = t.drawnSlot;
          if (t.id === teamId) {
            nextSlot = slot;
            changedTeamName = t.name;
          } else if (slot !== null && t.drawnSlot === slot) {
            nextSlot = null;
          }
          if (nextSlot !== t.drawnSlot) {
            return { ...t, drawnSlot: nextSlot, updatedAt: ts };
          }
          return t;
        });

        return {
          doc: {
            ...doc,
            teams: updatedTeams,
            matches: resolveBracketMatches(doc.matches, updatedTeams),
            activities: changedTeamName
              ? prependLog(
                  doc.activities,
                  slot !== null
                    ? `Drawing manual: "${changedTeamName}" menempati nomor [${slot}].`
                    : `Mengosongkan nomor undian "${changedTeamName}".`,
                  leagueId
                )
              : doc.activities,
          },
          result: undefined,
          changed: true,
        };
      });

      res.json(await store.getState());
    })
  );

  app.post(
    '/api/drawing/:leagueId/reset',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const leagueId = req.params.leagueId;
      if (!isValidLeague(leagueId)) {
        res.status(400).json({ error: 'Liga tidak valid.' });
        return;
      }

      await store.mutate((doc) => {
        const ts = nowIso();
        const updatedTeams = doc.teams.map((t) =>
          t.leagueId === leagueId ? { ...t, drawnSlot: null, updatedAt: ts } : t
        );
        const updatedMatches = doc.matches.map((m) =>
          m.leagueId === leagueId
            ? {
                ...m,
                homeTeamId: null,
                awayTeamId: null,
                homeScore: null,
                awayScore: null,
                winnerSide: null,
                status: 'scheduled' as const,
                updatedAt: ts,
              }
            : m
        );

        return {
          doc: {
            ...doc,
            teams: updatedTeams,
            matches: resolveBracketMatches(updatedMatches, updatedTeams),
            activities: prependLog(
              doc.activities,
              `Mereset hasil drawing ${leagueId.toUpperCase()}.`,
              leagueId
            ),
          },
          result: undefined,
          changed: true,
        };
      });

      res.json(await store.getState());
    })
  );

  // --- MATCH & SCHEDULE MUTATIONS ---
  app.post(
    '/api/matches',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const body = req.body ?? {};
      if (!isValidLeague(body.leagueId)) {
        res.status(400).json({ error: 'Liga tidak valid.' });
        return;
      }

      await store.mutate((doc) => {
        const venue = doc.venues.find((v) => v.id === body.venueId) ?? doc.venues[0];
        const id = sanitizeId(`${body.leagueId}_${body.roundKey || 'R16'}_${Date.now()}`);

        const newMatch: Match = {
          id,
          leagueId: body.leagueId,
          roundKey: (body.roundKey || 'R16') as RoundKey,
          roundLabel: String(body.roundLabel || 'Babak 16 Besar').slice(0, 50),
          matchCode: String(body.matchCode || 'X').slice(0, 20),
          order: typeof body.order === 'number' ? body.order : doc.matches.length + 1,
          homeSourceType: body.homeSourceType === 'winner' ? 'winner' : 'slot',
          homeSlot: typeof body.homeSlot === 'number' ? body.homeSlot : null,
          homeFromMatch: typeof body.homeFromMatch === 'string' ? body.homeFromMatch : null,
          homeTeamId: typeof body.homeTeamId === 'string' ? body.homeTeamId : null,
          homeTeamName: String(body.homeTeamName || 'Tim 1').slice(0, 80),
          awaySourceType: body.awaySourceType === 'winner' ? 'winner' : 'slot',
          awaySlot: typeof body.awaySlot === 'number' ? body.awaySlot : null,
          awayFromMatch: typeof body.awayFromMatch === 'string' ? body.awayFromMatch : null,
          awayTeamId: typeof body.awayTeamId === 'string' ? body.awayTeamId : null,
          awayTeamName: String(body.awayTeamName || 'Tim 2').slice(0, 80),
          date: typeof body.date === 'string' ? body.date.slice(0, 10) : '2026-12-10',
          time: typeof body.time === 'string' ? body.time.slice(0, 16) : '15.30',
          venueId: venue?.id || 'v_jragan',
          venueName: venue?.name || 'Lapangan Jragan',
          homeScore: typeof body.homeScore === 'number' ? body.homeScore : null,
          awayScore: typeof body.awayScore === 'number' ? body.awayScore : null,
          winnerSide:
            body.winnerSide === 'home' || body.winnerSide === 'away' ? body.winnerSide : null,
          status:
            body.status === 'live' || body.status === 'completed' ? body.status : 'scheduled',
          isPublic: true,
          updatedAt: nowIso(),
        };

        return {
          doc: {
            ...doc,
            matches: resolveBracketMatches([...doc.matches, newMatch], doc.teams),
            activities: prependLog(
              doc.activities,
              `Menambahkan pertandingan ${newMatch.leagueId.toUpperCase()} (${newMatch.matchCode}).`,
              newMatch.leagueId
            ),
          },
          result: undefined,
          changed: true,
        };
      });

      res.json(await store.getState());
    })
  );

  app.patch(
    '/api/matches/:id',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const matchId = sanitizeId(String(req.params.id || ''));
      const updates = req.body ?? {};

      const found = await store.mutate((doc) => {
        const target = doc.matches.find((m) => m.id === matchId);
        if (!target) {
          return { doc, result: false, changed: false };
        }

        const venue =
          typeof updates.venueId === 'string'
            ? doc.venues.find((v) => v.id === updates.venueId)
            : undefined;

        const patched: Match = {
          ...target,
          ...updates,
          id: target.id,
          venueId: venue ? venue.id : updates.venueId ?? target.venueId,
          venueName: venue ? venue.name : updates.venueName ?? target.venueName,
          updatedAt: nowIso(),
        };

        const updatedMatches = doc.matches.map((m) => (m.id === matchId ? patched : m));

        return {
          doc: {
            ...doc,
            matches: resolveBracketMatches(updatedMatches, doc.teams),
            activities: prependLog(
              doc.activities,
              `Memperbarui pertandingan ${patched.leagueId.toUpperCase()} Match ${patched.matchCode}.`,
              patched.leagueId
            ),
          },
          result: true,
          changed: true,
        };
      });

      if (!found) {
        res.status(404).json({ error: 'Pertandingan tidak ditemukan.' });
        return;
      }

      res.json(await store.getState());
    })
  );

  app.delete(
    '/api/matches/:id',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const matchId = sanitizeId(String(req.params.id || ''));

      await store.mutate((doc) => ({
        doc: {
          ...doc,
          matches: doc.matches.filter((m) => m.id !== matchId),
          activities: prependLog(
            doc.activities,
            'Menghapus slot pertandingan dari bagan & jadwal.',
            'all'
          ),
        },
        result: undefined,
        changed: true,
      }));

      res.json(await store.getState());
    })
  );

  // --- SCHEDULE DATE COLUMNS ---
  app.post(
    '/api/schedule/dates',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const isoDate =
        typeof req.body?.isoDate === 'string' ? req.body.isoDate.trim().slice(0, 10) : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
        res.status(400).json({ error: 'Format tanggal harus YYYY-MM-DD.' });
        return;
      }

      await store.mutate((doc) => {
        if (doc.meta.scheduleDates.includes(isoDate)) {
          return { doc, result: undefined, changed: false };
        }
        const nextDates = [...doc.meta.scheduleDates, isoDate].sort().slice(0, 30);
        return {
          doc: {
            ...doc,
            meta: { ...doc.meta, scheduleDates: nextDates, updatedAt: nowIso() },
            activities: prependLog(
              doc.activities,
              `Menambahkan kolom tanggal jadwal ${isoDate}.`,
              'all'
            ),
          },
          result: undefined,
          changed: true,
        };
      });

      res.json(await store.getState());
    })
  );

  app.patch(
    '/api/schedule/dates',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const oldDate =
        typeof req.body?.oldDate === 'string' ? req.body.oldDate.trim().slice(0, 10) : '';
      const newDate =
        typeof req.body?.newDate === 'string' ? req.body.newDate.trim().slice(0, 10) : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(oldDate) || !/^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
        res.status(400).json({ error: 'Format tanggal harus YYYY-MM-DD.' });
        return;
      }

      await store.mutate((doc) => {
        const ts = nowIso();
        const nextDates = Array.from(
          new Set(doc.meta.scheduleDates.map((d) => (d === oldDate ? newDate : d)))
        )
          .sort()
          .slice(0, 30);
        const updatedMatches = doc.matches.map((m) =>
          m.date === oldDate ? { ...m, date: newDate, updatedAt: ts } : m
        );

        return {
          doc: {
            ...doc,
            meta: { ...doc.meta, scheduleDates: nextDates, updatedAt: ts },
            matches: updatedMatches,
            activities: prependLog(
              doc.activities,
              `Mengubah tanggal jadwal ${oldDate} menjadi ${newDate}.`,
              'all'
            ),
          },
          result: undefined,
          changed: true,
        };
      });

      res.json(await store.getState());
    })
  );

  app.delete(
    '/api/schedule/dates/:date',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const isoDate = String(req.params.date || '').trim().slice(0, 10);

      const statusRes = await store.mutate((doc) => {
        const nextDates = doc.meta.scheduleDates.filter((d) => d !== isoDate);
        if (nextDates.length === 0) {
          return { doc, result: 'empty' as const, changed: false };
        }
        return {
          doc: {
            ...doc,
            meta: { ...doc.meta, scheduleDates: nextDates, updatedAt: nowIso() },
            activities: prependLog(
              doc.activities,
              `Menghapus kolom tanggal jadwal ${isoDate}.`,
              'all'
            ),
          },
          result: 'ok' as const,
          changed: true,
        };
      });

      if (statusRes === 'empty') {
        res.status(400).json({ error: 'Minimal harus ada 1 kolom tanggal pada jadwal.' });
        return;
      }

      res.json(await store.getState());
    })
  );

  // --- HYDRATE CLIENT SNAPSHOT WHEN EPHEMERAL CONTAINER COLD-STARTS (ADMIN ONLY) ---
  app.post(
    '/api/tournament/hydrate',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const body = req.body ?? {};
      if (!Array.isArray(body.teams) || !Array.isArray(body.venues) || !Array.isArray(body.matches)) {
        res.status(400).json({ error: 'Data sinkronisasi tidak valid.' });
        return;
      }
      await store.mutate((doc) => {
        const nextTeams = (body.teams as Team[]).slice(0, 200);
        const nextVenues = (body.venues as Venue[]).slice(0, 100);
        const nextMatches = resolveBracketMatches((body.matches as Match[]).slice(0, 200), nextTeams);
        const nextMeta = body.meta?.scheduleDates
          ? { ...doc.meta, ...body.meta, updatedAt: nowIso() }
          : doc.meta;
        const nextDoc: StoreDocument = {
          ...doc,
          teams: nextTeams,
          venues: nextVenues,
          matches: nextMatches,
          meta: nextMeta,
          activities: Array.isArray(body.activities)
            ? (body.activities as ActivityLog[]).slice(0, 12)
            : doc.activities,
          isModified: true,
        };
        return { doc: nextDoc, result: undefined, changed: true };
      });
      res.json(await store.getState());
    })
  );

  // --- RESET INITIAL TOURNAMENT DATA ---
  app.post(
    '/api/tournament/reset',
    requireAdminMiddleware,
    asyncRoute(async (req, res) => {
      const scope = req.body?.scope === 'drawing' ? 'drawing' : 'all';

      if (scope === 'drawing') {
        await store.mutate((doc) => {
          const ts = nowIso();
          const currentTeams = doc.teams.map((t) => ({ ...t, drawnSlot: null, updatedAt: ts }));
          const currentMatches = doc.matches.map((m) => ({
            ...m,
            homeTeamId: null,
            awayTeamId: null,
            homeScore: null,
            awayScore: null,
            winnerSide: null,
            status: 'scheduled' as const,
            updatedAt: ts,
          }));
          return {
            doc: {
              ...doc,
              teams: currentTeams,
              matches: resolveBracketMatches(currentMatches, currentTeams),
              activities: prependLog(
                doc.activities,
                'Mereset seluruh hasil drawing & skor ke kondisi awal.',
                'all'
              ),
            },
            result: undefined,
            changed: true,
          };
        });
      } else {
        await store.mutate((doc) => {
          const freshTeams = INITIAL_TEAMS.map((t) => ({ ...t }));
          const freshVenues = INITIAL_VENUES.map((v) => ({ ...v }));
          const freshMatches = resolveBracketMatches(
            INITIAL_MATCHES.map((m) => ({ ...m })),
            freshTeams
          );
          const freshMeta = {
            ...INITIAL_TOURNAMENT_META,
            scheduleDates: [...INITIAL_TOURNAMENT_META.scheduleDates],
            seeded: true,
            isPublic: true,
            updatedAt: nowIso(),
          };
          return {
            doc: {
              ...doc,
              teams: freshTeams,
              venues: freshVenues,
              matches: freshMatches,
              meta: freshMeta,
              activities: prependLog(
                doc.activities,
                'Mereset seluruh data turnamen (tim, urutan, lapangan, jadwal) ke data awal 2026.',
                'all'
              ),
            },
            result: undefined,
            changed: true,
          };
        });
      }

      res.json(await store.getState());
    })
  );

  // Structured JSON error handler for /api/*
  app.use(
    '/api',
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('API Error:', err);
      const message = err instanceof Error ? err.message : 'Terjadi kesalahan server.';
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      }
    }
  );

  return { app, store };
}
