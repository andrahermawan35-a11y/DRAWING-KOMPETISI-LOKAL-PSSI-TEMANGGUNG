import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  INITIAL_MATCHES,
  INITIAL_TEAMS,
  INITIAL_TOURNAMENT_META,
  INITIAL_VENUES,
  resolveBracketMatches,
} from '../src/data/seedData.ts';
import type {
  ActivityLog,
  LeagueId,
  Match,
  MatchStatus,
  RoundKey,
  Team,
  TournamentMeta,
  Venue,
} from '../src/types/tournament.ts';

export interface AuthRecord {
  salt: string;
  passwordHash: string;
  tokenVersion: number;
  updatedAt: string;
}

export interface TournamentStatePayload {
  teams: Team[];
  venues: Venue[];
  matches: Match[];
  meta: TournamentMeta;
  activities: ActivityLog[];
  storagePersistent?: boolean;
  storageMode?: string;
}

export interface StoreDocument {
  auth: AuthRecord | null;
  teams: Team[];
  venues: Venue[];
  matches: Match[];
  meta: TournamentMeta;
  activities: ActivityLog[];
  isModified: boolean;
}

export interface StorageBackend {
  readonly mode: string;
  readonly persistent: boolean;
  init(): Promise<void>;
  getAuth(): Promise<AuthRecord | null>;
  saveAuth(auth: AuthRecord): Promise<void>;
  getState(): Promise<TournamentStatePayload>;
  isModified(): Promise<boolean>;
  mutate<T>(
    fn: (doc: StoreDocument) => { doc: StoreDocument; result: T; changed?: boolean }
  ): Promise<T>;
  resetAll(): Promise<TournamentStatePayload>;
}

function nowIso(): string {
  return new Date().toISOString();
}

function createInitialDocument(existingAuth: AuthRecord | null = null): StoreDocument {
  const teams = INITIAL_TEAMS.map((t) => ({ ...t }));
  const venues = INITIAL_VENUES.map((v) => ({ ...v }));
  const matches = resolveBracketMatches(
    INITIAL_MATCHES.map((m) => ({ ...m })),
    teams
  );
  const meta: TournamentMeta = {
    ...INITIAL_TOURNAMENT_META,
    scheduleDates: [...INITIAL_TOURNAMENT_META.scheduleDates],
    seeded: true,
    isPublic: true,
    updatedAt: nowIso(),
  };
  return {
    auth: existingAuth,
    teams,
    venues,
    matches,
    meta,
    activities: [],
    isModified: false,
  };
}

function normalizeSnapshot(raw: Partial<StoreDocument> | null | undefined): StoreDocument {
  if (!raw || !Array.isArray(raw.teams) || !Array.isArray(raw.venues) || !Array.isArray(raw.matches)) {
    return createInitialDocument(raw?.auth ?? null);
  }
  const teams = raw.teams.map((t) => ({ ...t }));
  const venues = raw.venues.map((v) => ({ ...v }));
  const matches = resolveBracketMatches(raw.matches.map((m) => ({ ...m })), teams);
  const meta: TournamentMeta = raw.meta
    ? {
        ...raw.meta,
        scheduleDates: Array.isArray(raw.meta.scheduleDates)
          ? [...raw.meta.scheduleDates]
          : [...INITIAL_TOURNAMENT_META.scheduleDates],
      }
    : { ...INITIAL_TOURNAMENT_META, seeded: true };
  const activities = Array.isArray(raw.activities) ? raw.activities.slice(0, 12) : [];
  return {
    auth: raw.auth ?? null,
    teams,
    venues,
    matches,
    meta,
    activities,
    isModified: Boolean(raw.isModified),
  };
}

// ============================================================================
// 1. Local SQLite Backend (AI Studio / Persistent Node Servers)
// ============================================================================
class SqliteStorageBackend implements StorageBackend {
  public readonly mode = 'sqlite';
  public readonly persistent = true;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private db: any = null;
  private initPromise: Promise<void> | null = null;

