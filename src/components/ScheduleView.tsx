import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Download,
  Edit2,
  FileSpreadsheet,
  FileText,
  MapPin,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { LeagueId, Match } from '../types/tournament';
import { useTournamentStore } from '../hooks/useTournamentStore';
import {
  LEAGUE_CONFIGS,
  compareMatchDates,
  formatIndonesianDate,
  formatShortTableDate,
} from '../data/seedData';
import { MatchEditModal } from './MatchEditModal';
import {
  exportScheduleExcel,
  exportSchedulePDFSerif,
  exportScheduleWordSerif,
} from '../utils/exporters';

interface ScheduleViewProps {
  venueFilter?: string;
  onChangeVenueFilter?: (venueId: string) => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  venueFilter = 'all',
  onChangeVenueFilter,
}) => {
  const {
    teams,
    venues,
    matches,
    meta,
    updateMatch,
    addMatch,
    deleteMatch,
    addScheduleDate,
    updateScheduleDate,
    removeScheduleDate,
  } = useTournamentStore();

  const [leagueFilter, setLeagueFilter] = useState<'all' | LeagueId>('all');
  const [localVenueFilter, setLocalVenueFilter] = useState<string>(venueFilter);
  const effectiveVenueFilter = onChangeVenueFilter ? venueFilter : localVenueFilter;
  const setVenueFilterValue = (val: string) => {
    if (onChangeVenueFilter) onChangeVenueFilter(val);
    else setLocalVenueFilter(val);
  };
  const [showAllMatchDates, setShowAllMatchDates] = useState(true);

  const [editingMatch, setEditingMatch] = useState<Match | null>(null);
  const [createCellContext, setCreateCellContext] = useState<{
    date: string;
    venueId: string;
  } | null>(null);

  const [scoreModalMatch, setScoreModalMatch] = useState<Match | null>(null);
  const [quickHomeScore, setQuickHomeScore] = useState('0');
  const [quickAwayScore, setQuickAwayScore] = useState('0');
  const [quickWinner, setQuickWinner] = useState<'home' | 'away' | ''>('');
  const [quickStatus, setQuickStatus] = useState<Match['status']>('completed');

  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [editingDateTarget, setEditingDateTarget] = useState<string | null>(null);
  const [dateInput, setDateInput] = useState('2026-12-15');

  const activeMatrixDates = useMemo(() => {
    if (!showAllMatchDates) {
      return meta.scheduleDates.filter(Boolean);
    }
    const allSet = new Set([
      ...meta.scheduleDates.filter(Boolean),
      ...matches.map((m) => m.date).filter(Boolean),
    ]);
    return Array.from(allSet).sort();
  }, [meta.scheduleDates, matches, showAllMatchDates]);

  const filteredVenues = useMemo(() => {
    if (effectiveVenueFilter === 'all') return venues;
    return venues.filter((v) => v.id === effectiveVenueFilter);
  }, [venues, effectiveVenueFilter]);

  const filteredFixtures = useMemo(() => {
    return matches
      .filter((m) => leagueFilter === 'all' || m.leagueId === leagueFilter)
      .filter((m) => {
        if (effectiveVenueFilter === 'all') return true;
        const targetV = venues.find((v) => v.id === effectiveVenueFilter);
        return (
          m.venueId === effectiveVenueFilter ||
          (targetV ? m.venueName.toLowerCase() === targetV.name.toLowerCase() : false)
        );
      })
      .sort((a, b) => compareMatchDates(a.date, b.date) || a.order - b.order);
  }, [matches, leagueFilter, effectiveVenueFilter, venues]);

  const fixturesByDate = useMemo(() => {
    const groups = new Map<string, Match[]>();
    filteredFixtures.forEach((m) => {
      const key = m.date || '';
      const list = groups.get(key) || [];
      list.push(m);
      groups.set(key, list);
    });
    return Array.from(groups.entries()).sort(([d1], [d2]) => compareMatchDates(d1, d2));
  }, [filteredFixtures]);

  const handleOpenCellCreate = (venueId: string, date: string) => {
    setEditingMatch(null);
    setCreateCellContext({ venueId, date });
  };

  const handleOpenCellEdit = (m: Match) => {
    setCreateCellContext(null);
    setEditingMatch(m);
  };

  const handleOpenQuickScore = (m: Match) => {
    setScoreModalMatch(m);
    setQuickHomeScore(m.homeScore !== null ? String(m.homeScore) : '0');
    setQuickAwayScore(m.awayScore !== null ? String(m.awayScore) : '0');
    setQuickWinner(m.winnerSide ?? '');
    setQuickStatus(m.status === 'scheduled' ? 'completed' : m.status);
  };

  const handleSaveQuickScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scoreModalMatch) return;
    const h = Math.max(0, Math.min(99, parseInt(quickHomeScore, 10) || 0));
    const a = Math.max(0, Math.min(99, parseInt(quickAwayScore, 10) || 0));
    let winner: 'home' | 'away' | null = quickWinner === '' ? null : quickWinner;
    if (!winner && quickStatus === 'completed') {
      if (h > a) winner = 'home';
      else if (a > h) winner = 'away';
    }
    await updateMatch(scoreModalMatch.id, {
      homeScore: h,
      awayScore: a,
      status: quickStatus,
      winnerSide: winner,
    });
    setScoreModalMatch(null);
  };

  const handleSaveModalMatch = async (data: Partial<Match> & { isNew?: boolean }) => {
    if (data.isNew) {
      await addMatch({
        leagueId: data.leagueId || 'liga1',
        roundKey: data.roundKey || 'R16',
        roundLabel: data.roundLabel || 'Babak 16 Besar',
        matchCode: data.matchCode || 'X',
        order: matches.length + 1,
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
        date: data.date ?? '',
        time: data.time ?? (data.date ? '15.30' : ''),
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

  const handleSaveDateColumn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateInput) return;
    if (editingDateTarget) {
      await updateScheduleDate(editingDateTarget, dateInput);
    } else {
      await addScheduleDate(dateInput);
    }
    setDateModalOpen(false);
  };

  const renderMatchBadgeLabel = (m: Match) => {
    const h =
      m.homeSourceType === 'slot' && m.homeSlot && !m.homeTeamId
        ? String(m.homeSlot)
        : m.homeTeamId
        ? m.homeTeamName
        : m.homeFromMatch || m.homeTeamName;

    const a =
      m.awaySourceType === 'slot' && m.awaySlot && !m.awayTeamId
        ? String(m.awaySlot)
        : m.awayTeamId
        ? m.awayTeamName
        : m.awayFromMatch || m.awayTeamName;

    return `${h} vs ${a}`;
  };

  return (
    <div className="space-y-6">
      {/* Header + Export Toolbar */}
      <div className="bg-gradient-to-r from-[#2E0A12] via-[#1B090D] to-[#12080A] rounded-2xl border border-[#5C1A28] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-[22px] font-bold text-white">
            Jadwal Pertandingan Sepakbola Temanggung
          </h2>
          <p className="text-[14px] text-[#E6CFD4] mt-0.5">
            Matriks jadwal lapangan &amp; format pertandingan Liga 1, Liga 2, dan Liga 3 Tahun 2026. Setiap perubahan otomatis tersinkron dengan Bagan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => exportScheduleExcel(venues, activeMatrixDates, matches)}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg border border-[#059669] bg-[#09291E] hover:bg-[#0D3D2D] text-[13.5px] font-semibold text-[#A7F3D0] transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Excel
          </button>
          <button
            onClick={() => exportSchedulePDFSerif(venues, activeMatrixDates, matches)}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg border border-[#BE123C] bg-[#3D0916] hover:bg-[#5E0E22] text-[13.5px] font-semibold text-[#FECDD3] transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            PDF (Serif)
          </button>
          <button
            onClick={() => exportScheduleWordSerif(venues, activeMatrixDates, matches)}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg border border-[#B45309] bg-[#2B1D06] hover:bg-[#47300A] text-[13.5px] font-semibold text-[#FDE68A] transition-colors cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            Word (Serif)
          </button>
        </div>
      </div>

      {/* SECTION 1: MATRIKS JADWAL PERTANDINGAN */}
      <section className="bg-[#160B0E] rounded-2xl border border-[#521824] overflow-hidden shadow-lg">
        <div className="p-4 sm:p-5 border-b border-[#4D1622] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-heading text-[18px] font-bold text-white">
              Matriks Jadwal Lapangan × Tanggal
            </h3>
            <div className="flex flex-wrap items-center gap-4 mt-1.5 text-[13px]">
              {(['liga1', 'liga2', 'liga3'] as LeagueId[]).map((lid) => {
                const lc = LEAGUE_CONFIGS[lid];
                return (
                  <span key={lid} className="inline-flex items-center gap-1.5">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: lc.accentHex }}
                    />
                    <span className="font-bold text-white">{lc.shortName}</span>
                  </span>
                );
              })}
              <span className="text-[#D6B4BB]">· Klik sel untuk edit / tambah pertandingan</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowAllMatchDates((v) => !v)}
              className="h-10 px-3.5 rounded-lg border border-[#5C1A28] bg-[#240B11] hover:bg-[#3A0C15] text-[13px] font-semibold text-white cursor-pointer"
            >
              {showAllMatchDates ? 'Tampilkan Periode Utama (6 Hari)' : 'Tampilkan Semua Tanggal'}
            </button>
            <button
              onClick={() => {
                setEditingDateTarget(null);
                setDateInput('2026-12-15');
                setDateModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] hover:from-[#DC2645] hover:to-[#8B0F24] text-white text-[13px] font-semibold cursor-pointer border border-[#FF6B81]/40"
            >
              <Plus className="w-4 h-4" />
              Kolom Tanggal
            </button>
          </div>
        </div>

        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full border-collapse min-w-[980px]">
            <thead>
              <tr className="bg-gradient-to-r from-[#6E0D1E] via-[#3A0812] to-[#12080A] text-white text-[13px] font-bold">
                <th className="py-4 px-3 w-14 text-center border-r border-[#521824]">No</th>
                <th className="py-4 px-4 w-48 text-left border-r border-[#521824]">Lapangan</th>
                {activeMatrixDates.map((d) => (
                  <th
                    key={d}
                    className="py-3.5 px-3 text-center border-r border-[#521824] min-w-[155px] group"
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span className="tabular-nums">{formatShortTableDate(d)}</span>
                      {meta.scheduleDates.includes(d) && (
                        <button
                          onClick={() => {
                            setEditingDateTarget(d);
                            setDateInput(d);
                            setDateModalOpen(true);
                          }}
                          className="opacity-70 hover:opacity-100 p-1 rounded cursor-pointer text-[#FCD34D]"
                          title="Edit atau hapus kolom tanggal"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3D141D] text-[14px]">
              {filteredVenues.map((venue, idx) => {
                const venueMatchesTotal = matches.filter(
                  (m) =>
                    m.venueId === venue.id ||
                    m.venueName.toLowerCase() === venue.name.toLowerCase()
                ).length;
                return (
                <tr key={venue.id} className="hover:bg-[#230B11]/60 transition-colors">
                  <td className="py-3.5 px-3 text-center font-mono font-bold text-[#FCD34D] tabular-nums border-r border-[#3D141D]">
                    {idx + 1}
                  </td>
                  <td className="py-3.5 px-4 font-bold text-white border-r border-[#3D141D]">
                    <div>{venue.name.replace('Lapangan ', '')}</div>
                    <div className="text-[11.5px] font-semibold text-[#FCD34D] tabular-nums">
                      {venueMatchesTotal} Pertandingan
                    </div>
                    {matches.some(
                      (m) =>
                        (m.venueId === venue.id ||
                          m.venueName.toLowerCase() === venue.name.toLowerCase()) &&
                        !m.date
                    ) && (
                      <div className="text-[11px] font-medium text-[#FECDD3] mt-0.5">
                        Tanggal menyusul (di daftar bawah)
                      </div>
                    )}
                  </td>
                  {activeMatrixDates.map((dateStr) => {
                    const cellMatches = matches
                      .filter(
                        (m) =>
                          (m.venueId === venue.id ||
                            m.venueName.toLowerCase() === venue.name.toLowerCase()) &&
                          m.date === dateStr
                      )
                      .sort((a, b) => a.order - b.order);

                    return (
                      <td
                        key={dateStr}
                        className="p-2 border-r border-[#3D141D] align-top"
                      >
                        {cellMatches.length === 0 ? (
                          <button
                            onClick={() => handleOpenCellCreate(venue.id, dateStr)}
                            className="w-full min-h-[54px] rounded-lg border border-dashed border-transparent hover:border-[#9E142C] hover:bg-[#240B11] flex items-center justify-center text-[#D6B4BB] hover:text-white transition-colors cursor-pointer group"
                            title={`Tambah pertandingan di ${venue.name} (${formatShortTableDate(dateStr)})`}
                          >
                            <span className="group-hover:hidden">—</span>
                            <span className="hidden group-hover:inline-flex items-center gap-1 text-[12px] font-semibold">
                              <Plus className="w-3.5 h-3.5" /> Tambah
                            </span>
                          </button>
                        ) : (
                          <div className="space-y-1.5">
                            {cellMatches.map((m) => {
                              const lc = LEAGUE_CONFIGS[m.leagueId];
                              return (
                                <button
                                  key={m.id}
                                  onClick={() => handleOpenCellEdit(m)}
                                  className="w-full text-left p-2.5 rounded-lg border transition-all hover:brightness-110 cursor-pointer"
                                  style={{
                                    backgroundColor: lc.softBgHex,
                                    borderColor: lc.borderHex,
                                  }}
                                >
                                  <div
                                    className="text-[11.5px] font-extrabold flex items-center justify-between gap-1 mb-0.5"
                                    style={{ color: lc.textHex }}
                                  >
                                    <span>{lc.shortName}</span>
                                    <span>({m.matchCode})</span>
                                  </div>
                                  <div className="text-[12.5px] font-bold text-white leading-snug line-clamp-2">
                                    {renderMatchBadgeLabel(m)}
                                  </div>
                                  {m.homeScore !== null && m.awayScore !== null && (
                                    <div className="mt-1 text-[12px] font-mono font-bold text-[#FCD34D] tabular-nums">
                                      Skor: {m.homeScore} - {m.awayScore}
                                    </div>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 2: FORMAT JADWAL & HASIL ALA LIGA INGGRIS (EPL STYLE) */}
      <section className="space-y-4">
        <div className="bg-gradient-to-r from-[#2E0A12] via-[#1B090D] to-[#12080A] rounded-2xl border border-[#5C1A28] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-heading text-[20px] font-bold text-white">
              Jadwal Pertandingan &amp; Hasil Resmi (Matchweek Feed)
            </h3>
            <p className="text-[14px] text-[#E6CFD4] mt-0.5">
              Tampilan jadwal harian lengkap beserta hari, tanggal, jam kick-off WIB, lapangan, liga, dan skor yang dapat diubah.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={effectiveVenueFilter}
              onChange={(e) => setVenueFilterValue(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[#5C1A28] bg-[#0B0708] text-[13px] font-semibold text-white focus:outline-none focus:border-[#E11D48]"
            >
              <option value="all">Semua Lapangan ({matches.length} Laga)</option>
              {venues.map((v) => {
                const cnt = matches.filter(
                  (m) =>
                    m.venueId === v.id || m.venueName.toLowerCase() === v.name.toLowerCase()
                ).length;
                return (
                  <option key={v.id} value={v.id}>
                    {v.name} ({cnt} Laga)
                  </option>
                );
              })}
            </select>

            <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#0B0708] border border-[#4D1622]">
              <button
                onClick={() => setLeagueFilter('all')}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold cursor-pointer ${
                  leagueFilter === 'all'
                    ? 'bg-gradient-to-r from-[#9E142C] to-[#5C0A16] text-white'
                    : 'text-[#D6B4BB] hover:text-white'
                }`}
              >
                Semua Liga
              </button>
              {(['liga1', 'liga2', 'liga3'] as LeagueId[]).map((lid) => (
                <button
                  key={lid}
                  onClick={() => setLeagueFilter(lid)}
                  className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold cursor-pointer ${
                    leagueFilter === lid
                      ? 'bg-gradient-to-r from-[#9E142C] to-[#5C0A16] text-white'
                      : 'text-[#D6B4BB] hover:text-white'
                  }`}
                >
                  {LEAGUE_CONFIGS[lid].shortName}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* EPL-Style Matchday Groups */}
        <div className="space-y-4">
          {fixturesByDate.map(([dateStr, dayMatches]) => (
            <div
              key={dateStr}
              className="bg-[#160B0E] rounded-2xl border border-[#521824] overflow-hidden shadow-lg"
            >
              <div className="px-5 py-4 bg-gradient-to-r from-[#7A0E22] via-[#4A0814] to-[#12080A] text-white flex items-center justify-between border-b border-[#9E142C]/50">
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-5 h-5 text-[#FCD34D]" />
                  <span className="font-serif-match text-[18px] font-bold tracking-wide">
                    {dateStr ? formatIndonesianDate(dateStr, true) : 'Jadwal Stadion · Tanggal Belum Ditentukan'}
                  </span>
                </div>
                <span className="text-[13.5px] font-bold text-[#FCD34D] tabular-nums">
                  {dayMatches.length} Pertandingan
                </span>
              </div>

              <div className="divide-y divide-[#3D141D]">
                {dayMatches.map((m) => {
                  const lc = LEAGUE_CONFIGS[m.leagueId];
                  const hasScore = m.homeScore !== null && m.awayScore !== null;
                  return (
                    <div
                      key={m.id}
                      className="px-4 sm:px-6 py-4 hover:bg-[#230B11]/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="flex flex-wrap items-center gap-2.5 lg:w-[320px] shrink-0">
                        <span
                          className="px-3 py-1 rounded-full text-[12px] font-extrabold tracking-wide"
                          style={{
                            backgroundColor: lc.softBgHex,
                            color: lc.textHex,
                            border: `1px solid ${lc.borderHex}`,
                          }}
                        >
                          {lc.shortName}
                        </span>
                        <span className="text-[13.5px] font-bold text-white">
                          {m.roundLabel} ({m.matchCode})
                        </span>
                        <div className="w-full flex items-center gap-3 text-[13px] text-[#E6CFD4]">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-4 h-4 text-[#FCD34D]" />
                            {m.time ? `${m.time} WIB` : 'Waktu menyusul'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-4 h-4 text-[#FF6B81]" />
                            {m.venueName}
                          </span>
                        </div>
                      </div>

                      <div className="flex-1 flex items-center justify-center gap-3 sm:gap-5">
                        <div
                          className={`flex-1 text-right text-[15px] sm:text-[16px] truncate ${
                            m.winnerSide === 'home'
                              ? 'font-extrabold text-[#6EE7B7]'
                              : 'font-bold text-white'
                          }`}
                          title={m.homeTeamName}
                        >
                          {m.homeTeamName}
                        </div>

                        <button
                          onClick={() => handleOpenQuickScore(m)}
                          className={`min-w-[94px] px-3.5 py-2 rounded-xl font-mono text-[16px] font-extrabold tabular-nums text-center transition-all cursor-pointer ${
                            hasScore
                              ? 'bg-gradient-to-r from-[#9E142C] to-[#4A0814] text-white border border-[#F59E0B]'
                              : 'bg-[#0B0708] border border-[#6E1A2A] text-[#FCD34D] hover:border-[#F59E0B]'
                          }`}
                          title="Klik untuk ubah skor"
                        >
                          {hasScore ? `${m.homeScore} - ${m.awayScore}` : m.time || 'TBA'}
                        </button>

                        <div
                          className={`flex-1 text-left text-[15px] sm:text-[16px] truncate ${
                            m.winnerSide === 'away'
                              ? 'font-extrabold text-[#6EE7B7]'
                              : 'font-bold text-white'
                          }`}
                          title={m.awayTeamName}
                        >
                          {m.awayTeamName}
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 lg:w-[220px] shrink-0">
                        <button
                          onClick={() => handleOpenQuickScore(m)}
                          className="px-4 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#11080A] text-[13px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Input Skor
                        </button>
                        <button
                          onClick={() => handleOpenCellEdit(m)}
                          className="p-2.5 rounded-lg border border-[#5C1A28] bg-[#240B11] hover:bg-[#4A0B17] text-white transition-colors cursor-pointer"
                          title="Edit Jadwal & Detail"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {(editingMatch || createCellContext) && (
        <MatchEditModal
          match={createCellContext ? null : editingMatch}
          defaultLeagueId={editingMatch?.leagueId ?? 'liga1'}
          defaultDate={createCellContext?.date}
          defaultVenueId={createCellContext?.venueId}
          teams={teams}
          venues={venues}
          onSave={handleSaveModalMatch}
          onDelete={deleteMatch}
          onClose={() => {
            setEditingMatch(null);
            setCreateCellContext(null);
          }}
        />
      )}

      {scoreModalMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]">
          <div className="bg-[#190E12] rounded-2xl border border-[#6E1A2A] shadow-2xl w-full max-w-[460px] p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-heading text-[18px] font-bold text-white">
                  Input Skor &amp; Hasil Pertandingan
                </h3>
                <p className="text-[13px] text-[#FCD34D]">
                  {LEAGUE_CONFIGS[scoreModalMatch.leagueId].shortName} · Match {scoreModalMatch.matchCode}
                </p>
              </div>
              <button
                onClick={() => setScoreModalMatch(null)}
                className="p-1.5 rounded-lg text-[#D6B4BB] hover:bg-[#3A0C15] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickScore} className="space-y-4">
              <div className="grid grid-cols-5 items-center gap-3 p-4 rounded-xl bg-[#11080A] border border-[#521824]">
                <div className="col-span-2 text-center">
                  <div className="text-[13px] font-bold text-white mb-2 truncate" title={scoreModalMatch.homeTeamName}>
                    {scoreModalMatch.homeTeamName}
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={quickHomeScore}
                    onChange={(e) => setQuickHomeScore(e.target.value)}
                    className="w-full h-14 text-center font-mono text-[24px] font-extrabold rounded-lg border border-[#6E1A2A] bg-[#0B0708] text-white focus:outline-none focus:border-[#F59E0B] tabular-nums"
                  />
                </div>
                <div className="col-span-1 text-center font-extrabold text-[#FCD34D]">VS</div>
                <div className="col-span-2 text-center">
                  <div className="text-[13px] font-bold text-white mb-2 truncate" title={scoreModalMatch.awayTeamName}>
                    {scoreModalMatch.awayTeamName}
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={quickAwayScore}
                    onChange={(e) => setQuickAwayScore(e.target.value)}
                    className="w-full h-14 text-center font-mono text-[24px] font-extrabold rounded-lg border border-[#6E1A2A] bg-[#0B0708] text-white focus:outline-none focus:border-[#F59E0B] tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-semibold text-white mb-1">Status</label>
                  <select
                    value={quickStatus}
                    onChange={(e) => setQuickStatus(e.target.value as Match['status'])}
                    className="w-full h-11 px-3 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14px] text-white"
                  >
                    <option value="completed">Selesai (Final)</option>
                    <option value="live">Berlangsung</option>
                    <option value="scheduled">Terjadwal</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[13px] font-semibold text-white mb-1">
                    Pemenang (Bagan)
                  </label>
                  <select
                    value={quickWinner}
                    onChange={(e) => setQuickWinner(e.target.value as 'home' | 'away' | '')}
                    className="w-full h-11 px-3 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14px] text-white"
                  >
                    <option value="">Otomatis dari Skor</option>
                    <option value="home">{scoreModalMatch.homeTeamName}</option>
                    <option value="away">{scoreModalMatch.awayTeamName}</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setScoreModalMatch(null)}
                  className="h-11 px-4 rounded-lg border border-[#5C1A28] bg-[#240B11] hover:bg-[#3A0C15] text-[14px] font-semibold text-white cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-11 px-5 rounded-lg bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] hover:from-[#DC2645] hover:to-[#8B0F24] text-white text-[14px] font-semibold cursor-pointer"
                >
                  Simpan Skor &amp; Update Bagan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {dateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]">
          <div className="bg-[#190E12] rounded-2xl border border-[#6E1A2A] shadow-2xl w-full max-w-[400px] p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading text-[18px] font-bold text-white">
                {editingDateTarget ? 'Edit Kolom Tanggal' : 'Tambah Kolom Tanggal'}
              </h3>
              <button
                onClick={() => setDateModalOpen(false)}
                className="p-1.5 rounded-lg text-[#D6B4BB] hover:bg-[#3A0C15] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveDateColumn} className="space-y-4">
              <div>
                <label className="block text-[13.5px] font-semibold text-white mb-1.5">
                  Pilih Tanggal Pertandingan
                </label>
                <input
                  type="date"
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14.5px] text-white focus:outline-none focus:border-[#E11D48]"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                {editingDateTarget ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await removeScheduleDate(editingDateTarget);
                      setDateModalOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 h-11 px-3.5 rounded-lg bg-[#4A0B17] border border-[#9E142C] text-white text-[13.5px] font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    Hapus
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDateModalOpen(false)}
                    className="h-11 px-4 rounded-lg border border-[#5C1A28] bg-[#240B11] text-[14px] font-semibold text-white cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="h-11 px-4 rounded-lg bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] text-white text-[14px] font-semibold cursor-pointer"
                  >
                    Simpan
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
