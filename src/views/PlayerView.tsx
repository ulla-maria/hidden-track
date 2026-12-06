import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { CircleCheck, CircleX, Lock, PartyPopper, Pencil, Sparkles, Trophy, Users } from 'lucide-react';
import { TrackPicker } from '../components/TrackPicker';
import { Avatar, Badge, Button, Card, Cover, Leaderboard, Logo, joinNames, RecordSleeve, Spinner, TrackTitle, cx } from '../components/ui';
import { castVote, changeTrack, joinGame } from '../lib/actions';
import { GAME_ID } from '../lib/firebase';
import { computeLeaderboard, computeTrackResult, lockedTracks, revealedTracks, songOwners } from '../lib/scoring';
import { trackLabel } from '../lib/spotify';
import { useGame } from '../lib/useGame';
import type { GameData, Player, Track } from '../lib/types';

const STORAGE_KEY = `hidden-track:${GAME_ID}:playerId`;

export function PlayerView() {
  const { data, error } = useGame();
  const [playerId, setPlayerId] = useState<string | null>(() => localStorage.getItem(STORAGE_KEY));

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Spinner label="Connecting to the party…" />;

  const me = data.players.find((p) => p.id === playerId);
  if (!me) {
    return (
      <JoinScreen
        data={data}
        hadSession={Boolean(playerId)}
        onJoined={(id) => {
          localStorage.setItem(STORAGE_KEY, id);
          setPlayerId(id);
        }}
      />
    );
  }

  return (
    <PlayerShell me={me} data={data}>
      <PlayerContent me={me} data={data} />
    </PlayerShell>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-md p-6 pt-20 text-center">
      <Logo />
      <Card className="mt-6 p-5 text-bad">Could not connect to the game: {message}</Card>
    </div>
  );
}

/* ---------- Join ---------- */

function JoinScreen({ data, hadSession, onJoined }: { data: GameData; hadSession: boolean; onJoined: (id: string) => void }) {
  const [name, setName] = useState('');
  const [trackId, setTrackId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const trimmed = name.trim();
  const duplicate = data.players.some((p) => p.name.trim().toLowerCase() === trimmed.toLowerCase());
  const selectedTaken = trackId ? Boolean(data.tracks.find((t) => t.id === trackId)?.claimedBy) : false;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!trimmed) return setErr('Please enter a nickname.');
    if (duplicate) return setErr('That nickname is already taken.');
    setBusy(true);
    setErr(null);
    try {
      onJoined(await joinGame(trimmed, trackId));
    } catch (e) {
      setErr((e as Error).message);
      setTrackId(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pt-8 pb-10">
      <div className="flex justify-center">
        <Logo size="md" />
      </div>
      <p className="mt-2 text-center text-muted">Guess who picked each song.</p>
      {hadSession && <p className="mt-4 rounded-xl bg-white/5 p-3 text-center text-sm text-muted">Your previous session has ended. Join again below.</p>}

      <form onSubmit={submit} className="mt-8 space-y-6">
        <div>
          <label htmlFor="nick" className="mb-2 block text-sm font-semibold tracking-wide text-muted uppercase">
            Nickname
          </label>
          <input
            id="nick"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={24}
            autoComplete="off"
            placeholder="Your name"
            className={cx(
              'h-14 w-full rounded-xl border bg-panel-2 px-4 text-lg outline-none focus:border-accent',
              duplicate && trimmed ? 'border-bad' : 'border-line',
            )}
          />
          {duplicate && trimmed && <p className="mt-1 text-sm text-bad">That nickname is already taken.</p>}
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">Which track did you submit?</p>
          {data.tracks.length === 0 && <p className="mb-2 text-sm text-muted">The host hasn't added tracks yet — you can still join as a guesser.</p>}
          <TrackPicker tracks={data.tracks} value={trackId} onChange={setTrackId} />
          <p className="mt-2 text-xs text-muted">Your pick stays secret — nobody else can see which track you claimed.</p>
        </div>

        {err && <p className="rounded-xl bg-bad/10 p-3 text-sm text-bad">{err}</p>}
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!trimmed || duplicate || selectedTaken}>
          Join the game
        </Button>
      </form>
    </div>
  );
}

/* ---------- Shell ---------- */

function PlayerShell({ me, data, children }: { me: Player; data: GameData; children: ReactNode }) {
  const { phase, currentIndex } = data.state;
  const inTrack = phase === 'VOTING_PHASE' || phase === 'REVEAL_PHASE';
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pb-10">
      <header className="sticky top-0 z-20 -mx-4 flex items-center justify-between gap-3 border-b border-line/60 bg-ink/85 px-4 py-3 backdrop-blur">
        <Logo size="sm" />
        <div className="flex items-center gap-2">
          {inTrack && data.tracks.length > 0 && (
            <Badge>
              {phase === 'REVEAL_PHASE' ? 'Reveal' : 'Track'} {currentIndex + 1}/{data.tracks.length}
            </Badge>
          )}
          <Avatar player={me} className="size-8 text-sm" />
          <span className="max-w-24 truncate text-sm font-medium">{me.name}</span>
        </div>
      </header>
      <main className="flex-1 pt-6">{children}</main>
    </div>
  );
}

