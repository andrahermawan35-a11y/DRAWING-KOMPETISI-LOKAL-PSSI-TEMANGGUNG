import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import express from 'express';
import {
  INITIAL_MATCHES,
  INITIAL_TEAMS,
  INITIAL_TOURNAMENT_META,
  INITIAL_VENUES,
  makeShortCode,
  resolveBracketMatches,
} from './src/data/seedData.ts';
import type {
  ActivityLog,
  LeagueId,
  Match,
  MatchStatus,
  RoundKey,
  Team,
  TournamentMeta,
  Venue,
} from './src/types/tournament.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function getEnvAdminPassword(): string {
  const raw = process.env.ADMIN_PASSWORD?.trim() || '';
  if (!raw || raw === 'MY_ADMIN_PASSWORD') return '';
  return raw;
}

// Ensure data directory exists
const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'tournament.db');
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS admin_auth (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    token_version INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS teams (
    id TEXT PRIMARY KEY,
    league_id TEXT NOT NULL,
    name TEXT NOT NULL,
    short_code TEXT NOT NULL,
    seed_number INTEGER NOT NULL,
    drawn_slot INTEGER,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS venues (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    name TEXT NOT NULL,
    district TEXT NOT NULL,
    status TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS matches (
    id TEXT PRIMARY KEY,
    league_id TEXT NOT NULL,
    round_key TEXT NOT NULL,
    round_label TEXT NOT NULL,
    match_code TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    home_source_type TEXT NOT NULL,
    home_slot INTEGER,
    home_from_match TEXT,
    home_team_id TEXT,
    home_team_name TEXT NOT NULL,
    away_source_type TEXT NOT NULL,
    away_slot INTEGER,
    away_from_match TEXT,
    away_team_id TEXT,
    away_team_name TEXT NOT NULL,
    match_date TEXT NOT NULL,
    match_time TEXT NOT NULL,
    venue_id TEXT NOT NULL,
    venue_name TEXT NOT NULL,
    home_score INTEGER,
    away_score INTEGER,
    winner_side TEXT,
    status TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tournament_meta (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    season TEXT NOT NULL,
    schedule_dates TEXT NOT NULL,
    seeded INTEGER NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY,
    action TEXT NOT NULL,
    league_id TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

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

interface AuthRow {
  id: number;
  salt: string;
  password_hash: string;
  token_version: number;
  updated_at: string;
}

function getAuthRow(): AuthRow | null {
  const row = db.prepare('SELECT id, salt, password_hash, token_version, updated_at FROM admin_auth WHERE id = 1').get() as AuthRow | undefined;
  return row ?? null;
}

function signSessionToken(tokenVersion: number): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      v: tokenVersion,
      exp: Date.now() + SESSION_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!safeEqualText(sig, expectedSig)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      v?: number;
      exp?: number;
    };
    if (decoded.role !== 'admin') return false;
    if (typeof decoded.exp !== 'number' || decoded.exp < Date.now()) return false;
    const row = getAuthRow();
    const currentVersion = row ? row.token_version : 1;
    return decoded.v === currentVersion;
  } catch {
    return false;
  }
}

function runTx<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const res = fn();
    db.exec('COMMIT');
    return res;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function addLog(action: string, leagueId: LeagueId | 'all'): void {
  const id = sanitizeId(`log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  db.prepare('INSERT INTO activity_logs (id, action, league_id, created_at) VALUES (?, ?, ?, ?)').run(
    id,
    action.slice(0, 140),
    leagueId,
    nowIso()
  );
  // Keep latest 60 logs
  db.prepare(
    'DELETE FROM activity_logs WHERE id NOT IN (SELECT id FROM activity_logs ORDER BY created_at DESC LIMIT 60)'
  ).run();
}

function insertTeamRow(t: Team, ts: string): void {
  db.prepare(
    'INSERT OR REPLACE INTO teams (id, league_id, name, short_code, seed_number, drawn_slot, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(t.id, t.leagueId, t.name.slice(0, 80), t.shortCode.slice(0, 10), t.seedNumber, t.drawnSlot, ts);
}

function insertVenueRow(v: Venue, ts: string): void {
  db.prepare(
    'INSERT OR REPLACE INTO venues (id, sort_order, name, district, status, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(v.id, v.order, v.name.slice(0, 80), v.district.slice(0, 80), v.status, ts);
}

function insertMatchRow(m: Match, ts: string): void {
  db.prepare(
    `INSERT OR REPLACE INTO matches (
      id, league_id, round_key, round_label, match_code, sort_order,
      home_source_type, home_slot, home_from_match, home_team_id, home_team_name,
      away_source_type, away_slot, away_from_match, away_team_id, away_team_name,
      match_date, match_time, venue_id, venue_name,
      home_score, away_score, winner_side, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    m.id,
    m.leagueId,
    m.roundKey,
    m.roundLabel.slice(0, 50),
    m.matchCode.slice(0, 20),
    m.order,
    m.homeSourceType,
    m.homeSlot,
    m.homeFromMatch,
    m.homeTeamId,
    m.homeTeamName.slice(0, 80),
    m.awaySourceType,
    m.awaySlot,
    m.awayFromMatch,
    m.awayTeamId,
    m.awayTeamName.slice(0, 80),
    m.date,
    m.time.slice(0, 16),
    m.venueId,
    m.venueName.slice(0, 80),
    m.homeScore,
    m.awayScore,
    m.winnerSide,
    m.status,
    ts
  );
}

function seedInitialData(clearExisting = false): void {
  const ts = nowIso();
  runTx(() => {
    if (clearExisting) {
      db.exec('DELETE FROM teams; DELETE FROM venues; DELETE FROM matches; DELETE FROM tournament_meta;');
    }
    for (const t of INITIAL_TEAMS) insertTeamRow(t, ts);
    for (const v of INITIAL_VENUES) insertVenueRow(v, ts);
    for (const m of INITIAL_MATCHES) insertMatchRow(m, ts);
    db.prepare(
      'INSERT OR REPLACE INTO tournament_meta (id, title, season, schedule_dates, seeded, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      INITIAL_TOURNAMENT_META.id,
      INITIAL_TOURNAMENT_META.title,
      INITIAL_TOURNAMENT_META.season,
      JSON.stringify(INITIAL_TOURNAMENT_META.scheduleDates),
      1,
      ts
    );
  });
}

// Auto-seed database on first start
const metaCountRow = db.prepare('SELECT COUNT(*) as cnt FROM tournament_meta').get() as { cnt: number };
if (metaCountRow.cnt === 0) {
  seedInitialData(false);
}

function readTeams(): Team[] {
  const rows = db
    .prepare('SELECT id, league_id, name, short_code, seed_number, drawn_slot, updated_at FROM teams ORDER BY seed_number ASC, name ASC')
    .all() as Array<{
    id: string;
    league_id: string;
    name: string;
    short_code: string;
    seed_number: number;
    drawn_slot: number | null;
    updated_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    leagueId: r.league_id as LeagueId,
    name: r.name,
    shortCode: r.short_code,
    seedNumber: r.seed_number,
    drawnSlot: r.drawn_slot,
    isPublic: true,
    updatedAt: r.updated_at,
  }));
}

function readVenues(): Venue[] {
  const rows = db
    .prepare('SELECT id, sort_order, name, district, status, updated_at FROM venues ORDER BY sort_order ASC, name ASC')
    .all() as Array<{
    id: string;
    sort_order: number;
    name: string;
    district: string;
    status: string;
    updated_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    order: r.sort_order,
    name: r.name,
    district: r.district,
    status: r.status as Venue['status'],
    isPublic: true,
    updatedAt: r.updated_at,
  }));
}

