// Pure helpers for the Library screen (no React, no network) so they're easy to test.

export type SourceStatus = 'queued' | 'processing' | 'done' | 'failed';

export interface Source {
  id: string;
  url: string;
  youtube_id: string;
  title: string | null;
  status: SourceStatus;
  error: string | null;
  created_at: string;
}

/** Keep refreshing the list while any video is still being worked on. */
export function needsPolling(sources: Pick<Source, 'status'>[]): boolean {
  return sources.some((s) => s.status === 'queued' || s.status === 'processing');
}

export function statusLabel(status: SourceStatus): string {
  switch (status) {
    case 'queued':
      return 'Queued';
    case 'processing':
      return 'Processing…';
    case 'done':
      return 'Ready';
    case 'failed':
      return 'Failed';
  }
}

/** What to show while the title isn't known yet (Gemini fills it in). */
export function displayTitle(source: Pick<Source, 'title' | 'youtube_id'>): string {
  return source.title?.trim() || `YouTube video ${source.youtube_id}`;
}

/**
 * Turns an error reply from the ingest-video function into a message for the user.
 * The function replies with { error: "..." } and a status code.
 */
export function addVideoErrorMessage(status: number | undefined, body: unknown): string {
  const serverMessage =
    typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
      ? body.error
      : null;

  if (status === 401) return 'Your session expired. Please sign in again.';
  if (serverMessage) return serverMessage;
  if (status === 400) return "That isn't a YouTube video link.";
  if (status === 409) return "You've already added this video.";
  return 'Something went wrong adding the video. Please try again.';
}