function PlayerContent({ me, data }: { me: Player; data: GameData }) {
  const { phase, currentIndex, trackStatus, teaser, revealStep } = data.state;
  const track = data.tracks[currentIndex];

  if (phase === 'LOBBY') return <WaitingRoom me={me} data={data} />;
  if (phase === 'FINISHED') return <FinalView me={me} data={data} />;
  if (!track) return <Spinner label="Waiting for the host…" />;

  if (phase === 'VOTING_PHASE') {
    if (teaser) return <TeaserView me={me} data={data} />;
    if (trackStatus === 'VOTING') return <VotingView me={me} data={data} track={track} />;
    if (trackStatus === 'LOCKED') return <LockedView me={me} data={data} track={track} />;
    return <ListenView track={track} />;
  }
  return <RevealView me={me} data={data} track={track} step={revealStep} />;
}

/* ---------- Lobby ---------- */

function WaitingRoom({ me, data }: { me: Player; data: GameData }) {
  const [editing, setEditing] = useState(false);
  const [pick, setPick] = useState<string | null>(me.trackId ?? null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const myTrack = data.tracks.find((t) => t.id === me.trackId);

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      await changeTrack(me, pick);
      setEditing(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="text-center">
        <PartyPopper className="mx-auto size-10 text-accent" />
        <h1 className="mt-3 font-display text-3xl font-bold">You're in, {me.name}!</h1>
        <p className="mt-2 text-muted">Waiting for the host to start the first track…</p>
      </div>

      <Card className="p-4">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">Your secret pick</p>
        {editing ? (
          <div className="mt-3 space-y-3">
            <TrackPicker tracks={data.tracks} value={pick} onChange={setPick} myId={me.id} />
            {err && <p className="text-sm text-bad">{err}</p>}
            <div className="flex gap-2">
              <Button variant="ghost" className="flex-1" onClick={() => (setEditing(false), setPick(me.trackId ?? null))}>
                Cancel
              </Button>
              <Button className="flex-1" onClick={save} loading={busy}>
                Save
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex items-center gap-3">
            {myTrack ? (
              <>
                <Cover track={myTrack} className="size-14 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{myTrack.title}</p>
                  <p className="truncate text-sm text-muted">{myTrack.artist || 'Unknown artist'}</p>
                </div>
              </>
            ) : (
              <p className="flex-1 text-muted">Guesser only — no track submitted.</p>
            )}
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="size-4" /> Change selection
            </Button>
          </div>
        )}
      </Card>

      <Card className="p-4">
        <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted uppercase">
          <Users className="size-4" /> {data.players.length} players joined
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {data.players.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-2 rounded-full bg-white/5 py-1 pr-3 pl-1 text-sm">
              <Avatar player={p} className="size-6 text-xs" /> {p.name}
            </span>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ---------- Act 1 ---------- */

function ListenView({ track }: { track: Track }) {
  return (
    <div className="flex flex-col items-center text-center">
      <RecordSleeve track={track} spin className="w-64 max-w-[75vw]" />
      <TrackTitle track={track} size="lg" className="mt-8" />
      <p className="mt-6 flex items-center gap-2 text-muted">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-75" />
          <span className="relative inline-flex size-2 rounded-full bg-accent" />
        </span>
        Listen to the track. Voting opens soon...
      </p>
    </div>
  );
}

function VotingView({ me, data, track }: { me: Player; data: GameData; track: Track }) {
  const myVote = data.votes[track.id]?.[me.id];
  const isMine = songOwners(track, data).some((p) => p.id === me.id);
  // Only players who claimed a track can be the answer; guesser-only players are not votable
  // (they can still vote themselves and score for correct guesses).
  const candidates = data.players.filter((p) => p.id !== me.id && Boolean(p.trackId));
  const [err, setErr] = useState<string | null>(null);

  async function vote(id: string) {
    setErr(null);
    try {
      await castVote(track.id, me.id, id);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <div className="space-y-5">
      {isMine && (
        <p className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-center text-xs text-muted">
          🤫 This is your track! Cast a decoy vote to throw others off.
        </p>
      )}
      <div className="flex items-center gap-4">
        <Cover track={track} className="size-20 rounded-lg" />
        <TrackTitle track={track} />
      </div>
      <div>
        <h2 className="font-display text-2xl font-bold">Who picked this song?</h2>
        <p className="mt-1 text-sm text-muted">Tap a name. You can change your vote until the host locks voting.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {candidates.map((p) => {
          const selected = myVote === p.id;
          return (
            <button
              key={p.id}
              onClick={() => vote(p.id)}
              className={cx(
                'flex min-h-16 items-center gap-2 rounded-xl border p-3 text-left transition active:scale-[0.98]',
                selected ? 'border-accent bg-accent text-ink' : 'border-line bg-panel-2 hover:border-white/30',
              )}
            >
              <Avatar player={p} className={cx('size-8 text-sm', selected && 'ring-2 ring-ink')} />
              <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
              {selected && <CircleCheck className="size-5 shrink-0" />}
            </button>
          );
        })}
      </div>
      {candidates.length === 0 && <p className="text-center text-muted">No other players have claimed a track yet…</p>}
      {err && <p className="text-sm text-bad">{err}</p>}
      <p className={cx('text-center text-sm', myVote ? 'text-good' : 'text-muted')}>
        {myVote ? '✔ Vote saved' : 'No vote yet'}
      </p>
    </div>
  );
}

function LockedView({ me, data, track }: { me: Player; data: GameData; track: Track }) {
  const voteId = data.votes[track.id]?.[me.id];
  const target = data.players.find((p) => p.id === voteId);
  return (
    <div className="flex flex-col items-center text-center">
      <Cover track={track} className="w-40" />
      <TrackTitle track={track} className="mt-5" />
      <Card className="mt-8 w-full p-5">
        <Lock className="mx-auto size-6 text-accent" />
        <p className="mt-2 text-sm tracking-wide text-muted uppercase">Votes locked</p>
        {target ? (
          <div className="mt-3 flex items-center justify-center gap-2 text-2xl font-bold">
            <Avatar player={target} /> {target.name}
          </div>
        ) : (
          <p className="mt-3 text-lg text-muted">You didn't vote on this one.</p>
        )}
      </Card>
      <p className="mt-6 text-muted">Waiting for next track...</p>
    </div>
  );
}

function TeaserView({ me, data }: { me: Player; data: GameData }) {
  const standings = useMemo(() => computeLeaderboard(data, lockedTracks(data)), [data]);
  return (
    <div>
      <div className="text-center">
        <Sparkles className="mx-auto size-8 text-accent" />
        <h1 className="mt-2 font-display text-3xl font-bold">Leaderboard Teaser</h1>
        <p className="mt-1 text-sm text-muted">Current standings after {lockedTracks(data).length} tracks — no spoilers!</p>
      </div>
      <div className="mt-6">
        <Leaderboard standings={standings} limit={5} highlightId={me.id} />
      </div>
    </div>
  );
}

/* ---------- Act 2 ---------- */

function RevealView({ me, data, track, step }: { me: Player; data: GameData; track: Track; step: 'REVEAL_VOTES' | 'REVEAL_OWNER' }) {
  const result = useMemo(() => computeTrackResult(track, data), [track, data]);
  const standings = useMemo(() => computeLeaderboard(data, revealedTracks(data)), [data]);
  const mine = standings.find((s) => s.player.id === me.id);
  const voteId = data.votes[track.id]?.[me.id];
  const voted = data.players.find((p) => p.id === voteId);
  const isMine = me.trackId === track.id;
  const isCoOwner = !isMine && result.owners.some((p) => p.id === me.id);
  const others = result.owners.filter((p) => p.id !== me.id);

  let verdict: ReactNode;
  if (step === 'REVEAL_VOTES') {
    verdict = (
      <div className="text-center">
        <p className="text-muted">{isMine || isCoOwner ? 'This is your song. Did you fool them?' : 'You voted for'}</p>
        {!isMine && !isCoOwner && <p className="mt-1 text-2xl font-bold">{voted?.name ?? '— no vote —'}</p>}
        <p className="mt-4 animate-pulse text-sm text-accent">The owner is about to be revealed…</p>
      </div>
    );
  } else if (isMine) {
    verdict = (
      <div className="text-center">
        <Sparkles className="mx-auto size-10 text-accent" />
        <p className="mt-2 text-2xl font-bold">Your track!</p>
        {others.length > 0 && <p className="mt-1 text-muted">{joinNames(others)} picked the same song!</p>}
        <p className="mt-1 text-muted">
          {result.correctVoterIds.length} of {result.otherVoterCount} guessed {others.length > 0 ? 'an owner' : 'it was you'}.
        </p>
        <p className={cx('mt-3 font-semibold', result.ownerBonus ? 'text-good' : 'text-muted')}>
          {result.ownerBonus ? '+1 deception bonus!' : 'No deception bonus this time.'}
        </p>
      </div>
    );
  } else if (isCoOwner) {
    verdict = (
      <div className="text-center">
        <Sparkles className="mx-auto size-10 text-accent" />
        <p className="mt-2 text-2xl font-bold">Your song again!</p>
        <p className="mt-1 text-muted">
          {joinNames(others)} picked it too. Your own copy is scored on its own turn.
        </p>
      </div>
    );
  } else if (result.owners.length === 0) {
    verdict = <p className="text-center text-muted">Nobody claimed this track — no points awarded.</p>;
  } else if (result.correctVoterIds.includes(me.id)) {
    verdict = (
      <div className="animate-pop text-center">
        <CircleCheck className="mx-auto size-12 text-good" />
        <p className="mt-2 text-2xl font-bold text-good">You got it! +1</p>
        <p className="mt-1 text-muted">It was {joinNames(result.owners)}.</p>
      </div>
    );
  } else {
    verdict = (
      <div className="animate-pop text-center">
        <CircleX className="mx-auto size-12 text-bad" />
        <p className="mt-2 text-2xl font-bold text-bad">Not quite!</p>
        <p className="mt-1 text-muted">
          It was <span className="font-semibold text-white">{joinNames(result.owners)}</span>
          {voted ? `, not ${voted.name}.` : '.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Cover track={track} className="size-20 rounded-lg" />
        <TrackTitle track={track} />
      </div>
      <Card className="p-6">{verdict}</Card>
      {step === 'REVEAL_OWNER' && result.owners.length > 0 && (
        <p className="text-center text-sm text-muted">
          {trackLabel(track)} was picked by <span className="font-semibold text-accent">{joinNames(result.owners)}</span>
        </p>
      )}
      {mine && (
        <div className="flex items-center justify-between rounded-xl border border-line bg-panel-2 px-4 py-3">
          <span className="text-muted">Your score</span>
          <span className="font-display text-xl font-bold">
            {mine.score} pts <span className="text-sm font-normal text-muted">· #{mine.rank}</span>
          </span>
        </div>
      )}
    </div>
  );
}

function FinalView({ me, data }: { me: Player; data: GameData }) {
  const standings = useMemo(() => computeLeaderboard(data, data.tracks), [data]);
  const mine = standings.find((s) => s.player.id === me.id);
  return (
    <div className="space-y-6">
      <div className="text-center">
        <Trophy className="mx-auto size-12 text-accent" />
        <h1 className="mt-2 font-display text-3xl font-bold">Final results</h1>
        {mine && (
          <p className="mt-2 text-lg">
            You finished <span className="font-bold text-accent">#{mine.rank}</span> with {mine.score} points
          </p>
        )}
      </div>
      <Leaderboard standings={standings} highlightId={me.id} />
    </div>
  );
}
