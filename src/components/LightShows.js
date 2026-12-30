import React, { useId, useState } from 'react';
import Dialog from './Dialog';
import LightSlider from './LightSlider';
import { fromHex, toHex } from '../utils/lightColors';
import { thisBrowserId, thisBrowserName } from '../utils/thisBrowser';

const ALL_LIGHTS = 'all';
const MOST_COLORS = 12;
const NEW_SCENE = {
  name: '',
  secondsPerColor: 5,
  colors: [{ hue: 0, saturation: 100, brightness: 100 }, { hue: 240, saturation: 100, brightness: 100 }],
};

const formatSpeed = (seconds) => `${seconds} s`;
const formatTiming = (millis) => (millis === 0 ? 'Normal' : `${Math.abs(millis)} ms ${millis > 0 ? 'earlier' : 'later'}`);

/** The colors a scene shows, as a stripe. A still scene shows the colors its lights had. */
function sceneStripe({ colors, savedLights }) {
  const shown = colors || Object.values(savedLights)
    .filter((light) => light.on)
    .map(({ hue, saturation, brightness }) => ({ hue: hue ?? 35, saturation: hue === null ? 25 : saturation, brightness: brightness ?? 100 }));
  if (shown.length === 0) return '#3a3a4a';
  const stops = (colors ? [...shown, shown[0]] : [...shown, shown[shown.length - 1]]).map(toHex);
  return `linear-gradient(to right, ${stops.join(', ')})`;
}

/** What the lights can sync to, this browser first. The server only knows this browser once it has played something. */
function withThisBrowser(syncDevices) {
  const id = thisBrowserId();
  const known = syncDevices.find((device) => device.id === id) || { id, mode: 'PLAYBACK', available: true, playing: null };
  return [{ ...known, name: 'This website' }, ...syncDevices.filter((device) => device.id !== id)];
}

function describeDevice({ mode, available, playing }) {
  if (mode === 'GAME') return available ? 'Gaming PC: its screen and sound' : "Gaming PC, isn't connected";
  return playing ? `Playing "${playing}"` : 'Nothing playing';
}

function describeShow(show, scenes, devices) {
  const where = show.groupName === ALL_LIGHTS ? 'all lights' : show.groupName;
  if (show.mode !== 'SCENE') {
    const { name, available, playing } = devices.find(({ id }) => id === show.deviceId) || { name: 'the device' };
    if (show.mode === 'GAME') {
      return available
        ? `Synced to the game on ${name}, on ${where}.`
        : `Waiting for ${name}. It isn't connected: check that it is on and its light helper is running.`;
    }
    if (playing) return `Synced to "${playing}" on ${name}, on ${where}.`;
    return show.deviceId === thisBrowserId()
      ? 'Waiting for music. Open a song or video here or in another tab; the lights keep waiting for it.'
      : `Waiting for ${name} to play something.`;
  }
  const scene = scenes.find(({ id }) => id === show.sceneId);
  return `${scene ? scene.name : 'A scene'} is moving on ${where}.`;
}

function SceneDialog({ scene, onSave, onDelete, onClose }) {
  const [name, setName] = useState(scene.name);
  const [colors, setColors] = useState(scene.colors);
  const [secondsPerColor, setSecondsPerColor] = useState(scene.secondsPerColor);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const isNew = scene.id === undefined;
  const moves = Boolean(colors);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave(moves ? { name, colors, secondsPerColor } : { name });
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };
  const replaceColor = (index, hex) => setColors(colors.map((color, at) => (at === index ? fromHex(hex) : color)));

  return (
    <Dialog
      title={isNew ? 'New scene' : `Edit ${scene.name}`}
      onClose={onClose}
      size="sm"
      actions={(
        <>
          {!isNew && <button type="button" className="lx-btn lx-btn--danger" onClick={onDelete} disabled={saving}>Delete scene</button>}
          <button type="submit" form="edit-scene" className="lx-btn lx-btn--primary" disabled={saving || !name.trim()}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </>
      )}
    >
      <form id="edit-scene" className="light-edit" onSubmit={save}>
        <div className="lx-field">
          <label htmlFor="scene-name">Name</label>
          <input id="scene-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </div>
        {!moves && <p className="lights-muted">Saves the color and brightness every light has now.</p>}
        {moves && (
          <>
            <div role="group" aria-label="Colors, in order">
              <p className="lights-muted">The lights fade from each color to the next, then start over.</p>
              <ol className="scene-colors">
                {colors.map((color, index) => (
                  // Colors have no identity of their own; their place in the row is what they are
                  // eslint-disable-next-line react/no-array-index-key
                  <li key={index}>
                    <input type="color" aria-label={`Color ${index + 1}`} value={toHex(color)}
                           onChange={(e) => replaceColor(index, e.target.value)} />
                    {colors.length > 2 && (
                      <button type="button" className="scene-colors__remove" aria-label={`Remove color ${index + 1}`}
                              onClick={() => setColors(colors.filter((_, at) => at !== index))}>
                        Remove
                      </button>
                    )}
                  </li>
                ))}
              </ol>
              {colors.length < MOST_COLORS && (
                <button type="button" className="lx-btn lx-btn--secondary" onClick={() => setColors([...colors, colors[colors.length - 1]])}>
                  Add a color
                </button>
              )}
            </div>
            <LightSlider label="Time per color" value={secondsPerColor} minimum={1} maximum={60} format={formatSpeed}
                         onChange={setSecondsPerColor} />
          </>
        )}
        {error && <div className="lx-alert lx-alert--error" role="alert">{error}</div>}
      </form>
    </Dialog>
  );
}

