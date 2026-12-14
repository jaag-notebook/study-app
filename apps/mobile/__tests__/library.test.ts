import {
  addVideoErrorMessage,
  displayTitle,
  needsPolling,
  statusLabel,
} from '../src/lib/library';

describe('needsPolling', () => {
  it('is true while any video is queued or processing', () => {
    expect(needsPolling([{ status: 'done' }, { status: 'processing' }])).toBe(true);
    expect(needsPolling([{ status: 'queued' }])).toBe(true);
  });

  it('is false when everything is finished or the list is empty', () => {
    expect(needsPolling([{ status: 'done' }, { status: 'failed' }])).toBe(false);
    expect(needsPolling([])).toBe(false);
  });
});

describe('statusLabel', () => {
  it('has a label for every status', () => {
    expect(statusLabel('queued')).toBe('Queued');
    expect(statusLabel('processing')).toBe('Processing…');
    expect(statusLabel('done')).toBe('Ready');
    expect(statusLabel('failed')).toBe('Failed');
  });
});

describe('displayTitle', () => {
  it('uses the title when there is one', () => {
    expect(displayTitle({ title: 'System design', youtube_id: 'abc' })).toBe('System design');
  });

  it('falls back to the video id while the title is unknown', () => {
    expect(displayTitle({ title: null, youtube_id: 'abc' })).toBe('YouTube video abc');
    expect(displayTitle({ title: '   ', youtube_id: 'abc' })).toBe('YouTube video abc');
  });
});

describe('addVideoErrorMessage', () => {
  it("prefers the server's message", () => {
    expect(addVideoErrorMessage(409, { error: "You've already added this video" })).toBe(
      "You've already added this video",
    );
  });

  it('asks to sign in again on 401, whatever the body says', () => {
    expect(addVideoErrorMessage(401, { error: 'Invalid JWT' })).toBe(
      'Your session expired. Please sign in again.',
    );
  });

  it('falls back by status code when the body has no message', () => {
    expect(addVideoErrorMessage(400, null)).toBe("That isn't a YouTube video link.");
    expect(addVideoErrorMessage(409, 'oops')).toBe("You've already added this video.");
    expect(addVideoErrorMessage(500, {})).toBe(
      'Something went wrong adding the video. Please try again.',
    );
    expect(addVideoErrorMessage(undefined, undefined)).toBe(
      'Something went wrong adding the video. Please try again.',
    );
  });
});