function readMatches(): Match[] {
  const rows = db
    .prepare('SELECT * FROM matches ORDER BY sort_order ASC')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    leagueId: String(r.league_id) as LeagueId,
    roundKey: String(r.round_key) as RoundKey,
    roundLabel: String(r.round_label),
    matchCode: String(r.match_code),
    order: Number(r.sort_order),
    homeSourceType: String(r.home_source_type) as 'slot' | 'winner',
    homeSlot: r.home_slot === null ? null : Number(r.home_slot),
    homeFromMatch: r.home_from_match === null ? null : String(r.home_from_match),
    homeTeamId: r.home_team_id === null ? null : String(r.home_team_id),
    homeTeamName: String(r.home_team_name),
    awaySourceType: String(r.away_source_type) as 'slot' | 'winner',
    awaySlot: r.away_slot === null ? null : Number(r.away_slot),
    awayFromMatch: r.away_from_match === null ? null : String(r.away_from_match),
    awayTeamId: r.away_team_id === null ? null : String(r.away_team_id),
    awayTeamName: String(r.away_team_name),
    date: String(r.match_date),
    time: String(r.match_time),
    venueId: String(r.venue_id),
    venueName: String(r.venue_name),
    homeScore: r.home_score === null ? null : Number(r.home_score),
    awayScore: r.away_score === null ? null : Number(r.away_score),
    winnerSide: r.winner_side === null ? null : (String(r.winner_side) as 'home' | 'away'),
    status: String(r.status) as MatchStatus,
    isPublic: true,
    updatedAt: r.updated_at,
  }));
}

