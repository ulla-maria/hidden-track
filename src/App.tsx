import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ConnectionPill, SetupNotice } from './components/ui';
import { isFirebaseConfigured } from './lib/firebase';
import { GameProvider, useGame } from './lib/useGame';
import { AdminView } from './views/AdminView';
import { PlayerView } from './views/PlayerView';
import { ScreenView } from './views/ScreenView';

export default function App() {
  if (!isFirebaseConfigured) return <SetupNotice />;
  return (
    <GameProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<PlayerView />} />
          <Route path="/admin" element={<AdminView />} />
          <Route path="/screen" element={<ScreenView />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
      <Connection />
    </GameProvider>
  );
}

function Connection() {
  const { connected } = useGame();
  return <ConnectionPill connected={connected} />;
}
