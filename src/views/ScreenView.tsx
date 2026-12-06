import { useMemo, type ReactNode } from 'react';
import { Check, Crown, Lock, Sparkles, Trophy, Users } from 'lucide-react';
import { Avatar, Badge, Cover, Leaderboard, Logo, joinNames, RecordSleeve, Spinner, Vinyl, TrackTitle, VoteBars, cx } from '../components/ui';
import { computeLeaderboard, computeTrackResult, lockedTracks, revealedTracks, type Standing } from '../lib/scoring';
import { useGame } from '../lib/useGame';
import type { GameData, Track } from '../lib/types';

export function ScreenView() {
  const { data, error } = useGame();
  if (error) return <p className="p-10 text-center text-bad">Connection error: {error}</p>;
  if (!data) return <Spinner label="Connecting…" />;

  const { phase, currentIndex, teaser, trackStatus, revealStep } = data.state;
  const track = data.tracks[currentIndex];
  let content: ReactNode;
  if (phase === 'LOBBY' || !track) content = <LobbyScreen data={data} />;
  else if (phase === 'FINISHED') content = <PodiumScreen data={data} />;
  else if (phase === 'VOTING_PHASE') content = teaser ? <TeaserScreen data={data} /> : <TrackScreen data={data} track={track} status={trackStatus} />;
  else content = <RevealScreen data={data} track={track} step={revealStep} />;

  return (
    <div className="flex min-h-dvh flex-col px-6 py-6 md:px-12 md:py-8">
      <header className="flex items-center justify-between">
        <Logo size="md" />
        {track && (phase === 'VOTING_PHASE' || phase === 'REVEAL_PHASE') && (
          <div className="flex items-center gap-3">
            <span className="text-sm tracking-widest text-muted uppercase">{phase === 'VOTING_PHASE' ? 'Act 1 · Voting' : 'Act 2 · Reveal'}</span>
            <span className="rounded-full border border-line bg-panel px-4 py-1.5 font-display text-xl font-bold tabular-nums">
              Track {currentIndex + 1} / {data.tracks.length}
            </span>
          </div>
        )}
      </header>
      <main className="flex flex-1 flex-col justify-center py-6">{content}</main>
    </div>
  );
}

function joinUrl() {
  return `${window.location.origin}${window.location.pathname}`;
}