function readMeta(): TournamentMeta {
  const row = db.prepare('SELECT * FROM tournament_meta LIMIT 1').get() as
    | {
        id: string;
        title: string;
        season: string;
        schedule_dates: string;
        seeded: number;
        updated_at: string;
      }
    | undefined;
  if (!row) return { ...INITIAL_TOURNAMENT_META, seeded: true };
  return {
    id: row.id,
    title: row.title,
    season: row.season,
    scheduleDates: JSON.parse(row.schedule_dates) as string[],
    seeded: Boolean(row.seeded),
    isPublic: true,
    updatedAt: row.updated_at,
  };
}

function readActivities(): ActivityLog[] {
  const rows = db
    .prepare('SELECT id, action, league_id, created_at FROM activity_logs ORDER BY created_at DESC LIMIT 12')
    .all() as Array<{
    id: string;
    action: string;
    league_id: string;
    created_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    leagueId: r.league_id as LeagueId | 'all',
    actorUid: 'admin',
    isPublic: true,
    createdAt: r.created_at,
  }));
}

function commitResolvedMatchesInTx(updatedMatches: Match[], updatedTeams: Team[]): void {
  const resolved = resolveBracketMatches(updatedMatches, updatedTeams);
  const ts = nowIso();
  for (const m of resolved) {
    insertMatchRow(m, ts);
  }
}

function getStatePayload() {
  const teams = readTeams();
  const venues = readVenues();
  const matches = resolveBracketMatches(readMatches(), teams);
  const meta = readMeta();
  const activities = readActivities();
  return { teams, venues, matches, meta, activities };
}

function isValidLeague(val: unknown): val is LeagueId {
  return val === 'liga1' || val === 'liga2' || val === 'liga3';
}

const app = express();
app.use(express.json({ limit: '512kb' }));

// Extract bearer token helper
function extractBearerToken(req: express.Request): string {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
}

function requireAdminMiddleware(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const token = extractBearerToken(req);
  if (!token || !verifySessionToken(token)) {
    res.status(401).json({ error: 'Sesi Admin tidak valid atau sudah kedaluwarsa. Silakan login kembali.' });
    return;
  }
  next();
}

// --- AUTH ROUTES ---
app.get('/api/auth/status', (req, res) => {
  const envPass = getEnvAdminPassword();
  const authRow = getAuthRow();
  const token = extractBearerToken(req);
  const authenticated = token ? verifySessionToken(token) : false;
  res.json({
    authenticated,
    needsSetup: !envPass && !authRow,
    hasCustomPassword: Boolean(authRow),
    envConfigured: Boolean(envPass),
  });
});

