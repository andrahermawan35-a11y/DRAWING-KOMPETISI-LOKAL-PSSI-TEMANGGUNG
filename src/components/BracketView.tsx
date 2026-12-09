import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  Edit2,
  FileSpreadsheet,
  FileText,
  MapPin,
  Plus,
  Trophy,
} from 'lucide-react';
import { LeagueId, Match } from '../types/tournament';
import { useTournamentStore } from '../hooks/useTournamentStore';
import { LEAGUE_CONFIGS, formatShortTableDate } from '../data/seedData';
import { MatchEditModal } from './MatchEditModal';
import { exportBracketExcel, exportBracketPDF, exportBracketWord } from '../utils/exporters';

interface BracketViewProps {
  leagueId: LeagueId;
  onChangeLeague: (league: LeagueId) => void;
  embedded?: boolean;
}

const CARD_W = 264;
const CARD_H = 114;
const COL_GAP = 56;
const R16_PITCH = 130;

interface SolidKpiMatchCardProps {
  match?: Match;
  fallbackTitle: string;
  onEdit: (m: Match) => void;
}

const SolidKpiMatchCard: React.FC<SolidKpiMatchCardProps> = ({ match, fallbackTitle, onEdit }) => {
  if (!match) {
    return (
      <div
        style={{ width: CARD_W, height: CARD_H }}
        className="rounded-xl border-2 border-dashed border-[#6E1A2A] bg-[#160B0E] p-4 flex items-center justify-center text-[13.5px] font-semibold text-[#D6B4BB]"
      >
        {fallbackTitle} (Kosong)
      </div>
    );
  }

  const homeWon = match.winnerSide === 'home';
  const awayWon = match.winnerSide === 'away';

  return (
    <div
      onClick={() => onEdit(match)}
      style={{ width: CARD_W, height: CARD_H }}
      className={`group rounded-xl overflow-hidden shadow-lg transition-all duration-150 cursor-pointer flex flex-col justify-between ${
        match.status === 'live'
          ? 'border-2 border-[#F59E0B] ring-2 ring-[#F59E0B]/30 bg-[#1B0A0F]'
          : 'border-2 border-[#9E142C] hover:border-[#F59E0B] bg-[#1B0A0F]'
      }`}
    >
      {/* Solid Maroon Header Bar */}
      <div className="h-[26px] px-3 bg-gradient-to-r from-[#8B0F24] to-[#4A0814] flex items-center justify-between border-b border-[#C81E3A]/60 shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-[12px] font-extrabold tracking-wide text-white uppercase">
            Match {match.matchCode}
          </span>
          {match.status === 'completed' && (
            <span className="text-[10.5px] font-bold px-1.5 py-0.2 rounded bg-[#059669] text-white">
              Selesai
            </span>
          )}
          {match.status === 'live' && (
            <span className="text-[10.5px] font-bold px-1.5 py-0.2 rounded bg-[#F59E0B] text-[#11080A]">
              Live
            </span>
          )}
        </div>
        <Edit2 className="w-3.5 h-3.5 text-[#FCD34D] opacity-80 group-hover:opacity-100" />
      </div>

      {/* SOLID KPI Slot 1 (Home) */}
      <div
        className={`h-[33px] px-2.5 flex items-center justify-between gap-2 border-b border-[#3D141D] ${
          homeWon
            ? 'bg-gradient-to-r from-[#0B3B2A] to-[#08241A]'
            : 'bg-gradient-to-r from-[#2E0B13] to-[#17090C]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {match.homeSourceType === 'slot' && match.homeSlot !== null && (
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#C81E3A] text-white font-mono text-[12px] font-extrabold shrink-0 tabular-nums shadow-xs">
              {match.homeSlot}
            </span>
          )}
          <span
            className={`text-[13.5px] leading-tight truncate ${
              homeWon
                ? 'font-extrabold text-[#6EE7B7]'
                : match.homeTeamId
                ? 'font-bold text-white'
                : 'font-semibold text-[#E6CFD4]'
            }`}
            title={match.homeTeamName}
          >
            {match.homeTeamName}
          </span>
        </div>
        <span className="min-w-[26px] h-6 px-1.5 rounded bg-[#0B0708] border border-[#5C1A28] font-mono text-[13.5px] font-extrabold text-[#FCD34D] flex items-center justify-center tabular-nums shrink-0">
          {match.homeScore !== null ? match.homeScore : '—'}
        </span>
      </div>

      {/* SOLID KPI Slot 2 (Away) */}
      <div
        className={`h-[33px] px-2.5 flex items-center justify-between gap-2 border-b border-[#3D141D] ${
          awayWon
            ? 'bg-gradient-to-r from-[#0B3B2A] to-[#08241A]'
            : 'bg-gradient-to-r from-[#240910] to-[#12070A]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {match.awaySourceType === 'slot' && match.awaySlot !== null && (
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#9E142C] text-white font-mono text-[12px] font-extrabold shrink-0 tabular-nums shadow-xs">
              {match.awaySlot}
            </span>
          )}
          <span
            className={`text-[13.5px] leading-tight truncate ${
              awayWon
                ? 'font-extrabold text-[#6EE7B7]'
                : match.awayTeamId
                ? 'font-bold text-white'
                : 'font-semibold text-[#E6CFD4]'
            }`}
            title={match.awayTeamName}
          >
            {match.awayTeamName}
          </span>
        </div>
        <span className="min-w-[26px] h-6 px-1.5 rounded bg-[#0B0708] border border-[#5C1A28] font-mono text-[13.5px] font-extrabold text-[#FCD34D] flex items-center justify-center tabular-nums shrink-0">
          {match.awayScore !== null ? match.awayScore : '—'}
        </span>
      </div>

      {/* Solid Footer: Venue & Date */}
      <div className="h-[22px] px-2.5 bg-[#0D0709] flex items-center justify-between gap-2 text-[11px] font-semibold text-[#FCD34D] shrink-0">
        <span className="inline-flex items-center gap-1 truncate">
          <MapPin className="w-3 h-3 text-[#FF6B81] shrink-0" />
          <span className="truncate text-white/90">{match.venueName}</span>
        </span>
        <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
          <Calendar className="w-3 h-3 text-[#FCD34D]" />
          {formatShortTableDate(match.date)}
        </span>
      </div>
    </div>
  );
};

