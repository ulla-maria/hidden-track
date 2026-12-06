import type { Track, TrackDraft } from './types';

const TRACK_ID_RE =
  /(?:https?:\/\/)?(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?track\/|spotify:track:)([A-Za-z0-9]{22})[^\s]*/;

/** Returns the 22-char Spotify track id from a URL / URI, or null. */
export function extractSpotifyTrackId(input: string): string | null {
  return input.match(TRACK_ID_RE)?.[1] ?? null;
}

export const spotifyTrackUrl = (id: string) => `https://open.spotify.com/track/${id}`;
export const spotifyEmbedUrl = (id: string) => `https://open.spotify.com/embed/track/${id}`;

interface OEmbed {
  title?: string;
  thumbnail_url?: string;
  author_name?: string;
}

/**
 * Public, key-less oEmbed endpoint. It returns the song title and cover art.
 * (Spotify's oEmbed currently omits the artist; we use `author_name` if it ever appears.)
 */
export async function fetchSpotifyOEmbed(trackId: string): Promise<OEmbed> {
  const url = `https://open.spotify.com/oembed?url=${encodeURIComponent(spotifyTrackUrl(trackId))}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Spotify returned ${res.status}`);
  return (await res.json()) as OEmbed;
}

/** Splits "Artist - Title" (also accepts – and —). Without a separator, the whole text is the title. */
export function parseArtistTitle(text: string): { artist: string; title: string } {
  const clean = text.trim();
  const m = clean.match(/^(.*?)\s+[-–—]\s+(.*)$/);
  if (m) return { artist: m[1].trim(), title: m[2].trim() };
  return { artist: '', title: clean };
}

export interface ParsedLine {
  draft: TrackDraft;
  warning?: string;
}

/**
 * Parses one import line. Accepted formats:
 *   https://open.spotify.com/track/ID
 *   https://open.spotify.com/track/ID  Artist - Title   (text overrides the fetched data)
 *   Artist - Title
 */
export async function parseTrackLine(line: string): Promise<ParsedLine | null> {
  const text = line.trim();
  if (!text) return null;

  const spotifyId = extractSpotifyTrackId(text);
  if (!spotifyId) {
    const { artist, title } = parseArtistTitle(text);
    return {
      draft: { artist, title },
      warning: artist ? undefined : `No "Artist - Title" separator in "${text}" — add the artist manually.`,
    };
  }

  const rest = text.replace(TRACK_ID_RE, '').trim();
  const override = rest ? parseArtistTitle(rest) : null;
  const draft: TrackDraft = {
    artist: '',
    title: '',
    spotifyId,
    spotifyUrl: spotifyTrackUrl(spotifyId),
  };
  let warning: string | undefined;

  try {
    const o = await fetchSpotifyOEmbed(spotifyId);
    draft.title = o.title ?? '';
    draft.artist = o.author_name ?? '';
    if (o.thumbnail_url) draft.coverUrl = o.thumbnail_url;
  } catch (e) {
    warning = `Could not fetch Spotify data for ${spotifyId} (${(e as Error).message}).`;
  }

  if (override) {
    if (override.artist) {
      draft.artist = override.artist;
      draft.title = override.title || draft.title;
    } else if (draft.title) {
      draft.artist = override.title; // "URL Artist" → treat the text as artist
    } else {
      draft.title = override.title;
    }
  }
  if (!draft.title) draft.title = 'Unknown title';
  if (!draft.artist && !warning) warning = `"${draft.title}": Spotify doesn't share the artist name — add it manually.`;
  return { draft, warning };
}

export function trackLabel(t: Pick<Track, 'artist' | 'title'>): string {
  return t.artist ? `${t.artist} – ${t.title}` : t.title;
}