app.post('/api/auth/setup', (req, res) => {
  const envPass = getEnvAdminPassword();
  const existingAuth = getAuthRow();
  if (envPass || existingAuth) {
    res.status(409).json({ error: 'Password Admin sudah aktif. Silakan login menggunakan password Anda.' });
    return;
  }

  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (password.length < 4 || password.length > 128) {
    res.status(400).json({ error: 'Password Admin harus terdiri dari 4 hingga 128 karakter.' });
    return;
  }

  const { salt, hash } = hashPassword(password);
  const ts = nowIso();
  runTx(() => {
    db.prepare(
      'INSERT INTO admin_auth (id, salt, password_hash, token_version, updated_at) VALUES (1, ?, ?, 1, ?)'
    ).run(salt, hash, ts);
    addLog('Password Admin pertama berhasil diaktifkan.', 'all');
  });

  const token = signSessionToken(1);
  res.json({ token, authenticated: true });
});

app.post('/api/auth/login', (req, res) => {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password || password.length > 128) {
    res.status(400).json({ error: 'Masukkan password Admin.' });
    return;
  }

  const envPass = getEnvAdminPassword();
  const authRow = getAuthRow();

  if (!envPass && !authRow) {
    res.status(409).json({ error: 'Password Admin belum diatur. Silakan buat password pertama terlebih dahulu.' });
    return;
  }

  let valid = false;
  if (envPass && safeEqualText(password, envPass)) {
    valid = true;
  } else if (authRow && verifyScryptPassword(password, authRow.salt, authRow.password_hash)) {
    valid = true;
  }

  if (!valid) {
    res.status(401).json({ error: 'Password Admin salah. Silakan coba lagi.' });
    return;
  }

  const version = authRow ? authRow.token_version : 1;
  const token = signSessionToken(version);
  res.json({ token, authenticated: true });
});

app.post('/api/auth/change-password', requireAdminMiddleware, (req, res) => {
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (newPassword.length < 4 || newPassword.length > 128) {
    res.status(400).json({ error: 'Password baru minimal 4 karakter dan maksimal 128 karakter.' });
    return;
  }

  const envPass = getEnvAdminPassword();
  const authRow = getAuthRow();

  let currentValid = false;
  if (authRow && verifyScryptPassword(currentPassword, authRow.salt, authRow.password_hash)) {
    currentValid = true;
  } else if (envPass && safeEqualText(currentPassword, envPass)) {
    currentValid = true;
  }

  if (!currentValid) {
    res.status(401).json({ error: 'Password saat ini tidak sesuai.' });
    return;
  }

  const { salt, hash } = hashPassword(newPassword);
  const nextVersion = (authRow?.token_version ?? 1) + 1;
  const ts = nowIso();

  runTx(() => {
    db.prepare(
      'INSERT OR REPLACE INTO admin_auth (id, salt, password_hash, token_version, updated_at) VALUES (1, ?, ?, ?, ?)'
    ).run(salt, hash, nextVersion, ts);
    addLog('Password Admin diperbarui.', 'all');
  });

  const nextToken = signSessionToken(nextVersion);
  res.json({ token: nextToken, message: 'Password Admin berhasil diubah.' });
});

// --- PUBLIC TOURNAMENT STATE ---
app.get('/api/tournament/state', (_req, res) => {
  res.json(getStatePayload());
});

// --- TEAM MUTATIONS ---
app.post('/api/teams', requireAdminMiddleware, (req, res) => {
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
  const cleanCode = (typeof shortCode === 'string' && shortCode.trim() ? shortCode.trim() : makeShortCode(cleanName))
    .slice(0, 10)
    .toUpperCase();
  const id = sanitizeId(`${leagueId}_t_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`);

  runTx(() => {
    const currentTeams = readTeams();
    const nextSeed = currentTeams
      .filter((t) => t.leagueId === leagueId)
      .reduce((max, t) => Math.max(max, t.seedNumber), 0) + 1;
    insertTeamRow(
      {
        id,
        leagueId,
        name: cleanName,
        shortCode: cleanCode,
        seedNumber: nextSeed,
        drawnSlot: null,
        isPublic: true,
      },
      nowIso()
    );
    addLog(`Menambahkan tim "${cleanName}" ke ${leagueId.toUpperCase()}.`, leagueId);
  });

  res.json(getStatePayload());
});

