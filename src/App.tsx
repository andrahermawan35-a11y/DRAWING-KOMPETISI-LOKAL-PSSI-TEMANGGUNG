import { useState } from 'react';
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

function AppShell() {
  const [activePage, setActivePage] = useState<ActivePage>('dashboard');
  const [activeLeague, setActiveLeague] = useState<LeagueId>('liga1');

  const handleNavigate = (page: ActivePage, contextLeague?: LeagueId) => {
    setActivePage(page);
    if (contextLeague) {
      setActiveLeague(contextLeague);
    } else if (page === 'teams-liga1') {
      setActiveLeague('liga1');
    } else if (page === 'teams-liga2') {
      setActiveLeague('liga2');
    } else if (page === 'teams-liga3') {
      setActiveLeague('liga3');
    }
  };

  return (
    <Layout activePage={activePage} onNavigate={handleNavigate}>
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

      {activePage === 'venues' && <VenuesView />}

      {activePage === 'bracket' && (
        <BracketView leagueId={activeLeague} onChangeLeague={setActiveLeague} />
      )}

      {activePage === 'drawing' && (
        <DrawingView
          initialLeague={activeLeague}
          onOpenFullBracket={(lid) => handleNavigate('bracket', lid)}
        />
      )}

      {activePage === 'schedule' && <ScheduleView />}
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
