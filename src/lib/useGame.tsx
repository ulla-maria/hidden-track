import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onValue } from 'firebase/database';
import { db, gameRef, rootRef } from './firebase';
import { DEFAULT_STATE, type GameData, type Player, type Track } from './types';

interface GameContextValue {
  data: GameData | null;
  error: string | null;
  connected: boolean;
}

const GameContext = createContext<GameContextValue>({ data: null, error: null, connected: false });

function normalize(raw: Record<string, unknown> | null): GameData {
  const r = (raw ?? {}) as {
    tracks?: Record<string, Omit<Track, 'id'>>;
    players?: Record<string, Omit<Player, 'id'>>;
    votes?: GameData['votes'];
    state?: Partial<GameData['state']>;
  };
  const tracks = Object.entries(r.tracks ?? {})
    .map(([id, t]) => ({ ...t, id }))
    .sort((a, b) => a.order - b.order);
  const players = Object.entries(r.players ?? {})
    .map(([id, p]) => ({ ...p, id }))
    .filter((p) => typeof p.name === 'string')
    .sort((a, b) => a.joinedAt - b.joinedAt);
  return { tracks, players, votes: r.votes ?? {}, state: { ...DEFAULT_STATE, ...r.state } };
}

export function GameProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<GameData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);

  useEffect(() => {
    if (!db) return;
    const offData = onValue(
      gameRef(),
      (snap) => {
        setData(normalize(snap.val()));
        setError(null);
      },
      (err) => setError(err.message),
    );
    const offConn = onValue(rootRef('.info/connected'), (snap) => setConnected(snap.val() === true));
    return () => {
      offData();
      offConn();
    };
  }, []);

  return <GameContext.Provider value={{ data, error, connected }}>{children}</GameContext.Provider>;
}

export const useGame = () => useContext(GameContext);
