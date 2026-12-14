// Pure helpers for YouTube links. No network, so they're easy to unit-test.

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
]);

/**
 * Extracts the 11-character video ID from a YouTube link, or returns null.
 * Accepts watch?v=, youtu.be/, /shorts/, /embed/ and /live/ links.
 */
export function parseYouTubeId(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  const host = url.hostname.toLowerCase();
  let candidate: string | null = null;

  if (host === "youtu.be") {
    candidate = url.pathname.split("/")[1] ?? null;
  } else if (YOUTUBE_HOSTS.has(host)) {
    if (url.pathname === "/watch") {
      candidate = url.searchParams.get("v");
    } else {
      const [, kind, id] = url.pathname.split("/");
      if (kind === "shorts" || kind === "embed" || kind === "live") {
        candidate = id ?? null;
      }
    }
  }

  return candidate && VIDEO_ID.test(candidate) ? candidate : null;
}

/** The one URL format we store and send to Gemini. */
export function canonicalYouTubeUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}
