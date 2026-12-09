import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivePage, LeagueId } from './types/tournament';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TournamentProvider } from './hooks/useTournamentStore';
import { Layout } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { TeamsView } from './components/TeamsView';
import { VenuesView } from './components/VenuesView';
import { BracketView } from './components/BracketView';
import { DrawingView } from './components/DrawingView';
import { ScheduleView } from './components/ScheduleView';

interface HistoryNavState {
  page: ActivePage;
  league: LeagueId;
  venueId?: string;
}

const VALID_PAGES: ActivePage[] = [
  'dashboard',
  'teams-liga1',
  'teams-liga2',
  'teams-liga3',
  'venues',
  'bracket',
  'drawing',
  'schedule',
];

function parseInitialPageFromHash(): ActivePage {
  const hash = window.location.hash.replace('#', '') as ActivePage;
  return VALID_PAGES.includes(hash) ? hash : 'dashboard';
}

function AppShell() {
  const initialPage = parseInitialPageFromHash();
  const [activePage, setActivePage] = useState<ActivePage>(initialPage);
  const [activeLeague, setActiveLeague] = useState<LeagueId>(
    initialPage === 'teams-liga2' ? 'liga2' : initialPage === 'teams-liga3' ? 'liga3' : 'liga1'
  );
  const [scheduleVenueFilter, setScheduleVenueFilter] = useState<string>('all');
  const [navStackLength, setNavStackLength] = useState<number>(0);
  const isPoppingRef = useRef(false);

  useEffect(() => {
    const baseState: HistoryNavState = {
      page: initialPage,
      league: activeLeague,
      venueId: 'all',
    };
    window.history.replaceState(baseState, '', `#${initialPage}`);

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as HistoryNavState | null;
      isPoppingRef.current = true;
      if (state && VALID_PAGES.includes(state.page)) {
        setActivePage(state.page);
        if (state.league) setActiveLeague(state.league);
        setScheduleVenueFilter(state.venueId || 'all');
        setNavStackLength((n) => Math.max(0, n - 1));
      } else {
        setActivePage('dashboard');
        setScheduleVenueFilter('all');
        setNavStackLength(0);
      }
      setTimeout(() => {
        isPoppingRef.current = false;
      }, 0);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleNavigate = useCallback(
    (page: ActivePage, contextLeague?: LeagueId, contextVenueId?: string) => {
      let nextLeague = activeLeague;
      if (contextLeague) {
        nextLeague = contextLeague;
      } else if (page === 'teams-liga1') {
        nextLeague = 'liga1';
      } else if (page === 'teams-liga2') {
        nextLeague = 'liga2';
      } else if (page === 'teams-liga3') {
        nextLeague = 'liga3';
      }

      const nextVenue = page === 'schedule' ? (contextVenueId ?? 'all') : 'all';

      const unchanged =
        page === activePage &&
        nextLeague === activeLeague &&
        nextVenue === scheduleVenueFilter;

      setActivePage(page);
      setActiveLeague(nextLeague);
      setScheduleVenueFilter(nextVenue);

      if (!unchanged && !isPoppingRef.current) {
        const nextState: HistoryNavState = {
          page,
          league: nextLeague,
          venueId: nextVenue,
        };
        window.history.pushState(nextState, '', `#${page}`);
        setNavStackLength((n) => n + 1);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [activePage, activeLeague, scheduleVenueFilter]
  );

  const handleChangeLeague = useCallback(
    (lid: LeagueId) => {
      setActiveLeague(lid);
      window.history.replaceState(
        { page: activePage, league: lid, venueId: scheduleVenueFilter },
        '',
        `#${activePage}`
      );
    },
    [activePage, scheduleVenueFilter]
  );

  const handleGoBack = useCallback(() => {
    if (navStackLength > 0) {
      window.history.back();
    } else if (activePage !== 'dashboard') {
      handleNavigate('dashboard');
    }
  }, [navStackLength, activePage, handleNavigate]);

  return (
    <Layout
      activePage={activePage}
      canGoBack={navStackLength > 0 || activePage !== 'dashboard'}
      onNavigate={handleNavigate}
      onGoBack={handleGoBack}
    >
      {activePage === 'dashboard' && <DashboardView onNavigate={handleNavigate} />}

      {activePage === 'teams-liga1' && (
        <TeamsView
          leagueId="liga1"
          onChangeLeague={(lid) => handleNavigate(`teams-${lid}` as ActivePage, lid)}
        />
      )}
      {activePage === 'teams-liga2' && (
        <TeamsView
          leagueId="liga2"
          onChangeLeague={(lid) => handleNavigate(`teams-${lid}` as ActivePage, lid)}
        />
      )}
      {activePage === 'teams-liga3' && (
        <TeamsView
          leagueId="liga3"
          onChangeLeague={(lid) => handleNavigate(`teams-${lid}` as ActivePage, lid)}
        />
      )}

      {activePage === 'venues' && (
        <VenuesView
          onOpenVenueSchedule={(venueId) => handleNavigate('schedule', undefined, venueId)}
        />
      )}

      {activePage === 'bracket' && (
        <BracketView leagueId={activeLeague} onChangeLeague={handleChangeLeague} />
      )}

      {activePage === 'drawing' && (
        <DrawingView
          initialLeague={activeLeague}
          onOpenFullBracket={(lid) => handleNavigate('bracket', lid)}
        />
      )}

      {activePage === 'schedule' && (
        <ScheduleView
          venueFilter={scheduleVenueFilter}
          onChangeVenueFilter={setScheduleVenueFilter}
        />
      )}
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TournamentProvider>
        <AppShell />
      </TournamentProvider>
    </ErrorBoundary>
  );
}
