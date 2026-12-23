// The weather for the signed-in player, and their weather settings: Lexicon's /api/weather.
// Everything shown comes from the server ready to display; nothing is worked out here.

import { getApiUrls } from './apiUrls';
import { authFetch } from './session';

/** Sends one request and returns the answer, or throws an Error whose message can be shown to a person. */
async function request(path, method = 'GET', body = undefined) {
  const response = await authFetch(`${getApiUrls().lexiconApiUrl}/api/weather${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer) {
    throw new Error((answer && answer.message) || 'Something went wrong on the server. Please try again.');
  }
  return answer;
}

/** { enabled, weather } — weather is the report, when the player has the weather turned on. */
export const getWeather = () => request('');

/** { enabled, location } — location holds placeName, latitude, longitude, units and followDeviceLocation. */
export const getWeatherSettings = () => request('/settings');

/** Saves a new place (latitude and longitude), and/or units ("IMPERIAL" or "METRIC"). Leave out what stays. */
export const saveWeatherSettings = ({ latitude, longitude, units }) =>
  request('/settings', 'PUT', { latitude, longitude, units });

export const turnWeatherOff = () => request('/settings', 'DELETE');
