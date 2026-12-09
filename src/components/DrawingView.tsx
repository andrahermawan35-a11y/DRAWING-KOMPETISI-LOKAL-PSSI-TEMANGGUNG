import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  GitBranch,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { LeagueId, Team } from '../types/tournament';
import { useTournamentStore } from '../hooks/useTournamentStore';
import { LEAGUE_CONFIGS } from '../data/seedData';
import { BracketView } from './BracketView';

interface DrawingViewProps {
  initialLeague?: LeagueId;
  onOpenFullBracket: (league: LeagueId) => void;
}

export const DrawingView: React.FC<DrawingViewProps> = ({
  initialLeague = 'liga1',
  onOpenFullBracket,
}) => {
  const {
    teams,
    isAdmin,
    setLoginModalOpen,
    applyAutoDrawing,
    assignManualDrawingSlot,
    resetLeagueDrawing,
  } = useTournamentStore();

  const [selectedLeague, setSelectedLeague] = useState<LeagueId>(initialLeague);
  const [showBracketPreview, setShowBracketPreview] = useState(false);

  // 5-second Auto Spinner Modal State
  const [spinnerModalOpen, setSpinnerModalOpen] = useState(false);
  const [spinnerPhase, setSpinnerPhase] = useState<'spinning' | 'done'>('spinning');
  const [countdownMs, setCountdownMs] = useState(5000);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [flashTeamName, setFlashTeamName] = useState('');
  const [flashSlotNum, setFlashSlotNum] = useState(1);
  const [drawnResultList, setDrawnResultList] = useState<{ team: Team; slot: number }[]>([]);

  // Single-team manual mini-spinner state
  const [manualSpinTeamId, setManualSpinTeamId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedLeague(initialLeague);
  }, [initialLeague]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  const leagueTeams = useMemo(
    () =>
      teams
        .filter((t) => t.leagueId === selectedLeague)
        .sort((a, b) => a.seedNumber - b.seedNumber || a.name.localeCompare(b.name)),
    [teams, selectedLeague]
  );

  const totalSlots = Math.max(leagueTeams.length, LEAGUE_CONFIGS[selectedLeague].expectedTeams);
  const allSlots = useMemo(() => Array.from({ length: totalSlots }, (_, i) => i + 1), [totalSlots]);

  const usedSlots = useMemo(() => {
    const map = new Map<number, Team>();
    leagueTeams.forEach((t) => {
      if (t.drawnSlot !== null) map.set(t.drawnSlot, t);
    });
    return map;
  }, [leagueTeams]);

  const availableSlots = useMemo(
    () => allSlots.filter((s) => !usedSlots.has(s)),
    [allSlots, usedSlots]
  );

  const handleStartAutoDrawing = () => {
    if (!isAdmin) {
      setLoginModalOpen(true);
      return;
    }
    if (leagueTeams.length === 0) return;

    const slotPool = Array.from({ length: leagueTeams.length }, (_, i) => i + 1);
    for (let i = slotPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [slotPool[i], slotPool[j]] = [slotPool[j], slotPool[i]];
    }

    const finalPairs = leagueTeams.map((team, idx) => ({
      team,
      slot: slotPool[idx],
    }));

    setDrawnResultList(finalPairs);
    setSpinnerPhase('spinning');
    setCountdownMs(5000);
    setWheelAngle(0);
    setSpinnerModalOpen(true);

    const startedAt = Date.now();
    const duration = 5000;

    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(async () => {
      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(0, duration - elapsed);
      setCountdownMs(remaining);

      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setWheelAngle(eased * 1800);

      const randTeam = leagueTeams[Math.floor(Math.random() * leagueTeams.length)];
      setFlashTeamName(randTeam.name);
      setFlashSlotNum(Math.floor(Math.random() * leagueTeams.length) + 1);

      if (elapsed >= duration) {
        if (timerRef.current) window.clearInterval(timerRef.current);
        timerRef.current = null;
        setSpinnerPhase('done');
        setShowBracketPreview(true);
        await applyAutoDrawing(
          selectedLeague,
          finalPairs.map((p) => ({ teamId: p.team.id, slot: p.slot }))
        );
      }
    }, 60);
  };

  const handleSpinSingleTeam = async (team: Team) => {
    if (!isAdmin) {
      setLoginModalOpen(true);
      return;
    }
    if (availableSlots.length === 0) return;

    setManualSpinTeamId(team.id);
    await new Promise((r) => setTimeout(r, 1100));
    const chosenSlot = availableSlots[Math.floor(Math.random() * availableSlots.length)];
    await assignManualDrawingSlot(selectedLeague, team.id, chosenSlot);
    setManualSpinTeamId(null);
    setShowBracketPreview(true);
  };

  const handleManualSelectSlot = async (teamId: string, val: string) => {
    if (!isAdmin) {
      setLoginModalOpen(true);
      return;
    }
    const slotNum = val === '' ? null : parseInt(val, 10);
    await assignManualDrawingSlot(selectedLeague, teamId, slotNum);
    setShowBracketPreview(true);
  };

  const handleResetDrawing = async () => {
    if (!isAdmin) {
      setLoginModalOpen(true);
      return;
    }
    await resetLeagueDrawing(selectedLeague);
  };

  const activeConfig = LEAGUE_CONFIGS[selectedLeague];
  const drawnCount = leagueTeams.filter((t) => t.drawnSlot !== null).length;

  return (
    <div className="space-y-6">
      {/* 1. 3 KPI CARDS: LIGA 1, LIGA 2, LIGA 3 */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(['liga1', 'liga2', 'liga3'] as LeagueId[]).map((lid) => {
          const cfg = LEAGUE_CONFIGS[lid];
          const lTeams = teams.filter((t) => t.leagueId === lid);
          const lDrawn = lTeams.filter((t) => t.drawnSlot !== null).length;
          const isSelected = selectedLeague === lid;
          const complete = lTeams.length > 0 && lDrawn === lTeams.length;

          return (
            <button
              key={lid}
              onClick={() => setSelectedLeague(lid)}
              className={`text-left rounded-2xl p-5 border-2 transition-all duration-150 cursor-pointer ${
                isSelected
                  ? 'bg-gradient-to-br from-[#6E0D1E] via-[#3A0812] to-[#12080A] border-[#F59E0B] shadow-xl'
                  : 'bg-gradient-to-b from-[#230B11] to-[#12090B] border-[#521824] hover:border-[#C81E3A]'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span
                  className="px-3 py-1 rounded-full text-[12.5px] font-bold tracking-wide"
                  style={{
                    backgroundColor: cfg.softBgHex,
                    color: cfg.textHex,
                    border: `1px solid ${cfg.borderHex}`,
                  }}
                >
                  {cfg.shortName.toUpperCase()}
                </span>
                {complete ? (
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#6EE7B7]">
                    <CheckCircle2 className="w-4 h-4" />
                    Selesai
                  </span>
                ) : (
                  <span className="text-[13px] font-bold text-[#FCD34D] tabular-nums">
                    {lDrawn}/{lTeams.length} Terundi
                  </span>
                )}
              </div>

              <div className="font-heading text-[24px] font-extrabold text-white mb-1">
                {cfg.shortName.toUpperCase()}
              </div>
              <div className="text-[13.5px] text-[#E6CFD4] flex items-center justify-between">
                <span>{lTeams.length} Tim Peserta</span>
                <span className="text-[#FCD34D] font-bold">
                  {isSelected ? 'Sedang Dipilih' : 'Klik untuk Drawing'}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* 2. DRAWING ACTION BAR + PARTICIPANT LIST */}
      <section className="bg-[#160B0E] rounded-2xl border border-[#521824] overflow-hidden shadow-lg">
        <div className="p-5 border-b border-[#4D1622] bg-gradient-to-r from-[#2E0A12] via-[#1B090D] to-[#12080A] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="font-heading text-[20px] font-bold text-white">
                Panel Drawing · {activeConfig.name}
              </h2>
              <span className="text-[13px] font-bold text-[#11080A] bg-[#FCD34D] px-3 py-0.5 rounded-full tabular-nums">
                {drawnCount}/{leagueTeams.length} Terisi
              </span>
            </div>
            <p className="text-[14px] text-[#E6CFD4] mt-1">
              {selectedLeague === 'liga3'
                ? 'Penyesuaian Liga 3: 20 peserta diundi ke Nomor [1]–[20] (Babak Pendahuluan & 16 Besar).'
                : `Undi ${leagueTeams.length} peserta ke Nomor [1]–[${leagueTeams.length}] pada Bagan Babak 16 Besar.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleStartAutoDrawing}
              className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#11080A] text-[14px] font-bold shadow-md transition-colors cursor-pointer"
            >
              <Shuffle className="w-4 h-4" />
              Lakukan Drawing Otomatis (5 Detik)
            </button>

            <button
              onClick={() => setShowBracketPreview((v) => !v)}
              className="inline-flex items-center gap-2 h-11 px-4 rounded-xl border border-[#6E1A2A] bg-[#240B11] hover:bg-[#3A0C15] text-white text-[14px] font-semibold transition-colors cursor-pointer"
            >
              <GitBranch className="w-4 h-4 text-[#FCD34D]" />
              {showBracketPreview ? 'Sembunyikan Bagan' : 'Tampilkan Bagan'}
            </button>

            <button
              onClick={handleResetDrawing}
              className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl border border-[#9E142C] bg-[#3D0916] hover:bg-[#6E0D1E] text-[#FECDD3] text-[14px] font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </button>
          </div>
        </div>

        {/* Manual / One-by-One + Participant Status Grid */}
        <div className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="text-[15px] font-bold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-[#FF6B81]" />
              Daftar Peserta &amp; Drawing Manual (Satu Persatu)
            </div>
            <div className="text-[13.5px] text-[#E6CFD4] tabular-nums">
              Sisa slot kosong: <strong className="text-[#FCD34D]">{availableSlots.length}</strong>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {leagueTeams.map((team) => {
              const isSpinningThis = manualSpinTeamId === team.id;
              return (
                <div
                  key={team.id}
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    team.drawnSlot !== null
                      ? 'bg-gradient-to-r from-[#3D0A16] to-[#1A090D] border-[#C81E3A]'
                      : 'bg-[#1D0C11] border-[#4D1622]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-[#0B0708] border border-[#5C1A28] text-[#FCD34D] font-mono text-[13.5px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                      {team.seedNumber}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-bold text-white truncate">
                        {team.name}
                      </div>
                      <div className="text-[12.5px]">
                        {team.drawnSlot !== null ? (
                          <span className="text-[#6EE7B7] font-bold">
                            Menempati Bagan Nomor [{team.drawnSlot}]
                          </span>
                        ) : (
                          <span className="text-[#D6B4BB]">Belum mendapatkan nomor bagan</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={team.drawnSlot !== null ? String(team.drawnSlot) : ''}
                      onChange={(e) => handleManualSelectSlot(team.id, e.target.value)}
                      className="h-10 px-3 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[13px] font-semibold text-white tabular-nums focus:outline-none focus:border-[#E11D48]"
                      aria-label={`Pilih nomor bagan untuk ${team.name}`}
                    >
                      <option value="">Pilih Slot...</option>
                      {allSlots.map((s) => {
                        const occupant = usedSlots.get(s);
                        const label =
                          occupant && occupant.id !== team.id
                            ? `[${s}] (${occupant.shortCode})`
                            : `Nomor [${s}]`;
                        return (
                          <option key={s} value={String(s)}>
                            {label}
                          </option>
                        );
                      })}
                    </select>

                    <button
                      disabled={isSpinningThis || availableSlots.length === 0}
                      onClick={() => handleSpinSingleTeam(team)}
                      className="h-10 px-3.5 rounded-lg bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] hover:from-[#DC2645] hover:to-[#8B0F24] disabled:opacity-40 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap border border-[#FF6B81]/40"
                    >
                      <Shuffle className={`w-4 h-4 ${isSpinningThis ? 'animate-spin' : ''}`} />
                      {isSpinningThis ? 'Mengundi...' : 'Undi 1 Tim'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. INTEGRATED LIVE BRACKET VIEW RIGHT AFTER DRAWING */}
      {(showBracketPreview || drawnCount > 0) && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-[19px] font-bold text-white">
              Hasil Bagan Terintegrasi · {activeConfig.name}
            </h3>
            <button
              onClick={() => onOpenFullBracket(selectedLeague)}
              className="text-[14px] font-bold text-[#FCD34D] hover:underline cursor-pointer"
            >
              Buka di Menu Bagan Lengkap →
            </button>
          </div>
          <BracketView
            leagueId={selectedLeague}
            onChangeLeague={setSelectedLeague}
            embedded
          />
        </section>
      )}

      {/* 4. LARGE 5-SECOND AUTO DRAWING SPINNER MODAL */}
      {spinnerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-gradient-to-b from-[#2B0A12] to-[#11080A] rounded-3xl border-2 border-[#C81E3A] shadow-2xl w-full max-w-[700px] p-6 sm:p-8 text-center">
            {spinnerPhase === 'spinning' ? (
              <div className="space-y-6">
                <div>
                  <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#4A0B17] border border-[#C81E3A] text-[#FCD34D] text-[13px] font-bold mb-2">
                    <Sparkles className="w-4 h-4" />
                    PROSES DRAWING RESMI · {activeConfig.shortName.toUpperCase()}
                  </span>
                  <h3 className="font-heading text-[24px] font-bold text-white">
                    Mengacak Urutan Bagan Turnamen...
                  </h3>
                </div>

                {/* Large Dramatic Maroon-Black-Gold Spinner Wheel */}
                <div className="relative w-[250px] h-[250px] sm:w-[280px] sm:h-[280px] mx-auto flex items-center justify-center">
                  <svg
                    viewBox="0 0 240 240"
                    className="w-full h-full"
                    style={{
                      transform: `rotate(${wheelAngle}deg)`,
                      transition: 'transform 60ms linear',
                    }}
                  >
                    <circle cx="120" cy="120" r="112" fill="#12080A" stroke="#F59E0B" strokeWidth="4" />
                    {Array.from({ length: 12 }).map((_, i) => {
                      const a1 = (i * 30 * Math.PI) / 180;
                      const a2 = ((i + 1) * 30 * Math.PI) / 180;
                      const x1 = 120 + 104 * Math.cos(a1);
                      const y1 = 120 + 104 * Math.sin(a1);
                      const x2 = 120 + 104 * Math.cos(a2);
                      const y2 = 120 + 104 * Math.sin(a2);
                      const fill = i % 3 === 0 ? '#9E142C' : i % 3 === 1 ? '#2A0B12' : '#F59E0B';
                      return (
                        <path
                          key={i}
                          d={`M120,120 L${x1},${y1} A104,104 0 0,1 ${x2},${y2} Z`}
                          fill={fill}
                          stroke="#12080A"
                          strokeWidth="2.5"
                        />
                      );
                    })}
                    <circle cx="120" cy="120" r="48" fill="#14090C" stroke="#F59E0B" strokeWidth="4" />
                  </svg>

                  <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[18px] border-t-[#F59E0B]" />

                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="font-mono text-[28px] font-extrabold text-white tabular-nums leading-none">
                      {(countdownMs / 1000).toFixed(1)}s
                    </span>
                    <span className="text-[12.5px] font-bold text-[#FCD34D] mt-1">
                      Slot #{flashSlotNum}
                    </span>
                  </div>
                </div>

                <div className="max-w-md mx-auto rounded-2xl bg-[#12080A] border border-[#6E1A2A] px-5 py-4">
                  <div className="text-[12px] uppercase tracking-wider text-[#FCD34D] font-bold mb-1">
                    Mengundi Peserta
                  </div>
                  <div className="font-heading text-[20px] font-bold text-white truncate">
                    {flashTeamName || 'Mempersiapkan bola undian...'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-[#09291E] border border-[#10B981] text-[#6EE7B7] flex items-center justify-center mx-auto">
                  <Trophy className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="font-heading text-[22px] font-bold text-white">
                    Drawing {activeConfig.name} Selesai!
                  </h3>
                  <p className="text-[14.5px] text-[#E6CFD4] mt-1">
                    Seluruh {drawnResultList.length} tim telah menempati bagan sistem gugur secara otomatis.
                  </p>
                </div>

                <div className="max-h-[280px] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left p-1 custom-scrollbar">
                  {[...drawnResultList]
                    .sort((a, b) => a.slot - b.slot)
                    .map(({ team, slot }) => (
                      <div
                        key={team.id}
                        className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[#160B0E] border border-[#6E1A2A]"
                      >
                        <span className="w-8 h-8 rounded-lg bg-[#C81E3A] text-white font-mono text-[13px] font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                          {slot}
                        </span>
                        <span className="text-[14px] font-bold text-white truncate">
                          {team.name}
                        </span>
                      </div>
                    ))}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => setSpinnerModalOpen(false)}
                    className="h-11 px-6 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#11080A] text-[15px] font-bold cursor-pointer"
                  >
                    Lihat Bagan Terisi
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
