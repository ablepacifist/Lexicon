import React from 'react';
import { BrightnessSlider } from './LightControls';
import { sceneStripe } from '../utils/lightColors';
import { ALL_LIGHTS } from '../utils/lightsApi';
import { thisBrowserId } from '../utils/thisBrowser';

function describe(show, scene, device) {
  const where = show.groupName === ALL_LIGHTS ? 'all lights' : show.groupName;
  if (show.mode === 'SCENE') return { title: scene ? scene.name : 'A scene', detail: `Moving on ${where}` };
  const title = `Synced to ${device ? device.name : 'a device'}`;
  if (show.mode === 'GAME') {
    return {
      title,
      detail: device?.available
        ? `Following the game on ${where}`
        : "Waiting: it isn't connected. Check that it is on and its light helper is running.",
    };
  }
  if (device?.playing) return { title, detail: `Playing "${device.playing}" on ${where}` };
  return {
    title,
    detail: show.deviceId === thisBrowserId()
      ? 'Waiting for music. Open a song or video here or in another tab.'
      : 'Waiting for it to play something.',
  };
}

/** What moves the lights by themselves right now, on every tab. `devices` are the sync devices. */
export default function LightNow({ show, scenes, devices, onChange, onStop }) {
  const scene = scenes.find(({ id }) => id === show.sceneId);
  const { title, detail } = describe(show, scene, devices.find(({ id }) => id === show.deviceId));
  return (
    <section className="lights-panel light-now" aria-label="Running now">
      <div className="lights-panel__top">
        <div className="lights-panel__name" role="status">
          <h2>{title}</h2>
          <p className="lights-muted">{detail}</p>
        </div>
        <button type="button" className="lx-btn lx-btn--primary" onClick={onStop}>Stop</button>
      </div>
      {scene && <span className="light-scene__stripe" style={{ background: sceneStripe(scene) }} aria-hidden="true" />}
      <BrightnessSlider value={show.brightness} onChange={onChange} />
    </section>
  );
}
