import React, { useMemo, useState } from 'react';
import { Calendar, Edit2, MapPin, Plus, Search, Trash2, X } from 'lucide-react';
import { Venue } from '../types/tournament';
import { useTournamentStore } from '../hooks/useTournamentStore';

export const VenuesView: React.FC = () => {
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

  const matchCountByVenue = useMemo(() => {
    const counts = new Map<string, number>();
    matches.forEach((m) => {
      counts.set(m.venueId, (counts.get(m.venueId) || 0) + 1);
    });
    return counts;
  }, [matches]);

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

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="bg-gradient-to-r from-[#2E0A12] via-[#1B090D] to-[#12080A] rounded-2xl border border-[#5C1A28] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-[22px] font-bold text-white">
            Lapangan Pertandingan Kabupaten Temanggung
          </h2>
          <p className="text-[14px] text-[#E6CFD4] mt-0.5">
            Daftar {venues.length} lapangan resmi yang digunakan untuk Liga 1, Liga 2, dan Liga 3 Tahun 2026.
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
          const scheduledCount = matchCountByVenue.get(venue.id) || 0;
          const isActive = venue.status === 'active';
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

                <h3 className="font-heading text-[17.5px] font-bold text-white mb-1.5">
                  {venue.name}
                </h3>
                <div className="flex items-center gap-1.5 text-[13.5px] text-[#E6CFD4] mb-4">
                  <MapPin className="w-4 h-4 text-[#FF6B81]" />
                  <span>Kec. {venue.district || 'Temanggung'}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-[#4D1622] flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[13.5px] text-white font-semibold tabular-nums">
                  <Calendar className="w-4 h-4 text-[#FCD34D]" />
                  {scheduledCount} Pertandingan
                </span>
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
              Lapangan <strong className="text-white">{deleteTarget.name}</strong> akan dihapus dari daftar venue.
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
