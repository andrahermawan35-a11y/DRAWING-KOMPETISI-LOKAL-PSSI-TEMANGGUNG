import React, { useMemo, useState } from 'react';
import {
  Edit2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { LeagueId, Team } from '../types/tournament';
import { useTournamentStore } from '../hooks/useTournamentStore';
import { LEAGUE_CONFIGS, makeShortCode } from '../data/seedData';

interface TeamsViewProps {
  leagueId: LeagueId;
  onChangeLeague: (league: LeagueId) => void;
}

export const TeamsView: React.FC<TeamsViewProps> = ({ leagueId, onChangeLeague }) => {
  const {
    teams,
    isAdmin,
    setLoginModalOpen,
    setResetModalOpen,
    addTeam,
    updateTeam,
    deleteTeam,
  } = useTournamentStore();

  const [search, setSearch] = useState('');
  const [drawFilter, setDrawFilter] = useState<'all' | 'drawn' | 'undrawn'>('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [teamName, setTeamName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [seedOrderInput, setSeedOrderInput] = useState<string>('1');
  const [formError, setFormError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);

  const leagueConfig = LEAGUE_CONFIGS[leagueId];

  const leagueTeams = useMemo(() => {
    return teams
      .filter((t) => t.leagueId === leagueId)
      .sort((a, b) => a.seedNumber - b.seedNumber || a.name.localeCompare(b.name));
  }, [teams, leagueId]);

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leagueTeams.filter((t) => {
      const matchesQ =
        !q || t.name.toLowerCase().includes(q) || t.shortCode.toLowerCase().includes(q);
      const matchesDraw =
        drawFilter === 'all' ||
        (drawFilter === 'drawn' && t.drawnSlot !== null) ||
        (drawFilter === 'undrawn' && t.drawnSlot === null);
      return matchesQ && matchesDraw;
    });
  }, [leagueTeams, search, drawFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredTeams.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedTeams = filteredTeams.slice((safePage - 1) * pageSize, safePage * pageSize);

  const drawnCount = leagueTeams.filter((t) => t.drawnSlot !== null).length;

  const openAddModal = () => {
    if (!isAdmin) {
      setLoginModalOpen(true);
      return;
    }
    setEditingTeam(null);
    setTeamName('');
    setShortCode('');
    setSeedOrderInput(String(leagueTeams.length + 1));
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (team: Team) => {
    if (!isAdmin) {
      setLoginModalOpen(true);
      return;
    }
    setEditingTeam(team);
    setTeamName(team.name);
    setShortCode(team.shortCode);
    setSeedOrderInput(String(team.seedNumber));
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = teamName.trim().toUpperCase();
    if (!clean) {
      setFormError('Nama klub wajib diisi.');
      return;
    }
    if (clean.length > 80) {
      setFormError('Nama klub maksimal 80 karakter.');
      return;
    }
    const code = (shortCode.trim() || makeShortCode(clean)).toUpperCase().slice(0, 10);

    if (editingTeam) {
      const parsedOrder = parseInt(seedOrderInput.trim(), 10);
      if (isNaN(parsedOrder) || parsedOrder < 1 || parsedOrder > leagueTeams.length) {
        setFormError(`Nomor urut harus berupa angka 1 sampai ${leagueTeams.length}.`);
        return;
      }
      await updateTeam(editingTeam.id, {
        name: clean,
        shortCode: code,
        seedNumber: parsedOrder,
      });
    } else {
      await addTeam(leagueId, clean, code);
    }
    setModalOpen(false);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteTeam(deleteTarget.id);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-5">
      {/* Header & League Segmented Tabs */}
      <div className="bg-gradient-to-r from-[#2E0A12] via-[#1B090D] to-[#12080A] rounded-2xl border border-[#5C1A28] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h2 className="font-heading text-[22px] font-bold text-white">
              Peserta Turnamen · {leagueConfig.name}
            </h2>
            <span
              className="px-3 py-0.5 rounded-full text-[13px] font-bold tabular-nums"
              style={{
                backgroundColor: leagueConfig.softBgHex,
                color: leagueConfig.textHex,
                border: `1px solid ${leagueConfig.borderHex}`,
              }}
            >
              {leagueTeams.length} Tim
            </span>
          </div>
          <p className="text-[14px] text-[#E6CFD4]">
            Kelola daftar klub resmi peserta kompetisi PSSI Kabupaten Temanggung Tahun 2026 ({drawnCount}/{leagueTeams.length} sudah diundi).
          </p>
        </div>

        {/* League Switcher */}
        <div className="flex items-center gap-1.5 p-1.5 rounded-xl bg-[#0B0708] border border-[#4D1622] self-start md:self-auto">
          {(['liga1', 'liga2', 'liga3'] as LeagueId[]).map((lid) => {
            const active = lid === leagueId;
            return (
              <button
                key={lid}
                onClick={() => {
                  onChangeLeague(lid);
                  setPage(1);
                }}
                className={`px-4 py-2 rounded-lg text-[13.5px] font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#9E142C] to-[#5C0A16] text-white shadow-sm'
                    : 'text-[#D6B4BB] hover:text-white'
                }`}
              >
                {LEAGUE_CONFIGS[lid].shortName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-[#160B0E] rounded-2xl border border-[#521824] overflow-hidden shadow-lg">
        {/* Toolbar */}
        <div className="p-4 sm:p-5 border-b border-[#4D1622] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[210px] max-w-[340px]">
              <Search className="w-4 h-4 text-[#D6B4BB] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={`Cari tim ${leagueConfig.shortName}...`}
                className="w-full h-11 pl-10 pr-3 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14px] text-white placeholder-[#B89AA0] focus:outline-none focus:border-[#E11D48]"
              />
            </div>

            <select
              value={drawFilter}
              onChange={(e) => {
                setDrawFilter(e.target.value as 'all' | 'drawn' | 'undrawn');
                setPage(1);
              }}
              className="h-11 px-3.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14px] text-white focus:outline-none focus:border-[#E11D48]"
            >
              <option value="all">Semua Status</option>
              <option value="drawn">Sudah Diundi</option>
              <option value="undrawn">Belum Diundi</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                if (!isAdmin) {
                  setLoginModalOpen(true);
                  return;
                }
                setResetModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-lg border border-[#5C1A28] bg-[#240B11] hover:bg-[#4A0B17] text-[#FCD34D] hover:text-white text-[13.5px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Data Awal
            </button>

            <button
              onClick={openAddModal}
              className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] hover:from-[#DC2645] hover:to-[#8B0F24] text-white text-[14px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border border-[#FF6B81]/40"
            >
              <Plus className="w-4 h-4" />
              Tambah Tim
            </button>
          </div>
        </div>

        {/* Responsive Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="bg-gradient-to-r from-[#5C0A16] to-[#24090E] border-b border-[#6E1A2A] text-[13px] font-bold uppercase tracking-wider text-white">
                <th className="py-4 px-4 w-20 text-center">No</th>
                <th className="py-4 px-4">Nama Klub / Peserta</th>
                <th className="py-4 px-4 w-32">Kode</th>
                <th className="py-4 px-4 w-40">Slot Bagan</th>
                <th className="py-4 px-4 w-44">Status</th>
                <th className="py-4 px-4 w-32 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3D141D] text-[15px]">
              {pagedTeams.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-14 text-center">
                    <Users className="w-10 h-10 text-[#D6B4BB]/50 mx-auto mb-2" />
                    <div className="text-[16px] font-semibold text-white">Tidak ada tim ditemukan</div>
                    <p className="text-[14px] text-[#D6B4BB] mt-1">
                      Ubah kata kunci pencarian atau tambahkan peserta baru.
                    </p>
                  </td>
                </tr>
              ) : (
                pagedTeams.map((team, idx) => {
                  const rowNum = (safePage - 1) * pageSize + idx + 1;
                  const isDrawn = team.drawnSlot !== null;
                  return (
                    <tr key={team.id} className="hover:bg-[#280B12]/70 transition-colors">
                      <td className="py-4 px-4 text-center font-mono text-[15px] font-bold text-[#FCD34D] tabular-nums">
                        {team.seedNumber || rowNum}
                      </td>
                      <td className="py-4 px-4 font-bold text-white">{team.name}</td>
                      <td className="py-4 px-4">
                        <span className="font-mono text-[13px] px-2.5 py-1 rounded-md bg-[#2E0A12] text-[#FECDD3] border border-[#6E1A2A] font-bold">
                          {team.shortCode}
                        </span>
                      </td>
                      <td className="py-4 px-4 tabular-nums">
                        {isDrawn ? (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-[13px] font-bold bg-[#6E0D1E] text-white border border-[#C81E3A]">
                            Nomor [{team.drawnSlot}]
                          </span>
                        ) : (
                          <span className="text-[13.5px] text-[#D6B4BB]">—</span>
                        )}
                      </td>
                      <td className="py-4 px-4">
                        {isDrawn ? (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-[12.5px] font-bold bg-[#09291E] text-[#A7F3D0] border border-[#059669]">
                            Terundi
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-[12.5px] font-bold bg-[#2B1D06] text-[#FDE68A] border border-[#B45309]">
                            Menunggu Drawing
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openEditModal(team)}
                            className="p-2.5 rounded-lg text-white bg-[#240B11] hover:bg-[#7A0E22] border border-[#521824] transition-colors cursor-pointer"
                            title="Edit Tim & Nomor Urut"
                            aria-label={`Edit ${team.name}`}
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              if (!isAdmin) {
                                setLoginModalOpen(true);
                                return;
                              }
                              setDeleteTarget(team);
                            }}
                            className="p-2.5 rounded-lg text-[#FF8599] bg-[#240B11] hover:bg-[#9E142C] hover:text-white border border-[#521824] transition-colors cursor-pointer"
                            title="Hapus Tim"
                            aria-label={`Hapus ${team.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Minimalist Pagination */}
        <div className="px-4 sm:px-5 py-4 border-t border-[#4D1622] flex items-center justify-between text-[13.5px] text-[#E6CFD4]">
          <span className="tabular-nums">
            Menampilkan {pagedTeams.length} dari {filteredTeams.length} tim
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3.5 py-2 rounded-lg border border-[#5C1A28] bg-[#240B11] text-white disabled:opacity-40 hover:bg-[#4A0B17] cursor-pointer disabled:cursor-not-allowed font-medium"
            >
              Sebelumnya
            </button>
            <span className="px-2.5 tabular-nums font-bold text-white">
              {safePage} / {totalPages}
            </span>
            <button
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3.5 py-2 rounded-lg border border-[#5C1A28] bg-[#240B11] text-white disabled:opacity-40 hover:bg-[#4A0B17] cursor-pointer disabled:cursor-not-allowed font-medium"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Team Modal with Nomor Urut Auto-Reorder */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]">
          <div className="bg-[#190E12] rounded-2xl border border-[#6E1A2A] shadow-2xl w-full max-w-[460px] p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading text-[18px] font-bold text-white">
                {editingTeam ? 'Edit Peserta Tim' : `Tambah Tim · ${leagueConfig.shortName}`}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#D6B4BB] hover:bg-[#3A0C15] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              {editingTeam && (
                <div>
                  <label className="block text-[13.5px] font-semibold text-[#FCD34D] mb-1.5">
                    Nomor Urut Dalam Daftar (Ketik Manual 1 – {leagueTeams.length})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={leagueTeams.length}
                    value={seedOrderInput}
                    onChange={(e) => {
                      setSeedOrderInput(e.target.value);
                      setFormError('');
                    }}
                    placeholder={`1 - ${leagueTeams.length}`}
                    className="w-full h-11 px-3.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[16px] font-mono font-bold text-white tabular-nums focus:outline-none focus:border-[#E11D48]"
                  />
                  {(() => {
                    const num = parseInt(seedOrderInput.trim(), 10);
                    const occupant =
                      !isNaN(num) && num >= 1 && num <= leagueTeams.length
                        ? leagueTeams.find((t) => t.seedNumber === num)
                        : null;
                    if (occupant && occupant.id !== editingTeam.id) {
                      return (
                        <p className="text-[12.5px] text-[#FDE68A] mt-1.5">
                          Langsung menempati urutan <strong>#{num}</strong> menggantikan{' '}
                          <strong>{occupant.name}</strong> (otomatis bergeser ke #{num + 1} dan seterusnya).
                        </p>
                      );
                    }
                    return (
                      <p className="text-[12.5px] text-[#D6B4BB] mt-1.5">
                        Ketik angka nomor urut yang diinginkan; urutan tim lain akan otomatis menyesuaikan.
                      </p>
                    );
                  })()}
                </div>
              )}

              <div>
                <label className="block text-[13.5px] font-semibold text-white mb-1.5">
                  Nama Klub / Tim
                </label>
                <input
                  value={teamName}
                  onChange={(e) => {
                    setTeamName(e.target.value);
                    setFormError('');
                  }}
                  maxLength={80}
                  placeholder="Contoh: ANDALAS KEDU"
                  className="w-full h-11 px-3.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14.5px] text-white placeholder-[#B89AA0] focus:outline-none focus:border-[#E11D48]"
                />
                {formError && <p className="text-[12.5px] text-[#FF8599] mt-1">{formError}</p>}
              </div>

              <div>
                <label className="block text-[13.5px] font-semibold text-white mb-1.5">
                  Kode Singkat (Opsional)
                </label>
                <input
                  value={shortCode}
                  onChange={(e) => setShortCode(e.target.value)}
                  maxLength={10}
                  placeholder="Otomatis dari nama klub bila kosong"
                  className="w-full h-11 px-3.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14.5px] font-mono uppercase text-white placeholder-[#B89AA0] focus:outline-none focus:border-[#E11D48]"
                />
                <p className="text-[12px] text-[#D6B4BB] mt-1">
                  Maksimal 10 karakter huruf/angka.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-11 px-4 rounded-lg border border-[#5C1A28] bg-[#240B11] hover:bg-[#3A0C15] text-[14px] font-semibold text-white cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-11 px-5 rounded-lg bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] hover:from-[#DC2645] hover:to-[#8B0F24] text-white text-[14px] font-semibold cursor-pointer border border-[#FF6B81]/40"
                >
                  {editingTeam ? 'Simpan Perubahan' : 'Tambahkan Tim'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]">
          <div className="bg-[#190E12] rounded-2xl border border-[#6E1A2A] shadow-2xl w-full max-w-[420px] p-6">
            <h3 className="font-heading text-[18px] font-bold text-white mb-2">
              Hapus Tim Peserta?
            </h3>
            <p className="text-[14.5px] text-[#E6CFD4] mb-5">
              Tim <strong className="text-white">{deleteTarget.name}</strong> akan dihapus dari daftar{' '}
              {leagueConfig.shortName} dan nomor urut tim lainnya disesuaikan otomatis.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                onClick={() => setDeleteTarget(null)}
                className="h-11 px-4 rounded-lg border border-[#5C1A28] bg-[#240B11] hover:bg-[#3A0C15] text-[14px] font-semibold text-white cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleConfirmDelete}
                className="h-11 px-4 rounded-lg bg-[#C81E3A] hover:bg-[#A61730] text-white text-[14px] font-semibold cursor-pointer"
              >
                Hapus Tim
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
