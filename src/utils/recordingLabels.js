// How a recording's time and status read on the page.

const STATUS_LABELS = {
  RECORDING: 'Recording now',
  PAUSED: 'Paused',
  AWAITING_SUMMARY: 'Waiting for its summary',
  SUMMARIZED: 'Summary ready',
};

export function recordingStatusLabel(recording) {
  if (recording.summaryError) return 'No summary';
  return STATUS_LABELS[recording.status] || recording.status;
}

/** "Tuesday, December 15, 2026 · 3 h 5 min"; the length is left out while it is still going. */
export function recordingTimeLabel({ startedAt, endedAt }) {
  const start = new Date(startedAt);
  const day = start.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  if (!endedAt) return day;
  const totalMinutes = Math.max(1, Math.round((new Date(endedAt) - start) / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const length = [hours > 0 && `${hours} h`, minutes > 0 && `${minutes} min`].filter(Boolean).join(' ');
  return `${day} · ${length}`;
}

/** A position in the recording as h:mm:ss. */
export function positionLabel(secondsFromStart) {
  const hours = Math.floor(secondsFromStart / 3600);
  const minutes = String(Math.floor(secondsFromStart / 60) % 60).padStart(2, '0');
  const seconds = String(secondsFromStart % 60).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}
