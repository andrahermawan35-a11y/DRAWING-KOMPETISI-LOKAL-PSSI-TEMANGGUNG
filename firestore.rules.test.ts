/**
 * Security Rule Verification Matrix for PSSI Kabupaten Temanggung Firestore Rules.
 * Maps each of the 12 adversarial "Dirty Dozen" payloads to expected rule enforcement.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'delete' | 'get' | 'list';
  expected: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Team Creation',
    collection: 'teams',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isAdmin() requires isSignedIn()',
  },
  {
    id: 2,
    name: 'Non-Admin Signed-In Mutation',
    collection: 'matches',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isAdmin() verifies email + email_verified or /admins/{uid}',
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoof',
    collection: 'venues',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isAdmin() mandates request.auth.token.email_verified == true',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Team',
    collection: 'teams',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidTeam() enforces keys().hasOnly([...])',
  },
  {
    id: 5,
    name: 'Path ID Poisoning',
    collection: 'teams',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidId(teamId) enforces ^[a-zA-Z0-9_\\-]+$ and size <= 128',
  },
  {
    id: 6,
    name: 'Client Timestamp Forgery',
    collection: 'teams',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().updatedAt == request.time',
  },
  {
    id: 7,
    name: 'PII Blanket Read on Admins',
    collection: 'admins',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'allow list: if isAdmin() && resource.data.uid == request.auth.uid',
  },
  {
    id: 8,
    name: 'Self-Assigned Admin Escalation',
    collection: 'admins',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'allow create: if isBootstrappedAdmin()',
  },
  {
    id: 9,
    name: 'Oversized String Resource Exhaustion',
    collection: 'venues',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidVenue() checks name.size() <= 80 and district.size() <= 80',
  },
  {
    id: 10,
    name: 'Unbounded Array Injection',
    collection: 'tournament_meta',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidTournamentMeta() enforces scheduleDates.size() <= 30',
  },
  {
    id: 11,
    name: 'Invalid Enum League',
    collection: 'matches',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidMatch() checks leagueId in ["liga1", "liga2", "liga3"]',
  },
  {
    id: 12,
    name: 'Actor UID Spoofing in Activity Log',
    collection: 'activity_logs',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidActivityLog() enforces data.actorUid == request.auth.uid',
  },
];
