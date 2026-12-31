import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Dialog from '../components/Dialog';
import LightList from '../components/LightList';
import LightNow from '../components/LightNow';
import LightScenes from '../components/LightScenes';
import LightSync from '../components/LightSync';
import { useConfirm } from '../components/ConfirmDialog';
import { Toast, useToast } from '../components/Toast';
import { UserContext } from '../context/UserContext';
import { hasPermission } from '../utils/sessionUser';
import {
  ALL_LIGHTS, allowPairing, applyScene, deleteScene, getLights, PERMISSION_MANAGE_LIGHTS, removeLight, saveScene, setGroup,
  setLight, startShow, stopShow, updateLight, watchLights,
} from '../utils/lightsApi';
import { thisBrowserId, thisBrowserName } from '../utils/thisBrowser';
import './PageStyles.css';
import './Lights.css';

/** How long after a change the page asks what the lights really did. */
const CHECK_AFTER_CHANGE_MS = 3000;

const TABS = [['lights', 'Lights'], ['scenes', 'Scenes'], ['sync', 'Sync']];

/** What the lights can sync to, this browser first. The server only knows this browser once it has played something. */
function withThisBrowser(syncDevices) {
  const id = thisBrowserId();
  const known = syncDevices.find((device) => device.id === id) || { id, mode: 'PLAYBACK', available: true, playing: null };
  return [{ ...known, name: 'This website' }, ...syncDevices.filter((device) => device.id !== id)];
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
  const [tab, setTab] = useState('lights');
  const [chosenGroup, setChosenGroup] = useState(ALL_LIGHTS);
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

  const changeLight = (light, lightChange) => change([light], (body) => setLight(light.id, body), lightChange);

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
  const saveSceneDetails = async (sceneId, details) => {
    await saveScene(sceneId, details);
    load();
  };
  const removeScene = async (scene) => {
    const confirmed = await confirm({
      title: `Delete ${scene.name}?`, message: 'The scene is gone for good.', confirmLabel: 'Delete', danger: true,
    });
    if (confirmed) await send(() => deleteScene(scene.id));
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

  const { hubConnected, lights, groups, scenes, show: running } = home;
  const groupName = groups.includes(chosenGroup) ? chosenGroup : ALL_LIGHTS;
  const shown = groupName === ALL_LIGHTS ? lights : lights.filter((light) => light.groupName === groupName);
  const devices = withThisBrowser(home.syncDevices);
  const showProps = {
    show: running,
    groupName,
    usable: shown.some((light) => light.reachable),
    onChangeShow: (showChange) => send(() => startShow({ ...running, ...showChange })),
    onStop: () => send(stopShow),
  };
  const startScene = (scene) => send(() => (scene.colors
    ? startShow({ mode: 'SCENE', sceneId: scene.id, groupName })
    : applyScene(scene.id)));
  const sync = ({ id, mode }) => send(() => startShow({
    mode, groupName, deviceId: id, deviceName: id === thisBrowserId() ? thisBrowserName() : undefined,
  }));

  return (
    <>
      <h1>Lights</h1>
      {!hubConnected && (
        <div className="lx-alert lx-alert--error" role="alert">
          The light hub on the Pi is not connected, so the lights can't be changed right now.
        </div>
      )}
      {pairingMessage && <div className="lx-alert lx-alert--success" role="status">{pairingMessage}</div>}
      {running && (
        <LightNow show={running} scenes={scenes} devices={devices} onChange={showProps.onChangeShow} onStop={showProps.onStop} />
      )}

      {lights.length > 0 && (
        <div className="light-tabs" role="tablist" aria-label="Lights">
          {TABS.map(([id, name]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{name}</button>
          ))}
        </div>
      )}
      {groups.length > 0 && (
        <div className="light-choices" role="group" aria-label="Which lights">
          {[ALL_LIGHTS, ...groups].map((group) => (
            <button key={group} type="button" className="light-choice" aria-pressed={group === groupName} onClick={() => setChosenGroup(group)}>
              {group === ALL_LIGHTS ? 'All lights' : group}
            </button>
          ))}
        </div>
      )}

      {lights.length === 0 && <p className="lights-muted">No lights yet. Choose "Add a light", then switch the bulb on.</p>}
      {(tab === 'lights' || lights.length === 0) && (
        <>
          <LightList
            title={groupName === ALL_LIGHTS ? 'All lights' : groupName}
            lights={shown}
            showRuns={Boolean(running) && [ALL_LIGHTS, groupName].includes(running.groupName)}
            onChangeAll={(lightChange) => change(shown, (body) => setGroup(groupName, body), lightChange)}
            onChangeLight={changeLight}
            onEdit={setEditing}
          />
          <div className="lights-actions">
            <button type="button" className="lx-btn lx-btn--secondary" onClick={addLight} disabled={!hubConnected}>Add a light</button>
          </div>
        </>
      )}
      {lights.length > 0 && tab === 'scenes' && (
        <LightScenes {...showProps} scenes={scenes} onStart={startScene} onSave={saveSceneDetails} onDelete={removeScene} />
      )}
      {lights.length > 0 && tab === 'sync' && <LightSync {...showProps} devices={devices} onSync={sync} />}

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