app.patch('/api/teams/:id', requireAdminMiddleware, (req, res) => {
  const teamId = sanitizeId(req.params.id || '');
  const { name, shortCode, seedNumber, drawnSlot } = req.body ?? {};

  let found = false;
  runTx(() => {
    const currentTeams = readTeams();
    const currentMatches = readMatches();
    const target = currentTeams.find((t) => t.id === teamId);
    if (!target) return;
    found = true;

    const nextName =
      typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : target.name;
    const nextCode =
      typeof shortCode === 'string' && shortCode.trim()
        ? shortCode.trim().slice(0, 10).toUpperCase()
        : target.shortCode;
    const nextSlot =
      drawnSlot === null || typeof drawnSlot === 'number' ? drawnSlot : target.drawnSlot;

    const leagueOrdered = currentTeams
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
    };

    const insertIdx = Math.max(0, Math.min(withoutTarget.length, desiredOrder - 1));
    withoutTarget.splice(insertIdx, 0, updatedTarget);

    const reindexed = withoutTarget.map((t, idx) => ({
      ...t,
      seedNumber: idx + 1,
    }));

    const ts = nowIso();
    for (const t of reindexed) {
      insertTeamRow(t, ts);
    }

    const reindexedMap = new Map(reindexed.map((t) => [t.id, t]));
    const updatedTeams = currentTeams.map((t) => reindexedMap.get(t.id) ?? t);
    commitResolvedMatchesInTx(currentMatches, updatedTeams);
    addLog(`Memperbarui tim "${nextName}" menjadi urutan #${desiredOrder}.`, target.leagueId);
  });

  if (!found) {
    res.status(404).json({ error: 'Tim tidak ditemukan.' });
    return;
  }

  res.json(getStatePayload());
});

app.delete('/api/teams/:id', requireAdminMiddleware, (req, res) => {
  const teamId = sanitizeId(req.params.id || '');
  runTx(() => {
    const currentTeams = readTeams();
    const currentMatches = readMatches();
    const target = currentTeams.find((t) => t.id === teamId);
    if (!target) return;

    db.prepare('DELETE FROM teams WHERE id = ?').run(teamId);
    const remainingAll = currentTeams.filter((t) => t.id !== teamId);
    const remainingLeague = remainingAll
      .filter((t) => t.leagueId === target.leagueId)
      .sort((a, b) => a.seedNumber - b.seedNumber || a.name.localeCompare(b.name))
      .map((t, idx) => ({ ...t, seedNumber: idx + 1 }));

    const ts = nowIso();
    for (const t of remainingLeague) {
      insertTeamRow(t, ts);
    }

    const map = new Map(remainingLeague.map((t) => [t.id, t]));
    const updatedTeams = remainingAll.map((t) => map.get(t.id) ?? t);
    commitResolvedMatchesInTx(currentMatches, updatedTeams);
    addLog(`Menghapus tim "${target.name}" dari ${target.leagueId.toUpperCase()}.`, target.leagueId);
  });

  res.json(getStatePayload());
});

// --- VENUE MUTATIONS ---
app.post('/api/venues', requireAdminMiddleware, (req, res) => {
  const { name, district, status } = req.body ?? {};
  const cleanName = typeof name === 'string' ? name.trim().slice(0, 80) : '';
  if (!cleanName) {
    res.status(400).json({ error: 'Nama lapangan wajib diisi.' });
    return;
  }
  const cleanDistrict = typeof district === 'string' ? district.trim().slice(0, 80) : '';
  const cleanStatus: Venue['status'] = status === 'maintenance' ? 'maintenance' : 'active';
  const id = sanitizeId(`v_${Date.now()}`);

  runTx(() => {
    const currentVenues = readVenues();
    const nextOrder = currentVenues.reduce((max, v) => Math.max(max, v.order), 0) + 1;
    insertVenueRow(
      {
        id,
        order: nextOrder,
        name: cleanName,
        district: cleanDistrict,
        status: cleanStatus,
        isPublic: true,
      },
      nowIso()
    );
    addLog(`Menambahkan lapangan "${cleanName}".`, 'all');
  });

  res.json(getStatePayload());
});

