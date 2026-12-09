import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Database,
  GitBranch,
  MapPin,
  Shuffle,
  Trophy,
  Users,
} from 'lucide-react';
import { ActivePage, LeagueId } from '../types/tournament';
import { useTournamentStore } from '../hooks/useTournamentStore';
import { LEAGUE_CONFIGS, formatIndonesianDate } from '../data/seedData';

interface DashboardViewProps {
  onNavigate: (page: ActivePage, league?: LeagueId) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const {
    teams,
    venues,
    matches,
    activities,
    isAdmin,
    isSeededInDb,
    syncSeedToFirestore,
    loadingData,
  } = useTournamentStore();

  const [hoveredLeagueChart, setHoveredLeagueChart] = useState<LeagueId | null>(null);

  const stats = useMemo(() => {
    const drawnTeams = teams.filter((t) => t.drawnSlot !== null).length;
    const completedMatches = matches.filter((m) => m.status === 'completed').length;
    const activeVenues = venues.filter((v) => v.status === 'active').length;
    return {
      totalTeams: teams.length,
      drawnTeams,
      totalVenues: venues.length,
      activeVenues,
      totalMatches: matches.length,
      completedMatches,
      drawPct: teams.length > 0 ? Math.round((drawnTeams / teams.length) * 100) : 0,
    };
  }, [teams, venues, matches]);

  const leagueSummary = useMemo(() => {
    return (['liga1', 'liga2', 'liga3'] as LeagueId[]).map((lid) => {
      const lTeams = teams.filter((t) => t.leagueId === lid);
      const lDrawn = lTeams.filter((t) => t.drawnSlot !== null).length;
      const lMatches = matches.filter((m) => m.leagueId === lid);
      const lCompleted = lMatches.filter((m) => m.status === 'completed').length;
      return {
        config: LEAGUE_CONFIGS[lid],
        totalTeams: lTeams.length,
        drawnTeams: lDrawn,
        totalMatches: lMatches.length,
        completedMatches: lCompleted,
      };
    });
  }, [teams, matches]);

  const upcomingMatches = useMemo(() => {
    return [...matches]
      .filter((m) => m.status !== 'completed')
      .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
      .slice(0, 6);
  }, [matches]);

  if (loadingData) {
    return (
      <div className="space-y-6">
        <div className="h-[230px] rounded-2xl bg-[#1A0D11] border border-[#4D1622] animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-[130px] rounded-2xl bg-[#1A0D11] border border-[#4D1622] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {isAdmin && !isSeededInDb && (
        <div className="bg-gradient-to-r from-[#7A0E22] to-[#2B070E] border border-[#D43F57] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0B0708] text-[#FCD34D] flex items-center justify-center shrink-0 border border-[#F59E0B]/40">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[15px] font-bold text-white">
                Database Cloud Siap Disinkronkan
              </div>
              <div className="text-[13.5px] text-[#F3DCE0]">
                Simpan data awal 52 tim, 8 lapangan, dan 49 jadwal pertandingan ke database agar tersimpan lintas perangkat.
              </div>
            </div>
          </div>
          <button
            onClick={syncSeedToFirestore}
            className="px-4 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#11080A] text-[14px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Simpan Data Awal ke Database
          </button>
        </div>
      )}

