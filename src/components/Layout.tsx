import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bell,
  Calendar,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  GitBranch,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  RotateCcw,
  Search,
  ShieldCheck,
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
    isAdmin,
    needsAuthSetup,
    envConfigured,
    isSyncing,
    teams,
    venues,
    matches,
    activities,
    toasts,
    dismissToast,
    loginModalOpen,
    setLoginModalOpen,
    changePasswordModalOpen,
    setChangePasswordModalOpen,
    resetModalOpen,
    setResetModalOpen,
    setupAdminPassword,
    loginWithPassword,
    changeAdminPassword,
    logout,
    resetTournamentData,
  } = useTournamentStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [pesertaOpen, setPesertaOpen] = useState(true);
  const [baganOpen, setBaganOpen] = useState(true);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Login / First-Run Setup Form State
  const [loginPassword, setLoginPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');
  const [capsLockOn, setCapsLockOn] = useState(false);

  // Change Password Form State
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmNewPwd, setConfirmNewPwd] = useState('');
  const [showChangePwd, setShowChangePwd] = useState(false);
  const [changePwdError, setChangePwdError] = useState('');
  const [changePwdSubmitting, setChangePwdSubmitting] = useState(false);

  // Reset Modal State
  const [resetScope, setResetScope] = useState<'all' | 'drawing'>('all');

  useEffect(() => {
    if (loginModalOpen) {
      setLoginPassword('');
      setSetupConfirmPassword('');
      setAuthError('');
      setCapsLockOn(false);
      setShowLoginPwd(false);
    }
  }, [loginModalOpen]);

  useEffect(() => {
    if (changePasswordModalOpen) {
      setCurrentPwd('');
      setNewPwd('');
      setConfirmNewPwd('');
      setChangePwdError('');
      setCapsLockOn(false);
      setShowChangePwd(false);
    }
  }, [changePasswordModalOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (loginModalOpen) setLoginModalOpen(false);
      else if (changePasswordModalOpen) setChangePasswordModalOpen(false);
      else if (resetModalOpen) setResetModalOpen(false);
      else {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    loginModalOpen,
    changePasswordModalOpen,
    resetModalOpen,
    setLoginModalOpen,
    setChangePasswordModalOpen,
    setResetModalOpen,
  ]);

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

  const openLoginModal = () => {
    setLoginPassword('');
    setSetupConfirmPassword('');
    setAuthError('');
    setCapsLockOn(false);
    setProfileOpen(false);
    setSearchOpen(false);
    setNotifOpen(false);
    setMobileMenuOpen(false);
    setLoginModalOpen(true);
  };

  const openChangePwdModal = () => {
    setCurrentPwd('');
    setNewPwd('');
    setConfirmNewPwd('');
    setChangePwdError('');
    setCapsLockOn(false);
    setProfileOpen(false);
    setSearchOpen(false);
    setNotifOpen(false);
    setMobileMenuOpen(false);
    setChangePasswordModalOpen(true);
  };

  const openResetModal = () => {
    setProfileOpen(false);
    setSearchOpen(false);
    setNotifOpen(false);
    setMobileMenuOpen(false);
    if (!isAdmin) {
      openLoginModal();
      return;
    }
    setResetScope('all');
    setResetModalOpen(true);
  };

  const updateCapsLockState = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!loginPassword) {
      setAuthError('Password wajib diisi.');
      return;
    }
    if (needsAuthSetup) {
      if (loginPassword.length < 4) {
        setAuthError('Password Admin minimal 4 karakter.');
        return;
      }
      if (loginPassword !== setupConfirmPassword) {
        setAuthError('Konfirmasi password tidak cocok.');
        return;
      }
    }

    setAuthSubmitting(true);
    const result = needsAuthSetup
      ? await setupAdminPassword(loginPassword)
      : await loginWithPassword(loginPassword);
    setAuthSubmitting(false);

    if (!result.ok) {
      setAuthError(
        result.error ||
          (needsAuthSetup
            ? 'Gagal menyimpan password awal Admin.'
            : 'Password salah. Pastikan huruf besar/kecil sesuai.')
      );
    } else {
      setLoginPassword('');
      setSetupConfirmPassword('');
      setCapsLockOn(false);
    }
  };

  const handleChangePwdSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangePwdError('');
    if (!currentPwd) {
      setChangePwdError('Masukkan password saat ini.');
      return;
    }
    if (newPwd.length < 4) {
      setChangePwdError('Password baru minimal 4 karakter.');
      return;
    }
    if (newPwd !== confirmNewPwd) {
      setChangePwdError('Konfirmasi password baru tidak sama.');
      return;
    }

    setChangePwdSubmitting(true);
    const result = await changeAdminPassword(currentPwd, newPwd);
    setChangePwdSubmitting(false);
    if (!result.ok) {
      setChangePwdError(result.error || 'Password saat ini salah atau gagal menyimpan.');
    } else {
      setCurrentPwd('');
      setNewPwd('');
      setConfirmNewPwd('');
      setCapsLockOn(false);
    }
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

        {/* Menu Admin (khusus Admin aktif) */}
        {isAdmin && (
          <div>
            {(!sidebarCollapsed || isDrawer) && (
              <div className="px-3.5 mb-2.5 text-[11.5px] font-bold uppercase tracking-wider text-[#FCD34D]">
                Menu Admin
              </div>
            )}
            <div className="space-y-1.5">
              <button
                onClick={openChangePwdModal}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[11px] text-[14px] font-semibold text-white bg-[#1C0A0F] hover:bg-[#3A0C15] border border-[#521824] transition-colors cursor-pointer"
                title="Ubah Password Admin"
              >
                <KeyRound className="w-4 h-4 text-[#FCD34D] shrink-0" />
                {(!sidebarCollapsed || isDrawer) && <span>Ubah Password</span>}
              </button>
              <button
                onClick={openResetModal}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[11px] text-[14px] font-semibold text-[#FECDD3] bg-[#240B11] hover:bg-[#5C0A16] border border-[#6E1A2A] transition-colors cursor-pointer"
                title="Reset Data Awal"
              >
                <RotateCcw className="w-4 h-4 text-[#F59E0B] shrink-0" />
                {(!sidebarCollapsed || isDrawer) && <span>Reset Data Awal</span>}
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* Admin Status Footer */}
      <div className="p-3.5 border-t border-[#4D1622] shrink-0">
        {!sidebarCollapsed || isDrawer ? (
          <div className="rounded-xl bg-[#1A0B0F] p-3.5 border border-[#521824]">
            <div className="flex items-center gap-2.5 mb-3">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  isAdmin
                    ? 'bg-[#09291E] text-[#34D399] border border-[#059669]'
                    : 'bg-[#4A0B17] text-[#FF8599] border border-[#9E142C]'
                }`}
              >
                {isAdmin ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
              </div>
              <div className="min-w-0">
                <div className="text-[13.5px] font-bold text-white truncate">
                  {isAdmin ? 'Admin Aktif' : 'Mode Penonton'}
                </div>
                <div className="text-[12px] text-[#D6B4BB] truncate">
                  {isAdmin
                    ? 'Akses penuh tersedia'
                    : needsAuthSetup
                    ? 'Atur password Admin'
                    : 'Masuk dengan password'}
                </div>
              </div>
            </div>
            {isAdmin ? (
              <button
                onClick={logout}
                className="w-full py-2 px-3 rounded-lg border border-[#6E1A2A] bg-[#2B0A11] text-[13px] font-semibold text-white hover:bg-[#7A0E22] transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Keluar Admin
              </button>
            ) : (
              <button
                onClick={openLoginModal}
                className="w-full py-2 px-3 rounded-lg bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] text-white text-[13px] font-semibold hover:from-[#DC2645] hover:to-[#8B0F24] transition-colors flex items-center justify-center gap-2 cursor-pointer border border-[#FF6B81]/40"
              >
                <LogIn className="w-4 h-4" />
                {needsAuthSetup ? 'Buat Password Admin' : 'Login Admin'}
              </button>
            )}
          </div>
        ) : (
          <button
            onClick={() => (isAdmin ? logout() : openLoginModal())}
            className="w-full flex items-center justify-center p-2.5 rounded-lg bg-[#2B0A11] text-white hover:bg-[#6E0D1E] cursor-pointer border border-[#521824]"
            title={isAdmin ? 'Keluar Admin' : needsAuthSetup ? 'Buat Password Admin' : 'Login Admin'}
          >
            {isAdmin ? <ShieldCheck className="w-5 h-5 text-[#34D399]" /> : <LogIn className="w-5 h-5" />}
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

          {/* Right: Search, Notifications, Primary Action / Profile */}
          <div className="flex items-center gap-2 md:gap-3 shrink-0 relative">
            {(searchOpen || notifOpen || profileOpen) && (
              <div
                className="fixed inset-0 z-30"
                onClick={() => {
                  setSearchOpen(false);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
              />
            )}

            <button
              onClick={() => {
                setSearchOpen((v) => !v);
                setNotifOpen(false);
                setProfileOpen(false);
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
                setProfileOpen(false);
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

            {isAdmin ? (
              <button
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setSearchOpen(false);
                  setNotifOpen(false);
                }}
                className="relative z-40 flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-lg border border-[#059669]/60 bg-[#09291E] hover:bg-[#0D3829] transition-colors cursor-pointer"
              >
                <div className="w-7 h-7 rounded-md bg-[#10B981] text-[#051B14] text-[13px] font-extrabold flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <span className="hidden sm:inline text-[14px] font-bold text-white">
                  Menu Admin
                </span>
                <ChevronDown className={`w-4 h-4 text-[#A7F3D0] transition-transform ${profileOpen ? 'rotate-180' : ''}`} />
              </button>
            ) : (
              <button
                onClick={openLoginModal}
                className="relative z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] hover:from-[#DC2645] hover:to-[#8B0F24] text-white text-[14px] font-semibold transition-colors whitespace-nowrap cursor-pointer border border-[#FF6B81]/40"
              >
                <LogIn className="w-4 h-4" />
                <span>{needsAuthSetup ? 'Atur Password' : 'Login Admin'}</span>
              </button>
            )}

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

            {/* Admin Menu Dropdown */}
            {profileOpen && isAdmin && (
              <div className="absolute right-0 top-13 w-[275px] bg-[#190E12] rounded-2xl border border-[#5C1A28] shadow-2xl p-3.5 z-40 space-y-1.5">
                <div className="px-2.5 py-2 border-b border-[#4D1622] mb-1.5 flex items-center justify-between">
                  <div>
                    <div className="text-[14px] font-bold text-white">Menu Admin PSSI</div>
                    <div className="text-[12px] text-[#34D399] font-semibold">Sesi Admin Aktif</div>
                  </div>
                  <button
                    onClick={() => setProfileOpen(false)}
                    className="p-1 rounded-md text-[#D6B4BB] hover:bg-[#3A0C15] hover:text-white cursor-pointer"
                    aria-label="Tutup Menu Admin"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <button
                  onClick={openChangePwdModal}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13.5px] font-semibold text-white hover:bg-[#3A0C15] transition-colors cursor-pointer text-left"
                >
                  <KeyRound className="w-4 h-4 text-[#FCD34D] shrink-0" />
                  <span>Ubah Password Admin</span>
                </button>
                <button
                  onClick={openResetModal}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13.5px] font-semibold text-[#FDE68A] hover:bg-[#3A0C15] transition-colors cursor-pointer text-left"
                >
                  <RotateCcw className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <span>Reset Data Awal</span>
                </button>
                <div className="pt-1 mt-1 border-t border-[#4D1622]">
                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13.5px] font-semibold text-[#FF8599] hover:bg-[#4A0B17] transition-colors cursor-pointer text-left"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>Keluar Admin</span>
                  </button>
                </div>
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

      {/* Admin Password Login / First-Run Setup Modal (No Google Login) */}
      {loginModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLoginModalOpen(false);
          }}
        >
          <div className="bg-[#190E12] rounded-2xl border border-[#6E1A2A] shadow-2xl w-full max-w-[450px] p-6">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#C81E3A] to-[#4A0814] text-white flex items-center justify-center border border-[#FF6B81]/40">
                  <KeyRound className="w-6 h-6" />
                </div>
                <div>
                  <div className="inline-flex items-center px-2 py-0.5 rounded bg-[#3A0C15] text-[11px] font-bold uppercase tracking-wider text-[#FCD34D] mb-1">
                    {needsAuthSetup ? 'Pengaturan Awal' : 'Akses Administrator'}
                  </div>
                  <h3 className="font-heading text-[18px] font-bold text-white leading-tight">
                    {needsAuthSetup ? 'Buat Password Admin Pertama' : 'Login Admin Turnamen'}
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setLoginModalOpen(false)}
                className="p-1.5 rounded-lg text-[#D6B4BB] hover:bg-[#3A0C15] cursor-pointer"
                aria-label="Tutup modal login"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-[14px] text-[#E6CFD4] leading-relaxed mb-4">
              {needsAuthSetup
                ? 'Belum ada password Admin tersimpan. Silakan buat password baru untuk mengaktifkan menu Admin dan dapat diubah kapan saja setelah masuk.'
                : 'Masukkan password Admin untuk membuka menu pengaturan peserta, drawing undian, bagan, serta jadwal pertandingan.'}
            </p>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[13.5px] font-semibold text-white">
                    {needsAuthSetup ? 'Password Admin Baru (min. 4 karakter)' : 'Password Admin'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowLoginPwd((v) => !v)}
                    className="text-[12px] font-semibold text-[#FCD34D] hover:underline cursor-pointer flex items-center gap-1"
                  >
                    {showLoginPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showLoginPwd ? 'Sembunyikan' : 'Lihat Password'}
                  </button>
                </div>
                <input
                  autoFocus
                  type={showLoginPwd ? 'text' : 'password'}
                  value={loginPassword}
                  onChange={(e) => {
                    setLoginPassword(e.target.value);
                    setAuthError('');
                  }}
                  onKeyDown={updateCapsLockState}
                  onKeyUp={updateCapsLockState}
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={needsAuthSetup ? 'Buat password awal Admin...' : 'Masukkan password Admin...'}
                  className="w-full h-12 px-4 rounded-xl border border-[#5C1A28] bg-[#0B0708] text-[15px] text-white placeholder-[#B89AA0] focus:outline-none focus:border-[#E11D48]"
                />
              </div>

              {needsAuthSetup && (
                <div>
                  <label className="block text-[13.5px] font-semibold text-white mb-1.5">
                    Konfirmasi Password Admin
                  </label>
                  <input
                    type={showLoginPwd ? 'text' : 'password'}
                    value={setupConfirmPassword}
                    onChange={(e) => {
                      setSetupConfirmPassword(e.target.value);
                      setAuthError('');
                    }}
                    onKeyDown={updateCapsLockState}
                    onKeyUp={updateCapsLockState}
                    autoComplete="new-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="Ulangi password baru..."
                    className="w-full h-12 px-4 rounded-xl border border-[#5C1A28] bg-[#0B0708] text-[15px] text-white placeholder-[#B89AA0] focus:outline-none focus:border-[#E11D48]"
                  />
                </div>
              )}

              {capsLockOn && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#3D2607] border border-[#F59E0B]/60 text-[12.5px] font-semibold text-[#FDE68A]">
                  <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <span>Caps Lock sedang aktif — perhatikan huruf besar/kecil.</span>
                </div>
              )}

              {authError && (
                <div className="p-3 rounded-xl bg-[#4A0B17] border border-[#C81E3A] text-[13px] font-semibold text-[#FECDD3]">
                  {authError}
                </div>
              )}

              {!needsAuthSetup && (
                <p className="text-[12px] text-[#D6B4BB] leading-relaxed">
                  {envConfigured
                    ? 'Anda dapat masuk menggunakan password yang disimpan atau nilai ADMIN_PASSWORD di Settings -> Secrets.'
                    : 'Lupa password? Anda dapat menambahkan atau mengganti variabel ADMIN_PASSWORD di menu Settings -> Secrets.'}
                </p>
              )}

              <div className="flex flex-col gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full h-12 rounded-xl bg-gradient-to-r from-[#C81E3A] to-[#6E0D1E] hover:from-[#DC2645] hover:to-[#8B0F24] text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer border border-[#FF6B81]/40 disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" />
                  {authSubmitting
                    ? 'Memverifikasi...'
                    : needsAuthSetup
                    ? 'Simpan Password & Masuk Admin'
                    : 'Masuk ke Menu Admin'}
                </button>
                <button
                  type="button"
                  onClick={() => setLoginModalOpen(false)}
                  className="w-full h-11 rounded-xl border border-[#521824] bg-[#240B11] hover:bg-[#3A0C15] text-white text-[14px] font-medium transition-colors cursor-pointer"
                >
                  Lanjutkan sebagai Penonton
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {changePasswordModalOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setChangePasswordModalOpen(false);
          }}
        >
          <div className="bg-[#190E12] rounded-2xl border border-[#6E1A2A] shadow-2xl w-full max-w-[440px] p-6">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#3D2607] text-[#FCD34D] flex items-center justify-center border border-[#F59E0B]/40">
                  <KeyRound className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-heading text-[18px] font-bold text-white">
                    Ubah Password Admin
                  </h3>
                  <p className="text-[13px] text-[#E6CFD4]">Perbarui keamanan akses Admin</p>
                </div>
              </div>
              <button
                onClick={() => setChangePasswordModalOpen(false)}
                className="p-1.5 rounded-lg text-[#D6B4BB] hover:bg-[#3A0C15] cursor-pointer"
                aria-label="Tutup modal ubah password"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleChangePwdSubmit} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[13.5px] font-semibold text-white">
                    Password Saat Ini
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowChangePwd((v) => !v)}
                    className="text-[12px] font-semibold text-[#FCD34D] hover:underline cursor-pointer flex items-center gap-1"
                  >
                    {showChangePwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showChangePwd ? 'Sembunyikan' : 'Lihat Password'}
                  </button>
                </div>
                <input
                  autoFocus
                  type={showChangePwd ? 'text' : 'password'}
                  value={currentPwd}
                  onChange={(e) => {
                    setCurrentPwd(e.target.value);
                    setChangePwdError('');
                  }}
                  onKeyDown={updateCapsLockState}
                  onKeyUp={updateCapsLockState}
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Masukkan password saat ini..."
                  className="w-full h-11 px-4 rounded-xl border border-[#5C1A28] bg-[#0B0708] text-[14.5px] text-white focus:outline-none focus:border-[#E11D48]"
                />
              </div>

              <div>
                <label className="block text-[13.5px] font-semibold text-white mb-1.5">
                  Password Baru (min. 4 karakter)
                </label>
                <input
                  type={showChangePwd ? 'text' : 'password'}
                  value={newPwd}
                  onChange={(e) => {
                    setNewPwd(e.target.value);
                    setChangePwdError('');
                  }}
                  onKeyDown={updateCapsLockState}
                  onKeyUp={updateCapsLockState}
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Minimal 4 karakter..."
                  className="w-full h-11 px-4 rounded-xl border border-[#5C1A28] bg-[#0B0708] text-[14.5px] text-white focus:outline-none focus:border-[#E11D48]"
                />
              </div>

              <div>
                <label className="block text-[13.5px] font-semibold text-white mb-1.5">
                  Konfirmasi Password Baru
                </label>
                <input
                  type={showChangePwd ? 'text' : 'password'}
                  value={confirmNewPwd}
                  onChange={(e) => {
                    setConfirmNewPwd(e.target.value);
                    setChangePwdError('');
                  }}
                  onKeyDown={updateCapsLockState}
                  onKeyUp={updateCapsLockState}
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Ketik ulang password baru..."
                  className="w-full h-11 px-4 rounded-xl border border-[#5C1A28] bg-[#0B0708] text-[14.5px] text-white focus:outline-none focus:border-[#E11D48]"
                />
              </div>

              {capsLockOn && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#3D2607] border border-[#F59E0B]/60 text-[12.5px] font-semibold text-[#FDE68A]">
                  <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <span>Caps Lock sedang aktif — perhatikan huruf besar/kecil.</span>
                </div>
              )}

              {changePwdError && (
                <div className="p-3 rounded-xl bg-[#4A0B17] border border-[#C81E3A] text-[13px] font-semibold text-[#FECDD3]">
                  {changePwdError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setChangePasswordModalOpen(false)}
                  className="h-11 px-4 rounded-xl border border-[#5C1A28] bg-[#240B11] hover:bg-[#3A0C15] text-[14px] font-semibold text-white cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={changePwdSubmitting}
                  className="h-11 px-5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#11080A] text-[14px] font-bold cursor-pointer disabled:opacity-60"
                >
                  {changePwdSubmitting ? 'Menyimpan...' : 'Simpan Password Baru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
                    Mengembalikan 52 peserta &amp; nomor urut awal (1–16/20), 8 lapangan resmi,
                    49 jadwal pertandingan, dan mengosongkan hasil drawing serta skor.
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
