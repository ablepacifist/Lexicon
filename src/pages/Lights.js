import React, { useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Dialog from '../components/Dialog';
import LightShows from '../components/LightShows';
import LightSlider from '../components/LightSlider';
import { useConfirm } from '../components/ConfirmDialog';
import { Toast, useToast } from '../components/Toast';
import { UserContext } from '../context/UserContext';
import { hasPermission } from '../utils/sessionUser';
import {
  allowPairing, applyScene, deleteScene, getLights, PERMISSION_MANAGE_LIGHTS, removeLight, saveScene, setGroup, setLight,
  startShow, stopShow, updateLight, watchLights,
} from '../utils/lightsApi';
import './PageStyles.css';
import './Lights.css';

const ALL_LIGHTS = 'all';
/** How long after a change the page asks what the lights really did. */
const CHECK_AFTER_CHANGE_MS = 3000;
const WARMEST_KELVIN = 2500;
const COOLEST_KELVIN = 6500;

const COLOR_CHOICES = [
  { name: 'Red', hue: 0 },
  { name: 'Orange', hue: 25 },
  { name: 'Yellow', hue: 55 },
  { name: 'Green', hue: 120 },
  { name: 'Cyan', hue: 180 },
  { name: 'Blue', hue: 230 },
  { name: 'Purple', hue: 275 },
  { name: 'Pink', hue: 320 },
];

const isOn = (light) => light.reachable && light.state.on === true;

const cssColor = (hue, saturation) => `hsl(${hue}, 100%, ${100 - saturation / 2}%)`;

function shownColor(light) {
  const { hue, saturation, colorTemperatureKelvin } = light.state;
  if (!isOn(light)) return '#3a3a4a';
  if (hue !== null) return cssColor(hue, saturation);
  const coolness = ((colorTemperatureKelvin || WARMEST_KELVIN) - WARMEST_KELVIN) / (COOLEST_KELVIN - WARMEST_KELVIN);
  return `hsl(35, 100%, ${72 + 25 * coolness}%)`;
}

/** The light as it will be once it has made the change, so the page doesn't wait for the bulb to answer. */
function withChange(light, change) {
  const changesColor = change.hue !== undefined && light.supportsColor;
  const changesTemperature = change.colorTemperatureKelvin !== undefined && light.supportsColorTemperature;
  const changesAnything = change.on !== undefined || change.brightness !== undefined || changesColor || changesTemperature;
  if (!light.reachable || !changesAnything) return light;
  const state = { ...light.state, on: change.on ?? true };
  if (change.brightness !== undefined) state.brightness = change.brightness;
  if (changesColor) Object.assign(state, { hue: change.hue, saturation: change.saturation, colorTemperatureKelvin: null });
  if (changesTemperature) {
    Object.assign(state, { hue: null, saturation: null, colorTemperatureKelvin: change.colorTemperatureKelvin });
  }
  return { ...light, state };
}

/** Brightness, and color where a light can show it. `state` is what the sliders start from. */
function LightControls({ state, supportsColor, supportsColorTemperature, disabled, onChange }) {
  const hue = state.hue ?? 0;
  const saturation = state.saturation ?? 100;
  return (
    <div className="light-controls">
      <LightSlider
        label="Brightness"
        value={state.brightness ?? 100}
        minimum={1}
        maximum={100}
        format={(value) => `${value}%`}
        disabled={disabled}
        onChange={(brightness) => onChange({ brightness })}
      />
      {supportsColorTemperature && (
        <LightSlider
          label="White"
          className="light-slider__temperature"
          value={state.colorTemperatureKelvin ?? WARMEST_KELVIN}
          minimum={WARMEST_KELVIN}
          maximum={COOLEST_KELVIN}
          step={100}
          format={(value) => `${value} K`}
          disabled={disabled}
          onChange={(colorTemperatureKelvin) => onChange({ colorTemperatureKelvin })}
        />
      )}
      {supportsColor && (
        <>
          <LightSlider
            label="Color"
            className="light-slider__hue"
            value={hue}
            minimum={0}
            maximum={360}
            format={(value) => `${value}°`}
            disabled={disabled}
            onChange={(newHue) => onChange({ hue: newHue, saturation })}
          />
          <LightSlider
            label="Color strength"
            value={saturation}
            minimum={0}
            maximum={100}
            format={(value) => `${value}%`}
            disabled={disabled}
            onChange={(newSaturation) => onChange({ hue, saturation: newSaturation })}
          />
          <div className="light-swatches" role="group" aria-label="Colors">
            {COLOR_CHOICES.map((choice) => (
              <button
                key={choice.name}
                type="button"
                className="light-swatch"
                style={{ background: cssColor(choice.hue, 100) }}
                aria-label={choice.name}
                title={choice.name}
                disabled={disabled}
                onClick={() => onChange({ hue: choice.hue, saturation: 100 })}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function LightCard({ light, onChange, onEdit }) {
  const { state, reachable } = light;
  const level = state.brightness ? `On, ${state.brightness}%` : 'On';
  return (
    <li className="light-card" data-testid={`light-${light.id}`}>
      <div className="light-card__top">
        <span className="light-card__dot" style={{ background: shownColor(light) }} aria-hidden="true" />
        <div className="light-card__name">
          <h3>{light.name}</h3>
          <p className="lights-muted">{!reachable ? 'Not reachable' : state.on ? level : 'Off'}</p>
          {!light.supportsColor && <p className="lights-muted">White bulb: this model can't show colors.</p>}
        </div>
        <button
          type="button"
          role="switch"
          className="light-switch"
          aria-checked={isOn(light)}
          aria-label={light.name}
          disabled={!reachable}
          onClick={() => onChange({ on: !state.on })}
        />
      </div>
      <LightControls
        state={state}
        supportsColor={light.supportsColor}
        supportsColorTemperature={light.supportsColorTemperature}
        disabled={!reachable}
        // A light that is off would keep a new color to itself
        onChange={(change) => onChange('on' in change ? change : { ...change, on: true })}
      />
      <button type="button" className="lx-btn lx-btn--secondary" onClick={onEdit} aria-label={`Edit ${light.name}`}>
        Edit
      </button>
    </li>
  );
}

/** One set of controls for several lights. It starts from the first light that is on. */
function GroupControls({ title, lights, onChange }) {
  const titleId = useId();
  const reachable = lights.filter((light) => light.reachable);
  const colorLights = reachable.filter((light) => light.supportsColor);
  const example = (candidates) => (candidates.find(isOn) || candidates[0])?.state;
  const { brightness } = example(reachable) || {};
  const { hue, saturation, colorTemperatureKelvin } = example(colorLights) || {};
  const someCannotShowColor = colorLights.length > 0 && colorLights.length < lights.length;
  return (
    <section className="lights-panel" aria-labelledby={titleId}>
      <div className="lights-panel__top">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="lx-btn lx-btn--primary" disabled={!reachable.length} onClick={() => onChange({ on: true })}>
          On
        </button>
        <button type="button" className="lx-btn lx-btn--secondary" disabled={!reachable.length} onClick={() => onChange({ on: false })}>
          Off
        </button>
      </div>
      <LightControls
        state={{ brightness, hue, saturation, colorTemperatureKelvin }}
        supportsColor={colorLights.length > 0}
        supportsColorTemperature={reachable.some((light) => light.supportsColorTemperature)}
        disabled={!reachable.length}
        onChange={onChange}
      />
      {someCannotShowColor && (
        <p className="lights-muted">Color changes only {colorLights.map((light) => light.name).join(', ')}.</p>
      )}
    </section>
  );
}

function EditLightDialog({ light, groups, onSave, onRemove, onClose }) {
  const [name, setName] = useState(light.name);
  const [groupName, setGroupName] = useState(light.groupName || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave({ name, groupName });
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  return (
    <Dialog
      title={`Edit ${light.name}`}
      onClose={onClose}
      size="sm"
      actions={(
        <>
          <button type="button" className="lx-btn lx-btn--danger" onClick={onRemove} disabled={saving}>Remove light</button>
          <button type="submit" form="edit-light" className="lx-btn lx-btn--primary" disabled={saving || !name.trim()}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </>
      )}
    >
      <form id="edit-light" className="light-edit" onSubmit={save}>
        <div className="lx-field">
          <label htmlFor="light-name">Name</label>
          <input id="light-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </div>
        <div className="lx-field">
          <label htmlFor="light-group">Group, such as a room (optional)</label>
          <input id="light-group" list="light-groups" value={groupName} maxLength={100}
                 onChange={(e) => setGroupName(e.target.value)} autoComplete="off" />
          <datalist id="light-groups">{groups.map((group) => <option key={group} value={group} />)}</datalist>
        </div>
        {error && <div className="lx-alert lx-alert--error" role="alert">{error}</div>}
      </form>
    </Dialog>
  );
}

function LightsPanel() {
  const [home, setHome] = useState(null); // what getLights answers
  const [loadError, setLoadError] = useState(null);
  const [editing, setEditing] = useState(null);
  const [pairingMessage, setPairingMessage] = useState(null);
  const checkTimer = useRef(null);
  const pairingTimer = useRef(null);
  const { toast, show, dismiss } = useToast();
  const { confirm, confirmDialog } = useConfirm();

  const load = useCallback(async () => {
    try {
      setHome(await getLights());
      setLoadError(null);
    } catch (e) {
      setLoadError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
    const stopWatching = watchLights((update) => {
      setHome(update);
      setLoadError(null);
    });
    return () => {
      stopWatching();
      clearTimeout(checkTimer.current);
      clearTimeout(pairingTimer.current);
    };
  }, [load]);

  const change = async (lights, request, lightChange) => {
    const changedIds = lights.map((light) => light.id);
    setHome((current) => ({
      ...current,
      lights: current.lights.map((light) => (changedIds.includes(light.id) ? withChange(light, lightChange) : light)),
    }));
    clearTimeout(checkTimer.current);
    checkTimer.current = setTimeout(load, CHECK_AFTER_CHANGE_MS);
    try {
      const { skipped = [] } = await request(lightChange);
      // A light that can't show color is no news; one that didn't switch is
      const everyLightCould = lightChange.on !== undefined || lightChange.brightness !== undefined;
      if (everyLightCould && skipped.length) show(`Not reachable: ${skipped.join(', ')}.`, 'error');
    } catch (e) {
      show(e.message, 'error');
      load();
    }
  };

  const changeLight = (light) => (lightChange) =>
    change([light], (body) => setLight(light.id, body), lightChange);
  const changeGroup = (groupName, lights) => (lightChange) =>
    change(lights, (body) => setGroup(groupName, body), lightChange);

  const save = async (details) => {
    await updateLight(editing.id, details);
    setEditing(null);
    load();
  };

  const remove = async () => {
    const light = editing;
    setEditing(null);
    const confirmed = await confirm({
      title: `Remove ${light.name}?`,
      message: light.type === 'ZIGBEE'
        ? 'Lexicon forgets this light. To use it again, add it again.'
        : 'Lexicon forgets this light. It comes back by itself if the bulb is still in use.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!confirmed) return;
    try {
      await removeLight(light.id);
      show(`${light.name} was removed.`);
      load();
    } catch (e) {
      show(e.message, 'error');
    }
  };

  /** Sends something about scenes or shows; the server's live update then shows the result. */
  const send = async (request) => {
    try {
      await request();
    } catch (e) {
      show(e.message, 'error');
    }
    load();
  };
  const showActions = {
    start: ({ mode, sceneId, groupName, brightness, secondsPerColor, timingMillis }) =>
      send(() => startShow({ mode, sceneId, groupName, brightness, secondsPerColor, timingMillis })),
    stop: () => send(stopShow),
    apply: (scene) => send(() => applyScene(scene.id)),
    save: async (sceneId, details) => {
      await saveScene(sceneId, details);
      load();
    },
    remove: async (scene) => {
      const confirmed = await confirm({
        title: `Delete ${scene.name}?`, message: 'The scene is gone for good.', confirmLabel: 'Delete', danger: true,
      });
      if (confirmed) await send(() => deleteScene(scene.id));
    },
  };

  const addLight = async () => {
    try {
      const { message, seconds } = await allowPairing();
      setPairingMessage(`${message} It appears here by itself; that can take a minute.`);
      clearTimeout(pairingTimer.current);
      pairingTimer.current = setTimeout(() => setPairingMessage(null), seconds * 1000);
    } catch (e) {
      show(e.message, 'error');
    }
  };

  if (!home) {
    return (
      <div className="lx-state">
        {loadError ? (
          <>
            <p role="alert">{loadError}</p>
            <button type="button" className="lx-btn lx-btn--secondary" onClick={load}>Try again</button>
          </>
        ) : <div className="lx-spinner" aria-label="Loading" />}
      </div>
    );
  }

  const { hubConnected, lights, groups } = home;
  const cards = (shown) => (
    <ul className="light-cards">
      {shown.map((light) => (
        <LightCard key={light.id} light={light} onChange={changeLight(light)} onEdit={() => setEditing(light)} />
      ))}
    </ul>
  );
  const ungrouped = lights.filter((light) => !light.groupName);

  return (
    <>
      <header className="lights-header">
        <h1>Lights</h1>
        <button type="button" className="lx-btn lx-btn--secondary" onClick={addLight} disabled={!hubConnected}>Add a light</button>
      </header>
      {!hubConnected && (
        <div className="lx-alert lx-alert--error" role="alert">
          The light hub on the Pi is not connected, so the lights can't be changed right now.
        </div>
      )}
      {pairingMessage && <div className="lx-alert lx-alert--success" role="status">{pairingMessage}</div>}

      {lights.length === 0 && <p className="lights-muted">No lights yet. Choose "Add a light", then switch the bulb on.</p>}
      {lights.length > 0 && <LightShows home={home} actions={showActions} />}
      {lights.length > 1 && (
        <GroupControls title="All lights" lights={lights} onChange={changeGroup(ALL_LIGHTS, lights)} />
      )}
      {groups.map((group) => {
        const members = lights.filter((light) => light.groupName === group);
        return (
          <React.Fragment key={group}>
            <GroupControls title={group} lights={members} onChange={changeGroup(group, members)} />
            {cards(members)}
          </React.Fragment>
        );
      })}
      {ungrouped.length > 0 && (
        <>
          <h2 className="lights-subhead">{groups.length ? 'Not in a group' : 'Each light'}</h2>
          {cards(ungrouped)}
        </>
      )}

      {editing && (
        <EditLightDialog light={editing} groups={groups} onSave={save} onRemove={remove} onClose={() => setEditing(null)} />
      )}
      {confirmDialog}
      <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}

/** The smart lights, for admins. The server refuses everyone else; this only avoids asking for nothing. */
export default function Lights() {
  const { user } = useContext(UserContext);
  return (
    <div className="page">
      <Navbar />
      <main className="lights-content">
        {hasPermission(user, PERMISSION_MANAGE_LIGHTS) ? <LightsPanel /> : (
          <div className="lx-state">
            <h1>Admins only</h1>
            <p>Only an admin can control the lights.</p>
            <div className="lx-state__actions"><Link className="lx-btn lx-btn--secondary" to="/app-selector">Back to apps</Link></div>
          </div>
        )}
      </main>
    </div>
  );
}
