import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
  LeagueId,
  Match,
  MatchStatus,
  RoundKey,
  Team,
  TournamentMeta,
  Venue,
} from '../src/types/tournament.ts';
import type {
  AuthRecord,
  StorageBackend,
  StoreDocument,
  TournamentStatePayload,
} from './storage.ts';

function nowIso(): string {
  return new Date().toISOString();
}

export class SqliteStorageBackend implements StorageBackend {
  public readonly mode = 'sqlite';
  public readonly persistent = true;
  private db: DatabaseSync | null = null;
  private initPromise: Promise<void> | null = null;

  public async init(): Promise<void> {
    if (this.db) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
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
          session_secret TEXT,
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

      // Safe migration for existing SQLite databases created before session_secret column
      const cols = db.prepare('PRAGMA table_info(admin_auth)').all() as Array<{ name: string }>;
      if (!cols.some((c) => c.name === 'session_secret')) {
        db.exec('ALTER TABLE admin_auth ADD COLUMN session_secret TEXT;');
      }

      this.db = db;
      const metaCount = db.prepare('SELECT COUNT(*) as cnt FROM tournament_meta').get() as {
        cnt: number;
      };
      if (metaCount.cnt === 0) {
        this.seedInDb(false);
      } else {
        const reconciled = reconcileLegacySchedule(
          this.readVenues(),
          this.readMatches(),
          this.readMeta()
        );
        if (reconciled.changed) {
          const ts = nowIso();
          this.runTx(() => {
            db.exec('DELETE FROM venues; DELETE FROM matches;');
            for (const v of reconciled.venues) this.insertVenueRow(v, ts);
            for (const m of reconciled.matches) this.insertMatchRow(m, ts);
            db.prepare(
              'INSERT OR REPLACE INTO tournament_meta (id, title, season, schedule_dates, seeded, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
            ).run(
              reconciled.meta.id,
              reconciled.meta.title,
              reconciled.meta.season,
              JSON.stringify(reconciled.meta.scheduleDates),
              reconciled.meta.seeded ? 1 : 0,
              ts
            );
          });
        }
      }
    })();

    return this.initPromise;
  }

  private getDb(): DatabaseSync {
    if (!this.db) throw new Error('SQLite not initialized');
    return this.db;
  }

  private runTx<T>(fn: () => T): T {
    const db = this.getDb();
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

  private insertTeamRow(t: Team, ts: string): void {
    this.getDb()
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
    this.getDb()
      .prepare(
        'INSERT OR REPLACE INTO venues (id, sort_order, name, district, status, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(v.id, v.order, v.name.slice(0, 80), v.district.slice(0, 80), v.status, ts);
  }

  private insertMatchRow(m: Match, ts: string): void {
    this.getDb()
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
    const db = this.getDb();
    const ts = nowIso();
    this.runTx(() => {
      if (clearExisting) {
        db.exec(
          'DELETE FROM teams; DELETE FROM venues; DELETE FROM matches; DELETE FROM tournament_meta;'
        );
      }
      for (const t of INITIAL_TEAMS) this.insertTeamRow(t, ts);
      for (const v of INITIAL_VENUES) this.insertVenueRow(v, ts);
      for (const m of INITIAL_MATCHES) this.insertMatchRow(m, ts);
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

  private readTeams(): Team[] {
    const rows = this.getDb()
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
    const rows = this.getDb()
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
    const rows = this.getDb()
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
    const row = this.getDb().prepare('SELECT * FROM tournament_meta LIMIT 1').get() as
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
    const rows = this.getDb()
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

  private readAuthRow(): AuthRecord | null {
    const row = this.getDb()
      .prepare('SELECT salt, password_hash, token_version, session_secret, updated_at FROM admin_auth WHERE id = 1')
      .get() as
      | {
          salt: string;
          password_hash: string;
          token_version: number;
          session_secret?: string | null;
          updated_at: string;
        }
      | undefined;
    if (!row) return null;
    return {
      salt: row.salt,
      passwordHash: row.password_hash,
      tokenVersion: row.token_version,
      sessionSecret: row.session_secret || undefined,
      updatedAt: row.updated_at,
    };
  }

  public async getAuth(): Promise<AuthRecord | null> {
    await this.init();
    return this.readAuthRow();
  }

  public async saveAuth(auth: AuthRecord): Promise<void> {
    await this.init();
    this.runTx(() => {
      this.getDb()
        .prepare(
          'INSERT OR REPLACE INTO admin_auth (id, salt, password_hash, token_version, session_secret, updated_at) VALUES (1, ?, ?, ?, ?, ?)'
        )
        .run(
          auth.salt,
          auth.passwordHash,
          auth.tokenVersion,
          auth.sessionSecret ?? null,
          auth.updatedAt
        );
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
    const cnt = this.getDb()
      .prepare('SELECT COUNT(*) as c FROM activity_logs')
      .get() as { c: number };
    return cnt.c > 0;
  }

  public async mutate<T>(
    fn: (doc: StoreDocument) => { doc: StoreDocument; result: T; changed?: boolean }
  ): Promise<T> {
    await this.init();
    return this.runTx(() => {
      const db = this.getDb();
      const currentDoc: StoreDocument = {
        auth: this.readAuthRow(),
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
        db.exec(
          'DELETE FROM teams; DELETE FROM venues; DELETE FROM matches; DELETE FROM activity_logs;'
        );
        for (const t of nextDoc.teams) this.insertTeamRow(t, ts);
        for (const v of nextDoc.venues) this.insertVenueRow(v, ts);
        for (const m of resolvedMatches) this.insertMatchRow(m, ts);
        db.prepare(
          'INSERT OR REPLACE INTO tournament_meta (id, title, season, schedule_dates, seeded, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(
          nextDoc.meta.id,
          nextDoc.meta.title,
          nextDoc.meta.season,
          JSON.stringify(nextDoc.meta.scheduleDates),
          nextDoc.meta.seeded ? 1 : 0,
          ts
        );
        for (const a of nextDoc.activities.slice(0, 12)) {
          db.prepare(
            'INSERT OR REPLACE INTO activity_logs (id, action, league_id, created_at) VALUES (?, ?, ?, ?)'
          ).run(a.id, a.action.slice(0, 140), a.leagueId, String(a.createdAt || ts));
        }
        if (nextDoc.auth) {
          db.prepare(
            'INSERT OR REPLACE INTO admin_auth (id, salt, password_hash, token_version, session_secret, updated_at) VALUES (1, ?, ?, ?, ?, ?)'
          ).run(
            nextDoc.auth.salt,
            nextDoc.auth.passwordHash,
            nextDoc.auth.tokenVersion,
            nextDoc.auth.sessionSecret ?? null,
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
