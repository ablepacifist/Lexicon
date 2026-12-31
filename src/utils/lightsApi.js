// The smart lights: Lexicon's /api/lights. The server only answers players who may manage the lights.

import { getApiUrls } from './apiUrls';
import { authFetch } from './session';

const RECONNECT_MS = 5000;

export const PERMISSION_MANAGE_LIGHTS = 'MANAGE_LIGHTS';
/** The group that is every light. */
export const ALL_LIGHTS = 'all';

const lightsUrl = (path) => `${getApiUrls().lexiconApiUrl}/api/lights${path}`;

/** Sends one request and returns the answer, or throws an Error whose message can be shown to a person. */
async function request(path, method = 'GET', body = undefined) {
  let response;
  try {
    response = await authFetch(lightsUrl(path), {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Can't reach the server. Check your connection.");
  }
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer) {
    throw new Error((answer && answer.message) || 'Something went wrong on the server. Please try again.');
  }
  return answer;
}

/**
 * { hubConnected, lights, groups, scenes, syncDevices, show }
 *
 * A scene has either `colors` to move through or `savedLights`. `show` is what moves the lights now and is missing when
 * nothing does.
 *
 * Each of `syncDevices` is something the lights can sync to: { id, name, mode, available, playing }. `mode` is what
 * startShow wants for it, and `playing` the title of what it plays, or null.
 */
export const getLights = () => request('');

/**
 * Changes one light. `change` holds any of on, brightness (1-100), hue (0-360) with saturation (0-100),
 * or colorTemperatureKelvin; what is left out stays as it is.
 */
export const setLight = (lightId, change) => request(`/devices/${lightId}/state`, 'PUT', change);

/** The same for every light in a group; the group "all" is every light. The answer lists the lights it `skipped`. */
export const setGroup = (groupName, change) => request(`/groups/${encodeURIComponent(groupName)}/state`, 'PUT', change);

export const updateLight = (lightId, { name, groupName }) => request(`/devices/${lightId}`, 'PUT', { name, groupName });

export const removeLight = (lightId) => request(`/devices/${lightId}`, 'DELETE');

/** Adds a scene, or changes the one with this id. Without `colors` it is how the lights are now. */
export const saveScene = (sceneId, { name, colors, secondsPerColor }) => (sceneId === undefined
  ? request('/scenes', 'POST', { name, colors, secondsPerColor })
  : request(`/scenes/${sceneId}`, 'PUT', { name, colors, secondsPerColor }));

export const deleteScene = (sceneId) => request(`/scenes/${sceneId}`, 'DELETE');

/** Puts the lights back to a saved look. */
export const applyScene = (sceneId) => request(`/scenes/${sceneId}/apply`, 'POST');

/**
 * Starts lights that move by themselves, or changes how they do. `mode` is SCENE with a `sceneId`, or the mode of a sync
 * device with its `deviceId`. A browser that starts it for itself adds its `deviceName`. A brightness, speed or timing
 * that is left out is the usual one.
 */
export const startShow = (settings) => request('/show', 'PUT', settings);

/** Stops them, and the lights go back to how they were. */
export const stopShow = () => request('/show', 'DELETE');

/** Says what this browser is playing. Playing goes on whether or not the lights heard about it. */
export const reportPlayback = (playback) => request('/playback', 'POST', playback).catch(() => null);

/** Lets a new bulb join for a few minutes: { seconds, message }. */
export const allowPairing = () => request('/pairing', 'POST');

/** Calls onUpdate with what getLights answers, now and on every change. Returns a function that stops it. */
export function watchLights(onUpdate) {
  if (typeof EventSource === 'undefined') return () => {};
  let source;
  let reconnectTimer;
  const open = () => {
    source = new EventSource(lightsUrl('/updates'), { withCredentials: true });
    source.addEventListener('lights', (event) => onUpdate(JSON.parse(event.data)));
    source.onerror = () => {
      // The browser reconnects by itself, except after an error page, which is what a restarting server answers with
      if (source.readyState === EventSource.CLOSED) reconnectTimer = setTimeout(open, RECONNECT_MS);
    };
  };
  open();
  return () => {
    clearTimeout(reconnectTimer);
    source.close();
  };
}
