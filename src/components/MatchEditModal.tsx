import React, { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { LeagueId, Match, MatchStatus, RoundKey, Team, Venue } from '../types/tournament';
import { LEAGUE_CONFIGS } from '../data/seedData';

interface MatchEditModalProps {
  match: Match | null;
  defaultLeagueId: LeagueId;
  defaultDate?: string;
  defaultVenueId?: string;
  teams: Team[];
  venues: Venue[];
  onSave: (data: Partial<Match> & { isNew?: boolean }) => Promise<void>;
  onDelete?: (matchId: string) => Promise<void>;
  onClose: () => void;
}

const ROUND_LABELS: Record<RoundKey, string> = {
  PRE: 'Babak Pendahuluan',
  R16: 'Babak 16 Besar',
  QF: 'Perempat Final',
  SF: 'Semifinal',
  FINAL: 'Final',
};

export const MatchEditModal: React.FC<MatchEditModalProps> = ({
  match,
  defaultLeagueId,
  defaultDate,
  defaultVenueId,
  teams,
  venues,
  onSave,
  onDelete,
  onClose,
}) => {
  const isNew = !match;
  const [leagueId, setLeagueId] = useState<LeagueId>(match?.leagueId ?? defaultLeagueId);
  const [roundKey, setRoundKey] = useState<RoundKey>(match?.roundKey ?? 'R16');
  const [roundLabel, setRoundLabel] = useState(match?.roundLabel ?? ROUND_LABELS['R16']);
  const [matchCode, setMatchCode] = useState(match?.matchCode ?? '');
  const [date, setDate] = useState(match?.date ?? defaultDate ?? '2026-12-10');
  const [time, setTime] = useState(match?.time ?? '15.30');
  const [venueId, setVenueId] = useState(match?.venueId ?? defaultVenueId ?? venues[0]?.id ?? 'v_jragan');

  const [homeSourceType, setHomeSourceType] = useState<'slot' | 'winner'>(
    match?.homeSourceType ?? 'slot'
  );
  const [homeSlot, setHomeSlot] = useState<string>(match?.homeSlot ? String(match.homeSlot) : '1');
  const [homeFromMatch, setHomeFromMatch] = useState(match?.homeFromMatch ?? '');
  const [homeTeamName, setHomeTeamName] = useState(match?.homeTeamName ?? 'Slot [1]');

  const [awaySourceType, setAwaySourceType] = useState<'slot' | 'winner'>(
    match?.awaySourceType ?? 'slot'
  );
  const [awaySlot, setAwaySlot] = useState<string>(match?.awaySlot ? String(match.awaySlot) : '2');
  const [awayFromMatch, setAwayFromMatch] = useState(match?.awayFromMatch ?? '');
  const [awayTeamName, setAwayTeamName] = useState(match?.awayTeamName ?? 'Slot [2]');

  const [homeScore, setHomeScore] = useState<string>(
    match?.homeScore !== null && match?.homeScore !== undefined ? String(match.homeScore) : ''
  );
  const [awayScore, setAwayScore] = useState<string>(
    match?.awayScore !== null && match?.awayScore !== undefined ? String(match.awayScore) : ''
  );
  const [winnerSide, setWinnerSide] = useState<'home' | 'away' | ''>(match?.winnerSide ?? '');
  const [status, setStatus] = useState<MatchStatus>(match?.status ?? 'scheduled');
  const [error, setError] = useState('');

  const leagueTeams = teams.filter((t) => t.leagueId === leagueId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchCode.trim()) {
      setError('Kode pertandingan wajib diisi (mis. A, B, I, Semifinal 1).');
      return;
    }
    const selectedVenue = venues.find((v) => v.id === venueId) ?? venues[0];

    const hScore = homeScore.trim() === '' ? null : Math.max(0, Math.min(99, parseInt(homeScore, 10) || 0));
    const aScore = awayScore.trim() === '' ? null : Math.max(0, Math.min(99, parseInt(awayScore, 10) || 0));

    let computedWinner: 'home' | 'away' | null = winnerSide === '' ? null : winnerSide;
    if (!computedWinner && status === 'completed' && hScore !== null && aScore !== null) {
      if (hScore > aScore) computedWinner = 'home';
      else if (aScore > hScore) computedWinner = 'away';
    }

    const hSlotNum = homeSourceType === 'slot' ? Math.max(1, parseInt(homeSlot, 10) || 1) : null;
    const aSlotNum = awaySourceType === 'slot' ? Math.max(1, parseInt(awaySlot, 10) || 1) : null;

    await onSave({
      isNew,
      leagueId,
      roundKey,
      roundLabel: roundLabel.trim() || ROUND_LABELS[roundKey],
      matchCode: matchCode.trim().slice(0, 20),
      order: match?.order ?? 99,
      homeSourceType,
      homeSlot: hSlotNum,
      homeFromMatch: homeSourceType === 'winner' ? homeFromMatch.trim() || null : null,
      homeTeamId: match?.homeTeamId ?? null,
      homeTeamName:
        homeTeamName.trim() ||
        (homeSourceType === 'slot' ? `Slot [${hSlotNum}]` : `Pemenang ${homeFromMatch}`),
      awaySourceType,
      awaySlot: aSlotNum,
      awayFromMatch: awaySourceType === 'winner' ? awayFromMatch.trim() || null : null,
      awayTeamId: match?.awayTeamId ?? null,
      awayTeamName:
        awayTeamName.trim() ||
        (awaySourceType === 'slot' ? `Slot [${aSlotNum}]` : `Pemenang ${awayFromMatch}`),
      date: date.trim(),
      time: time.trim(),
      venueId: selectedVenue?.id ?? venueId,
      venueName: selectedVenue?.name ?? 'Lapangan Jragan',
      homeScore: hScore,
      awayScore: aScore,
      winnerSide: computedWinner,
      status,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]">
      <div className="bg-[#190E12] rounded-2xl border border-[#6E1A2A] shadow-2xl w-full max-w-[620px] max-h-[92vh] overflow-y-auto p-6 custom-scrollbar">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-heading text-[18px] font-bold text-white">
              {isNew ? 'Tambah Pertandingan Baru' : `Edit Pertandingan · Match ${match.matchCode}`}
            </h3>
            <p className="text-[13px] text-[#E6CFD4]">
              Perubahan langsung tersinkron antara Bagan Pertandingan &amp; Jadwal.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#D6B4BB] hover:bg-[#3A0C15] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[13px] font-semibold text-white mb-1">Liga</label>
              <select
                value={leagueId}
                disabled={!isNew}
                onChange={(e) => setLeagueId(e.target.value as LeagueId)}
                className="w-full h-11 px-3 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14px] text-white disabled:opacity-60 focus:outline-none focus:border-[#E11D48]"
              >
                {(['liga1', 'liga2', 'liga3'] as LeagueId[]).map((lid) => (
                  <option key={lid} value={lid}>
                    {LEAGUE_CONFIGS[lid].shortName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-white mb-1">Babak</label>
              <select
                value={roundKey}
                onChange={(e) => {
                  const rk = e.target.value as RoundKey;
                  setRoundKey(rk);
                  setRoundLabel(ROUND_LABELS[rk]);
                }}
                className="w-full h-11 px-3 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14px] text-white focus:outline-none focus:border-[#E11D48]"
              >
                {Object.entries(ROUND_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-white mb-1">
                Kode Match
              </label>
              <input
                value={matchCode}
                onChange={(e) => {
                  setMatchCode(e.target.value);
                  setError('');
                }}
                maxLength={20}
                placeholder="A, B, I, Semifinal 1"
                className="w-full h-11 px-3 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14px] text-white focus:outline-none focus:border-[#E11D48]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[13px] font-semibold text-white mb-1">Tanggal</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14px] text-white focus:outline-none focus:border-[#E11D48]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-white mb-1">Jam Kick-Off</label>
              <input
                value={time}
                onChange={(e) => setTime(e.target.value)}
                maxLength={16}
                placeholder="15.30"
                className="w-full h-11 px-3 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14px] text-white tabular-nums focus:outline-none focus:border-[#E11D48]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-white mb-1">Lapangan</label>
              <select
                value={venueId}
                onChange={(e) => setVenueId(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14px] text-white focus:outline-none focus:border-[#E11D48]"
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-[#12080B] border border-[#4D1622]">
            <div className="space-y-2">
              <div className="text-[13px] font-bold text-[#FCD34D]">Tim 1 (Tuan Rumah)</div>
              <select
                value={homeSourceType}
                onChange={(e) => setHomeSourceType(e.target.value as 'slot' | 'winner')}
                className="w-full h-10 px-2.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[13.5px] text-white"
              >
                <option value="slot">Dari Nomor Bagan (Slot)</option>
                <option value="winner">Dari Pemenang Match</option>
              </select>
              {homeSourceType === 'slot' ? (
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={homeSlot}
                  onChange={(e) => {
                    setHomeSlot(e.target.value);
                    const matched = leagueTeams.find((t) => t.drawnSlot === Number(e.target.value));
                    setHomeTeamName(matched ? matched.name : `Slot [${e.target.value}]`);
                  }}
                  placeholder="Nomor Slot (1-20)"
                  className="w-full h-10 px-2.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[13.5px] text-white tabular-nums"
                />
              ) : (
                <input
                  value={homeFromMatch}
                  onChange={(e) => {
                    setHomeFromMatch(e.target.value);
                    setHomeTeamName(`Pemenang ${e.target.value}`);
                  }}
                  placeholder="Kode match sumber (mis. A)"
                  className="w-full h-10 px-2.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[13.5px] text-white"
                />
              )}
              <input
                value={homeTeamName}
                onChange={(e) => setHomeTeamName(e.target.value)}
                maxLength={80}
                placeholder="Nama tampilan Tim 1"
                className="w-full h-10 px-2.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[13.5px] font-semibold text-white"
              />
            </div>

            <div className="space-y-2">
              <div className="text-[13px] font-bold text-[#FF8599]">Tim 2 (Tamu)</div>
              <select
                value={awaySourceType}
                onChange={(e) => setAwaySourceType(e.target.value as 'slot' | 'winner')}
                className="w-full h-10 px-2.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[13.5px] text-white"
              >
                <option value="slot">Dari Nomor Bagan (Slot)</option>
                <option value="winner">Dari Pemenang Match</option>
              </select>
              {awaySourceType === 'slot' ? (
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={awaySlot}
                  onChange={(e) => {
                    setAwaySlot(e.target.value);
                    const matched = leagueTeams.find((t) => t.drawnSlot === Number(e.target.value));
                    setAwayTeamName(matched ? matched.name : `Slot [${e.target.value}]`);
                  }}
                  placeholder="Nomor Slot (1-20)"
                  className="w-full h-10 px-2.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[13.5px] text-white tabular-nums"
                />
              ) : (
                <input
                  value={awayFromMatch}
                  onChange={(e) => {
                    setAwayFromMatch(e.target.value);
                    setAwayTeamName(`Pemenang ${e.target.value}`);
                  }}
                  placeholder="Kode match sumber (mis. B)"
                  className="w-full h-10 px-2.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[13.5px] text-white"
                />
              )}
              <input
                value={awayTeamName}
                onChange={(e) => setAwayTeamName(e.target.value)}
                maxLength={80}
                placeholder="Nama tampilan Tim 2"
                className="w-full h-10 px-2.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[13.5px] font-semibold text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[13px] font-semibold text-white mb-1">Skor Tim 1</label>
              <input
                type="number"
                min={0}
                max={99}
                value={homeScore}
                onChange={(e) => setHomeScore(e.target.value)}
                placeholder="—"
                className="w-full h-11 px-3 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[15px] font-mono font-bold text-white tabular-nums focus:outline-none focus:border-[#E11D48]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-white mb-1">Skor Tim 2</label>
              <input
                type="number"
                min={0}
                max={99}
                value={awayScore}
                onChange={(e) => setAwayScore(e.target.value)}
                placeholder="—"
                className="w-full h-11 px-3 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[15px] font-mono font-bold text-white tabular-nums focus:outline-none focus:border-[#E11D48]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-white mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as MatchStatus)}
                className="w-full h-11 px-2.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[13.5px] text-white focus:outline-none focus:border-[#E11D48]"
              >
                <option value="scheduled">Terjadwal</option>
                <option value="live">Berlangsung</option>
                <option value="completed">Selesai</option>
              </select>
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-white mb-1">Pemenang</label>
              <select
                value={winnerSide}
                onChange={(e) => setWinnerSide(e.target.value as 'home' | 'away' | '')}
                className="w-full h-11 px-2.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[13.5px] text-white focus:outline-none focus:border-[#E11D48]"
              >
                <option value="">Otomatis / Belum</option>
                <option value="home">Tim 1 Lolos</option>
                <option value="away">Tim 2 Lolos</option>
              </select>
            </div>
          </div>

          {error && <p className="text-[13px] text-[#FF8599]">{error}</p>}

          <div className="flex items-center justify-between pt-3 border-t border-[#4D1622]">
            {!isNew && onDelete ? (
              <button
                type="button"
                onClick={async () => {
                  await onDelete(match.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 h-11 px-4 rounded-lg border border-[#9E142C] bg-[#4A0B17] hover:bg-[#7A0E22] text-white text-[13.5px] font-semibold cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Hapus Match
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-11 px-4 rounded-lg border border-[#5C1A28] bg-[#240B11] hover:bg-[#3A0C15] text-[14px] font-semibold text-white cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="h-11 px-5 rounded-lg bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] hover:from-[#DC2645] hover:to-[#8B0F24] text-white text-[14px] font-semibold cursor-pointer border border-[#FF6B81]/40"
              >
                Simpan Perubahan
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
