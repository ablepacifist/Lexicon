import { useContext, useEffect } from 'react';
import { UserContext } from '../context/UserContext';
import { PERMISSION_MANAGE_LIGHTS, reportPlayback } from '../utils/lightsApi';
import { hasPermission } from '../utils/sessionUser';

const REPORT_EVERY_MS = 10000;
/** Tells this tab apart from the player's other tabs and phones. */
const DEVICE = `web-${Math.random().toString(36).slice(2)}`;

/**
 * Tells Lexicon what the <audio> or <video> in `mediaRef` is playing, so the lights can follow it. Only for players
 * who may manage the lights; nobody else sends anything.
 */
export default function useLightPlayback(mediaRef, mediaId) {
  const { user } = useContext(UserContext);
  const mayManageLights = hasPermission(user, PERMISSION_MANAGE_LIGHTS);

  useEffect(() => {
    const element = mediaRef.current;
    if (!element || !mediaId || !mayManageLights) return undefined;
    let playing = false;
    const report = (nowPlaying) => {
      if (!nowPlaying && !playing) return;
      playing = nowPlaying;
      reportPlayback({ device: DEVICE, mediaId, positionSeconds: element.currentTime || 0, playing });
    };
    const started = () => report(true);
    const stopped = () => report(false);
    const jumped = () => { if (playing) report(true); };
    const listeners = { playing: started, seeked: jumped, pause: stopped, waiting: stopped, ended: stopped };
    Object.entries(listeners).forEach(([event, listener]) => element.addEventListener(event, listener));
    if (!element.paused && element.readyState > 2) started();
    const timer = setInterval(jumped, REPORT_EVERY_MS);
    return () => {
      clearInterval(timer);
      Object.entries(listeners).forEach(([event, listener]) => element.removeEventListener(event, listener));
      stopped();
    };
  }, [mediaRef, mediaId, mayManageLights]);
}