interface ConnectorLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  gold?: boolean;
}

export const BracketView: React.FC<BracketViewProps> = ({
  leagueId,
  onChangeLeague,
  embedded = false,
}) => {
  const {
    teams,
    venues,
    matches,
    isAdmin,
    setLoginModalOpen,
    updateMatch,
    addMatch,
    deleteMatch,
  } = useTournamentStore();

  const [editingMatch, setEditingMatch] = useState<Match | null>(null);
  const [createMode, setCreateMode] = useState(false);

  const leagueConfig = LEAGUE_CONFIGS[leagueId];

  const leagueMatches = useMemo(
    () => matches.filter((m) => m.leagueId === leagueId).sort((a, b) => a.order - b.order),
    [matches, leagueId]
  );

  const findByCode = (code: string) => leagueMatches.find((m) => m.matchCode === code);

  const standardCodes =
    leagueId === 'liga3'
      ? ['A', 'B', 'C', 'D', 'I', 'E', 'F', 'J', 'K', 'G', 'H', 'L', 'M', 'N', 'O', 'P', 'Semifinal 1', 'Semifinal 2', 'Final']
      : ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'Semifinal 1', 'Semifinal 2', 'Final'];

  const customMatches = leagueMatches.filter((m) => !standardCodes.includes(m.matchCode));

  const finalMatch = findByCode('Final');
  const championName =
    finalMatch?.winnerSide === 'home'
      ? finalMatch.homeTeamName
      : finalMatch?.winnerSide === 'away'
      ? finalMatch.awayTeamName
      : null;

  const handleOpenEdit = (m: Match) => {
    if (!isAdmin) {
      setLoginModalOpen(true);
      return;
    }
    setCreateMode(false);
    setEditingMatch(m);
  };

  const handleOpenCreate = () => {
    if (!isAdmin) {
      setLoginModalOpen(true);
      return;
    }
    setEditingMatch(null);
    setCreateMode(true);
  };

  const handleSaveMatch = async (data: Partial<Match> & { isNew?: boolean }) => {
    if (data.isNew) {
      await addMatch({
        leagueId: data.leagueId || leagueId,
        roundKey: data.roundKey || 'R16',
        roundLabel: data.roundLabel || 'Babak 16 Besar',
        matchCode: data.matchCode || 'X',
        order: leagueMatches.length + 1,
        homeSourceType: data.homeSourceType || 'slot',
        homeSlot: data.homeSlot ?? null,
        homeFromMatch: data.homeFromMatch ?? null,
        homeTeamId: data.homeTeamId ?? null,
        homeTeamName: data.homeTeamName || 'Tim 1',
        awaySourceType: data.awaySourceType || 'slot',
        awaySlot: data.awaySlot ?? null,
        awayFromMatch: data.awayFromMatch ?? null,
        awayTeamId: data.awayTeamId ?? null,
        awayTeamName: data.awayTeamName || 'Tim 2',
        date: data.date || '2026-12-10',
        time: data.time || '15.30',
        venueId: data.venueId || venues[0]?.id || 'v_jragan',
        venueName: data.venueName || venues[0]?.name || 'Lapangan Jragan',
        homeScore: data.homeScore ?? null,
        awayScore: data.awayScore ?? null,
        winnerSide: data.winnerSide ?? null,
        status: data.status || 'scheduled',
      });
    } else if (editingMatch) {
      await updateMatch(editingMatch.id, data);
    }
  };

  // Compute exact geometric layout for Liga 1/2 (4 cols) and Liga 3 (5 cols)
  const layout = useMemo(() => {
    const colX = (colIdx: number) => colIdx * (CARD_W + COL_GAP);
    const totalHeight = 7 * R16_PITCH + CARD_H; // 1024px

    const r16Centers = Array.from({ length: 8 }, (_, i) => i * R16_PITCH + CARD_H / 2);
    const qfCenters = [
      (r16Centers[0] + r16Centers[1]) / 2,
      (r16Centers[2] + r16Centers[3]) / 2,
      (r16Centers[4] + r16Centers[5]) / 2,
      (r16Centers[6] + r16Centers[7]) / 2,
    ];
    const sfCenters = [
      (qfCenters[0] + qfCenters[1]) / 2,
      (qfCenters[2] + qfCenters[3]) / 2,
    ];
    const finalCenter = (sfCenters[0] + sfCenters[1]) / 2;

    const lines: ConnectorLine[] = [];

    if (leagueId === 'liga3') {
      // 5 Columns: 0=PRE, 1=R16, 2=QF, 3=SF, 4=FINAL
      const preIndices = [0, 3, 4, 7]; // A->I(0), B->J(3), C->K(4), D->L(7)
      preIndices.forEach((r16Idx) => {
        lines.push({
          x1: colX(0) + CARD_W,
          y1: r16Centers[r16Idx],
          x2: colX(1),
          y2: r16Centers[r16Idx],
        });
      });

      // R16 -> QF
      r16Centers.forEach((cy, idx) => {
        lines.push({
          x1: colX(1) + CARD_W,
          y1: cy,
          x2: colX(2),
          y2: qfCenters[Math.floor(idx / 2)],
        });
      });

      // QF -> SF
      qfCenters.forEach((cy, idx) => {
        lines.push({
          x1: colX(2) + CARD_W,
          y1: cy,
          x2: colX(3),
          y2: sfCenters[Math.floor(idx / 2)],
        });
      });

      // SF -> FINAL
      sfCenters.forEach((cy) => {
        lines.push({
          x1: colX(3) + CARD_W,
          y1: cy,
          x2: colX(4),
          y2: finalCenter,
          gold: true,
        });
      });

      return {
        numCols: 5,
        totalWidth: colX(4) + CARD_W,
        totalHeight,
        colX,
        r16Centers,
        qfCenters,
        sfCenters,
        finalCenter,
        lines,
      };
    }

    // Liga 1 & Liga 2: 4 Columns: 0=R16, 1=QF, 2=SF, 3=FINAL
    r16Centers.forEach((cy, idx) => {
      lines.push({
        x1: colX(0) + CARD_W,
        y1: cy,
        x2: colX(1),
        y2: qfCenters[Math.floor(idx / 2)],
      });
    });

    qfCenters.forEach((cy, idx) => {
      lines.push({
        x1: colX(1) + CARD_W,
        y1: cy,
        x2: colX(2),
        y2: sfCenters[Math.floor(idx / 2)],
      });
    });

    sfCenters.forEach((cy) => {
      lines.push({
        x1: colX(2) + CARD_W,
        y1: cy,
        x2: colX(3),
        y2: finalCenter,
        gold: true,
      });
    });

    return {
      numCols: 4,
      totalWidth: colX(3) + CARD_W,
      totalHeight,
      colX,
      r16Centers,
      qfCenters,
      sfCenters,
      finalCenter,
      lines,
    };
  }, [leagueId]);

  const r16Codes = leagueId === 'liga3' ? ['I', 'E', 'F', 'J', 'K', 'G', 'H', 'L'] : ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const qfCodes = leagueId === 'liga3' ? ['M', 'N', 'O', 'P'] : ['I', 'J', 'K', 'L'];

  return (
    <div className="space-y-5">
      {/* Header + Controls */}
      {!embedded && (
        <div className="bg-gradient-to-r from-[#2E0A12] via-[#1B090D] to-[#12080A] rounded-2xl border border-[#5C1A28] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-heading text-[22px] font-bold text-white">
              Bagan Pertandingan · {leagueConfig.name}
            </h2>
            <p className="text-[14px] text-[#E6CFD4] mt-0.5">
              Klik pada kotak tim manapun untuk mengedit tim, lapangan, tanggal, atau memasukkan skor pertandingan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 p-1.5 rounded-xl bg-[#0B0708] border border-[#4D1622]">
              {(['liga1', 'liga2', 'liga3'] as LeagueId[]).map((lid) => (
                <button
                  key={lid}
                  onClick={() => onChangeLeague(lid)}
                  className={`px-4 py-2 rounded-lg text-[13.5px] font-semibold transition-all cursor-pointer ${
                    lid === leagueId
                      ? 'bg-gradient-to-r from-[#9E142C] to-[#5C0A16] text-white shadow-sm'
                      : 'text-[#D6B4BB] hover:text-white'
                  }`}
                >
                  {LEAGUE_CONFIGS[lid].shortName}
                </button>
              ))}
            </div>

            <button
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] hover:from-[#DC2645] hover:to-[#8B0F24] text-white text-[13.5px] font-semibold cursor-pointer border border-[#FF6B81]/40"
            >
              <Plus className="w-4 h-4" />
              Tambah Laga
            </button>
          </div>
        </div>
      )}

      {/* Export Toolbar */}
      <div className="bg-[#160B0E] rounded-2xl border border-[#521824] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-[15px] font-bold text-white">
          <Trophy className="w-5 h-5 text-[#FCD34D]" />
          <span>
            BAGAN PERTANDINGAN SEPAKBOLA {leagueConfig.shortName.toUpperCase()} TEMANGGUNG 2026
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => exportBracketExcel(leagueId, matches)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#059669] bg-[#09291E] hover:bg-[#0D3D2D] text-[13px] font-semibold text-[#A7F3D0] transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Excel
          </button>
          <button
            onClick={() => exportBracketPDF(leagueId, matches)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#BE123C] bg-[#3D0916] hover:bg-[#5E0E22] text-[13px] font-semibold text-[#FECDD3] transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            PDF
          </button>
          <button
            onClick={() => exportBracketWord(leagueId, matches)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#B45309] bg-[#2B1D06] hover:bg-[#47300A] text-[13px] font-semibold text-[#FDE68A] transition-colors cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            Word
          </button>
        </div>
      </div>

      {/* Bracket Tree Canvas with Solid KPI Cards & Exact Orthogonal Connector Lines */}
      <div className="bg-[#0F080A] rounded-2xl border border-[#521824] p-6 overflow-x-auto custom-scrollbar shadow-xl">
        <div style={{ width: layout.totalWidth }} className="mx-auto">
          {/* Round Column Headers */}
          <div
            className="grid mb-6 text-center"
            style={{
              gridTemplateColumns: `repeat(${layout.numCols}, ${CARD_W}px)`,
              columnGap: `${COL_GAP}px`,
            }}
          >
            {leagueId === 'liga3' && (
              <div className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#5C0A16] to-[#2B070E] border border-[#9E142C]">
                <div className="font-heading text-[13.5px] font-bold text-white">
                  BABAK PENDAHULUAN
                </div>
                <div className="text-[12px] text-[#FCD34D] font-medium">Tgl 10 Des 2026</div>
              </div>
            )}
            <div className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#5C0A16] to-[#2B070E] border border-[#9E142C]">
              <div className="font-heading text-[13.5px] font-bold text-white">BABAK 16 BESAR</div>
              <div className="text-[12px] text-[#FCD34D] font-medium">
                {leagueId === 'liga1'
                  ? '12 & 13 Des 2026'
                  : leagueId === 'liga2'
                  ? '11 & 12 Des 2026'
                  : '10 & 11 Des 2026'}
              </div>
            </div>
            <div className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#5C0A16] to-[#2B070E] border border-[#9E142C]">
              <div className="font-heading text-[13.5px] font-bold text-white">
                PEREMPAT FINAL (8 BESAR)
              </div>
              <div className="text-[12px] text-[#FCD34D] font-medium">
                {leagueId === 'liga1'
                  ? '15 Des 2026'
                  : leagueId === 'liga2'
                  ? '14 Des 2026'
                  : '13 Des 2026'}
              </div>
            </div>
            <div className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#5C0A16] to-[#2B070E] border border-[#9E142C]">
              <div className="font-heading text-[13.5px] font-bold text-white">SEMIFINAL</div>
              <div className="text-[12px] text-[#FCD34D] font-medium">
                {leagueId === 'liga1'
                  ? '18 & 19 Des 2026'
                  : leagueId === 'liga2'
                  ? '16 & 17 Des 2026'
                  : '14 & 15 Des 2026'}
              </div>
            </div>
            <div className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#B45309] to-[#6E0D1E] border border-[#F59E0B]">
              <div className="font-heading text-[13.5px] font-bold text-white">FINAL &amp; JUARA</div>
              <div className="text-[12px] text-[#FEF3C7] font-medium">
                {leagueId === 'liga1'
                  ? '22 Des 2026'
                  : leagueId === 'liga2'
                  ? '21 Des 2026'
                  : '20 Des 2026'}
              </div>
            </div>
          </div>

          {/* Positioned Bracket Tree + SVG Orthogonal Connectors */}
          <div
            className="relative"
            style={{ width: layout.totalWidth, height: layout.totalHeight }}
          >
            {/* SVG Connecting Lines Layer */}
            <svg
              width={layout.totalWidth}
              height={layout.totalHeight}
              className="absolute inset-0 pointer-events-none"
            >
              {layout.lines.map((ln, idx) => {
                const midX = ln.x1 + (ln.x2 - ln.x1) / 2;
                const d =
                  Math.abs(ln.y1 - ln.y2) < 1
                    ? `M ${ln.x1} ${ln.y1} L ${ln.x2} ${ln.y2}`
                    : `M ${ln.x1} ${ln.y1} L ${midX} ${ln.y1} L ${midX} ${ln.y2} L ${ln.x2} ${ln.y2}`;
                return (
                  <g key={idx}>
                    <path
                      d={d}
                      fill="none"
                      stroke={ln.gold ? '#F59E0B' : '#E11D48'}
                      strokeWidth={ln.gold ? 3 : 2.5}
                      strokeLinejoin="round"
                    />
                    <circle cx={ln.x1} cy={ln.y1} r={3.5} fill={ln.gold ? '#F59E0B' : '#FF6B81'} />
                    <circle cx={ln.x2} cy={ln.y2} r={3.5} fill={ln.gold ? '#F59E0B' : '#FF6B81'} />
                  </g>
                );
              })}

              {/* Connector from Final Match down to JUARA KPI Card */}
              <line
                x1={layout.colX(layout.numCols - 1) + CARD_W / 2}
                y1={layout.finalCenter + CARD_H / 2}
                x2={layout.colX(layout.numCols - 1) + CARD_W / 2}
                y2={layout.finalCenter + CARD_H / 2 + 34}
                stroke="#F59E0B"
                strokeWidth="3"
              />
            </svg>

            {/* Liga 3 Preliminary Column (A, B, C, D) */}
            {leagueId === 'liga3' &&
              [
                { code: 'A', r16Idx: 0 },
                { code: 'B', r16Idx: 3 },
                { code: 'C', r16Idx: 4 },
                { code: 'D', r16Idx: 7 },
              ].map(({ code, r16Idx }) => (
                <div
                  key={code}
                  style={{
                    position: 'absolute',
                    left: layout.colX(0),
                    top: layout.r16Centers[r16Idx] - CARD_H / 2,
                  }}
                >
                  <SolidKpiMatchCard
                    match={findByCode(code)}
                    fallbackTitle={`Match ${code}`}
                    onEdit={handleOpenEdit}
                  />
                </div>
              ))}

            {/* Babak 16 Besar Column */}
            {r16Codes.map((code, idx) => (
              <div
                key={code}
                style={{
                  position: 'absolute',
                  left: layout.colX(leagueId === 'liga3' ? 1 : 0),
                  top: layout.r16Centers[idx] - CARD_H / 2,
                }}
              >
                <SolidKpiMatchCard
                  match={findByCode(code)}
                  fallbackTitle={`Match ${code}`}
                  onEdit={handleOpenEdit}
                />
              </div>
            ))}

            {/* Perempat Final (8 Besar) Column */}
            {qfCodes.map((code, idx) => (
              <div
                key={code}
                style={{
                  position: 'absolute',
                  left: layout.colX(leagueId === 'liga3' ? 2 : 1),
                  top: layout.qfCenters[idx] - CARD_H / 2,
                }}
              >
                <SolidKpiMatchCard
                  match={findByCode(code)}
                  fallbackTitle={`Match ${code}`}
                  onEdit={handleOpenEdit}
                />
              </div>
            ))}

            {/* Semifinal Column */}
            {['Semifinal 1', 'Semifinal 2'].map((code, idx) => (
              <div
                key={code}
                style={{
                  position: 'absolute',
                  left: layout.colX(leagueId === 'liga3' ? 3 : 2),
                  top: layout.sfCenters[idx] - CARD_H / 2,
                }}
              >
                <SolidKpiMatchCard
                  match={findByCode(code)}
                  fallbackTitle={code}
                  onEdit={handleOpenEdit}
                />
              </div>
            ))}

            {/* Final Match */}
            <div
              style={{
                position: 'absolute',
                left: layout.colX(layout.numCols - 1),
                top: layout.finalCenter - CARD_H / 2,
              }}
            >
              <SolidKpiMatchCard
                match={finalMatch}
                fallbackTitle="Final"
                onEdit={handleOpenEdit}
              />
            </div>

            {/* Solid JUARA KPI Card */}
            <div
              style={{
                position: 'absolute',
                left: layout.colX(layout.numCols - 1),
                top: layout.finalCenter + CARD_H / 2 + 34,
                width: CARD_W,
              }}
              className="rounded-xl border-2 border-[#F59E0B] bg-gradient-to-br from-[#7A0E22] via-[#3A0812] to-[#11080A] p-4 text-center shadow-xl"
            >
              <Trophy className="w-7 h-7 text-[#FCD34D] mx-auto mb-1.5" />
              <div className="text-[12px] font-extrabold uppercase tracking-wider text-[#FCD34D]">
                JUARA {leagueConfig.shortName.toUpperCase()} 2026
              </div>
              <div className="font-heading text-[16px] font-bold text-white mt-1 truncate">
                {championName || 'Menunggu Hasil Final'}
              </div>
            </div>
          </div>
        </div>

        {/* Custom Added Matches if any */}
        {customMatches.length > 0 && (
          <div className="mt-8 pt-6 border-t border-[#4D1622]">
            <h4 className="font-heading text-[16px] font-bold text-white mb-4">
              Pertandingan Tambahan
            </h4>
            <div className="flex flex-wrap gap-4">
              {customMatches.map((m) => (
                <SolidKpiMatchCard
                  key={m.id}
                  match={m}
                  fallbackTitle={m.matchCode}
                  onEdit={handleOpenEdit}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Match Edit/Create Modal */}
      {(editingMatch || createMode) && (
        <MatchEditModal
          match={createMode ? null : editingMatch}
          defaultLeagueId={leagueId}
          teams={teams}
          venues={venues}
          onSave={handleSaveMatch}
          onDelete={deleteMatch}
          onClose={() => {
            setEditingMatch(null);
            setCreateMode(false);
          }}
        />
      )}
    </div>
  );
};
