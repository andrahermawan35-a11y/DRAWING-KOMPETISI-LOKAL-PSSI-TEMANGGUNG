export type LeagueId = 'liga1' | 'liga2' | 'liga3';

export type RoundKey = 'PRE' | 'R16' | 'QF' | 'SF' | 'FINAL';

export type MatchStatus = 'scheduled' | 'live' | 'completed';

export interface Team {
  id: string;
  leagueId: LeagueId;
  name: string;
  shortCode: string;
  seedNumber: number;
  drawnSlot: number | null;
  isPublic: boolean;
  updatedAt?: unknown;
}

export interface Venue {
  id: string;
  order: number;
  name: string;
  district: string;
  status: 'active' | 'maintenance';
  isPublic: boolean;
  updatedAt?: unknown;
}

export interface Match {
  id: string;
  leagueId: LeagueId;
  roundKey: RoundKey;
  roundLabel: string;
  matchCode: string;
  order: number;
  homeSourceType: 'slot' | 'winner';
  homeSlot: number | null;
  homeFromMatch: string | null;
  homeTeamId: string | null;
  homeTeamName: string;
  awaySourceType: 'slot' | 'winner';
  awaySlot: number | null;
  awayFromMatch: string | null;
  awayTeamId: string | null;
  awayTeamName: string;
  date: string; // YYYY-MM-DD
  time: string; // e.g., "15.30"
  venueId: string;
  venueName: string;
  homeScore: number | null;
  awayScore: number | null;
  winnerSide: 'home' | 'away' | null;
  status: MatchStatus;
  isPublic: boolean;
  updatedAt?: unknown;
}

export interface TournamentMeta {
  id: string;
  title: string;
  season: string;
  scheduleDates: string[];
  seeded: boolean;
  isPublic: boolean;
  updatedAt?: unknown;
}

export interface ActivityLog {
  id: string;
  action: string;
  leagueId: LeagueId | 'all';
  actorUid: string;
  isPublic: boolean;
  createdAt?: unknown;
}

export type ActivePage =
  | 'dashboard'
  | 'teams-liga1'
  | 'teams-liga2'
  | 'teams-liga3'
  | 'venues'
  | 'bracket'
  | 'drawing'
  | 'schedule';

export interface LeagueConfig {
  id: LeagueId;
  name: string;
  shortName: string;
  expectedTeams: number;
  accentHex: string;
  softBgHex: string;
  textHex: string;
  borderHex: string;
}
