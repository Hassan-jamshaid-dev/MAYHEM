import { Routes, Route } from 'react-router-dom';
import HomePage from './pages/HomePage';
import OnlinePage from './pages/OnlinePage';
import OfflinePage from './pages/OfflinePage';
import ShopPage from './pages/ShopPage';
import LobbyPage from './pages/LobbyPage';
import PlayPage from './pages/PlayPage';
import ResultsPage from './pages/ResultsPage';
import ModeSelectPage from './pages/ModeSelectPage';
import PlayerCountPage from './pages/PlayerCountPage';
import GameSelectPage from './pages/GameSelectPage';
import { MatchProvider } from './state/MatchContext';

export default function App() {
  return (
    <MatchProvider>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/online" element={<OnlinePage />} />
        <Route path="/offline" element={<OfflinePage />} />
        <Route path="/shop" element={<ShopPage />} />
        <Route path="/mode" element={<ModeSelectPage />} />
        <Route path="/players" element={<PlayerCountPage />} />
        <Route path="/games" element={<GameSelectPage />} />
        <Route path="/lobby" element={<LobbyPage />} />
        <Route path="/play" element={<PlayPage />} />
        <Route path="/results" element={<ResultsPage />} />
      </Routes>
    </MatchProvider>
  );
}
