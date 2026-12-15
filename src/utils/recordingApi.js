// Long recordings made by Lexi (D&D sessions first) and their summaries: Lexicon's /api/recordings.

import { getApiUrls } from './apiUrls';
import { authFetch } from './session';

/** The kinds of recording, named as in Lexicon's RecordingType. */
export const DND_SESSION = 'DND_SESSION';

/** Sends one request and returns the answer, or throws an Error whose message can be shown to a person. */
async function request(path, method = 'GET', body = undefined) {
  const response = await authFetch(`${getApiUrls().lexiconApiUrl}/api/recordings${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer) {
    const reason = response.status < 500 && answer && answer.message;
    throw new Error(reason || 'Something went wrong on the server. Please try again.');
  }
  return answer;
}

const pathOf = (recordingId) => `/${encodeURIComponent(recordingId)}`;

export const listRecordings = (type) => request(`?type=${encodeURIComponent(type)}`);
export const getRecording = (recordingId) => request(pathOf(recordingId));
export const getTranscript = (recordingId) => request(`${pathOf(recordingId)}/transcript`);
export const updateRecording = (recordingId, title, summary) => request(pathOf(recordingId), 'PUT', { title, summary });
export const deleteRecording = (recordingId) => request(pathOf(recordingId), 'DELETE');
export const requestNewSummary = (recordingId) => request(`${pathOf(recordingId)}/request-summary`, 'POST');
export const saveVocabulary = (type, vocabulary) => request('/vocabulary', 'PUT', { type, vocabulary });
