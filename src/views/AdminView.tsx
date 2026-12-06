import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ExternalLink,
  KeyRound,
  ListMusic,
  Lock,
  LogOut,
  Pencil,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  Tv,
  Upload,
  UserX,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { Avatar, Badge, Button, Card, ConfirmDialog, Cover, Leaderboard, Logo, joinNames, Spinner, VoteBars, cx } from '../components/ui';
import {
  addTracks,
  deleteTrack,
  moveTrack,
  removePlayer,
  resetGame,
  setGameState,
  shuffleTracks,
  updateTrack,
} from '../lib/actions';
import { ADMIN_PIN, GAME_ID } from '../lib/firebase';
import { computeLeaderboard, computeTrackResult, lockedTracks, revealedTracks, songCopies } from '../lib/scoring';
import { extractSpotifyTrackId, fetchSpotifyOEmbed, parseTrackLine, spotifyEmbedUrl, spotifyTrackUrl, trackLabel } from '../lib/spotify';
import { useGame } from '../lib/useGame';
import type { GameData, Player, Track, TrackDraft } from '../lib/types';

const AUTH_KEY = `hidden-track:${GAME_ID}:admin`;

export function AdminView() {
  const [authed, setAuthed] = useState(() => Boolean(ADMIN_PIN) && sessionStorage.getItem(AUTH_KEY) === ADMIN_PIN);
  if (!authed) return <PinGate onOk={() => setAuthed(true)} />;
  return (
    <AdminPanel
      onLogout={() => {
        sessionStorage.removeItem(AUTH_KEY);
        setAuthed(false);
      }}
    />
  );
}

/* ---------- PIN ---------- */

