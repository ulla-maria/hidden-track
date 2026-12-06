import type { ReactNode } from 'react';
import { Check, Headphones } from 'lucide-react';
import type { Track } from '../lib/types';
import { Cover, cx } from './ui';

/** Track claim selector. `null` = guesser only. */
export function TrackPicker({
  tracks,
  value,
  onChange,
  myId,
}: {
  tracks: Track[];
  value: string | null;
  onChange: (id: string | null) => void;
  myId?: string;
}) {
  return (
    <div role="radiogroup" className="scrollbar-thin max-h-[50vh] space-y-2 overflow-y-auto pr-1">
      <Option selected={value === null} onClick={() => onChange(null)}>
        <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-white/5">
          <Headphones className="size-6 text-muted" />
        </span>
        <span className="min-w-0 flex-1 font-medium">I didn't submit a track (joining as a guesser only)</span>
      </Option>
      {tracks.map((t) => {
        const claimed = Boolean(t.claimedBy && t.claimedBy !== myId);
        return (
          <Option key={t.id} selected={value === t.id} disabled={claimed} onClick={() => onChange(t.id)}>
            <Cover track={t} className="size-12 shrink-0 rounded-lg" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{t.title}</span>
              <span className="block truncate text-sm text-muted">
                {t.artist || 'Unknown artist'}
                {claimed && <span className="ml-1 text-bad/80">(Claimed)</span>}
              </span>
            </span>
          </Option>
        );
      })}
    </div>
  );
}

function Option({
  selected,
  disabled,
  onClick,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'flex w-full items-center gap-3 rounded-xl border p-2 text-left transition',
        selected ? 'border-accent bg-accent/10' : 'border-line bg-panel-2/60 hover:border-white/25',
        disabled && 'cursor-not-allowed opacity-40 hover:border-line',
      )}
    >
      {children}
      <span className={cx('flex size-6 shrink-0 items-center justify-center rounded-full border', selected ? 'border-accent bg-accent text-ink' : 'border-line')}>
        {selected && <Check className="size-4" />}
      </span>
    </button>
  );
}