app.patch('/api/venues/:id', requireAdminMiddleware, (req, res) => {
  const venueId = sanitizeId(req.params.id || '');
  const { name, district, status, order } = req.body ?? {};

  let found = false;
  runTx(() => {
    const currentVenues = readVenues();
    const target = currentVenues.find((v) => v.id === venueId);
    if (!target) return;
    found = true;

    const nextName =
      typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : target.name;
    const nextDistrict =
      typeof district === 'string' ? district.trim().slice(0, 80) : target.district;
    const nextStatus: Venue['status'] =
      status === 'maintenance' || status === 'active' ? status : target.status;
    const nextOrder =
      typeof order === 'number' && Number.isFinite(order) ? Math.max(1, Math.round(order)) : target.order;

    const ts = nowIso();
    insertVenueRow(
      {
        id: venueId,
        order: nextOrder,
        name: nextName,
        district: nextDistrict,
        status: nextStatus,
        isPublic: true,
      },
      ts
    );

    db.prepare('UPDATE matches SET venue_name = ?, updated_at = ? WHERE venue_id = ?').run(
      nextName,
      ts,
      venueId
    );
    addLog(`Memperbarui lapangan "${nextName}".`, 'all');
  });

  if (!found) {
    res.status(404).json({ error: 'Lapangan tidak ditemukan.' });
    return;
  }

  res.json(getStatePayload());
});

app.delete('/api/venues/:id', requireAdminMiddleware, (req, res) => {
  const venueId = sanitizeId(req.params.id || '');
  const currentVenues = readVenues();
  if (currentVenues.length <= 1) {
    res.status(400).json({ error: 'Minimal harus tersedia 1 lapangan aktif.' });
    return;
  }

  runTx(() => {
    const target = currentVenues.find((v) => v.id === venueId);
    if (!target) return;
    const fallback = currentVenues.find((v) => v.id !== venueId)!;
    const ts = nowIso();
    db.prepare('UPDATE matches SET venue_id = ?, venue_name = ?, updated_at = ? WHERE venue_id = ?').run(
      fallback.id,
      fallback.name,
      ts,
      venueId
    );
    db.prepare('DELETE FROM venues WHERE id = ?').run(venueId);
    addLog(`Menghapus lapangan "${target.name}" (jadwal dialihkan ke ${fallback.name}).`, 'all');
  });

  res.json(getStatePayload());
});

// --- DRAWING MUTATIONS ---
app.post('/api/drawing/:leagueId/auto', requireAdminMiddleware, (req, res) => {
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

  runTx(() => {
    const currentTeams = readTeams();
    const currentMatches = readMatches();
    const ts = nowIso();
    const updatedTeams = currentTeams.map((t) => {
      if (t.leagueId !== leagueId) return t;
      const slot = slotByTeam.get(t.id) ?? null;
      const next = { ...t, drawnSlot: slot };
      insertTeamRow(next, ts);
      return next;
    });
    commitResolvedMatchesInTx(currentMatches, updatedTeams);
    addLog(`Drawing otomatis ${leagueId.toUpperCase()} selesai & bagan terisi penuh.`, leagueId);
  });

  res.json(getStatePayload());
});

app.post('/api/drawing/:leagueId/manual', requireAdminMiddleware, (req, res) => {
  const leagueId = req.params.leagueId;
  if (!isValidLeague(leagueId)) {
    res.status(400).json({ error: 'Liga tidak valid.' });
    return;
  }
  const teamId = typeof req.body?.teamId === 'string' ? req.body.teamId : '';
  const slot = req.body?.slot === null || typeof req.body?.slot === 'number' ? req.body.slot : null;

  runTx(() => {
    const currentTeams = readTeams();
    const currentMatches = readMatches();
    const ts = nowIso();
    let changedTeamName = '';
    const updatedTeams = currentTeams.map((t) => {
      if (t.leagueId !== leagueId) return t;
      let nextSlot = t.drawnSlot;
      if (t.id === teamId) {
        nextSlot = slot;
        changedTeamName = t.name;
      } else if (slot !== null && t.drawnSlot === slot) {
        nextSlot = null;
      }
      if (nextSlot !== t.drawnSlot) {
        const next = { ...t, drawnSlot: nextSlot };
        insertTeamRow(next, ts);
        return next;
      }
      return t;
    });
    commitResolvedMatchesInTx(currentMatches, updatedTeams);
    if (changedTeamName) {
      addLog(
        slot !== null
          ? `Drawing manual: "${changedTeamName}" menempati nomor [${slot}].`
          : `Mengosongkan nomor undian "${changedTeamName}".`,
        leagueId
      );
    }
  });

  res.json(getStatePayload());
});

