import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Crown, Disc3, LoaderCircle, Trophy, WifiOff } from 'lucide-react';
import { firebaseInitError } from '../lib/firebase';
import type { Standing } from '../lib/scoring';
import type { Player, Track } from '../lib/types';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

/* ---------- Buttons & surfaces ---------- */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'good';
const variants: Record<Variant, string> = {
  primary: 'bg-accent text-ink hover:bg-accent-strong shadow-[0_8px_30px_-10px_rgb(245_185_66/0.6)]',
  secondary: 'bg-panel-2 text-white border border-line hover:border-white/30',
  ghost: 'text-muted hover:text-white hover:bg-white/5',
  danger: 'bg-bad/15 text-bad border border-bad/40 hover:bg-bad/25',
  good: 'bg-good text-ink hover:brightness-110',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  loading,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean }) {
  const sizes = { sm: 'h-9 px-3 text-sm', md: 'h-11 px-4', lg: 'h-14 px-6 text-lg' };
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition select-none',
        'disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-accent',
        sizes[size],
        variants[variant],
        className,
      )}
    >
      {loading && <LoaderCircle className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('rounded-2xl border border-line bg-panel/80 backdrop-blur', className)}>{children}</div>;
}

export function Badge({ tone = 'neutral', children, className }: { tone?: 'neutral' | 'accent' | 'good' | 'bad'; children: ReactNode; className?: string }) {
  const tones = {
    neutral: 'bg-white/5 text-muted border-line',
    accent: 'bg-accent/10 text-accent border-accent/30',
    good: 'bg-good/10 text-good border-good/30',
    bad: 'bg-bad/10 text-bad border-bad/30',
  };
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap', tones[tone], className)}>
      {children}
    </span>
  );
}

export function Logo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const s = { sm: 'text-lg', md: 'text-2xl', lg: 'text-5xl md:text-7xl' }[size];
  const icon = { sm: 'size-5', md: 'size-7', lg: 'size-12 md:size-16' }[size];
  return (
    <div className={cx('flex items-center gap-2 font-display font-bold tracking-tight', s)}>
      <Disc3 className={cx(icon, 'text-accent')} />
      <span>
        Hidden<span className="text-accent">Track</span>
      </span>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20 text-muted">
      <LoaderCircle className="size-8 animate-spin text-accent" />
      {label && <p>{label}</p>}
    </div>
  );
}

export function ConnectionPill({ connected }: { connected: boolean }) {
  // Only show after a short grace period: Firebase reports "disconnected" briefly on every page load.
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (connected) return setShow(false);
    const t = setTimeout(() => setShow(true), 2500);
    return () => clearTimeout(t);
  }, [connected]);
  if (!show) return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full border border-bad/40 bg-ink/90 px-4 py-2 text-sm text-bad shadow-lg">
      <WifiOff className="mr-2 inline size-4" />
      Reconnecting…
    </div>
  );
}

/* ---------- Music bits ---------- */

/** Album cover, or a vinyl record placeholder when no artwork exists. */
export function Cover({ track, className, spin }: { track?: Pick<Track, 'coverUrl' | 'title'> | null; className?: string; spin?: boolean }) {
  if (track?.coverUrl) {
    return (
      <img
        src={track.coverUrl}
        alt={track.title}
        className={cx('aspect-square rounded-xl object-cover shadow-2xl shadow-black/60 ring-1 ring-white/10', className)}
      />
    );
  }
  return <Vinyl className={className} spin={spin} />;
}

export function Vinyl({ className, spin, label }: { className?: string; spin?: boolean; label?: string }) {
  return (
    <div className={cx('vinyl relative aspect-square rounded-full', spin && 'animate-spin-slow', className)}>
      <div className="vinyl-shine absolute inset-0 rounded-full" />
      <div className="absolute inset-[34%] flex items-center justify-center rounded-full bg-accent text-ink">
        {label ? <span className="font-display text-xs font-bold">{label}</span> : <span className="size-[14%] rounded-full bg-ink" />}
      </div>
    </div>
  );
}

/** Cover art with a vinyl record peeking out from behind. */
export function RecordSleeve({ track, spin, className }: { track: Track; spin?: boolean; className?: string }) {
  if (!track.coverUrl) return <Vinyl spin={spin} className={className} />;
  return (
    <div className={cx('relative aspect-square', className)}>
      <Vinyl spin={spin} className="absolute inset-y-[4%] right-0 w-[92%] translate-x-[14%]" />
      <Cover track={track} className="relative z-10 w-[92%]" spin={spin} />
    </div>
  );
}

export function TrackTitle({ track, size = 'md', className }: { track: Track; size?: 'md' | 'lg' | 'xl'; className?: string }) {
  const t = { md: 'text-xl', lg: 'text-2xl md:text-3xl', xl: 'text-4xl md:text-6xl' }[size];
  const a = { md: 'text-base', lg: 'text-lg md:text-xl', xl: 'text-2xl md:text-4xl' }[size];
  return (
    <div className={cx('min-w-0', className)}>
      <div className={cx('font-display font-bold leading-tight text-balance', t)}>{track.title}</div>
      <div className={cx('mt-1 text-muted', a)}>{track.artist || 'Unknown artist'}</div>
    </div>
  );
}

