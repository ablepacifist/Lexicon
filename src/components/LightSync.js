import React from 'react';
import LightSlider from './LightSlider';

const formatTiming = (millis) => (millis === 0 ? 'Normal' : `${Math.abs(millis)} ms ${millis > 0 ? 'earlier' : 'later'}`);

function describeDevice({ mode, available, playing }) {
  if (mode === 'GAME') return available ? 'Its screen and sound' : 'Not connected';
  return playing ? `Playing "${playing}"` : 'Nothing playing';
}

/** The devices the lights can sync to. Pressing one starts it, pressing the synced one stops it. */
export default function LightSync({ devices, show, groupName, usable, onSync, onChangeShow, onStop }) {
  const isSynced = (device) => show?.deviceId === device.id && show.groupName === groupName;
  return (
    <>
      <p className="lights-muted">Choose what the lights follow.</p>
      <div className="light-devices" role="group" aria-label="Sync the lights to">
        {devices.map((device) => (
          <button key={device.id} type="button" className="light-device" aria-pressed={isSynced(device)}
                  disabled={!isSynced(device) && !(usable && device.available)}
                  onClick={() => (isSynced(device) ? onStop() : onSync(device))}>
            <span className="light-row__name">
              <strong>{device.name}</strong>
              <span>{describeDevice(device)}</span>
            </span>
            {isSynced(device) && <span className="light-device__synced">Synced</span>}
          </button>
        ))}
      </div>
      {show?.mode === 'PLAYBACK' && (
        <div className="lights-panel">
          <LightSlider label="Timing" value={show.timingMillis} minimum={-1000} maximum={1000} step={50} format={formatTiming}
                       onChange={(timingMillis) => onChangeShow({ timingMillis })} />
          <p className="lights-muted">Move this if the lights are ahead of the music or behind it.</p>
        </div>
      )}
    </>
  );
}
