import type { GameData, Player, Track } from './types';

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Two playlist entries are the same song when they share a Spotify id, or have the same artist + title
 * (ignoring case/punctuation). Several players may submit the same song: the admin simply adds it once
 * per submitter, and each copy is claimed by a different player.
 */
export function sameSong(a: Track, b: Track): boolean {
  if (a.id === b.id) return true;
  if (a.spotifyId && a.spotifyId === b.spotifyId) return true;
  return Boolean(a.artist && b.artist && norm(a.artist) === norm(b.artist) && norm(a.title) === norm(b.title));
}

/** All copies of this track's song in the playlist (including itself). */
export function songCopies(track: Track, tracks: Track[]): Track[] {
  return tracks.filter((t) => sameSong(t, track));
}

/** Players who claimed any copy of this track's song. */
export function songOwners(track: Track, data: GameData): Player[] {
  const ids = new Set(songCopies(track, data.tracks).map((t) => t.id));
  return data.players.filter((p) => p.trackId && ids.has(p.trackId));
}

export interface TrackResult {
  /** Owner of this exact playlist entry. */
  owner: Player | null;
  /** Everyone who submitted this song (more than one when the song was picked by several players). */
  owners: Player[];
  /** Every player with the number of votes they received for this track, most votes first. */
  distribution: { player: Player; count: number }[];
  totalVotes: number;
  /** Voters (excluding the owner) who guessed the owner. */
  correctVoterIds: string[];
  /** Number of voters excluding the owner (whose vote is a decoy). */
  otherVoterCount: number;
  ownerBonus: boolean;
  points: Record<string, number>;
}

/**
 * Scoring:
 *  +1 for each voter who guessed an owner correctly (any player who submitted this song counts).
 *  +1 bonus for this entry's owner when fewer than half of the other voters guessed an owner.
 *  Votes cast by any owner of the song are decoys and are worth 0.
 */
export function computeTrackResult(track: Track, data: GameData): TrackResult {
  const ids = new Set(data.players.map((p) => p.id));
  const owner = data.players.find((p) => p.trackId === track.id) ?? null;
  const owners = songOwners(track, data);
  const ownerIds = new Set(owners.map((p) => p.id));
  const votes = Object.entries(data.votes[track.id] ?? {}).filter(([v, t]) => ids.has(v) && ids.has(t));

  const counts = new Map<string, number>();
  for (const [, target] of votes) counts.set(target, (counts.get(target) ?? 0) + 1);
  const distribution = data.players
    .map((player) => ({ player, count: counts.get(player.id) ?? 0 }))
    .sort((a, b) => b.count - a.count || a.player.name.localeCompare(b.player.name));

  const points: Record<string, number> = {};
  let correctVoterIds: string[] = [];
  let otherVoterCount = 0;
  let ownerBonus = false;

  if (owners.length > 0) {
    const others = votes.filter(([voter]) => !ownerIds.has(voter));
    otherVoterCount = others.length;
    correctVoterIds = others.filter(([, target]) => ownerIds.has(target)).map(([voter]) => voter);
    for (const v of correctVoterIds) points[v] = 1;
    if (owner) {
      ownerBonus = otherVoterCount > 0 && correctVoterIds.length < otherVoterCount / 2;
      if (ownerBonus) points[owner.id] = (points[owner.id] ?? 0) + 1;
    }
  }

  return { owner, owners, distribution, totalVotes: votes.length, correctVoterIds, otherVoterCount, ownerBonus, points };
}

export interface Standing {
  player: Player;
  score: number;
  rank: number;
}

export function computeLeaderboard(data: GameData, tracks: Track[]): Standing[] {
  const scores = new Map<string, number>(data.players.map((p) => [p.id, 0]));
  for (const t of tracks) {
    for (const [pid, pts] of Object.entries(computeTrackResult(t, data).points)) {
      if (scores.has(pid)) scores.set(pid, scores.get(pid)! + pts);
    }
  }
  const sorted = data.players
    .map((player) => ({ player, score: scores.get(player.id) ?? 0, rank: 0 }))
    .sort((a, b) => b.score - a.score || a.player.name.localeCompare(b.player.name));
  sorted.forEach((s, i) => {
    s.rank = i > 0 && sorted[i - 1].score === s.score ? sorted[i - 1].rank : i + 1;
  });
  return sorted;
}

/** Tracks whose votes are locked (used by the Act 1 leaderboard teaser). */
export function lockedTracks(data: GameData): Track[] {
  const { phase, currentIndex, trackStatus } = data.state;
  if (phase === 'LOBBY') return [];
  if (phase !== 'VOTING_PHASE') return data.tracks;
  const upto = currentIndex + (trackStatus === 'LOCKED' ? 1 : 0);
  return data.tracks.slice(0, upto);
}

/** Tracks whose owner has been revealed (used by the Act 2 cumulative leaderboard). */
export function revealedTracks(data: GameData): Track[] {
  const { phase, currentIndex, revealStep } = data.state;
  if (phase === 'FINISHED') return data.tracks;
  if (phase !== 'REVEAL_PHASE') return [];
  return data.tracks.slice(0, currentIndex + (revealStep === 'REVEAL_OWNER' ? 1 : 0));
}
