import { LeagueConfig, LeagueId, Match, Team, TournamentMeta, Venue } from '../types/tournament';

export const LEAGUE_CONFIGS: Record<LeagueId, LeagueConfig> = {
  liga1: {
    id: 'liga1',
    name: 'Liga 1 Temanggung',
    shortName: 'Liga 1',
    expectedTeams: 16,
    accentHex: '#F59E0B',
    softBgHex: '#2B1D06',
    textHex: '#FDE68A',
    borderHex: '#B45309',
  },
  liga2: {
    id: 'liga2',
    name: 'Liga 2 Temanggung',
    shortName: 'Liga 2',
    expectedTeams: 16,
    accentHex: '#10B981',
    softBgHex: '#09291E',
    textHex: '#A7F3D0',
    borderHex: '#059669',
  },
  liga3: {
    id: 'liga3',
    name: 'Liga 3 Temanggung',
    shortName: 'Liga 3',
    expectedTeams: 20,
    accentHex: '#E11D48',
    softBgHex: '#3D0916',
    textHex: '#FECDD3',
    borderHex: '#BE123C',
  },
};

export function makeShortCode(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'TIM';
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  if (words.length === 2) return (words[0].slice(0, 2) + words[1].slice(0, 2)).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

const LIGA1_NAMES = [
  'ANDALAS KEDU',
  'ASCHOUM TEMANGGUNG',
  'ELANG SAKTI PANDEMULYO',
  'HW NGADIREJO',
  'MANCUR UNITED TEMBARAK',
  'PASIFIK BADRAN',
  'PERSEK KEBLUKAN KALORAN',
  'PERSID SIDOREJO PARAKAN',
  'PESAWAT WALITELON',
  'PRIMATAMA JUMO',
  'PSM MANGGONG MGADIREJO',
  'PSM MUNTUNG',
  'PSSM SAYANGAN TEMANGGUNG',
  'PUTRA ACINK BOLANG',
  'PUTRA GIYANTI TEMANGGUNG',
  'REAL PETA PANDEMULYO',
];

const LIGA2_NAMES = [
  'ARBEN KANDANGAN',
  'BOSS BANYURIP TEMANGGUNG',
  'CITRA MUDA KANDANGAN',
  'ELANG SAKTI KARANGTEJO KEDU',
  'FORTUNA BANYURIP',
  'GAGAK SETO TUKSARI',
  'MERPATI KRANGGAN',
  'PERSITEG TEGALROSO PARAKAN',
  'PGRI JUMO',
  'PRIMA SAKTI MALEBO',
  'PSA TAWANG KEDU',
  'PSM MENGGORO TEMBARAK',
  'SADEWA KANDANGAN',
  'SAMHOOD TEMANGGUNG',
  'SELECTA BANSARI',
  'SINALIKA LANGGENG',
];

const LIGA3_NAMES = [
  'CANDI AGUNG BADRAN',
  'FASTABIQ LUNGGE',
  'FBC BRANTI',
  'JFC JENGKILING',
  'KOP UNITED GONDOSULI',
  'PERSEBA LANGGENG',
  'PISTON NGADIREJO',
  'PSG GILINGSARI',
  'PSG GONDANG WAYANG',
  'PSM MEDONO',
  'PSPR PORROT KALORAN',
  'PSSP GENERATOR BULU',
  'PUTRA KERTOAJI KERTOSARI TMG',
  'PUTRA TLAGA BANSARI',
  'PUTRA UMBUL BULAN',
  'SEKAR MAYANG GANDULAN',
  'SEMBRANI FC',
  'SFC NGADIREJO',
  'SINGA UTARA BEJEN',
  'START V KRANGGAN',
];

export const INITIAL_TEAMS: Team[] = [
  ...LIGA1_NAMES.map((name, i) => ({
    id: `liga1_t_${String(i + 1).padStart(2, '0')}`,
    leagueId: 'liga1' as LeagueId,
    name,
    shortCode: makeShortCode(name),
    seedNumber: i + 1,
    drawnSlot: null,
    isPublic: true,
  })),
  ...LIGA2_NAMES.map((name, i) => ({
    id: `liga2_t_${String(i + 1).padStart(2, '0')}`,
    leagueId: 'liga2' as LeagueId,
    name,
    shortCode: makeShortCode(name),
    seedNumber: i + 1,
    drawnSlot: null,
    isPublic: true,
  })),
  ...LIGA3_NAMES.map((name, i) => ({
    id: `liga3_t_${String(i + 1).padStart(2, '0')}`,
    leagueId: 'liga3' as LeagueId,
    name,
    shortCode: makeShortCode(name),
    seedNumber: i + 1,
    drawnSlot: null,
    isPublic: true,
  })),
];

export const INITIAL_VENUES: Venue[] = [
  { id: 'v_jragan', order: 1, name: 'Lapangan Jragan', district: 'Tembarak', status: 'active', isPublic: true },
  { id: 'v_gedongsari', order: 2, name: 'Lapangan Gedongsari', district: 'Jumo', status: 'active', isPublic: true },
  { id: 'v_muntung', order: 3, name: 'Lapangan Muntung', district: 'Candiroto', status: 'active', isPublic: true },
  { id: 'v_traji', order: 4, name: 'Lapangan Traji', district: 'Parakan', status: 'active', isPublic: true },
  { id: 'v_pandemulyo', order: 5, name: 'Lapangan Pandemulyo', district: 'Bulu', status: 'active', isPublic: true },
  { id: 'v_kertosari', order: 6, name: 'Lapangan Kertosari', district: 'Jumo', status: 'active', isPublic: true },
  { id: 'v_geblok', order: 7, name: 'Lapangan Geblok', district: 'Kaloran', status: 'active', isPublic: true },
  { id: 'v_sanggrahan', order: 8, name: 'Lapangan Sanggrahan', district: 'Kranggan', status: 'active', isPublic: true },
];

export const INITIAL_SCHEDULE_DATES: string[] = [
  '2026-12-10',
  '2026-12-11',
  '2026-12-12',
  '2026-12-13',
  '2026-12-14',
  '2026-12-15',
];

export const INITIAL_TOURNAMENT_META: TournamentMeta = {
  id: 'pssi_temanggung_2026',
  title: 'KOMPETISI SEPAKBOLA PSSI KABUPATEN TEMANGGUNG',
  season: '2026',
  scheduleDates: INITIAL_SCHEDULE_DATES,
  seeded: false,
  isPublic: true,
};

function vName(venueId: string): string {
  return INITIAL_VENUES.find((v) => v.id === venueId)?.name ?? 'Lapangan Jragan';
}

function createSlotMatch(
  leagueId: LeagueId,
  roundKey: Match['roundKey'],
  roundLabel: string,
  matchCode: string,
  order: number,
  homeSlot: number,
  awaySlot: number,
  date: string,
  venueId: string
): Match {
  return {
    id: `${leagueId}_${roundKey}_${matchCode}`,
    leagueId,
    roundKey,
    roundLabel,
    matchCode,
    order,
    homeSourceType: 'slot',
    homeSlot,
    homeFromMatch: null,
    homeTeamId: null,
    homeTeamName: `Slot [${homeSlot}]`,
    awaySourceType: 'slot',
    awaySlot,
    awayFromMatch: null,
    awayTeamId: null,
    awayTeamName: `Slot [${awaySlot}]`,
    date,
    time: '15.30',
    venueId,
    venueName: vName(venueId),
    homeScore: null,
    awayScore: null,
    winnerSide: null,
    status: 'scheduled',
    isPublic: true,
  };
}

function createWinnerMatch(
  leagueId: LeagueId,
  roundKey: Match['roundKey'],
  roundLabel: string,
  matchCode: string,
  order: number,
  homeFromMatch: string,
  awayFromMatch: string,
  date: string,
  venueId: string
): Match {
  return {
    id: `${leagueId}_${roundKey}_${matchCode.replace(/\s+/g, '_')}`,
    leagueId,
    roundKey,
    roundLabel,
    matchCode,
    order,
    homeSourceType: 'winner',
    homeSlot: null,
    homeFromMatch,
    homeTeamId: null,
    homeTeamName: `Pemenang ${homeFromMatch}`,
    awaySourceType: 'winner',
    awaySlot: null,
    awayFromMatch,
    awayTeamId: null,
    awayTeamName: `Pemenang ${awayFromMatch}`,
    date,
    time: '15.30',
    venueId,
    venueName: vName(venueId),
    homeScore: null,
    awayScore: null,
    winnerSide: null,
    status: 'scheduled',
    isPublic: true,
  };
}

export const INITIAL_MATCHES: Match[] = [
  // ================= LIGA 1 (16 Teams) =================
  // Babak 16 Besar (A-H)
  createSlotMatch('liga1', 'R16', 'Babak 16 Besar', 'A', 1, 1, 2, '2026-12-12', 'v_pandemulyo'),
  createSlotMatch('liga1', 'R16', 'Babak 16 Besar', 'B', 2, 3, 4, '2026-12-12', 'v_kertosari'),
  createSlotMatch('liga1', 'R16', 'Babak 16 Besar', 'C', 3, 5, 6, '2026-12-12', 'v_geblok'),
  createSlotMatch('liga1', 'R16', 'Babak 16 Besar', 'D', 4, 7, 8, '2026-12-12', 'v_sanggrahan'),
  createSlotMatch('liga1', 'R16', 'Babak 16 Besar', 'E', 5, 9, 10, '2026-12-13', 'v_jragan'),
  createSlotMatch('liga1', 'R16', 'Babak 16 Besar', 'F', 6, 11, 12, '2026-12-13', 'v_gedongsari'),
  createSlotMatch('liga1', 'R16', 'Babak 16 Besar', 'G', 7, 13, 14, '2026-12-13', 'v_muntung'),
  createSlotMatch('liga1', 'R16', 'Babak 16 Besar', 'H', 8, 15, 16, '2026-12-13', 'v_traji'),
  // Perempat Final / 8 Besar (I-L)
  createWinnerMatch('liga1', 'QF', 'Perempat Final', 'I', 9, 'A', 'B', '2026-12-15', 'v_pandemulyo'),
  createWinnerMatch('liga1', 'QF', 'Perempat Final', 'J', 10, 'C', 'D', '2026-12-15', 'v_kertosari'),
  createWinnerMatch('liga1', 'QF', 'Perempat Final', 'K', 11, 'E', 'F', '2026-12-15', 'v_geblok'),
  createWinnerMatch('liga1', 'QF', 'Perempat Final', 'L', 12, 'G', 'H', '2026-12-15', 'v_sanggrahan'),
  // Semifinal
  createWinnerMatch('liga1', 'SF', 'Semifinal', 'Semifinal 1', 13, 'I', 'J', '2026-12-18', 'v_jragan'),
  createWinnerMatch('liga1', 'SF', 'Semifinal', 'Semifinal 2', 14, 'K', 'L', '2026-12-19', 'v_jragan'),
  // Final
  createWinnerMatch('liga1', 'FINAL', 'Final', 'Final', 15, 'Semifinal 1', 'Semifinal 2', '2026-12-22', 'v_jragan'),

  // ================= LIGA 2 (16 Teams) =================
  // Babak 16 Besar (A-H)
  createSlotMatch('liga2', 'R16', 'Babak 16 Besar', 'A', 1, 1, 2, '2026-12-11', 'v_pandemulyo'),
  createSlotMatch('liga2', 'R16', 'Babak 16 Besar', 'B', 2, 3, 4, '2026-12-11', 'v_kertosari'),
  createSlotMatch('liga2', 'R16', 'Babak 16 Besar', 'C', 3, 5, 6, '2026-12-11', 'v_geblok'),
  createSlotMatch('liga2', 'R16', 'Babak 16 Besar', 'D', 4, 7, 8, '2026-12-11', 'v_sanggrahan'),
  createSlotMatch('liga2', 'R16', 'Babak 16 Besar', 'E', 5, 9, 10, '2026-12-12', 'v_jragan'),
  createSlotMatch('liga2', 'R16', 'Babak 16 Besar', 'F', 6, 11, 12, '2026-12-12', 'v_gedongsari'),
  createSlotMatch('liga2', 'R16', 'Babak 16 Besar', 'G', 7, 13, 14, '2026-12-12', 'v_muntung'),
  createSlotMatch('liga2', 'R16', 'Babak 16 Besar', 'H', 8, 15, 16, '2026-12-12', 'v_traji'),
  // Perempat Final / 8 Besar (I-L)
  createWinnerMatch('liga2', 'QF', 'Perempat Final', 'I', 9, 'A', 'B', '2026-12-14', 'v_jragan'),
  createWinnerMatch('liga2', 'QF', 'Perempat Final', 'J', 10, 'C', 'D', '2026-12-14', 'v_gedongsari'),
  createWinnerMatch('liga2', 'QF', 'Perempat Final', 'K', 11, 'E', 'F', '2026-12-14', 'v_muntung'),
  createWinnerMatch('liga2', 'QF', 'Perempat Final', 'L', 12, 'G', 'H', '2026-12-14', 'v_traji'),
  // Semifinal
  createWinnerMatch('liga2', 'SF', 'Semifinal', 'Semifinal 1', 13, 'I', 'J', '2026-12-16', 'v_jragan'),
  createWinnerMatch('liga2', 'SF', 'Semifinal', 'Semifinal 2', 14, 'K', 'L', '2026-12-17', 'v_jragan'),
  // Final
  createWinnerMatch('liga2', 'FINAL', 'Final', 'Final', 15, 'Semifinal 1', 'Semifinal 2', '2026-12-21', 'v_jragan'),

  // ================= LIGA 3 (20 Teams) =================
  // Babak Pendahuluan (A-D) - Tgl 10 Des
  createSlotMatch('liga3', 'PRE', 'Babak Pendahuluan', 'A', 1, 1, 2, '2026-12-10', 'v_jragan'),
  createSlotMatch('liga3', 'PRE', 'Babak Pendahuluan', 'B', 2, 9, 10, '2026-12-10', 'v_gedongsari'),
  createSlotMatch('liga3', 'PRE', 'Babak Pendahuluan', 'C', 3, 11, 12, '2026-12-10', 'v_muntung'),
  createSlotMatch('liga3', 'PRE', 'Babak Pendahuluan', 'D', 4, 19, 20, '2026-12-10', 'v_traji'),

  // Babak 16 Besar (I, E, F, J, K, G, H, L) - Tgl 10 & 11 Des
  {
    id: 'liga3_R16_I',
    leagueId: 'liga3',
    roundKey: 'R16',
    roundLabel: 'Babak 16 Besar',
    matchCode: 'I',
    order: 5,
    homeSourceType: 'winner',
    homeSlot: null,
    homeFromMatch: 'A',
    homeTeamId: null,
    homeTeamName: 'Pemenang A',
    awaySourceType: 'slot',
    awaySlot: 3,
    awayFromMatch: null,
    awayTeamId: null,
    awayTeamName: 'Slot [3]',
    date: '2026-12-11',
    time: '15.30',
    venueId: 'v_jragan',
    venueName: vName('v_jragan'),
    homeScore: null,
    awayScore: null,
    winnerSide: null,
    status: 'scheduled',
    isPublic: true,
  },
  createSlotMatch('liga3', 'R16', 'Babak 16 Besar', 'E', 6, 4, 5, '2026-12-10', 'v_pandemulyo'),
  createSlotMatch('liga3', 'R16', 'Babak 16 Besar', 'F', 7, 6, 7, '2026-12-10', 'v_kertosari'),
  {
    id: 'liga3_R16_J',
    leagueId: 'liga3',
    roundKey: 'R16',
    roundLabel: 'Babak 16 Besar',
    matchCode: 'J',
    order: 8,
    homeSourceType: 'winner',
    homeSlot: null,
    homeFromMatch: 'B',
    homeTeamId: null,
    homeTeamName: 'Pemenang B',
    awaySourceType: 'slot',
    awaySlot: 8,
    awayFromMatch: null,
    awayTeamId: null,
    awayTeamName: 'Slot [8]',
    date: '2026-12-11',
    time: '15.30',
    venueId: 'v_gedongsari',
    venueName: vName('v_gedongsari'),
    homeScore: null,
    awayScore: null,
    winnerSide: null,
    status: 'scheduled',
    isPublic: true,
  },
  {
    id: 'liga3_R16_K',
    leagueId: 'liga3',
    roundKey: 'R16',
    roundLabel: 'Babak 16 Besar',
    matchCode: 'K',
    order: 9,
    homeSourceType: 'winner',
    homeSlot: null,
    homeFromMatch: 'C',
    homeTeamId: null,
    homeTeamName: 'Pemenang C',
    awaySourceType: 'slot',
    awaySlot: 13,
    awayFromMatch: null,
    awayTeamId: null,
    awayTeamName: 'Slot [13]',
    date: '2026-12-11',
    time: '15.30',
    venueId: 'v_muntung',
    venueName: vName('v_muntung'),
    homeScore: null,
    awayScore: null,
    winnerSide: null,
    status: 'scheduled',
    isPublic: true,
  },
  createSlotMatch('liga3', 'R16', 'Babak 16 Besar', 'G', 10, 14, 15, '2026-12-10', 'v_geblok'),
  createSlotMatch('liga3', 'R16', 'Babak 16 Besar', 'H', 11, 16, 17, '2026-12-10', 'v_sanggrahan'),
  {
    id: 'liga3_R16_L',
    leagueId: 'liga3',
    roundKey: 'R16',
    roundLabel: 'Babak 16 Besar',
    matchCode: 'L',
    order: 12,
    homeSourceType: 'winner',
    homeSlot: null,
    homeFromMatch: 'D',
    homeTeamId: null,
    homeTeamName: 'Pemenang D',
    awaySourceType: 'slot',
    awaySlot: 18,
    awayFromMatch: null,
    awayTeamId: null,
    awayTeamName: 'Slot [18]',
    date: '2026-12-11',
    time: '15.30',
    venueId: 'v_traji',
    venueName: vName('v_traji'),
    homeScore: null,
    awayScore: null,
    winnerSide: null,
    status: 'scheduled',
    isPublic: true,
  },

  // Perempat Final / 8 Besar (M, N, O, P) - Tgl 13 Des (sesuai matriks jadwal)
  createWinnerMatch('liga3', 'QF', 'Perempat Final', 'M', 13, 'I', 'E', '2026-12-13', 'v_pandemulyo'),
  createWinnerMatch('liga3', 'QF', 'Perempat Final', 'N', 14, 'F', 'J', '2026-12-13', 'v_kertosari'),
  createWinnerMatch('liga3', 'QF', 'Perempat Final', 'O', 15, 'K', 'G', '2026-12-13', 'v_geblok'),
  createWinnerMatch('liga3', 'QF', 'Perempat Final', 'P', 16, 'H', 'L', '2026-12-13', 'v_sanggrahan'),

  // Semifinal (Tgl 14 & 15 Des 2026 sesuai bagan Liga 3)
  createWinnerMatch('liga3', 'SF', 'Semifinal', 'Semifinal 1', 17, 'M', 'N', '2026-12-14', 'v_pandemulyo'),
  createWinnerMatch('liga3', 'SF', 'Semifinal', 'Semifinal 2', 18, 'O', 'P', '2026-12-15', 'v_jragan'),

  // Final & Juara (Tgl 20 Des 2026 sesuai bagan Liga 3)
  createWinnerMatch('liga3', 'FINAL', 'Final', 'Final', 19, 'Semifinal 1', 'Semifinal 2', '2026-12-20', 'v_jragan'),
];

/**
 * Re-computes match homeTeamId/homeTeamName & awayTeamId/awayTeamName across a league
 * based on team drawnSlots and completed previous matches' winners.
 */
export function resolveBracketMatches(allMatches: Match[], allTeams: Team[]): Match[] {
  const byLeague = new Map<LeagueId, Match[]>();
  (['liga1', 'liga2', 'liga3'] as LeagueId[]).forEach((lid) => {
    byLeague.set(
      lid,
      allMatches
        .filter((m) => m.leagueId === lid)
        .map((m) => ({ ...m }))
        .sort((a, b) => a.order - b.order)
    );
  });

  const roundPriority: Record<Match['roundKey'], number> = {
    PRE: 1,
    R16: 2,
    QF: 3,
    SF: 4,
    FINAL: 5,
  };

  const resolvedAll: Match[] = [];

  byLeague.forEach((leagueMatches, leagueId) => {
    const leagueTeams = allTeams.filter((t) => t.leagueId === leagueId);
    const slotMap = new Map<number, Team>();
    leagueTeams.forEach((t) => {
      if (t.drawnSlot !== null && t.drawnSlot !== undefined) {
        slotMap.set(t.drawnSlot, t);
      }
    });

    // Sort chronologically by round so winners cascade forward
    leagueMatches.sort((a, b) => {
      const rp = roundPriority[a.roundKey] - roundPriority[b.roundKey];
      return rp !== 0 ? rp : a.order - b.order;
    });

    const matchByCode = new Map<string, Match>();

    for (const m of leagueMatches) {
      if (m.homeSourceType === 'slot' && m.homeSlot !== null) {
        const team = slotMap.get(m.homeSlot);
        if (team) {
          m.homeTeamId = team.id;
          m.homeTeamName = team.name;
        } else if (!m.homeTeamId) {
          m.homeTeamName = `Slot [${m.homeSlot}]`;
        }
      } else if (m.homeSourceType === 'winner' && m.homeFromMatch) {
        const prev = matchByCode.get(m.homeFromMatch);
        if (prev && prev.winnerSide === 'home') {
          m.homeTeamId = prev.homeTeamId;
          m.homeTeamName = prev.homeTeamName;
        } else if (prev && prev.winnerSide === 'away') {
          m.homeTeamId = prev.awayTeamId;
          m.homeTeamName = prev.awayTeamName;
        } else {
          m.homeTeamId = null;
          m.homeTeamName = `Pemenang ${m.homeFromMatch}`;
        }
      }

      if (m.awaySourceType === 'slot' && m.awaySlot !== null) {
        const team = slotMap.get(m.awaySlot);
        if (team) {
          m.awayTeamId = team.id;
          m.awayTeamName = team.name;
        } else if (!m.awayTeamId) {
          m.awayTeamName = `Slot [${m.awaySlot}]`;
        }
      } else if (m.awaySourceType === 'winner' && m.awayFromMatch) {
        const prev = matchByCode.get(m.awayFromMatch);
        if (prev && prev.winnerSide === 'home') {
          m.awayTeamId = prev.homeTeamId;
          m.awayTeamName = prev.homeTeamName;
        } else if (prev && prev.winnerSide === 'away') {
          m.awayTeamId = prev.awayTeamId;
          m.awayTeamName = prev.awayTeamName;
        } else {
          m.awayTeamId = null;
          m.awayTeamName = `Pemenang ${m.awayFromMatch}`;
        }
      }

      matchByCode.set(m.matchCode, m);
      resolvedAll.push(m);
    }
  });

  return resolvedAll;
}

export function formatIndonesianDate(isoDate: string, withDay = false): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return isoDate;
  const dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const formatted = `${parts[2]} ${months[parts[1] - 1]} ${parts[0]}`;
  return withDay ? `${days[dateObj.getDay()]}, ${formatted}` : formatted;
}

export function formatShortTableDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return isoDate;
  const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${parts[2]} ${monthsShort[parts[1] - 1]} ${parts[0]}`;
}