/** "Ann", "Ann & Bob", "Ann, Bob & Cat" */
export function joinNames(players: Pick<Player, 'name'>[]): string {
  const n = players.map((p) => p.name);
  return n.length <= 1 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} & ${n[n.length - 1]}`;
}

export function Avatar({ player, className }: { player: Pick<Player, 'name'>; className?: string }) {
  const hue = [...player.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <span
      className={cx('inline-flex shrink-0 items-center justify-center rounded-full font-bold text-ink', className ?? 'size-9 text-sm')}
      style={{ background: `hsl(${hue} 70% 72%)` }}
    >
      {player.name.trim().slice(0, 1).toUpperCase() || '?'}
    </span>
  );
}

/* ---------- Leaderboard & votes ---------- */

export function Leaderboard({
  standings,
  limit,
  highlightId,
  big,
}: {
  standings: Standing[];
  limit?: number;
  highlightId?: string;
  big?: boolean;
}) {
  const rows = limit ? standings.filter((s, i) => i < limit || s.player.id === highlightId) : standings;
  if (rows.length === 0) return <p className="text-center text-muted">No players yet.</p>;
  return (
    <ol className="space-y-2">
      {rows.map((s, i) => (
        <li
          key={s.player.id}
          style={{ animationDelay: `${i * 60}ms` }}
          className={cx(
            'flex animate-fade-up items-center gap-3 rounded-xl border px-3',
            big ? 'py-3 text-xl md:text-2xl' : 'py-2',
            s.player.id === highlightId ? 'border-accent/50 bg-accent/10' : 'border-line bg-panel-2/60',
          )}
        >
          <span className={cx('w-8 text-center font-display font-bold', s.rank === 1 ? 'text-accent' : 'text-muted')}>
            {s.rank === 1 ? <Crown className="mx-auto size-5" /> : s.rank}
          </span>
          <Avatar player={s.player} className={big ? 'size-11 text-lg' : undefined} />
          <span className="min-w-0 flex-1 truncate font-medium">{s.player.name}</span>
          <span className="font-display font-bold tabular-nums">
            {s.score}
            <span className="ml-1 text-sm font-normal text-muted">pts</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function VoteBars({
  distribution,
  ownerIds,
  big,
}: {
  distribution: { player: Player; count: number }[];
  /** Highlighted once the owner(s) are revealed; null/undefined keeps them hidden. */
  ownerIds?: string[] | null;
  big?: boolean;
}) {
  const max = Math.max(1, ...distribution.map((d) => d.count));
  return (
    <ul className="space-y-2">
      {distribution.map(({ player, count }, i) => {
        const isOwner = Boolean(ownerIds?.includes(player.id));
        return (
          <li key={player.id} className="flex items-center gap-3" style={{ animationDelay: `${i * 50}ms` }}>
            <span className={cx('w-28 truncate text-right md:w-40', big && 'text-lg md:text-xl', isOwner ? 'font-bold text-accent' : 'text-white/90')}>
              {player.name}
            </span>
            <div className={cx('relative flex-1 overflow-hidden rounded-lg bg-white/5', big ? 'h-9' : 'h-7')}>
              <div
                className={cx(
                  'h-full rounded-lg transition-all duration-700 ease-out',
                  isOwner ? 'bg-accent' : ownerIds ? 'bg-white/15' : 'bg-white/30',
                )}
                style={{ width: `${(count / max) * 100}%` }}
              />
              {isOwner && <Trophy className="absolute top-1/2 right-2 size-4 -translate-y-1/2 text-accent" />}
            </div>
            <span className={cx('w-8 font-display font-bold tabular-nums', big && 'text-xl')}>{count}</span>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- Modal ---------- */

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = 'Confirm',
  danger,
  onConfirm,
  onCancel,
  busy,
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center" onClick={onCancel}>
      <div role="dialog" aria-modal="true" className="w-full max-w-md animate-fade-up rounded-2xl border border-line bg-panel p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-display text-xl font-bold">{title}</h2>
        <div className="mt-2 text-muted">{body}</div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function SetupNotice() {
  return (
    <div className="mx-auto max-w-lg p-6 pt-16 text-center">
      <Logo size="md" />
      <Card className="mt-8 p-6 text-left">
        <h1 className="font-display text-xl font-bold">Firebase isn't configured yet</h1>
        <p className="mt-2 text-muted">
          Copy <code className="text-accent">.env.example</code> to <code className="text-accent">.env</code>, fill in your Firebase web app
          config, and restart the dev server. See the README for step-by-step instructions.
        </p>
        {firebaseInitError && <p className="mt-3 rounded-lg bg-bad/10 p-3 text-sm text-bad">{firebaseInitError}</p>}
      </Card>
    </div>
  );
}