/**
 * Lights that move by themselves: synced to what a device plays, or in a scene.
 *
 * `actions` are { start, stop, apply, save, remove }; `save(sceneId, details)` throws when the server refuses, so the
 * dialog can stay open and say why.
 */
export default function LightShows({ home, actions }) {
  const titleId = useId();
  const groupId = useId();
  const syncId = useId();
  const [chosenGroup, setChosenGroup] = useState(ALL_LIGHTS);
  const [editing, setEditing] = useState(null);
  const { scenes, show, groups, lights } = home;
  const devices = withThisBrowser(home.syncDevices);
  const groupName = show ? show.groupName : chosenGroup;
  const usable = lights.some((light) => light.reachable);

  const chooseGroup = (event) => {
    setChosenGroup(event.target.value);
    if (show) actions.start({ ...show, groupName: event.target.value });
  };
  const isSynced = (device) => show?.deviceId === device.id;
  const sync = ({ id, mode }) => actions.start({
    mode, groupName, deviceId: id, deviceName: id === thisBrowserId() ? thisBrowserName() : undefined,
  });
  const choose = (scene) => {
    if (!scene.colors) actions.apply(scene);
    else if (show?.mode === 'SCENE' && show.sceneId === scene.id) actions.stop();
    else actions.start({ mode: 'SCENE', sceneId: scene.id, groupName });
  };
  const adjust = (change) => actions.start({ ...show, ...change });
  const save = async (details) => {
    await actions.save(editing.id, details);
    setEditing(null);
  };
  const remove = () => {
    setEditing(null);
    actions.remove(editing);
  };

  return (
    <section className="lights-panel" aria-labelledby={titleId}>
      <div className="lights-panel__top">
        <h2 id={titleId}>Sync and scenes</h2>
        {show && <button type="button" className="lx-btn lx-btn--primary" onClick={actions.stop}>Stop</button>}
      </div>

      <p className="light-shows__status" role="status">
        {show ? describeShow(show, scenes, devices) : 'Choose something and the lights move by themselves.'}
      </p>
      {show && (
        <div className="light-controls">
          <LightSlider label="Brightness" value={show.brightness} minimum={1} maximum={100} format={(value) => `${value}%`}
                       onChange={(brightness) => adjust({ brightness })} />
          {show.mode === 'SCENE' && (
            <LightSlider label="Time per color" value={show.secondsPerColor} minimum={1} maximum={60} format={formatSpeed}
                         onChange={(secondsPerColor) => adjust({ secondsPerColor })} />
          )}
          {show.mode === 'PLAYBACK' && (
            <LightSlider label="Timing" value={show.timingMillis} minimum={-1000} maximum={1000} step={50} format={formatTiming}
                         onChange={(timingMillis) => adjust({ timingMillis })} />
          )}
        </div>
      )}

      {groups.length > 0 && (
        <div className="lx-field light-shows__group">
          <label htmlFor={groupId}>Which lights</label>
          <select id={groupId} value={groupName} onChange={chooseGroup}>
            <option value={ALL_LIGHTS}>All lights</option>
            {groups.map((group) => <option key={group} value={group}>{group}</option>)}
          </select>
        </div>
      )}

      <h3 id={syncId}>Sync the lights to</h3>
      <div className="light-shows__sync" role="group" aria-labelledby={syncId}>
        {devices.map((device) => (
          <button key={device.id} type="button" className="light-scene__choose" aria-pressed={isSynced(device)}
                  disabled={!isSynced(device) && !(usable && device.available)}
                  onClick={() => (isSynced(device) ? actions.stop() : sync(device))}>
            <strong>{device.name}</strong>
            <span>{describeDevice(device)}</span>
          </button>
        ))}
      </div>

      <h3>Scenes</h3>
      <ul className="light-scenes">
        {scenes.map((scene) => (
          <li key={scene.id} className="light-scene">
            <button
              type="button"
              className="light-scene__choose"
              aria-pressed={scene.colors ? show?.mode === 'SCENE' && show.sceneId === scene.id : undefined}
              disabled={!usable}
              onClick={() => choose(scene)}
            >
              <span className="light-scene__stripe" style={{ background: sceneStripe(scene) }} aria-hidden="true" />
              <strong>{scene.name}</strong>
              <span>{scene.colors ? 'Moves by itself' : 'Saved look'}</span>
            </button>
            <button type="button" className="light-scene__edit" aria-label={`Edit ${scene.name}`} onClick={() => setEditing(scene)}>Edit</button>
          </li>
        ))}
      </ul>
      <div className="light-shows__new">
        <button type="button" className="lx-btn lx-btn--secondary" onClick={() => setEditing(NEW_SCENE)}>New moving scene</button>
        <button type="button" className="lx-btn lx-btn--secondary" disabled={!usable || Boolean(show)} onClick={() => setEditing({ name: '' })}>
          Save how the lights are now
        </button>
      </div>

      {editing && <SceneDialog scene={editing} onSave={save} onDelete={remove} onClose={() => setEditing(null)} />}
    </section>
  );
}
