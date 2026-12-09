import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bell,
  Calendar,
  ChevronDown,
  ChevronRight,
  GitBranch,
  LayoutDashboard,
  MapPin,
  Menu,
  RotateCcw,
  Search,
  Shuffle,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { ActivePage, LeagueId } from '../types/tournament';
import { useTournamentStore } from '../hooks/useTournamentStore';
import { LEAGUE_CONFIGS } from '../data/seedData';

interface LayoutProps {
  activePage: ActivePage;
  canGoBack: boolean;
  onNavigate: (page: ActivePage, contextLeague?: LeagueId) => void;
  onGoBack: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  activePage,
  canGoBack,
  onNavigate,
  onGoBack,
  children,
}) => {
  const {
    isSyncing,
    teams,
    venues,
    matches,
    activities,
    toasts,
    dismissToast,
    resetModalOpen,
    setResetModalOpen,
    resetTournamentData,
  } = useTournamentStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [pesertaOpen, setPesertaOpen] = useState(true);
  const [baganOpen, setBaganOpen] = useState(true);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);

  // Reset Modal State
  const [resetScope, setResetScope] = useState<'all' | 'drawing'>('all');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (resetModalOpen) setResetModalOpen(false);
      else {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [resetModalOpen, setResetModalOpen]);

  const breadcrumbLabel = useMemo(() => {
    switch (activePage) {
      case 'dashboard':
        return { group: 'Beranda', title: 'Dashboard Utama' };
      case 'teams-liga1':
        return { group: 'Peserta Turnamen', title: 'Liga 1 Temanggung' };
      case 'teams-liga2':
        return { group: 'Peserta Turnamen', title: 'Liga 2 Temanggung' };
      case 'teams-liga3':
        return { group: 'Peserta Turnamen', title: 'Liga 3 Temanggung' };
      case 'venues':
        return { group: 'Infrastruktur', title: 'Lapangan Pertandingan' };
      case 'bracket':
        return { group: 'Bagan & Drawing', title: 'Bagan Pertandingan' };
      case 'drawing':
        return { group: 'Bagan & Drawing', title: 'Drawing Undian' };
      case 'schedule':
        return { group: 'Kompetisi', title: 'Jadwal & Hasil Pertandingan' };
    }
  }, [activePage]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { teams: [], venues: [], matches: [] };
    return {
      teams: teams.filter((t) => t.name.toLowerCase().includes(q)).slice(0, 5),
      venues: venues.filter((v) => v.name.toLowerCase().includes(q)).slice(0, 3),
      matches: matches
        .filter(
          (m) =>
            m.homeTeamName.toLowerCase().includes(q) ||
            m.awayTeamName.toLowerCase().includes(q) ||
            m.matchCode.toLowerCase().includes(q)
        )
        .slice(0, 4),
    };
  }, [searchQuery, teams, venues, matches]);

  const navItemClass = (isActive: boolean) =>
    `w-full flex items-center gap-3 px-3.5 py-3 rounded-[11px] text-[14.5px] font-semibold transition-all duration-150 cursor-pointer ${
      isActive
        ? 'bg-gradient-to-r from-[#9E142C] to-[#4A0814] text-white border border-[#E04F67]/40 shadow-sm'
        : 'text-[#F3DCE0] hover:bg-[#3A0C15]/70 hover:text-white'
    }`;

  const subNavItemClass = (isActive: boolean) =>
    `w-full flex items-center justify-between pl-10 pr-3.5 py-2.5 rounded-[9px] text-[13.5px] font-medium transition-all duration-150 cursor-pointer ${
      isActive
        ? 'bg-[#6E0D1E] text-white font-semibold border border-[#C81E3A]/40'
        : 'text-[#D6B4BB] hover:bg-[#2B0A11] hover:text-white'
    }`;

  const handleSelectNav = (page: ActivePage, league?: LeagueId) => {
    onNavigate(page, league);
    setMobileMenuOpen(false);
  };

  const openResetModal = () => {
    setSearchOpen(false);
    setNotifOpen(false);
    setMobileMenuOpen(false);
    setResetScope('all');
    setResetModalOpen(true);
  };

  const renderSidebarContent = (isDrawer = false) => (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#450814] via-[#21080D] to-[#0B0708] border-r border-[#4D1622]">
      {/* Brand Wordmark Top Left */}
      <div className="h-[74px] px-4 flex items-center justify-between border-b border-[#4D1622] shrink-0">
        <button
          onClick={() => handleSelectNav('dashboard')}
          className="flex items-center gap-3 text-left cursor-pointer group"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#C81E3A] to-[#4A0814] border border-[#FF6B81]/40 flex items-center justify-center text-white shadow-md shrink-0">
            <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7l2.5 2-1 3h-3l-1-3L12 7z" fill="currentColor" fillOpacity="0.3" />
              <path d="M12 3v4M20.5 9.5l-6 0M17.5 19l-4-7M6.5 19l4-7M3.5 9.5l6 0" strokeLinecap="round" />
            </svg>
          </div>
          {(!sidebarCollapsed || isDrawer) && (
            <div className="leading-tight min-w-0">
              <div className="font-heading font-bold text-[15.5px] tracking-tight text-white whitespace-nowrap">
                DRAWING <span className="text-[#FF6B81]">PSSI</span>
              </div>
              <div className="text-[11.5px] font-bold tracking-wider text-[#FCD34D] whitespace-nowrap">
                KAB. TEMANGGUNG
              </div>
            </div>
          )}
        </button>
        {isDrawer && (
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="p-2 rounded-lg text-[#E6CFD4] hover:bg-[#3A0C15]"
            aria-label="Tutup menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation Categories */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6 custom-scrollbar">
        <div>
          {(!sidebarCollapsed || isDrawer) && (
            <div className="px-3.5 mb-2.5 text-[11.5px] font-bold uppercase tracking-wider text-[#D6B4BB]">
              Menu Utama
            </div>
          )}
          <button
            onClick={() => handleSelectNav('dashboard')}
            className={navItemClass(activePage === 'dashboard')}
            title="Dashboard"
          >
            <LayoutDashboard className="w-5 h-5 shrink-0" />
            {(!sidebarCollapsed || isDrawer) && <span>Dashboard</span>}
          </button>
        </div>

        <div>
          {(!sidebarCollapsed || isDrawer) && (
            <div className="px-3.5 mb-2.5 text-[11.5px] font-bold uppercase tracking-wider text-[#D6B4BB]">
              Data Kompetisi
            </div>
          )}
          <div className="space-y-1.5">
            <button
              onClick={() => {
                if (sidebarCollapsed && !isDrawer) {
                  handleSelectNav('teams-liga1');
                } else {
                  setPesertaOpen((v) => !v);
                }
              }}
              className={navItemClass(
                activePage === 'teams-liga1' || activePage === 'teams-liga2' || activePage === 'teams-liga3'
              )}
              title="Peserta Turnamen"
            >
              <Users className="w-5 h-5 shrink-0" />
              {(!sidebarCollapsed || isDrawer) && (
                <>
                  <span className="flex-1 text-left">Peserta Turnamen</span>
                  {pesertaOpen ? (
                    <ChevronDown className="w-4 h-4 text-[#E6CFD4]" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#E6CFD4]" />
                  )}
                </>
              )}
            </button>
            {pesertaOpen && (!sidebarCollapsed || isDrawer) && (
              <div className="space-y-1 pt-0.5">
                {(['liga1', 'liga2', 'liga3'] as LeagueId[]).map((lid) => {
                  const pageKey = `teams-${lid}` as ActivePage;
                  const count = teams.filter((t) => t.leagueId === lid).length;
                  return (
                    <button
                      key={lid}
                      onClick={() => handleSelectNav(pageKey)}
                      className={subNavItemClass(activePage === pageKey)}
                    >
                      <span>{LEAGUE_CONFIGS[lid].shortName}</span>
                      <span className="text-[12.5px] font-bold tabular-nums text-[#FCD34D]">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <button
              onClick={() => handleSelectNav('venues')}
              className={navItemClass(activePage === 'venues')}
              title="Lapangan"
            >
              <MapPin className="w-5 h-5 shrink-0" />
              {(!sidebarCollapsed || isDrawer) && (
                <>
                  <span className="flex-1 text-left">Lapangan</span>
                  <span className="text-[12.5px] font-bold tabular-nums text-[#FCD34D]">{venues.length}</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div>
          {(!sidebarCollapsed || isDrawer) && (
            <div className="px-3.5 mb-2.5 text-[11.5px] font-bold uppercase tracking-wider text-[#D6B4BB]">
              Turnamen &amp; Jadwal
            </div>
          )}
          <div className="space-y-1.5">
            <button
              onClick={() => {
                if (sidebarCollapsed && !isDrawer) {
                  handleSelectNav('drawing');
                } else {
                  setBaganOpen((v) => !v);
                }
              }}
              className={navItemClass(activePage === 'bracket' || activePage === 'drawing')}
              title="Bagan dan Drawing"
            >
              <Trophy className="w-5 h-5 shrink-0" />
              {(!sidebarCollapsed || isDrawer) && (
                <>
                  <span className="flex-1 text-left">Bagan &amp; Drawing</span>
                  {baganOpen ? (
                    <ChevronDown className="w-4 h-4 text-[#E6CFD4]" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#E6CFD4]" />
                  )}
                </>
              )}
            </button>

            {baganOpen && (!sidebarCollapsed || isDrawer) && (
              <div className="space-y-1 pt-0.5">
                <button
                  onClick={() => handleSelectNav('bracket')}
                  className={subNavItemClass(activePage === 'bracket')}
                >
                  <span className="flex items-center gap-2">
                    <GitBranch className="w-4 h-4" />
                    Bagan
                  </span>
                </button>
                <button
                  onClick={() => handleSelectNav('drawing')}
                  className={subNavItemClass(activePage === 'drawing')}
                >
                  <span className="flex items-center gap-2">
                    <Shuffle className="w-4 h-4" />
                    Drawing
                  </span>
                </button>
              </div>
            )}

            <button
              onClick={() => handleSelectNav('schedule')}
              className={navItemClass(activePage === 'schedule')}
              title="Jadwal Pertandingan"
            >
              <Calendar className="w-5 h-5 shrink-0" />
              {(!sidebarCollapsed || isDrawer) && <span>Jadwal Pertandingan</span>}
            </button>
          </div>
        </div>

        {/* Pengaturan Data */}
        <div>
          {(!sidebarCollapsed || isDrawer) && (
            <div className="px-3.5 mb-2.5 text-[11.5px] font-bold uppercase tracking-wider text-[#FCD34D]">
              Pengaturan Data
            </div>
          )}
          <button
            onClick={openResetModal}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[11px] text-[14px] font-semibold text-[#FECDD3] bg-[#240B11] hover:bg-[#5C0A16] border border-[#6E1A2A] transition-colors cursor-pointer"
            title="Reset Data Awal"
          >
            <RotateCcw className="w-4 h-4 text-[#F59E0B] shrink-0" />
            {(!sidebarCollapsed || isDrawer) && <span>Reset Data Awal</span>}
          </button>
        </div>
      </nav>

      {/* Tournament Info Footer */}
      <div className="p-3.5 border-t border-[#4D1622] shrink-0">
        {!sidebarCollapsed || isDrawer ? (
          <div className="rounded-xl bg-[#1A0B0F] p-3.5 border border-[#521824]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-gradient-to-br from-[#C81E3A] to-[#4A0814] text-[#FCD34D] border border-[#9E142C]">
                <Trophy className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[13.5px] font-bold text-white truncate">
                  PSSI Temanggung 2026
                </div>
                <div className="text-[12px] text-[#34D399] font-semibold truncate">
                  Akses Pengelolaan Penuh
                </div>
              </div>
            </div>
          </div>
        ) : (
          <button
            onClick={openResetModal}
            className="w-full flex items-center justify-center p-2.5 rounded-lg bg-[#2B0A11] text-[#FCD34D] hover:bg-[#6E0D1E] cursor-pointer border border-[#521824]"
            title="Reset Data Awal"
          >
            <RotateCcw className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-gradient-to-b from-[#160A0D] via-[#0E0709] to-[#080506] text-white">
      {/* Desktop & Tablet Fixed Sidebar */}
      <aside
        className={`hidden md:block shrink-0 sticky top-0 h-screen transition-all duration-200 z-30 ${
          sidebarCollapsed ? 'w-[78px]' : 'w-[266px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-[280px] max-w-[84vw] h-full z-10 shadow-2xl">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="h-[74px] bg-gradient-to-r from-[#2D0810] via-[#1B090D] to-[#11080A] border-b border-[#4D1622] px-4 md:px-7 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-lg text-white hover:bg-[#4A0B17]"
              aria-label="Buka navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              onClick={() => setSidebarCollapsed((v) => !v)}
              className="hidden md:inline-flex p-2 rounded-lg text-[#E6CFD4] hover:bg-[#4A0B17] hover:text-white cursor-pointer"
              aria-label="Perkecil sidebar"
              title="Perkecil / Perlebar Sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>

            {canGoBack && (
              <button
                onClick={onGoBack}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#6E1A2A] bg-[#240B11] hover:bg-[#5C0A16] text-[13px] font-bold text-[#FCD34D] hover:text-white transition-colors cursor-pointer shrink-0"
                title="Kembali ke halaman sebelumnya"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Kembali</span>
              </button>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[12.5px] text-[#E6CFD4] whitespace-nowrap">
                <span className="hidden sm:inline">PSSI Temanggung 2026</span>
                <span className="hidden sm:inline">/</span>
                <span className="text-[#FCD34D] font-medium">{breadcrumbLabel.group}</span>
              </div>
              <h1 className="font-heading text-[17px] md:text-[20px] font-bold text-white truncate">
                {breadcrumbLabel.title}
              </h1>
            </div>
          </div>

          {/* Right: Search, Notifications, Reset */}
          <div className="flex items-center gap-2 md:gap-3 shrink-0 relative">
            {(searchOpen || notifOpen) && (
              <div
                className="fixed inset-0 z-30"
                onClick={() => {
                  setSearchOpen(false);
                  setNotifOpen(false);
                }}
              />
            )}

            <button
              onClick={() => {
                setSearchOpen((v) => !v);
                setNotifOpen(false);
              }}
              className="relative z-40 w-10 h-10 rounded-lg border border-[#5C1A28] bg-[#240B11] hover:bg-[#4A0B17] flex items-center justify-center text-white transition-colors cursor-pointer"
              aria-label="Cari tim, lapangan, atau pertandingan"
              title="Pencarian Cepat"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>

            <button
              onClick={() => {
                setNotifOpen((v) => !v);
                setSearchOpen(false);
              }}
              className="relative z-40 w-10 h-10 rounded-lg border border-[#5C1A28] bg-[#240B11] hover:bg-[#4A0B17] flex items-center justify-center text-white transition-colors cursor-pointer"
              aria-label="Aktivitas terbaru"
              title="Aktivitas Turnamen"
            >
              <Bell className="w-[18px] h-[18px]" />
              {activities.length > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#F59E0B]" />
              )}
            </button>

            <button
              onClick={openResetModal}
              className="relative z-40 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#6E1A2A] bg-[#240B11] hover:bg-[#5C0A16] text-[#FCD34D] hover:text-white text-[13.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
              title="Reset Data Awal Turnamen"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="hidden sm:inline">Reset Data</span>
            </button>

            {/* Quick Search Popover */}
            {searchOpen && (
              <div className="absolute right-0 top-13 w-[330px] sm:w-[400px] bg-[#190E12] rounded-2xl border border-[#5C1A28] shadow-2xl p-4 z-40">
                <div className="flex items-center gap-2 px-3 h-11 rounded-lg border border-[#5C1A28] focus-within:border-[#E11D48] bg-[#0F080A]">
                  <Search className="w-4 h-4 text-[#E6CFD4]" />
                  <input
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama klub, lapangan, atau kode..."
                    className="w-full bg-transparent text-[14px] text-white placeholder-[#B89AA0] focus:outline-none"
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="text-[#E6CFD4] hover:text-white">
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="mt-3 max-h-[300px] overflow-y-auto space-y-3 custom-scrollbar">
                  {!searchQuery.trim() ? (
                    <p className="text-[13px] text-[#D6B4BB] text-center py-4">
                      Ketik nama tim (mis. ANDALAS, ARBEN, CANDI) atau lapangan.
                    </p>
                  ) : searchResults.teams.length === 0 &&
                    searchResults.venues.length === 0 &&
                    searchResults.matches.length === 0 ? (
                    <p className="text-[13px] text-[#D6B4BB] text-center py-4">
                      Tidak ditemukan hasil untuk &ldquo;{searchQuery}&rdquo;.
                    </p>
                  ) : (
                    <>
                      {searchResults.teams.length > 0 && (
                        <div>
                          <div className="text-[11.5px] font-bold uppercase text-[#FCD34D] mb-1">Tim Peserta</div>
                          {searchResults.teams.map((t) => (
                            <button
                              key={t.id}
                              onClick={() => {
                                handleSelectNav(`teams-${t.leagueId}` as ActivePage);
                                setSearchOpen(false);
                              }}
                              className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[#2E0B13] text-left text-[13.5px] cursor-pointer"
                            >
                              <span className="font-semibold text-white truncate">{t.name}</span>
                              <span className="text-[12px] text-[#FF8599] shrink-0 ml-2">
                                {LEAGUE_CONFIGS[t.leagueId].shortName}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.venues.length > 0 && (
                        <div>
                          <div className="text-[11.5px] font-bold uppercase text-[#FCD34D] mb-1">Lapangan</div>
                          {searchResults.venues.map((v) => (
                            <button
                              key={v.id}
                              onClick={() => {
                                handleSelectNav('venues');
                                setSearchOpen(false);
                              }}
                              className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[#2E0B13] text-left text-[13.5px] cursor-pointer"
                            >
                              <span className="font-semibold text-white">{v.name}</span>
                              <span className="text-[12px] text-[#D6B4BB]">{v.district}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.matches.length > 0 && (
                        <div>
                          <div className="text-[11.5px] font-bold uppercase text-[#FCD34D] mb-1">Pertandingan</div>
                          {searchResults.matches.map((m) => (
                            <button
                              key={m.id}
                              onClick={() => {
                                handleSelectNav('bracket', m.leagueId);
                                setSearchOpen(false);
                              }}
                              className="w-full px-3 py-2 rounded-lg hover:bg-[#2E0B13] text-left text-[13px] cursor-pointer"
                            >
                              <div className="font-semibold text-white truncate">
                                {m.homeTeamName} vs {m.awayTeamName}
                              </div>
                              <div className="text-[12px] text-[#D6B4BB]">
                                {LEAGUE_CONFIGS[m.leagueId].shortName} · Match {m.matchCode} · {m.venueName}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Notifications Popover */}
            {notifOpen && (
              <div className="absolute right-0 top-13 w-[320px] sm:w-[360px] bg-[#190E12] rounded-2xl border border-[#5C1A28] shadow-2xl p-4 z-40">
                <div className="flex items-center justify-between mb-3">
                  <span className="font-heading text-[15px] font-bold text-white">
                    Aktivitas Terbaru
                  </span>
                  <span className="text-[12px] text-[#FCD34D]">{activities.length} catatan</span>
                </div>
                {activities.length === 0 ? (
                  <p className="text-[13px] text-[#D6B4BB] py-4 text-center">
                    Belum ada riwayat perubahan terbaru.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[260px] overflow-y-auto custom-scrollbar">
                    {activities.map((a) => (
                      <div key={a.id} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#280C13] border border-[#4D1622]">
                        <Activity className="w-4 h-4 text-[#FF6B81] shrink-0 mt-0.5" />
                        <div className="text-[13px] text-white leading-snug">{a.action}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

          </div>
        </header>

        {/* Sync Progress Indicator */}
        {isSyncing && (
          <div className="bg-gradient-to-r from-[#6E0D1E] to-[#2B070E] border-b border-[#9E142C] px-6 py-2.5 text-[13.5px] font-semibold text-white flex items-center gap-2.5">
            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            Menyimpan perubahan ke database...
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1480px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Reset Data Awal Modal */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]">
          <div className="bg-[#190E12] rounded-2xl border border-[#6E1A2A] shadow-2xl w-full max-w-[470px] p-6">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#4A0B17] text-[#FCD34D] flex items-center justify-center border border-[#C81E3A]">
                  <RotateCcw className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-heading text-[18px] font-bold text-white">
                    Reset Data Awal Turnamen
                  </h3>
                  <p className="text-[13px] text-[#E6CFD4]">Kembalikan ke pengaturan awal 2026</p>
                </div>
              </div>
              <button
                onClick={() => setResetModalOpen(false)}
                className="p-1.5 rounded-lg text-[#D6B4BB] hover:bg-[#3A0C15] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 mb-5">
              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  resetScope === 'all'
                    ? 'bg-[#3D0916] border-[#E11D48]'
                    : 'bg-[#12080B] border-[#4D1622] hover:border-[#6E1A2A]'
                }`}
              >
                <input
                  type="radio"
                  name="resetScope"
                  checked={resetScope === 'all'}
                  onChange={() => setResetScope('all')}
                  className="mt-1 accent-[#E11D48]"
                />
                <div>
                  <div className="text-[14.5px] font-bold text-white">
                    Reset Semua ke Data Awal (Penuh)
                  </div>
                  <p className="text-[13px] text-[#E6CFD4] mt-0.5">
                    Mengembalikan 52 peserta &amp; nomor urut awal (1–16/20), 9 lapangan resmi (termasuk Stadion Bhumi Phala),
                    49 jadwal pertandingan (10–15 Des 2026), dan mengosongkan hasil drawing serta skor.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  resetScope === 'drawing'
                    ? 'bg-[#3D0916] border-[#E11D48]'
                    : 'bg-[#12080B] border-[#4D1622] hover:border-[#6E1A2A]'
                }`}
              >
                <input
                  type="radio"
                  name="resetScope"
                  checked={resetScope === 'drawing'}
                  onChange={() => setResetScope('drawing')}
                  className="mt-1 accent-[#E11D48]"
                />
                <div>
                  <div className="text-[14.5px] font-bold text-white">
                    Reset Hasil Drawing &amp; Skor Saja
                  </div>
                  <p className="text-[13px] text-[#E6CFD4] mt-0.5">
                    Daftar nama tim, nomor urut peserta, lapangan, dan tanggal tetap dipertahankan,
                    hanya nomor undian slot &amp; skor yang direset.
                  </p>
                </div>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="h-11 px-4 rounded-xl border border-[#5C1A28] bg-[#240B11] hover:bg-[#3A0C15] text-[14px] font-semibold text-white cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => resetTournamentData(resetScope)}
                className="h-11 px-5 rounded-xl bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] hover:from-[#DC2645] hover:to-[#8B0F24] text-white text-[14px] font-bold cursor-pointer border border-[#FF6B81]/40"
              >
                Kembalikan Data Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-[390px]">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl shadow-2xl border text-[14px] font-semibold transition-all duration-200 ${
                t.type === 'error'
                  ? 'bg-[#4A0B17] border-[#E11D48] text-[#FECDD3]'
                  : t.type === 'info'
                  ? 'bg-[#220D12] border-[#6E1A2A] text-white'
                  : 'bg-[#09291E] border-[#10B981] text-[#A7F3D0]'
              }`}
            >
              <span>{t.message}</span>
              <button
                onClick={() => dismissToast(t.id)}
                className="opacity-80 hover:opacity-100 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