      {/* 1. HERO SECTION (Dominant Maroon-to-Black Gradient + Football SVG Graphics) */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#8F1126] via-[#4A0814] to-[#0D0709] border border-[#9E142C]/60 text-white p-6 md:p-9 shadow-xl">
        <svg
          viewBox="0 0 600 280"
          className="absolute right-0 top-0 h-full w-auto opacity-30 pointer-events-none select-none"
          fill="none"
        >
          <ellipse cx="470" cy="140" rx="220" ry="150" stroke="#FFFFFF" strokeWidth="1.5" strokeDasharray="6 6" />
          <ellipse cx="470" cy="140" rx="165" ry="110" stroke="#F59E0B" strokeWidth="2.2" />
          <line x1="330" y1="20" x2="330" y2="260" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="330" cy="140" r="46" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="330" cy="140" r="5" fill="#F59E0B" />
          <rect x="465" y="70" width="95" height="140" stroke="#FFFFFF" strokeWidth="1.5" />
          <rect x="515" y="105" width="45" height="70" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="430" cy="115" r="24" fill="#F59E0B" fillOpacity="0.85" />
          <path d="M430 99l9 7-3.5 11h-11l-3.5-11 9-7z" fill="#14090C" fillOpacity="0.9" />
          <path
            d="M375 186c4-12 14-18 22-22l12-16-8-14c-3-4 1-9 6-8l16 4 10-12c4-5 12-1 10 6l-6 18 14 14c4 4 1 11-5 10l-18-3-10 18 12 22c3 5-4 10-8 5l-15-20-16 14c-4 4-11-1-8-6l12-18-10-4z"
            fill="#FFFFFF"
            fillOpacity="0.5"
          />
          <circle cx="424" cy="114" r="7" fill="#FFFFFF" fillOpacity="0.6" />
        </svg>

        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-[#FCD34D] mb-2.5">
            <span>Musim Kompetisi 2026</span>
            <span aria-hidden="true">·</span>
            <span>Asosiasi Kabupaten PSSI Temanggung</span>
          </div>
          <h2 className="font-heading text-[26px] sm:text-[32px] font-bold leading-tight tracking-tight mb-3 text-balance text-white">
            DRAWING PSSI KABUPATEN TEMANGGUNG
          </h2>
          <p className="text-[15px] sm:text-[15.5px] text-[#FDE8EC] leading-relaxed mb-6 max-w-xl">
            Pusat kendali terpadu untuk pengelolaan 52 tim peserta Liga 1, Liga 2, dan Liga 3,
            pengundian bagan sistem gugur secara langsung, serta sinkronisasi jadwal pertandingan di 8 lapangan resmi.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => onNavigate('drawing')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#11080A] text-[14.5px] font-bold transition-colors shadow-md cursor-pointer"
            >
              <Shuffle className="w-4 h-4" />
              Mulai Drawing Undian
            </button>
            <button
              onClick={() => onNavigate('schedule')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#1A090E]/80 hover:bg-[#2E0B13] text-white border border-white/30 text-[14.5px] font-semibold transition-colors cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              Lihat Jadwal Pertandingan
            </button>
          </div>
        </div>
      </section>

      {/* 2. STATISTIC KPI CARDS (High Contrast Maroon-Black Solid KPIs) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-[#2B0B12] to-[#12090B] rounded-2xl border border-[#5C1A28] p-5 shadow-md">
          <div className="flex items-start justify-between mb-3">
            <span className="text-[14px] font-semibold text-[#F3DCE0]">Total Tim Peserta</span>
            <div className="w-10 h-10 rounded-xl bg-[#6E0D1E] text-white flex items-center justify-center border border-[#C81E3A]/50">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="font-heading text-[34px] font-bold text-white tabular-nums leading-none mb-2">
            {stats.totalTeams}
          </div>
          <div className="text-[13.5px] text-[#D6B4BB]">
            Liga 1 (16) · Liga 2 (16) · Liga 3 (20)
          </div>
        </div>

        <div className="bg-gradient-to-br from-[#2B0B12] to-[#12090B] rounded-2xl border border-[#5C1A28] p-5 shadow-md">
          <div className="flex items-start justify-between mb-3">
            <span className="text-[14px] font-semibold text-[#F3DCE0]">Progres Drawing</span>
            <div className="w-10 h-10 rounded-xl bg-[#3D2607] text-[#FCD34D] flex items-center justify-center border border-[#F59E0B]/40">
              <Shuffle className="w-5 h-5" />
            </div>
          </div>
          <div className="font-heading text-[34px] font-bold text-white tabular-nums leading-none mb-2">
            {stats.drawnTeams}/{stats.totalTeams}
          </div>
          <div className="text-[13.5px] text-[#FCD34D] font-medium tabular-nums">
            {stats.drawPct}% tim telah menempati bagan
          </div>
        </div>

        <div className="bg-gradient-to-br from-[#2B0B12] to-[#12090B] rounded-2xl border border-[#5C1A28] p-5 shadow-md">
          <div className="flex items-start justify-between mb-3">
            <span className="text-[14px] font-semibold text-[#F3DCE0]">Lapangan Resmi</span>
            <div className="w-10 h-10 rounded-xl bg-[#09291E] text-[#34D399] flex items-center justify-center border border-[#10B981]/40">
              <MapPin className="w-5 h-5" />
            </div>
          </div>
          <div className="font-heading text-[34px] font-bold text-white tabular-nums leading-none mb-2">
            {stats.totalVenues}
          </div>
          <div className="text-[13.5px] text-[#34D399] font-semibold">
            {stats.activeVenues} lapangan siap bertanding
          </div>
        </div>

        <div className="bg-gradient-to-br from-[#2B0B12] to-[#12090B] rounded-2xl border border-[#5C1A28] p-5 shadow-md">
          <div className="flex items-start justify-between mb-3">
            <span className="text-[14px] font-semibold text-[#F3DCE0]">Total Pertandingan</span>
            <div className="w-10 h-10 rounded-xl bg-[#6E0D1E] text-[#FECDD3] flex items-center justify-center border border-[#E11D48]/50">
              <Trophy className="w-5 h-5" />
            </div>
          </div>
          <div className="font-heading text-[34px] font-bold text-white tabular-nums leading-none mb-2">
            {stats.totalMatches}
          </div>
          <div className="text-[13.5px] text-[#D6B4BB] tabular-nums">
            {stats.completedMatches} selesai · {stats.totalMatches - stats.completedMatches} terjadwal
          </div>
        </div>
      </section>

      {/* 3. LEAGUE OVERVIEW CARDS */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-heading text-[20px] font-bold text-white">
            Ringkasan Kompetisi Per Liga
          </h3>
          <button
            onClick={() => onNavigate('bracket')}
            className="text-[14px] font-semibold text-[#FCD34D] hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            Lihat Semua Bagan <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {leagueSummary.map(({ config, totalTeams, drawnTeams, totalMatches, completedMatches }) => {
            const pct = totalTeams > 0 ? Math.round((drawnTeams / totalTeams) * 100) : 0;
            return (
              <div
                key={config.id}
                className="bg-gradient-to-b from-[#230B11] to-[#12090B] rounded-2xl border border-[#521824] p-5 flex flex-col justify-between shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span
                      className="inline-flex items-center px-3 py-1 rounded-full text-[12.5px] font-bold"
                      style={{
                        backgroundColor: config.softBgHex,
                        color: config.textHex,
                        border: `1px solid ${config.borderHex}`,
                      }}
                    >
                      {config.shortName}
                    </span>
                    <span className="text-[13px] font-medium text-[#D6B4BB] tabular-nums">
                      {totalTeams} Tim · {totalMatches} Laga
                    </span>
                  </div>
                  <h4 className="font-heading text-[18px] font-bold text-white mb-3">
                    {config.name}
                  </h4>

                  <div className="space-y-2.5 mb-5">
                    <div className="flex items-center justify-between text-[13.5px]">
                      <span className="text-[#D6B4BB]">Status Drawing</span>
                      <span className="font-bold text-white tabular-nums">
                        {drawnTeams}/{totalTeams} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#0B0708] overflow-hidden border border-[#4D1622]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: pct === 100 ? '#10B981' : '#C81E3A',
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[13.5px] pt-1">
                      <span className="text-[#D6B4BB]">Pertandingan Selesai</span>
                      <span className="font-semibold text-white tabular-nums">
                        {completedMatches} / {totalMatches}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#4D1622]">
                  <button
                    onClick={() => onNavigate(`teams-${config.id}` as ActivePage)}
                    className="py-2 px-2 rounded-lg text-[13px] font-semibold text-white bg-[#1D0B10] hover:bg-[#3A0C15] border border-[#4D1622] transition-colors cursor-pointer"
                  >
                    Peserta
                  </button>
                  <button
                    onClick={() => onNavigate('drawing', config.id)}
                    className="py-2 px-2 rounded-lg text-[13px] font-semibold text-[#11080A] bg-[#F59E0B] hover:bg-[#D97706] transition-colors cursor-pointer"
                  >
                    Drawing
                  </button>
                  <button
                    onClick={() => onNavigate('bracket', config.id)}
                    className="py-2 px-2 rounded-lg text-[13px] font-semibold text-white bg-gradient-to-r from-[#9E142C] to-[#5C0A16] hover:from-[#C81E3A] hover:to-[#7A0E22] transition-colors cursor-pointer"
                  >
                    Bagan
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. DATA VISUALIZATION + UPCOMING MATCHES + RECENT ACTIVITY */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Minimalist Chart Card */}
        <div className="lg:col-span-5 bg-gradient-to-b from-[#1E0A0F] to-[#11080A] rounded-2xl border border-[#521824] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <h3 className="font-heading text-[17px] font-bold text-white">
                Distribusi Tim &amp; Pertandingan
              </h3>
              <div className="flex items-center gap-3 text-[12.5px] text-[#E6CFD4]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-[#C81E3A]" />
                  Terundi
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-[#F59E0B]" />
                  Total Laga
                </span>
              </div>
            </div>
            <p className="text-[13px] text-[#D6B4BB] mb-5">
              Perbandingan kapasitas tim dan total pertandingan sistem gugur tiap liga.
            </p>

            <div className="relative">
              <svg viewBox="0 0 360 195" className="w-full h-[200px] overflow-visible">
                {[0, 5, 10, 15, 20].map((val) => {
                  const y = 155 - (val / 20) * 130;
                  return (
                    <g key={val}>
                      <line x1="34" y1={y} x2="345" y2={y} stroke="#3D141D" strokeWidth="1" />
                      <text
                        x="26"
                        y={y + 4}
                        textAnchor="end"
                        className="fill-[#D6B4BB] text-[11px] tabular-nums"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {leagueSummary.map((item, idx) => {
                  const groupX = 68 + idx * 96;
                  const drawnH = Math.max(4, (item.drawnTeams / 20) * 130);
                  const totalH = Math.max(4, (item.totalTeams / 20) * 130);
                  const matchH = Math.max(4, (item.totalMatches / 20) * 130);

                  return (
                    <g
                      key={item.config.id}
                      onMouseEnter={() => setHoveredLeagueChart(item.config.id)}
                      onMouseLeave={() => setHoveredLeagueChart(null)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={groupX}
                        y={155 - totalH}
                        width="24"
                        height={totalH}
                        rx="5"
                        fill="#321118"
                      />
                      <rect
                        x={groupX}
                        y={155 - drawnH}
                        width="24"
                        height={drawnH}
                        rx="5"
                        fill="#C81E3A"
                      />
                      <rect
                        x={groupX + 30}
                        y={155 - matchH}
                        width="24"
                        height={matchH}
                        rx="5"
                        fill="#F59E0B"
                      />
                      <text
                        x={groupX + 27}
                        y="176"
                        textAnchor="middle"
                        className="fill-white text-[12.5px] font-semibold"
                      >
                        {item.config.shortName}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {hoveredLeagueChart && (
                <div className="mt-2 px-3.5 py-2.5 rounded-xl bg-[#2A0B12] border border-[#6E1A2A] text-[13px] flex items-center justify-between">
                  {(() => {
                    const row = leagueSummary.find((r) => r.config.id === hoveredLeagueChart)!;
                    return (
                      <>
                        <span className="font-bold text-white">{row.config.name}</span>
                        <span className="text-[#E6CFD4] tabular-nums">
                          Diundi: <strong className="text-[#FF6B81]">{row.drawnTeams}/{row.totalTeams}</strong> · Laga:{' '}
                          <strong className="text-[#FCD34D]">{row.totalMatches}</strong>
                        </span>
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3.5 border-t border-[#4D1622] flex items-center justify-between text-[13px] text-[#D6B4BB]">
            <span>Format Kompetisi: Sistem Gugur</span>
            <button
              onClick={() => onNavigate('drawing')}
              className="text-[#FCD34D] font-semibold hover:underline cursor-pointer"
            >
              Kelola Undian
            </button>
          </div>
        </div>

        {/* Upcoming Matches Preview */}
        <div className="lg:col-span-4 bg-gradient-to-b from-[#1E0A0F] to-[#11080A] rounded-2xl border border-[#521824] p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-heading text-[17px] font-bold text-white">
              Jadwal Terdekat
            </h3>
            <button
              onClick={() => onNavigate('schedule')}
              className="text-[13px] font-semibold text-[#FCD34D] hover:underline cursor-pointer"
            >
              Semua Jadwal
            </button>
          </div>

          <div className="space-y-2.5 flex-1">
            {upcomingMatches.map((m) => {
              const lc = LEAGUE_CONFIGS[m.leagueId];
              return (
                <div
                  key={m.id}
                  onClick={() => onNavigate('schedule')}
                  className="p-3.5 rounded-xl border border-[#4D1622] bg-[#160A0D] hover:border-[#C81E3A] hover:bg-[#280B12] transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[12px] mb-1.5">
                    <span
                      className="px-2.5 py-0.5 rounded-full font-bold"
                      style={{
                        backgroundColor: lc.softBgHex,
                        color: lc.textHex,
                        border: `1px solid ${lc.borderHex}`,
                      }}
                    >
                      {lc.shortName} · {m.matchCode}
                    </span>
                    <span className="text-[#E6CFD4] tabular-nums font-medium">
                      {formatIndonesianDate(m.date)} · {m.time}
                    </span>
                  </div>
                  <div className="text-[14px] font-bold text-white truncate">
                    {m.homeTeamName} <span className="text-[#FCD34D] font-medium">vs</span> {m.awayTeamName}
                  </div>
                  <div className="text-[12.5px] text-[#D6B4BB] mt-1 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#FF6B81]" />
                    {m.venueName}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Activity & Venues Quick Column */}
        <div className="lg:col-span-3 bg-gradient-to-b from-[#1E0A0F] to-[#11080A] rounded-2xl border border-[#521824] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading text-[17px] font-bold text-white">
                Aktivitas Terakhir
              </h3>
              <GitBranch className="w-4 h-4 text-[#FCD34D]" />
            </div>

            {activities.length === 0 ? (
              <div className="py-6 text-center">
                <CheckCircle2 className="w-9 h-9 text-[#34D399]/60 mx-auto mb-2" />
                <p className="text-[13.5px] text-[#D6B4BB]">
                  Semua data siap digunakan. Lakukan drawing atau ubah data untuk mencatat riwayat aktivitas.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activities.slice(0, 5).map((act) => (
                  <div key={act.id} className="flex items-start gap-2.5 text-[13px]">
                    <Activity className="w-4 h-4 text-[#FF6B81] shrink-0 mt-0.5" />
                    <span className="text-white/95 leading-snug">{act.action}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-[#4D1622]">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[13.5px] font-bold text-white">8 Lapangan Resmi</span>
              <button
                onClick={() => onNavigate('venues')}
                className="text-[12.5px] text-[#FCD34D] font-semibold hover:underline cursor-pointer"
              >
                Kelola
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {venues.slice(0, 8).map((v) => (
                <span
                  key={v.id}
                  className="text-[12px] font-medium px-2.5 py-1 rounded-md bg-[#260B11] text-white border border-[#521824]"
                >
                  {v.name.replace('Lapangan ', '')}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