app.post('/api/drawing/:leagueId/reset', requireAdminMiddleware, (req, res) => {
  const leagueId = req.params.leagueId;
  if (!isValidLeague(leagueId)) {
    res.status(400).json({ error: 'Liga tidak valid.' });
    return;
  }

  runTx(() => {
    const currentTeams = readTeams();
    const currentMatches = readMatches();
    const ts = nowIso();

    const updatedTeams = currentTeams.map((t) => {
      if (t.leagueId !== leagueId) return t;
      const next = { ...t, drawnSlot: null };
      insertTeamRow(next, ts);
      return next;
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

    commitResolvedMatchesInTx(updatedMatches, updatedTeams);
    addLog(`Mereset hasil drawing ${leagueId.toUpperCase()}.`, leagueId);
  });

  res.json(getStatePayload());
});

// --- MATCH & SCHEDULE MUTATIONS ---
app.post('/api/matches', requireAdminMiddleware, (req, res) => {
  const body = req.body ?? {};
  if (!isValidLeague(body.leagueId)) {
    res.status(400).json({ error: 'Liga tidak valid.' });
    return;
  }

  runTx(() => {
    const currentTeams = readTeams();
    const currentVenues = readVenues();
    const currentMatches = readMatches();
    const venue = currentVenues.find((v) => v.id === body.venueId) ?? currentVenues[0];
    const id = sanitizeId(`${body.leagueId}_${body.roundKey || 'R16'}_${Date.now()}`);

    const newMatch: Match = {
      id,
      leagueId: body.leagueId,
      roundKey: (body.roundKey || 'R16') as RoundKey,
      roundLabel: String(body.roundLabel || 'Babak 16 Besar').slice(0, 50),
      matchCode: String(body.matchCode || 'X').slice(0, 20),
      order: typeof body.order === 'number' ? body.order : currentMatches.length + 1,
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
    };

    commitResolvedMatchesInTx([...currentMatches, newMatch], currentTeams);
    addLog(`Menambahkan pertandingan ${newMatch.leagueId.toUpperCase()} (${newMatch.matchCode}).`, newMatch.leagueId);
  });

  res.json(getStatePayload());
});

app.patch('/api/matches/:id', requireAdminMiddleware, (req, res) => {
  const matchId = sanitizeId(req.params.id || '');
  const updates = req.body ?? {};

  let found = false;
  runTx(() => {
    const currentTeams = readTeams();
    const currentVenues = readVenues();
    const currentMatches = readMatches();
    const target = currentMatches.find((m) => m.id === matchId);
    if (!target) return;
    found = true;

    const venue =
      typeof updates.venueId === 'string'
        ? currentVenues.find((v) => v.id === updates.venueId)
        : undefined;

    const patched: Match = {
      ...target,
      ...updates,
      id: target.id,
      venueId: venue ? venue.id : (updates.venueId ?? target.venueId),
      venueName: venue ? venue.name : (updates.venueName ?? target.venueName),
    };

    const updatedMatches = currentMatches.map((m) => (m.id === matchId ? patched : m));
    commitResolvedMatchesInTx(updatedMatches, currentTeams);
    addLog(
      `Memperbarui pertandingan ${patched.leagueId.toUpperCase()} Match ${patched.matchCode}.`,
      patched.leagueId
    );
  });

  if (!found) {
    res.status(404).json({ error: 'Pertandingan tidak ditemukan.' });
    return;
  }

  res.json(getStatePayload());
});

app.delete('/api/matches/:id', requireAdminMiddleware, (req, res) => {
  const matchId = sanitizeId(req.params.id || '');
  runTx(() => {
    db.prepare('DELETE FROM matches WHERE id = ?').run(matchId);
    addLog('Menghapus slot pertandingan dari bagan & jadwal.', 'all');
  });
  res.json(getStatePayload());
});

// --- SCHEDULE DATE COLUMNS ---
app.post('/api/schedule/dates', requireAdminMiddleware, (req, res) => {
  const isoDate = typeof req.body?.isoDate === 'string' ? req.body.isoDate.trim().slice(0, 10) : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    res.status(400).json({ error: 'Format tanggal harus YYYY-MM-DD.' });
    return;
  }

  runTx(() => {
    const meta = readMeta();
    if (!meta.scheduleDates.includes(isoDate)) {
      const nextDates = [...meta.scheduleDates, isoDate].sort().slice(0, 30);
      db.prepare(
        'UPDATE tournament_meta SET schedule_dates = ?, updated_at = ? WHERE id = ?'
      ).run(JSON.stringify(nextDates), nowIso(), meta.id);
      addLog(`Menambahkan kolom tanggal jadwal ${isoDate}.`, 'all');
    }
  });

  res.json(getStatePayload());
});

app.patch('/api/schedule/dates', requireAdminMiddleware, (req, res) => {
  const oldDate = typeof req.body?.oldDate === 'string' ? req.body.oldDate.trim().slice(0, 10) : '';
  const newDate = typeof req.body?.newDate === 'string' ? req.body.newDate.trim().slice(0, 10) : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(oldDate) || !/^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
    res.status(400).json({ error: 'Format tanggal harus YYYY-MM-DD.' });
    return;
  }

  runTx(() => {
    const meta = readMeta();
    const nextDates = Array.from(
      new Set(meta.scheduleDates.map((d) => (d === oldDate ? newDate : d)))
    )
      .sort()
      .slice(0, 30);
    const ts = nowIso();
    db.prepare(
      'UPDATE tournament_meta SET schedule_dates = ?, updated_at = ? WHERE id = ?'
    ).run(JSON.stringify(nextDates), ts, meta.id);
    db.prepare('UPDATE matches SET match_date = ?, updated_at = ? WHERE match_date = ?').run(
      newDate,
      ts,
      oldDate
    );
    addLog(`Mengubah tanggal jadwal ${oldDate} menjadi ${newDate}.`, 'all');
  });

  res.json(getStatePayload());
});