  public async init(): Promise<void> {
    if (this.db) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const { DatabaseSync } = await import('node:sqlite');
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

      this.db = db;
      const metaCount = db.prepare('SELECT COUNT(*) as cnt FROM tournament_meta').get() as {
        cnt: number;
      };
      if (metaCount.cnt === 0) {
        this.seedInDb(false);
      }
    })();

    return this.initPromise;
  }

  private runTx<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const res = fn();
      this.db.exec('COMMIT');
      return res;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private insertTeamRow(t: Team, ts: string): void {
    this.db
      .prepare(
        'INSERT OR REPLACE INTO teams (id, league_id, name, short_code, seed_number, drawn_slot, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        t.id,
        t.leagueId,
        t.name.slice(0, 80),
        t.shortCode.slice(0, 10),
        t.seedNumber,
        t.drawnSlot,
        ts
      );
  }

  private insertVenueRow(v: Venue, ts: string): void {
    this.db
      .prepare(
        'INSERT OR REPLACE INTO venues (id, sort_order, name, district, status, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(v.id, v.order, v.name.slice(0, 80), v.district.slice(0, 80), v.status, ts);
  }

  private insertMatchRow(m: Match, ts: string): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO matches (
          id, league_id, round_key, round_label, match_code, sort_order,
          home_source_type, home_slot, home_from_match, home_team_id, home_team_name,
          away_source_type, away_slot, away_from_match, away_team_id, away_team_name,
          match_date, match_time, venue_id, venue_name,
          home_score, away_score, winner_side, status, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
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

  private seedInDb(clearExisting: boolean): void {
    const ts = nowIso();
    this.runTx(() => {
      if (clearExisting) {
        this.db.exec(
          'DELETE FROM teams; DELETE FROM venues; DELETE FROM matches; DELETE FROM tournament_meta;'
        );
      }
      for (const t of INITIAL_TEAMS) this.insertTeamRow(t, ts);
      for (const v of INITIAL_VENUES) this.insertVenueRow(v, ts);
      for (const m of INITIAL_MATCHES) this.insertMatchRow(m, ts);
      this.db
        .prepare(
          'INSERT OR REPLACE INTO tournament_meta (id, title, season, schedule_dates, seeded, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(
          INITIAL_TOURNAMENT_META.id,
          INITIAL_TOURNAMENT_META.title,
          INITIAL_TOURNAMENT_META.season,
          JSON.stringify(INITIAL_TOURNAMENT_META.scheduleDates),
          1,
          ts
        );
    });
  }

  private readTeams(): Team[] {
    const rows = this.db
      .prepare(
        'SELECT id, league_id, name, short_code, seed_number, drawn_slot, updated_at FROM teams ORDER BY seed_number ASC, name ASC'
      )
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      leagueId: String(r.league_id) as LeagueId,
      name: String(r.name),
      shortCode: String(r.short_code),
      seedNumber: Number(r.seed_number),
      drawnSlot: r.drawn_slot === null ? null : Number(r.drawn_slot),
      isPublic: true,
      updatedAt: String(r.updated_at),
    }));
  }

  private readVenues(): Venue[] {
    const rows = this.db
      .prepare(
        'SELECT id, sort_order, name, district, status, updated_at FROM venues ORDER BY sort_order ASC, name ASC'
      )
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      order: Number(r.sort_order),
      name: String(r.name),
      district: String(r.district),
      status: String(r.status) as Venue['status'],
      isPublic: true,
      updatedAt: String(r.updated_at),
    }));
  }

  private readMatches(): Match[] {
    const rows = this.db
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

  private readMeta(): TournamentMeta {
    const row = this.db.prepare('SELECT * FROM tournament_meta LIMIT 1').get() as
      | Record<string, unknown>
      | undefined;
    if (!row) return { ...INITIAL_TOURNAMENT_META, seeded: true };
    return {
      id: String(row.id),
      title: String(row.title),
      season: String(row.season),
      scheduleDates: JSON.parse(String(row.schedule_dates)) as string[],
      seeded: Boolean(row.seeded),
      isPublic: true,
      updatedAt: String(row.updated_at),
    };
  }

  private readActivities(): ActivityLog[] {
    const rows = this.db
      .prepare('SELECT id, action, league_id, created_at FROM activity_logs ORDER BY created_at DESC LIMIT 12')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      action: String(r.action),
      leagueId: String(r.league_id) as LeagueId | 'all',
      actorUid: 'admin',
      isPublic: true,
      createdAt: String(r.created_at),
    }));
  }

  public async getAuth(): Promise<AuthRecord | null> {
    await this.init();
    const row = this.db
      .prepare('SELECT salt, password_hash, token_version, updated_at FROM admin_auth WHERE id = 1')
      .get() as
      | { salt: string; password_hash: string; token_version: number; updated_at: string }
      | undefined;
    if (!row) return null;
    return {
      salt: row.salt,
      passwordHash: row.password_hash,
      tokenVersion: row.token_version,
      updatedAt: row.updated_at,
    };
  }

  public async saveAuth(auth: AuthRecord): Promise<void> {
    await this.init();
    this.runTx(() => {
      this.db
        .prepare(
          'INSERT OR REPLACE INTO admin_auth (id, salt, password_hash, token_version, updated_at) VALUES (1, ?, ?, ?, ?)'
        )
        .run(auth.salt, auth.passwordHash, auth.tokenVersion, auth.updatedAt);
    });
  }

  public async getState(): Promise<TournamentStatePayload> {
    await this.init();
    const teams = this.readTeams();
    const venues = this.readVenues();
    const matches = resolveBracketMatches(this.readMatches(), teams);
    const meta = this.readMeta();
    const activities = this.readActivities();
    return {
      teams,
      venues,
      matches,
      meta,
      activities,
      storagePersistent: true,
      storageMode: this.mode,
    };
  }

  public async isModified(): Promise<boolean> {
    await this.init();
    const cnt = this.db.prepare('SELECT COUNT(*) as c FROM activity_logs').get() as { c: number };
    return cnt.c > 0;
  }

  public async mutate<T>(
    fn: (doc: StoreDocument) => { doc: StoreDocument; result: T; changed?: boolean }
  ): Promise<T> {
    await this.init();
    return this.runTx(() => {
      const auth = (() => {
        const row = this.db
          .prepare('SELECT salt, password_hash, token_version, updated_at FROM admin_auth WHERE id = 1')
          .get() as
          | { salt: string; password_hash: string; token_version: number; updated_at: string }
          | undefined;
        return row
          ? {
              salt: row.salt,
              passwordHash: row.password_hash,
              tokenVersion: row.token_version,
              updatedAt: row.updated_at,
            }
          : null;
      })();

      const currentDoc: StoreDocument = {
        auth,
        teams: this.readTeams(),
        venues: this.readVenues(),
        matches: this.readMatches(),
        meta: this.readMeta(),
        activities: this.readActivities(),
        isModified: true,
      };

      const { doc: nextDoc, result, changed = true } = fn(currentDoc);
      if (changed) {
        const ts = nowIso();
        const resolvedMatches = resolveBracketMatches(nextDoc.matches, nextDoc.teams);
        this.db.exec('DELETE FROM teams; DELETE FROM venues; DELETE FROM matches; DELETE FROM activity_logs;');
        for (const t of nextDoc.teams) this.insertTeamRow(t, ts);
        for (const v of nextDoc.venues) this.insertVenueRow(v, ts);
        for (const m of resolvedMatches) this.insertMatchRow(m, ts);
        this.db
          .prepare(
            'INSERT OR REPLACE INTO tournament_meta (id, title, season, schedule_dates, seeded, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
          )
          .run(
            nextDoc.meta.id,
            nextDoc.meta.title,
            nextDoc.meta.season,
            JSON.stringify(nextDoc.meta.scheduleDates),
            nextDoc.meta.seeded ? 1 : 0,
            ts
          );
        for (const a of nextDoc.activities.slice(0, 12)) {
          this.db
            .prepare(
              'INSERT OR REPLACE INTO activity_logs (id, action, league_id, created_at) VALUES (?, ?, ?, ?)'
            )
            .run(a.id, a.action.slice(0, 140), a.leagueId, String(a.createdAt || ts));
        }
        if (nextDoc.auth) {
          this.db
            .prepare(
              'INSERT OR REPLACE INTO admin_auth (id, salt, password_hash, token_version, updated_at) VALUES (1, ?, ?, ?, ?)'
            )
            .run(
              nextDoc.auth.salt,
              nextDoc.auth.passwordHash,
              nextDoc.auth.tokenVersion,
              nextDoc.auth.updatedAt
            );
        }
      }
      return result;
    });
  }

  public async resetAll(): Promise<TournamentStatePayload> {
    await this.init();
    this.seedInDb(true);
    return this.getState();
  }
}