function PinGate({ onOk }: { onOk: () => void }) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (ADMIN_PIN && pin === ADMIN_PIN) {
      sessionStorage.setItem(AUTH_KEY, pin);
      onOk();
    } else setErr(true);
  }

  return (
    <div className="mx-auto max-w-sm px-4 pt-24">
      <div className="flex justify-center">
        <Logo />
      </div>
      <Card className="mt-8 p-6">
        <h1 className="flex items-center gap-2 font-display text-xl font-bold">
          <KeyRound className="size-5 text-accent" /> Host access
        </h1>
        {!ADMIN_PIN ? (
          <p className="mt-3 text-sm text-muted">
            No admin PIN is configured. Set <code className="text-accent">VITE_ADMIN_PIN</code> in your <code>.env</code> (or GitHub
            secrets) and rebuild.
          </p>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-3">
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => (setPin(e.target.value), setErr(false))}
              placeholder="Enter PIN"
              className={cx('h-12 w-full rounded-xl border bg-panel-2 px-4 text-lg tracking-widest outline-none focus:border-accent', err ? 'border-bad' : 'border-line')}
            />
            {err && <p className="text-sm text-bad">Wrong PIN.</p>}
            <Button type="submit" className="w-full">
              Unlock
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}

/* ---------- Panel ---------- */

type Tab = 'setup' | 'live';

function AdminPanel({ onLogout }: { onLogout: () => void }) {
  const { data, error } = useGame();
  const [tab, setTab] = useState<Tab>('setup');
  const [tabTouched, setTabTouched] = useState(false);
  const activeTab: Tab = tabTouched ? tab : data && data.state.phase !== 'LOBBY' ? 'live' : tab;

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16">
      <header className="sticky top-0 z-20 -mx-4 border-b border-line/60 bg-ink/85 px-4 backdrop-blur">
        <div className="flex items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-3">
            <Logo size="sm" />
            <Badge tone="accent">Host</Badge>
          </div>
          <div className="flex items-center gap-1">
            <a href="#/screen" target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-xl px-3 text-sm text-muted hover:bg-white/5 hover:text-white">
              <Tv className="size-4" /> <span className="hidden sm:inline">Open TV screen</span>
            </a>
            <Button variant="ghost" size="sm" onClick={onLogout} aria-label="Log out">
              <LogOut className="size-4" />
            </Button>
          </div>
        </div>
        <nav className="flex gap-1">
          {(
            [
              ['setup', 'Setup', ListMusic],
              ['live', 'Live Control', Radio],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => (setTab(id), setTabTouched(true))}
              className={cx(
                'flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition',
                activeTab === id ? 'border-accent text-white' : 'border-transparent text-muted hover:text-white',
              )}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </nav>
      </header>

      <div className="pt-6">
        {error && <Card className="mb-4 p-4 text-bad">Database error: {error}</Card>}
        {!data ? <Spinner label="Loading game…" /> : activeTab === 'setup' ? <SetupTab data={data} /> : <LiveTab data={data} />}
      </div>
    </div>
  );
}

function Section({ title, icon, actions, children }: { title: string; icon?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <Card className="p-4 md:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          {icon}
          {title}
        </h2>
        {actions}
      </div>
      {children}
    </Card>
  );
}

/* =================== SETUP TAB =================== */

async function parseLines(text: string, onProgress?: (done: number, total: number) => void) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const drafts: TrackDraft[] = [];
  const warnings: string[] = [];
  const BATCH = 5;
  for (let i = 0; i < lines.length; i += BATCH) {
    const results = await Promise.all(lines.slice(i, i + BATCH).map(parseTrackLine));
    for (const r of results) {
      if (!r) continue;
      drafts.push(r.draft);
      if (r.warning) warnings.push(r.warning);
    }
    onProgress?.(Math.min(i + BATCH, lines.length), lines.length);
  }
  return { drafts, warnings };
}

function SetupTab({ data }: { data: GameData }) {
  const locked = data.state.phase !== 'LOBBY';
  return (
    <div className="space-y-6">
      {locked && (
        <Card className="border-accent/30 bg-accent/5 p-4 text-sm">
          <Lock className="mr-2 inline size-4 text-accent" />
          The game is running, so adding, deleting and reordering tracks is disabled. You can still fix typos. Use{' '}
          <strong>Reset Game</strong> in Live Control to go back to the lobby.
        </Card>
      )}
      <ImportSection data={data} disabled={locked} />
      <TrackListSection data={data} locked={locked} />
    </div>
  );
}

function ImportSection({ data, disabled }: { data: GameData; disabled: boolean }) {
  const [text, setText] = useState('');
  const [single, setSingle] = useState('');
  const [busy, setBusy] = useState<'bulk' | 'single' | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  async function run(source: string, kind: 'bulk' | 'single') {
    setBusy(kind);
    setWarnings([]);
    setMsg(null);
    try {
      const { drafts, warnings } = await parseLines(source, (d, t) => setProgress(`Fetching ${d} / ${t}…`));
      if (drafts.length) await addTracks(drafts, data.tracks);
      setWarnings(warnings);
      setMsg(`Added ${drafts.length} track${drafts.length === 1 ? '' : 's'}.`);
      if (kind === 'bulk') setText('');
      else setSingle('');
    } catch (e) {
      setWarnings([(e as Error).message]);
    } finally {
      setBusy(null);
      setProgress(null);
    }
  }

  const lineCount = text.split(/\r?\n/).filter((l) => l.trim()).length;

  return (
    <Section title="Add tracks" icon={<Upload className="size-5 text-accent" />}>
      <div className="grid gap-5 md:grid-cols-[1.4fr_1fr]">
        <div>
          <label className="mb-1 block text-sm text-muted">Bulk import — one track per line</label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={disabled}
            rows={7}
            placeholder={'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT\nhttps://open.spotify.com/track/… Artist - Title\nArtist - Title'}
            className="w-full rounded-xl border border-line bg-panel-2 p-3 font-mono text-sm outline-none focus:border-accent disabled:opacity-50"
          />
          <div className="mt-2 flex items-center gap-3">
            <Button onClick={() => run(text, 'bulk')} disabled={disabled || lineCount === 0} loading={busy === 'bulk'}>
              <Upload className="size-4" /> Import {lineCount > 0 ? `${lineCount} lines` : ''}
            </Button>
            {progress && <span className="text-sm text-muted">{progress}</span>}
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm text-muted">Add a single track</label>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (single.trim()) run(single, 'single');
            }}
            className="flex gap-2"
          >
            <input
              value={single}
              onChange={(e) => setSingle(e.target.value)}
              disabled={disabled}
              placeholder="Spotify URL or Artist - Title"
              className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-panel-2 px-3 outline-none focus:border-accent disabled:opacity-50"
            />
            <Button type="submit" disabled={disabled || !single.trim()} loading={busy === 'single'} aria-label="Add track">
              <Plus className="size-5" />
            </Button>
          </form>
          <div className="mt-4 space-y-1 text-xs text-muted">
            <p>• Spotify links fetch the song title and cover art automatically.</p>
            <p>• Spotify's public data doesn't include the artist — add it after the URL (<code>URL Artist - Title</code>) or edit the track below.</p>
            <p>• Not on Spotify? Just type <code>Artist - Title</code>.</p>
            <p>• Several guests picked the same song? Add it once per guest — each copy is claimed by one player, and a guess for any of them counts as correct.</p>
          </div>
        </div>
      </div>
      {msg && <p className="mt-4 text-sm text-good">{msg}</p>}
      {warnings.length > 0 && (
        <ul className="mt-2 space-y-1 rounded-xl bg-accent/5 p-3 text-sm text-accent">
          {warnings.map((w, i) => (
            <li key={i}>⚠ {w}</li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function TrackListSection({ data, locked }: { data: GameData; locked: boolean }) {
  const [toDelete, setToDelete] = useState<Track | null>(null);
  const [busy, setBusy] = useState(false);
  const claimed = data.tracks.filter((t) => t.claimedBy).length;

  return (
    <Section
      title={`Playlist (${data.tracks.length})`}
      icon={<ListMusic className="size-5 text-accent" />}
      actions={
        <div className="flex items-center gap-2">
          <Badge tone="good">{claimed} claimed</Badge>
          <Button variant="secondary" size="sm" disabled={locked || data.tracks.length < 2} onClick={() => shuffleTracks(data.tracks)}>
            <Shuffle className="size-4" /> Shuffle Playlist
          </Button>
        </div>
      }
    >
      {data.tracks.length === 0 ? (
        <p className="py-8 text-center text-muted">No tracks yet. Paste some Spotify links above.</p>
      ) : (
        <ol className="space-y-2">
          {data.tracks.map((t, i) => (
            <TrackRow
              key={t.id}
              track={t}
              index={i}
              total={data.tracks.length}
              copies={songCopies(t, data.tracks).length}
              locked={locked}
              onMove={(dir) => moveTrack(data.tracks, i, dir)}
              onDelete={() => setToDelete(t)}
            />
          ))}
        </ol>
      )}
      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete track?"
        body={
          <>
            <strong className="text-white">{toDelete && trackLabel(toDelete)}</strong> will be removed from the playlist
            {toDelete?.claimedBy ? ' and the player who claimed it will become a guesser.' : '.'}
          </>
        }
        confirmLabel="Delete"
        danger
        busy={busy}
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          setBusy(true);
          await deleteTrack(toDelete);
          setBusy(false);
          setToDelete(null);
        }}
      />
    </Section>
  );
}

function TrackRow({
  track,
  index,
  total,
  copies,
  locked,
  onMove,
  onDelete,
}: {
  track: Track;
  index: number;
  total: number;
  copies: number;
  locked: boolean;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [artist, setArtist] = useState(track.artist);
  const [title, setTitle] = useState(track.title);
  const [url, setUrl] = useState(track.spotifyUrl ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function startEdit() {
    setArtist(track.artist);
    setTitle(track.title);
    setUrl(track.spotifyUrl ?? '');
    setErr(null);
    setEditing(true);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const patch: Partial<TrackDraft> = { artist: artist.trim(), title: title.trim() || 'Unknown title' };
      const newId = url.trim() ? extractSpotifyTrackId(url) : null;
      if (url.trim() && !newId) throw new Error('That is not a valid Spotify track URL.');
      if (newId !== (track.spotifyId ?? null)) {
        if (newId) {
          patch.spotifyId = newId;
          patch.spotifyUrl = spotifyTrackUrl(newId);
          try {
            const o = await fetchSpotifyOEmbed(newId);
            patch.coverUrl = o.thumbnail_url;
            if (!title.trim() && o.title) patch.title = o.title;
          } catch {
            /* keep manual data */
          }
        } else {
          patch.spotifyId = undefined;
          patch.spotifyUrl = undefined;
          patch.coverUrl = undefined;
        }
      }
      await updateTrack(track.id, patch);
      setEditing(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    const input = 'h-10 w-full rounded-lg border border-line bg-panel-2 px-3 outline-none focus:border-accent';
    return (
      <li className="rounded-xl border border-accent/40 bg-panel-2/60 p-3">
        <form onSubmit={save} className="grid gap-2 sm:grid-cols-2">
          <input className={input} value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="Artist" />
          <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
          <input className={cx(input, 'sm:col-span-2')} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Spotify track URL (optional)" />
          {err && <p className="text-sm text-bad sm:col-span-2">{err}</p>}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>
              <X className="size-4" /> Cancel
            </Button>
            <Button type="submit" size="sm" loading={busy}>
              <Check className="size-4" /> Save
            </Button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-3 rounded-xl border border-line bg-panel-2/40 p-2">
      <span className="w-6 text-center font-display text-sm text-muted tabular-nums">{index + 1}</span>
      <Cover track={track} className="size-11 shrink-0 rounded-md" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{track.title}</p>
        <p className="flex items-center gap-2 truncate text-sm text-muted">
          {track.artist ? track.artist : <span className="text-accent">⚠ Add artist</span>}
          {track.spotifyId && <span className="text-xs text-good/80">● Spotify</span>}
          {copies > 1 && (
            <span className="text-xs text-accent" title="Several players submitted this song — add one copy per submitter">
              ×{copies} same song
            </span>
          )}
        </p>
      </div>
      {/* Claim status only — never the claimant's name (the host plays too). */}
      <Badge tone={track.claimedBy ? 'good' : 'neutral'} className="hidden sm:inline-flex">
        {track.claimedBy ? '🟢 Claimed' : '⚪ Open'}
      </Badge>
      <span className="sm:hidden">{track.claimedBy ? '🟢' : '⚪'}</span>
      <div className="flex items-center">
        <IconBtn label="Move up" disabled={locked || index === 0} onClick={() => onMove(-1)}>
          <ArrowUp className="size-4" />
        </IconBtn>
        <IconBtn label="Move down" disabled={locked || index === total - 1} onClick={() => onMove(1)}>
          <ArrowDown className="size-4" />
        </IconBtn>
        <IconBtn label="Edit" onClick={startEdit}>
          <Pencil className="size-4" />
        </IconBtn>
        <IconBtn label="Delete" disabled={locked} onClick={onDelete} danger>
          <Trash2 className="size-4" />
        </IconBtn>
      </div>
    </li>
  );
}

function IconBtn({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'flex size-9 items-center justify-center rounded-lg text-muted transition hover:bg-white/5 disabled:opacity-25 disabled:hover:bg-transparent',
        danger ? 'hover:text-bad' : 'hover:text-white',
      )}
    >
      {children}
    </button>
  );
}

/* =================== LIVE TAB =================== */

function LiveTab({ data }: { data: GameData }) {
  const { phase, currentIndex } = data.state;
  const previewTrack = data.tracks[phase === 'LOBBY' ? 0 : currentIndex];

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-6">
        <ControlPanel data={data} />
        {previewTrack && <NowPlaying data={data} track={previewTrack} />}
      </div>
      <div className="space-y-6">
        <PlayersSection data={data} />
        <DangerZone data={data} />
      </div>
    </div>
  );
}

const PHASE_LABEL: Record<GameData['state']['phase'], string> = {
  LOBBY: 'Lobby',
  VOTING_PHASE: 'Act 1 · Voting',
  REVEAL_PHASE: 'Act 2 · Reveal',
  FINISHED: 'Finished',
};

function ControlPanel({ data }: { data: GameData }) {
  const s = data.state;
  const n = data.tracks.length;
  const isLast = s.currentIndex >= n - 1;
  const track = data.tracks[s.currentIndex];
  const [busy, setBusy] = useState(false);

  const go = async (patch: Partial<GameData['state']>) => {
    setBusy(true);
    try {
      await setGameState(patch);
    } finally {
      setBusy(false);
    }
  };

  let primary: ReactNode = null;
  let secondary: ReactNode = null;

  if (s.phase === 'LOBBY') {
    primary = (
      <Button size="lg" className="w-full" disabled={n === 0} loading={busy} onClick={() => go({ phase: 'VOTING_PHASE', currentIndex: 0, trackStatus: 'IDLE', revealStep: 'REVEAL_VOTES', teaser: false })}>
        <Play className="size-5" /> Start game (Track 1)
      </Button>
    );
  } else if (s.phase === 'VOTING_PHASE') {
    if (s.trackStatus === 'IDLE')
      primary = (
        <Button size="lg" className="w-full" loading={busy} onClick={() => go({ trackStatus: 'VOTING', teaser: false })}>
          <Vote className="size-5" /> OPEN VOTING
        </Button>
      );
    else if (s.trackStatus === 'VOTING')
      primary = (
        <Button size="lg" className="w-full" loading={busy} onClick={() => go({ trackStatus: 'LOCKED' })}>
          <Lock className="size-5" /> LOCK VOTES
        </Button>
      );
    else if (!isLast)
      primary = (
        <Button size="lg" className="w-full" loading={busy} onClick={() => go({ currentIndex: s.currentIndex + 1, trackStatus: 'IDLE', teaser: false })}>
          NEXT TRACK <ChevronRight className="size-5" />
        </Button>
      );

    const allVoted = isLast && s.trackStatus === 'LOCKED';
    secondary = (
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant={s.teaser ? 'primary' : 'secondary'} onClick={() => go({ teaser: !s.teaser })} disabled={busy}>
          {s.teaser ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          {s.teaser ? 'HIDE LEADERBOARD TEASER' : 'SHOW LEADERBOARD TEASER'}
        </Button>
        <Button
          variant={allVoted ? 'good' : 'secondary'}
          disabled={!allVoted || busy}
          title={allVoted ? undefined : 'Available after the last track is locked'}
          onClick={() => go({ phase: 'REVEAL_PHASE', currentIndex: 0, revealStep: 'REVEAL_VOTES', teaser: false })}
        >
          <Sparkles className="size-4" /> START REVEAL PHASE
        </Button>
      </div>
    );
  } else if (s.phase === 'REVEAL_PHASE') {
    primary =
      s.revealStep === 'REVEAL_VOTES' ? (
        <Button size="lg" className="w-full" loading={busy} onClick={() => go({ revealStep: 'REVEAL_OWNER' })}>
          <Eye className="size-5" /> REVEAL OWNER
        </Button>
      ) : isLast ? (
        <Button size="lg" variant="good" className="w-full" loading={busy} onClick={() => go({ phase: 'FINISHED' })}>
          <Trophy className="size-5" /> SHOW FINAL PODIUM
        </Button>
      ) : (
        <Button size="lg" className="w-full" loading={busy} onClick={() => go({ currentIndex: s.currentIndex + 1, revealStep: 'REVEAL_VOTES' })}>
          NEXT TRACK <ChevronRight className="size-5" />
        </Button>
      );
    secondary = (
      <Button variant="secondary" className="w-full" disabled={s.currentIndex === 0 || busy} onClick={() => go({ currentIndex: s.currentIndex - 1, revealStep: 'REVEAL_OWNER' })}>
        <ChevronLeft className="size-4" /> PREVIOUS TRACK
      </Button>
    );
  } else {
    primary = <p className="py-3 text-center text-lg font-semibold text-good">🏆 The game is finished — the podium is on the TV screen.</p>;
    secondary = (
      <Button variant="secondary" className="w-full" onClick={() => go({ phase: 'REVEAL_PHASE', currentIndex: Math.max(0, n - 1), revealStep: 'REVEAL_OWNER' })}>
        <ChevronLeft className="size-4" /> Back to last reveal
      </Button>
    );
  }

  const voteCount = track ? Object.keys(data.votes[track.id] ?? {}).filter((id) => data.players.some((p) => p.id === id)).length : 0;

  return (
    <Section title="Game control" icon={<Radio className="size-5 text-accent" />} actions={<Badge tone="accent">{PHASE_LABEL[s.phase]}</Badge>}>
      {s.phase !== 'LOBBY' && s.phase !== 'FINISHED' && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <Badge>
            Track {s.currentIndex + 1} / {n}
          </Badge>
          {s.phase === 'VOTING_PHASE' && <Badge tone={s.trackStatus === 'VOTING' ? 'accent' : s.trackStatus === 'LOCKED' ? 'good' : 'neutral'}>{s.trackStatus}</Badge>}
          {s.phase === 'REVEAL_PHASE' && <Badge tone="accent">{s.revealStep}</Badge>}
          {s.teaser && <Badge tone="accent">Teaser visible</Badge>}
        </div>
      )}
      {s.phase === 'VOTING_PHASE' && s.trackStatus !== 'IDLE' && (
        <div className="mb-4">
          <p className="font-display text-3xl font-bold tabular-nums">
            {voteCount} <span className="text-muted">/ {data.players.length}</span>
            <span className="ml-2 text-base font-normal text-muted">votes submitted</span>
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/5">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(voteCount / Math.max(1, data.players.length)) * 100}%` }} />
          </div>
        </div>
      )}
      <div className="space-y-3">
        {primary}
        {secondary}
      </div>
      {s.phase === 'VOTING_PHASE' && s.teaser && <TeaserPreview data={data} />}
      {s.phase === 'REVEAL_PHASE' && track && <RevealPreview data={data} track={track} />}
    </Section>
  );
}

function TeaserPreview({ data }: { data: GameData }) {
  const standings = useMemo(() => computeLeaderboard(data, lockedTracks(data)), [data]);
  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="mb-2 text-sm text-muted">Teaser (top 5) shown on all screens:</p>
      <Leaderboard standings={standings} limit={5} />
    </div>
  );
}

/** Admin is a contestant too: the owner appears here only once REVEAL_OWNER is active. */
function RevealPreview({ data, track }: { data: GameData; track: Track }) {
  const result = useMemo(() => computeTrackResult(track, data), [track, data]);
  const standings = useMemo(() => computeLeaderboard(data, revealedTracks(data)), [data]);
  const revealed = data.state.revealStep === 'REVEAL_OWNER';
  return (
    <div className="mt-5 space-y-4 border-t border-line pt-4">
      <VoteBars distribution={result.distribution} ownerIds={revealed ? result.owners.map((p) => p.id) : null} />
      {revealed && (
        <p className="text-sm">
          {result.owners.length > 1 ? 'Owners' : 'Owner'}:{' '}
          <strong className="text-accent">{result.owners.length ? joinNames(result.owners) : 'Unclaimed'}</strong>
          {result.ownerBonus && result.owner && ` · +1 deception bonus for ${result.owner.name}`}
        </p>
      )}
      <div>
        <p className="mb-2 text-sm text-muted">Leaderboard (revealed tracks)</p>
        <Leaderboard standings={standings} limit={5} />
      </div>
    </div>
  );
}

function NowPlaying({ data, track }: { data: GameData; track: Track }) {
  return (
    <Section title={data.state.phase === 'LOBBY' ? 'First track (preview)' : 'Now playing'} icon={<Play className="size-5 text-accent" />}>
      <div className="flex items-center gap-4">
        <Cover track={track} className="size-20 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-xl font-bold">{track.title}</p>
          <p className="truncate text-muted">{track.artist || 'Unknown artist'}</p>
        </div>
      </div>
      {track.spotifyId ? (
        <>
          <iframe
            key={track.spotifyId}
            title="Spotify player"
            src={spotifyEmbedUrl(track.spotifyId)}
            className="mt-4 h-[152px] w-full rounded-xl border-0"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
          />
          <a
            href={track.spotifyUrl ?? spotifyTrackUrl(track.spotifyId)}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1db954] font-semibold text-black transition hover:brightness-110"
          >
            <ExternalLink className="size-4" /> Open in Spotify
          </a>
        </>
      ) : (
        <p className="mt-4 rounded-xl bg-white/5 p-3 text-sm text-muted">No Spotify link for this track — play it from your own source.</p>
      )}
    </Section>
  );
}

function PlayersSection({ data }: { data: GameData }) {
  const [target, setTarget] = useState<Player | null>(null);
  const [busy, setBusy] = useState(false);
  const { phase, currentIndex, trackStatus } = data.state;
  const track = data.tracks[currentIndex];
  const showVotes = phase === 'VOTING_PHASE' && trackStatus !== 'IDLE' && track;

  return (
    <Section title={`Players (${data.players.length})`} icon={<Users className="size-5 text-accent" />}>
      {data.players.length === 0 ? (
        <p className="py-6 text-center text-muted">Nobody has joined yet.</p>
      ) : (
        <ul className="scrollbar-thin max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
          {data.players.map((p) => {
            const voted = showVotes && Boolean(data.votes[track.id]?.[p.id]);
            return (
              <li key={p.id} className="flex items-center gap-3 rounded-xl bg-panel-2/50 px-2 py-1.5">
                <Avatar player={p} className="size-8 text-sm" />
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                {showVotes && (voted ? <Badge tone="good">✔ voted</Badge> : <Badge>waiting</Badge>)}
                <IconBtn label="Remove Player" onClick={() => setTarget(p)} danger>
                  <UserX className="size-4" />
                </IconBtn>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={Boolean(target)}
        title={`Remove ${target?.name}?`}
        body="Their profile and votes are deleted and any track they claimed is released. Use this to clean up accidental duplicates."
        confirmLabel="Remove Player"
        danger
        busy={busy}
        onCancel={() => setTarget(null)}
        onConfirm={async () => {
          if (!target) return;
          setBusy(true);
          await removePlayer(target, data.tracks);
          setBusy(false);
          setTarget(null);
        }}
      />
    </Section>
  );
}

function DangerZone({ data }: { data: GameData }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Section title="Danger zone" icon={<RotateCcw className="size-5 text-bad" />}>
      <p className="mb-3 text-sm text-muted">Clears all players, votes and claims and returns to the lobby. The playlist is kept.</p>
      <Button variant="danger" className="w-full" onClick={() => setOpen(true)}>
        <RotateCcw className="size-4" /> Reset Game (Keep Tracks)
      </Button>
      <ConfirmDialog
        open={open}
        title="Reset the game?"
        body="All players, votes and track claims are permanently deleted. Everyone will need to join again. Tracks stay in the playlist."
        confirmLabel="Yes, reset"
        danger
        busy={busy}
        onCancel={() => setOpen(false)}
        onConfirm={async () => {
          setBusy(true);
          await resetGame(data.tracks);
          setBusy(false);
          setOpen(false);
        }}
      />
    </Section>
  );
}