app.delete('/api/schedule/dates/:date', requireAdminMiddleware, (req, res) => {
  const isoDate = (req.params.date || '').trim().slice(0, 10);
  const meta = readMeta();
  const nextDates = meta.scheduleDates.filter((d) => d !== isoDate);
  if (nextDates.length === 0) {
    res.status(400).json({ error: 'Minimal harus ada 1 kolom tanggal pada jadwal.' });
    return;
  }

  runTx(() => {
    db.prepare(
      'UPDATE tournament_meta SET schedule_dates = ?, updated_at = ? WHERE id = ?'
    ).run(JSON.stringify(nextDates), nowIso(), meta.id);
    addLog(`Menghapus kolom tanggal jadwal ${isoDate}.`, 'all');
  });

  res.json(getStatePayload());
});

// --- RESET INITIAL TOURNAMENT DATA ---
app.post('/api/tournament/reset', requireAdminMiddleware, (req, res) => {
  const scope = req.body?.scope === 'drawing' ? 'drawing' : 'all';

  if (scope === 'drawing') {
    runTx(() => {
      const ts = nowIso();
      const currentTeams = readTeams().map((t) => {
        const next = { ...t, drawnSlot: null };
        insertTeamRow(next, ts);
        return next;
      });
      const currentMatches = readMatches().map((m) => ({
        ...m,
        homeTeamId: null,
        awayTeamId: null,
        homeScore: null,
        awayScore: null,
        winnerSide: null,
        status: 'scheduled' as const,
      }));
      commitResolvedMatchesInTx(currentMatches, currentTeams);
      addLog('Mereset seluruh hasil drawing & skor ke kondisi awal.', 'all');
    });
  } else {
    seedInitialData(true);
    runTx(() => {
      addLog('Mereset seluruh data turnamen (tim, urutan, lapangan, jadwal) ke data awal 2026.', 'all');
    });
  }

  res.json(getStatePayload());
});

// --- VITE DEV MIDDLEWARE OR PRODUCTION STATIC DIST ---
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