function LobbyScreen({ data }: { data: GameData }) {
  return (
    <div className="mx-auto grid w-full max-w-6xl items-center gap-12 md:grid-cols-[1fr_1.2fr]">
      <div className="mx-auto w-full max-w-sm">
        <Vinyl spin />
      </div>
      <div>
        <h1 className="font-display text-5xl font-bold md:text-7xl">Who picked this song?</h1>
        <p className="mt-4 text-xl text-muted md:text-2xl">Join on your phone:</p>
        <p className="mt-2 font-mono text-2xl break-all text-accent md:text-3xl">{joinUrl()}</p>
        <div className="mt-10">
          <p className="flex items-center gap-2 text-lg text-muted">
            <Users className="size-5" /> {data.players.length} players joined · {data.tracks.length} tracks in the playlist
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {data.players.map((p) => (
              <span key={p.id} className="inline-flex animate-pop items-center gap-2 rounded-full bg-panel-2 py-1.5 pr-4 pl-1.5 text-lg">
                <Avatar player={p} /> {p.name}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function PlayerVoteGrid({ data, track }: { data: GameData; track: Track }) {
  const votes = data.votes[track.id] ?? {};
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {data.players.map((p) => {
        const voted = Boolean(votes[p.id]);
        return (
          <div
            key={p.id}
            className={cx(
              'flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors duration-300',
              voted ? 'border-good/40 bg-good/10' : 'border-line bg-panel',
            )}
          >
            <Avatar player={p} />
            <span className="min-w-0 flex-1 truncate text-lg font-medium">{p.name}</span>
            {voted ? (
              <span className="flex size-7 animate-pop items-center justify-center rounded-full bg-good text-ink">
                <Check className="size-5" strokeWidth={3} />
              </span>
            ) : (
              <span className="size-7 rounded-full border-2 border-dashed border-line" />
            )}
          </div>
        );
      })}
    </div>
  );
}

function TrackScreen({ data, track, status }: { data: GameData; track: Track; status: GameData['state']['trackStatus'] }) {
  const voteCount = Object.keys(data.votes[track.id] ?? {}).filter((id) => data.players.some((p) => p.id === id)).length;
  const label = { IDLE: 'Listen closely…', VOTING: 'Voting is open!', LOCKED: 'Votes locked' }[status];
  return (
    <div className="mx-auto grid w-full max-w-7xl items-center gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="mx-auto w-full max-w-md">
        <RecordSleeve track={track} spin={status !== 'LOCKED'} />
      </div>
      <div className="min-w-0">
        <Badge tone={status === 'VOTING' ? 'accent' : status === 'LOCKED' ? 'good' : 'neutral'} className="px-4 py-1 text-base">
          {status === 'LOCKED' && <Lock className="size-4" />}
          {label}
        </Badge>
        <TrackTitle track={track} size="xl" className="mt-4" />
        {status !== 'IDLE' && (
          <div className="mt-10">
            <p className="mb-4 font-display text-2xl">
              <span className="font-bold text-accent tabular-nums">{voteCount}</span> / {data.players.length} votes submitted
            </p>
            <PlayerVoteGrid data={data} track={track} />
          </div>
        )}
      </div>
    </div>
  );
}

function TeaserScreen({ data }: { data: GameData }) {
  const done = useMemo(() => lockedTracks(data), [data]);
  const standings = useMemo(() => computeLeaderboard(data, done), [data, done]);
  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="text-center">
        <Sparkles className="mx-auto size-12 text-accent" />
        <h1 className="mt-3 font-display text-5xl font-bold md:text-6xl">Leaderboard Teaser</h1>
        <p className="mt-3 text-xl text-muted">Top standings after {done.length} tracks — no spoilers about who picked what.</p>
      </div>
      <div className="mt-10">
        <Leaderboard standings={standings} limit={5} big />
      </div>
    </div>
  );
}

function RevealScreen({ data, track, step }: { data: GameData; track: Track; step: 'REVEAL_VOTES' | 'REVEAL_OWNER' }) {
  const result = useMemo(() => computeTrackResult(track, data), [track, data]);
  const standings = useMemo(() => computeLeaderboard(data, revealedTracks(data)), [data]);
  const revealed = step === 'REVEAL_OWNER';
  const correct = data.players.filter((p) => result.correctVoterIds.includes(p.id));

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="flex items-center gap-6">
          <Cover track={track} className="size-32 shrink-0 md:size-44" />
          <TrackTitle track={track} size="lg" />
        </div>

        <div className="mt-8">
          <p className="mb-4 text-sm tracking-widest text-muted uppercase">Vote distribution</p>
          <VoteBars distribution={result.distribution} ownerIds={revealed ? result.owners.map((p) => p.id) : null} big />
        </div>

        <div className="mt-8 min-h-32">
          {revealed ? (
            <div className="animate-fade-up rounded-2xl border border-accent/40 bg-accent/10 p-6">
              {result.owners.length > 0 ? (
                <>
                  <p className="text-lg text-muted">
                    {result.owners.length > 1 ? `This song was picked by ${result.owners.length} players` : 'This track was picked by'}
                  </p>
                  <p className="mt-1 flex items-center gap-3 font-display text-4xl font-bold text-accent md:text-5xl">
                    <Crown className="size-10 shrink-0" /> {joinNames(result.owners)}
                  </p>
                  <p className="mt-4 text-lg">
                    {correct.length > 0 ? (
                      <>
                        <span className="text-good">Guessed right (+1):</span> {correct.map((p) => p.name).join(', ')}
                      </>
                    ) : (
                      <span className="text-muted">Nobody guessed it!</span>
                    )}
                  </p>
                  {result.ownerBonus && result.owner && <p className="mt-1 text-lg text-accent">+1 deception bonus for {result.owner.name}</p>}
                </>
              ) : (
                <p className="text-2xl text-muted">Nobody claimed this track.</p>
              )}
            </div>
          ) : (
            <div className="flex h-full items-center gap-4 rounded-2xl border border-dashed border-line p-6 text-2xl text-muted">
              <span className="animate-pulse">Who's the owner?</span>
            </div>
          )}
        </div>
      </div>

      <aside>
        <p className="mb-4 flex items-center gap-2 text-sm tracking-widest text-muted uppercase">
          <Trophy className="size-4" /> Leaderboard
        </p>
        <Leaderboard standings={standings} limit={8} />
      </aside>
    </div>
  );
}

function PodiumScreen({ data }: { data: GameData }) {
  const standings = useMemo(() => computeLeaderboard(data, data.tracks), [data]);
  const podium: (Standing | undefined)[] = [standings[1], standings[0], standings[2]];
  const heights = ['h-40 md:h-52', 'h-56 md:h-72', 'h-28 md:h-40'];
  return (
    <div className="mx-auto w-full max-w-5xl">
      <h1 className="text-center font-display text-5xl font-bold md:text-6xl">Final standings</h1>
      <div className="mt-12 grid grid-cols-3 items-end gap-4">
        {podium.map((s, i) =>
          s ? (
            <div key={s.player.id} className="flex animate-fade-up flex-col items-center" style={{ animationDelay: `${[400, 900, 0][i]}ms` }}>
              {s.rank === 1 && <Crown className="mb-2 size-12 text-accent" />}
              <Avatar player={s.player} className="size-16 text-2xl md:size-20 md:text-3xl" />
              <p className="mt-3 max-w-full truncate text-center font-display text-2xl font-bold md:text-3xl">{s.player.name}</p>
              <p className="text-lg text-muted">{s.score} pts</p>
              <div
                className={cx(
                  'mt-4 flex w-full items-start justify-center rounded-t-2xl border border-b-0 pt-4 font-display text-5xl font-bold',
                  heights[i],
                  s.rank === 1 ? 'border-accent/50 bg-accent/15 text-accent' : 'border-line bg-panel text-muted',
                )}
              >
                {s.rank}
              </div>
            </div>
          ) : (
            <div key={i} />
          ),
        )}
      </div>
      {standings.length > 3 && (
        <div className="mx-auto mt-10 max-w-2xl">
          <Leaderboard standings={standings.slice(3)} />
        </div>
      )}
    </div>
  );
}
