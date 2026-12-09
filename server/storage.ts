import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  INITIAL_MATCHES,
  INITIAL_TEAMS,
  INITIAL_TOURNAMENT_META,
  INITIAL_VENUES,
  reconcileLegacySchedule,
  resolveBracketMatches,
} from '../src/data/seedData.ts';
import type {
  ActivityLog,
  Match,
  Team,
  TournamentMeta,
  Venue,
} from '../src/types/tournament.ts';

export interface AuthRecord {
  salt: string;
  passwordHash: string;
  tokenVersion: number;
  sessionSecret?: string;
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
  const rawVenues = raw.venues.map((v) => ({ ...v }));
  const rawMeta: TournamentMeta = raw.meta
    ? {
        ...raw.meta,
        scheduleDates: Array.isArray(raw.meta.scheduleDates)
          ? [...raw.meta.scheduleDates]
          : [...INITIAL_TOURNAMENT_META.scheduleDates],
      }
    : { ...INITIAL_TOURNAMENT_META, seeded: true };
  const reconciled = reconcileLegacySchedule(
    rawVenues,
    raw.matches.map((m) => ({ ...m })),
    rawMeta
  );
  const matches = resolveBracketMatches(reconciled.matches, teams);
  const activities = Array.isArray(raw.activities) ? raw.activities.slice(0, 12) : [];
  return {
    auth: raw.auth ?? null,
    teams,
    venues: reconciled.venues,
    matches,
    meta: reconciled.meta,
    activities,
    isModified: Boolean(raw.isModified),
  };
}

// ============================================================================
// Document-Based Storage Adapters (Upstash/Vercel KV, Firestore, or /tmp)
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

export function isWritableLocalRuntime(): boolean {
  if (process.env.VERCEL === '1' || process.env.VERCEL === 'true') return false;
  if (process.env.AWS_LAMBDA_FUNCTION_NAME) return false;
  if (process.env.VERCEL_ENV) return false;
  return true;
}

export function createStorageBackend(localFactory?: () => StorageBackend): StorageBackend {
  // 1. Upstash Redis / Vercel KV REST API (works identically on AI Studio & Vercel)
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
  if (localFactory && isWritableLocalRuntime()) {
    return localFactory();
  }

  // 4. Serverless / read-only filesystem fallback (/tmp JSON)
  return new DocumentStorageBackend(new TmpFileDriver());
}