// ============================================================================
// 2. Document-Based Storage Adapters (Upstash/Vercel KV, Firestore, or /tmp)
// ============================================================================
interface JsonAdapterDriver {
  readonly mode: string;
  readonly persistent: boolean;
  readRaw(): Promise<StoreDocument | null>;
  writeRaw(doc: StoreDocument): Promise<void>;
}

class UpstashRestDriver implements JsonAdapterDriver {
  public readonly mode = 'upstash-redis';
  public readonly persistent = true;
  private readonly url: string;
  private readonly token: string;
  private readonly key = 'pssi_temanggung_tournament_v1';

  constructor(url: string, token: string) {
    this.url = url.replace(/\/+$/, '');
    this.token = token;
  }

  private async execRedis(command: string[]): Promise<unknown> {
    const res = await fetch(this.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
    });
    if (!res.ok) {
      throw new Error(`Redis HTTP error ${res.status}`);
    }
    const payload = (await res.json()) as { result?: unknown; error?: string };
    if (payload.error) throw new Error(payload.error);
    return payload.result;
  }

  public async readRaw(): Promise<StoreDocument | null> {
    const raw = await this.execRedis(['GET', this.key]);
    if (typeof raw !== 'string' || !raw) return null;
    try {
      return normalizeSnapshot(JSON.parse(raw) as Partial<StoreDocument>);
    } catch {
      return null;
    }
  }

  public async writeRaw(doc: StoreDocument): Promise<void> {
    await this.execRedis(['SET', this.key, JSON.stringify(doc)]);
  }
}

