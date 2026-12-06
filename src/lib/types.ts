export type Phase = 'LOBBY' | 'VOTING_PHASE' | 'REVEAL_PHASE' | 'FINISHED';
export type TrackStatus = 'IDLE' | 'VOTING' | 'LOCKED';
export type RevealStep = 'REVEAL_VOTES' | 'REVEAL_OWNER';

export interface Track {
  id: string;
  order: number;
  artist: string;
  title: string;
  spotifyId?: string;
  spotifyUrl?: string;
  coverUrl?: string;
  /** playerId of the claimant. Never rendered in the Admin UI. */
  claimedBy?: string;
  /** Free-form extension point for future features (genre, year, preview URL, ...). */
  meta?: Record<string, unknown>;
}

/** A track before it is stored (no id/order yet). */
export type TrackDraft = Omit<Track, 'id' | 'order' | 'claimedBy'>;

export interface Player {
  id: string;
  name: string;
  trackId?: string | null;
  joinedAt: number;
}

export interface GameState {
  phase: Phase;
  currentIndex: number;
  trackStatus: TrackStatus;
  revealStep: RevealStep;
  teaser: boolean;
}

/** votes[trackId][voterId] = votedForPlayerId */
export type Votes = Record<string, Record<string, string>>;

export interface GameData {
  tracks: Track[];
  players: Player[];
  votes: Votes;
  state: GameState;
}

export const DEFAULT_STATE: GameState = {
  phase: 'LOBBY',
  currentIndex: 0,
  trackStatus: 'IDLE',
  revealStep: 'REVEAL_VOTES',
  teaser: false,
};
