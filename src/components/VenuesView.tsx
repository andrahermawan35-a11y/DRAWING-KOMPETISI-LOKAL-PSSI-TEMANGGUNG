import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Clock,
  Edit2,
  MapPin,
  Plus,
  Search,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { LeagueId, Match, Venue } from '../types/tournament';
import { useTournamentStore } from '../hooks/useTournamentStore';
import { LEAGUE_CONFIGS, formatIndonesianDate } from '../data/seedData';

interface VenuesViewProps {
  onOpenVenueSchedule?: (venueId: string) => void;
}

export const VenuesView: React.FC<VenuesViewProps> = ({ onOpenVenueSchedule }) => {
  const { venues, matches, isAdmin, setLoginModalOpen, addVenue, updateVenue, deleteVenue } =
    useTournamentStore();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingVenue, setEditingVenue] = useState<Venue | null>(null);
  const [name, setName] = useState('');
  const [district, setDistrict] = useState('');
  const [status, setStatus] = useState<Venue['status']>('active');
  const [formError, setFormError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Venue | null>(null);
  const [detailVenue, setDetailVenue] = useState<Venue | null>(null);

  const matchesByVenue = useMemo(() => {
    const map = new Map<string, Match[]>();
    venues.forEach((v) => map.set(v.id, []));
    matches.forEach((m) => {
      const targetVenue =
        venues.find((v) => v.id === m.venueId) ??
        venues.find((v) => v.name.toLowerCase() === m.venueName.toLowerCase());
      if (targetVenue) {
        const list = map.get(targetVenue.id) || [];
        list.push(m);
        map.set(targetVenue.id, list);
      }
    });
    map.forEach((list) => {
      list.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
    });
    return map;
  }, [venues, matches]);

  const totalAssignedMatches = useMemo(() => {
    let sum = 0;
    matchesByVenue.forEach((list) => {
      sum += list.length;
    });
    return sum;
  }, [matchesByVenue]);

  const filteredVenues = useMemo(() => {
    const q = search.trim().toLowerCase();
    return venues.filter(
      (v) => !q || v.name.toLowerCase().includes(q) || v.district.toLowerCase().includes(q)
    );
  }, [venues, search]);

  const openAddModal = () => {
    if (!isAdmin) {
      setLoginModalOpen(true);
      return;
    }
    setEditingVenue(null);
    setName('');
    setDistrict('');
    setStatus('active');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (venue: Venue) => {
    if (!isAdmin) {
      setLoginModalOpen(true);
      return;
    }
    setEditingVenue(venue);
    setName(venue.name);
    setDistrict(venue.district);
    setStatus(venue.status);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('Nama lapangan wajib diisi.');
      return;
    }
    if (editingVenue) {
      await updateVenue(editingVenue.id, { name: cleanName, district: district.trim(), status });
    } else {
      await addVenue(cleanName, district.trim(), status);
    }
    setModalOpen(false);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteVenue(deleteTarget.id);
    setDeleteTarget(null);
  };

  const detailMatches = detailVenue ? matchesByVenue.get(detailVenue.id) || [] : [];

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="bg-gradient-to-r from-[#2E0A12] via-[#1B090D] to-[#12080A] rounded-2xl border border-[#5C1A28] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-[22px] font-bold text-white">
            Lapangan Pertandingan Kabupaten Temanggung
          </h2>
          <p className="text-[14px] text-[#E6CFD4] mt-0.5">
            Daftar {venues.length} lapangan resmi yang tersinkron langsung dengan{' '}
            <strong className="text-[#FCD34D] tabular-nums">{totalAssignedMatches}</strong>{' '}
            pertandingan pada menu Jadwal Pertandingan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[210px]">
            <Search className="w-4 h-4 text-[#D6B4BB] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari lapangan..."
              className="h-11 pl-10 pr-3 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14px] text-white placeholder-[#B89AA0] focus:outline-none focus:border-[#E11D48]"
            />
          </div>
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-2 h-11 px-4 rounded-lg bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] hover:from-[#DC2645] hover:to-[#8B0F24] text-white text-[14px] font-semibold transition-colors whitespace-nowrap cursor-pointer border border-[#FF6B81]/40"
          >
            <Plus className="w-4 h-4" />
            Tambah Lapangan
          </button>
        </div>
      </div>

      {/* Venue Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {filteredVenues.map((venue, idx) => {
          const venueMatches = matchesByVenue.get(venue.id) || [];
          const scheduledCount = venueMatches.length;
          const isActive = venue.status === 'active';
          const perLeague = (['liga1', 'liga2', 'liga3'] as LeagueId[]).map((lid) => ({
            lid,
            count: venueMatches.filter((m) => m.leagueId === lid).length,
          }));

          return (
            <div
              key={venue.id}
              className="bg-gradient-to-b from-[#230B11] to-[#12090B] rounded-2xl border border-[#521824] p-5 flex flex-col justify-between shadow-md"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#9E142C] to-[#4A0814] text-white flex items-center justify-center font-heading font-bold text-[16px] tabular-nums border border-[#E11D48]/40">
                    {String(venue.order || idx + 1).padStart(2, '0')}
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-[12px] font-bold ${
                      isActive
                        ? 'bg-[#09291E] text-[#A7F3D0] border border-[#059669]'
                        : 'bg-[#2B1D06] text-[#FDE68A] border border-[#B45309]'
                    }`}
                  >
                    {isActive ? 'Aktif' : 'Pemeliharaan'}
                  </span>
                </div>

                <h3 className="font-heading text-[18px] font-bold text-white mb-1.5">
                  {venue.name}
                </h3>
                <div className="flex items-center gap-1.5 text-[13.5px] text-[#E6CFD4] mb-3">
                  <MapPin className="w-4 h-4 text-[#FF6B81]" />
                  <span>Kec. {venue.district || 'Temanggung'}</span>
                </div>

                {/* Per-League Sync Breakdown */}
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {perLeague.map(({ lid, count }) => {
                    if (count === 0) return null;
                    const lc = LEAGUE_CONFIGS[lid];
                    return (
                      <span
                        key={lid}
                        className="px-2 py-0.5 rounded-md text-[11.5px] font-bold tabular-nums"
                        style={{
                          backgroundColor: lc.softBgHex,
                          color: lc.textHex,
                          border: `1px solid ${lc.borderHex}`,
                        }}
                      >
                        {lc.shortName}: {count}
                      </span>
                    );
                  })}
                  {scheduledCount === 0 && (
                    <span className="text-[12px] text-[#B89AA0]">Belum ada jadwal</span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[#4D1622] flex items-center justify-between gap-2">
                <button
                  onClick={() => setDetailVenue(venue)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#2B0A12] hover:bg-[#5C0A16] border border-[#6E1A2A] text-[13px] text-white font-bold tabular-nums transition-colors cursor-pointer"
                  title="Lihat rincian pertandingan di lapangan ini"
                >
                  <Calendar className="w-4 h-4 text-[#FCD34D]" />
                  <span>{scheduledCount} Pertandingan</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => openEditModal(venue)}
                    className="p-2 rounded-lg text-white bg-[#240B11] hover:bg-[#7A0E22] border border-[#521824] cursor-pointer"
                    title="Edit Lapangan"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      if (!isAdmin) {
                        setLoginModalOpen(true);
                        return;
                      }
                      setDeleteTarget(venue);
                    }}
                    className="p-2 rounded-lg text-[#FF8599] bg-[#240B11] hover:bg-[#9E142C] hover:text-white border border-[#521824] cursor-pointer"
                    title="Hapus Lapangan"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Venue Match Schedule Breakdown Modal */}
      {detailVenue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]">
          <div className="bg-[#190E12] rounded-2xl border border-[#6E1A2A] shadow-2xl w-full max-w-[680px] max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#6E0D1E] via-[#3A0812] to-[#190E12] border-b border-[#6E1A2A] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-heading text-[18px] font-bold text-white">
                  Jadwal di {detailVenue.name}
                </h3>
                <p className="text-[13px] text-[#FCD34D] tabular-nums">
                  Kec. {detailVenue.district || 'Temanggung'} · {detailMatches.length} Pertandingan Tersinkron
                </p>
              </div>
              <button
                onClick={() => setDetailVenue(null)}
                className="p-1.5 rounded-lg text-[#E6CFD4] hover:bg-[#4A0B17] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-2.5 custom-scrollbar flex-1">
              {detailMatches.length === 0 ? (
                <div className="py-10 text-center text-[#D6B4BB]">
                  <Trophy className="w-9 h-9 mx-auto mb-2 opacity-50" />
                  Belum ada pertandingan yang dijadwalkan di lapangan ini.
                </div>
              ) : (
                detailMatches.map((m) => {
                  const lc = LEAGUE_CONFIGS[m.leagueId];
                  const hasScore = m.homeScore !== null && m.awayScore !== null;
                  return (
                    <div
                      key={m.id}
                      className="p-3.5 rounded-xl bg-[#12080A] border border-[#4D1622] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span
                            className="px-2.5 py-0.5 rounded-full text-[11.5px] font-bold"
                            style={{
                              backgroundColor: lc.softBgHex,
                              color: lc.textHex,
                              border: `1px solid ${lc.borderHex}`,
                            }}
                          >
                            {lc.shortName}
                          </span>
                          <span className="text-[13px] font-bold text-[#FCD34D]">
                            {m.roundLabel} ({m.matchCode})
                          </span>
                          <span className="inline-flex items-center gap-1 text-[12.5px] text-[#E6CFD4] tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-[#FF6B81]" />
                            {formatIndonesianDate(m.date)} · {m.time} WIB
                          </span>
                        </div>
                        <div className="text-[14.5px] font-bold text-white truncate">
                          {m.homeTeamName}{' '}
                          <span className="text-[#FCD34D] font-normal">vs</span>{' '}
                          {m.awayTeamName}
                        </div>
                      </div>
                      <div className="shrink-0">
                        <span className="inline-block px-3 py-1 rounded-lg bg-[#240B11] border border-[#6E1A2A] font-mono text-[13.5px] font-bold text-white tabular-nums">
                          {hasScore ? `${m.homeScore} - ${m.awayScore}` : 'Terjadwal'}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#4D1622] flex items-center justify-between gap-3 bg-[#14090C]">
              <button
                type="button"
                onClick={() => setDetailVenue(null)}
                className="h-10 px-4 rounded-lg border border-[#5C1A28] bg-[#240B11] hover:bg-[#3A0C15] text-[13.5px] font-semibold text-white cursor-pointer"
              >
                Tutup
              </button>
              {onOpenVenueSchedule && (
                <button
                  type="button"
                  onClick={() => {
                    const vid = detailVenue.id;
                    setDetailVenue(null);
                    onOpenVenueSchedule(vid);
                  }}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] hover:from-[#DC2645] hover:to-[#8B0F24] text-white text-[13.5px] font-bold cursor-pointer border border-[#FF6B81]/40"
                >
                  <span>Kelola di Jadwal Pertandingan</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Venue Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]">
          <div className="bg-[#190E12] rounded-2xl border border-[#6E1A2A] shadow-2xl w-full max-w-[460px] p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading text-[18px] font-bold text-white">
                {editingVenue ? 'Edit Data Lapangan' : 'Tambah Lapangan Baru'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#D6B4BB] hover:bg-[#3A0C15] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-[13.5px] font-semibold text-white mb-1.5">
                  Nama Lapangan
                </label>
                <input
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setFormError('');
                  }}
                  maxLength={80}
                  placeholder="Contoh: Lapangan Jragan"
                  className="w-full h-11 px-3.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14.5px] text-white focus:outline-none focus:border-[#E11D48]"
                />
                {formError && <p className="text-[12.5px] text-[#FF8599] mt-1">{formError}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13.5px] font-semibold text-white mb-1.5">
                    Kecamatan / Lokasi
                  </label>
                  <input
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    maxLength={80}
                    placeholder="Contoh: Tembarak"
                    className="w-full h-11 px-3.5 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14.5px] text-white focus:outline-none focus:border-[#E11D48]"
                  />
                </div>
                <div>
                  <label className="block text-[13.5px] font-semibold text-white mb-1.5">
                    Status Lapangan
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as Venue['status'])}
                    className="w-full h-11 px-3 rounded-lg border border-[#5C1A28] bg-[#0B0708] text-[14.5px] text-white focus:outline-none focus:border-[#E11D48]"
                  >
                    <option value="active">Aktif</option>
                    <option value="maintenance">Pemeliharaan</option>
                  </select>
                </div>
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
                  className="h-11 px-5 rounded-lg bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] hover:from-[#DC2645] hover:to-[#8B0F24] text-white text-[14px] font-semibold cursor-pointer"
                >
                  {editingVenue ? 'Simpan Perubahan' : 'Tambahkan'}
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
              Hapus Lapangan?
            </h3>
            <p className="text-[14.5px] text-[#E6CFD4] mb-5">
              Lapangan <strong className="text-white">{deleteTarget.name}</strong> akan dihapus dan jadwal yang menggunakan lapangan ini akan dialihkan otomatis ke lapangan aktif lain.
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
                Hapus Lapangan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
