import { push, remove, runTransaction, set, update } from 'firebase/database';
import { gameRef } from './firebase';
import { DEFAULT_STATE, type GameState, type Player, type Track, type TrackDraft } from './types';

/* ---------- Tracks (Admin setup) ---------- */

export async function addTracks(drafts: TrackDraft[], existing: Track[]): Promise<void> {
  let order = existing.reduce((m, t) => Math.max(m, t.order), 0);
  const updates: Record<string, unknown> = {};
  for (const d of drafts) {
    const key = push(gameRef('tracks')).key!;
    updates[`tracks/${key}`] = stripUndefined({ ...d, order: ++order });
  }
  await update(gameRef(), updates);
}

export async function updateTrack(id: string, patch: Partial<TrackDraft>): Promise<void> {
  const updates: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) updates[`tracks/${id}/${k}`] = v === undefined || v === '' ? null : v;
  await update(gameRef(), updates);
}

export async function deleteTrack(track: Track): Promise<void> {
  const updates: Record<string, unknown> = { [`tracks/${track.id}`]: null, [`votes/${track.id}`]: null };
  if (track.claimedBy) updates[`players/${track.claimedBy}/trackId`] = null;
  await update(gameRef(), updates);
}

export async function moveTrack(tracks: Track[], index: number, dir: -1 | 1): Promise<void> {
  const other = tracks[index + dir];
  const cur = tracks[index];
  if (!other || !cur) return;
  await update(gameRef(), { [`tracks/${cur.id}/order`]: other.order, [`tracks/${other.id}/order`]: cur.order });
}

export async function shuffleTracks(tracks: Track[]): Promise<void> {
  const ids = tracks.map((t) => t.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const updates: Record<string, unknown> = {};
  ids.forEach((id, i) => (updates[`tracks/${id}/order`] = i + 1));
  await update(gameRef(), updates);
}

/* ---------- Players ---------- */

/** Atomically claims a track. Throws if another player already holds it. */
async function claimTrack(trackId: string, playerId: string): Promise<void> {
  const result = await runTransaction(gameRef(`tracks/${trackId}`), (t: Track | null) => {
    if (t === null) return t; // not loaded yet / deleted → retried with server value
    if (t.claimedBy && t.claimedBy !== playerId) return; // abort
    return { ...t, claimedBy: playerId };
  });
  const val = result.snapshot.val() as Track | null;
  if (!val) throw new Error('That track no longer exists.');
  if (val.claimedBy !== playerId) throw new Error('Someone already claimed that track. Pick another one.');
}

async function releaseTrack(trackId: string, playerId: string): Promise<void> {
  await runTransaction(gameRef(`tracks/${trackId}/claimedBy`), (cur: string | null) =>
    cur === playerId ? null : undefined,
  );
}

export async function joinGame(name: string, trackId: string | null): Promise<string> {
  const id = push(gameRef('players')).key!;
  if (trackId) await claimTrack(trackId, id);
  const player: Omit<Player, 'id'> = { name: name.trim(), trackId, joinedAt: Date.now() };
  await set(gameRef(`players/${id}`), player);
  return id;
}

export async function changeTrack(player: Player, trackId: string | null): Promise<void> {
  if ((player.trackId ?? null) === trackId) return;
  if (trackId) await claimTrack(trackId, player.id);
  if (player.trackId) await releaseTrack(player.trackId, player.id);
  await set(gameRef(`players/${player.id}/trackId`), trackId);
}

export async function removePlayer(player: Player, tracks: Track[]): Promise<void> {
  if (player.trackId) await releaseTrack(player.trackId, player.id);
  const updates: Record<string, unknown> = { [`players/${player.id}`]: null };
  for (const t of tracks) {
    updates[`votes/${t.id}/${player.id}`] = null;
    if (t.claimedBy === player.id) updates[`tracks/${t.id}/claimedBy`] = null;
  }
  await update(gameRef(), updates);
}

export async function castVote(trackId: string, voterId: string, targetId: string): Promise<void> {
  await set(gameRef(`votes/${trackId}/${voterId}`), targetId);
}

/* ---------- Game flow (Admin live control) ---------- */

export async function setGameState(patch: Partial<GameState>): Promise<void> {
  await update(gameRef('state'), patch);
}

export async function resetGame(tracks: Track[]): Promise<void> {
  const updates: Record<string, unknown> = { players: null, votes: null, state: DEFAULT_STATE };
  for (const t of tracks) updates[`tracks/${t.id}/claimedBy`] = null;
  await update(gameRef(), updates);
}

export async function deleteAllTracks(): Promise<void> {
  await remove(gameRef('tracks'));
}

function stripUndefined<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as T;
}