interface FirebaseServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

class FirestoreRestDriver implements JsonAdapterDriver {
  public readonly mode = 'firestore';
  public readonly persistent = true;
  private readonly sa: FirebaseServiceAccount;
  private readonly databaseId: string;
  private cachedToken: { token: string; expiresAt: number } | null = null;

  constructor(sa: FirebaseServiceAccount, databaseId: string) {
    this.sa = sa;
    this.databaseId = databaseId;
  }

  private async getAccessToken(): Promise<string> {
    if (this.cachedToken && this.cachedToken.expiresAt > Date.now() + 60_000) {
      return this.cachedToken.token;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claim = Buffer.from(
      JSON.stringify({
        iss: this.sa.client_email,
        scope: 'https://www.googleapis.com/auth/datastore',
        aud: 'https://oauth2.googleapis.com/token',
        iat: nowSec,
        exp: nowSec + 3600,
      })
    ).toString('base64url');

    const signInput = `${header}.${claim}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(signInput);
    const signature = signer.sign(this.sa.private_key, 'base64url');
    const assertion = `${signInput}.${signature}`;

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });
    if (!res.ok) {
      throw new Error(`Google OAuth error ${res.status}`);
    }
    const data = (await res.json()) as { access_token: string; expires_in?: number };
    this.cachedToken = {
      token: data.access_token,
      expiresAt: Date.now() + (data.expires_in ?? 3500) * 1000,
    };
    return data.access_token;
  }

  private getDocUrl(): string {
    return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      this.sa.project_id
    )}/databases/${encodeURIComponent(this.databaseId)}/documents/app_state/tournament_v1`;
  }

  public async readRaw(): Promise<StoreDocument | null> {
    const token = await this.getAccessToken();
    const res = await fetch(this.getDocUrl(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Firestore read error ${res.status}`);
    const payload = (await res.json()) as {
      fields?: { snapshot?: { stringValue?: string } };
    };
    const raw = payload.fields?.snapshot?.stringValue;
    if (!raw) return null;
    try {
      return normalizeSnapshot(JSON.parse(raw) as Partial<StoreDocument>);
    } catch {
      return null;
    }
  }

  public async writeRaw(doc: StoreDocument): Promise<void> {
    const token = await this.getAccessToken();
    const res = await fetch(this.getDocUrl(), {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          snapshot: { stringValue: JSON.stringify(doc) },
          updatedAt: { stringValue: nowIso() },
        },
      }),
    });
    if (!res.ok) throw new Error(`Firestore write error ${res.status}`);
  }
}

class TmpFileDriver implements JsonAdapterDriver {
  public readonly mode = 'vercel-tmp';
  public readonly persistent = false;
  private readonly filePath = path.join('/tmp', 'pssi-temanggung-store-v1.json');

  public async readRaw(): Promise<StoreDocument | null> {
    try {
      if (!fs.existsSync(this.filePath)) return null;
      const raw = fs.readFileSync(this.filePath, 'utf8');
      return normalizeSnapshot(JSON.parse(raw) as Partial<StoreDocument>);
    } catch {
      return null;
    }
  }

  public async writeRaw(doc: StoreDocument): Promise<void> {
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(doc), 'utf8');
    } catch {
      // Fallback memory-only if /tmp unavailable
    }
  }
}

class DocumentStorageBackend implements StorageBackend {
  public readonly mode: string;
  public readonly persistent: boolean;
  private readonly driver: JsonAdapterDriver;
  private cachedDoc: StoreDocument | null = null;
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor(driver: JsonAdapterDriver) {
    this.driver = driver;
    this.mode = driver.mode;
    this.persistent = driver.persistent;
  }

  private async loadLatest(): Promise<StoreDocument> {
    const remote = await this.driver.readRaw();
    if (remote) {
      this.cachedDoc = remote;
      return remote;
    }
    if (this.cachedDoc) return this.cachedDoc;
    const seeded = createInitialDocument(null);
    await this.driver.writeRaw(seeded);
    this.cachedDoc = seeded;
    return seeded;
  }

  public async init(): Promise<void> {
    await this.loadLatest();
  }

  public async getAuth(): Promise<AuthRecord | null> {
    const doc = await this.loadLatest();
    return doc.auth;
  }

  public async saveAuth(auth: AuthRecord): Promise<void> {
    await this.mutate((doc) => ({
      doc: { ...doc, auth },
      result: undefined,
      changed: true,
    }));
  }

  public async getState(): Promise<TournamentStatePayload> {
    const doc = await this.loadLatest();
    return {
      teams: doc.teams,
      venues: doc.venues,
      matches: resolveBracketMatches(doc.matches, doc.teams),
      meta: doc.meta,
      activities: doc.activities.slice(0, 12),
      storagePersistent: this.persistent,
      storageMode: this.mode,
    };
  }

  public async isModified(): Promise<boolean> {
    const doc = await this.loadLatest();
    return doc.isModified;
  }

  public async mutate<T>(
    fn: (doc: StoreDocument) => { doc: StoreDocument; result: T; changed?: boolean }
  ): Promise<T> {
    const run = async (): Promise<T> => {
      const current = await this.loadLatest();
      const cloned = normalizeSnapshot(JSON.parse(JSON.stringify(current)) as StoreDocument);
      const { doc: nextDoc, result, changed = true } = fn(cloned);
      if (changed) {
        const normalizedNext = normalizeSnapshot({ ...nextDoc, isModified: true });
        await this.driver.writeRaw(normalizedNext);
        this.cachedDoc = normalizedNext;
      }
      return result;
    };

    const nextTask = this.writeQueue.then(run, run);
    this.writeQueue = nextTask.catch(() => undefined);
    return nextTask;
  }

  public async resetAll(): Promise<TournamentStatePayload> {
    return this.mutate((doc) => {
      const fresh = createInitialDocument(doc.auth);
      fresh.isModified = true;
      return { doc: fresh, result: undefined, changed: true };
    }).then(() => this.getState());
  }
}

function tryParseFirestoreServiceAccount(): FirebaseServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<FirebaseServiceAccount>;
    if (parsed.project_id && parsed.client_email && parsed.private_key) {
      return {
        project_id: parsed.project_id,
        client_email: parsed.client_email,
        private_key: parsed.private_key.replace(/\\n/g, '\n'),
      };
    }
  } catch {
    // Ignore malformed env
  }
  return null;
}

function isWritableLocalRuntime(): boolean {
  if (process.env.VERCEL === '1' || process.env.VERCEL === 'true') return false;
  if (process.env.AWS_LAMBDA_FUNCTION_NAME) return false;
  if (process.env.VERCEL_ENV) return false;
  return true;
}

export function createStorageBackend(): StorageBackend {
  // 1. Upstash Redis / Vercel KV REST API (works anywhere, ideal for Vercel)
  const kvUrl =
    process.env.KV_REST_API_URL?.trim() || process.env.UPSTASH_REDIS_REST_URL?.trim() || '';
  const kvToken =
    process.env.KV_REST_API_TOKEN?.trim() || process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || '';
  if (kvUrl && kvToken && kvUrl.startsWith('https://')) {
    return new DocumentStorageBackend(new UpstashRestDriver(kvUrl, kvToken));
  }

  // 2. Firebase Firestore REST API via Service Account JSON
  const sa = tryParseFirestoreServiceAccount();
  if (sa) {
    const dbId =
      process.env.FIREBASE_DATABASE_ID?.trim() || 'ai-studio-bd56ad37-3a39-4c0a-8f3c-f501a2feccf7';
    return new DocumentStorageBackend(new FirestoreRestDriver(sa, dbId));
  }

  // 3. Local writable Node server -> SQLite (./data/tournament.db)
  if (isWritableLocalRuntime()) {
    return new SqliteStorageBackend();
  }

  // 4. Serverless / read-only filesystem fallback (/tmp JSON)
  return new DocumentStorageBackend(new TmpFileDriver());
}
