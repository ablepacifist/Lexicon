import React, { useState } from 'react';
import Dialog from './Dialog';
import LightSlider from './LightSlider';
import { fromHex, sceneStripe, toHex } from '../utils/lightColors';

const MOST_COLORS = 12;
const NEW_SCENE = {
  name: '',
  secondsPerColor: 5,
  colors: [{ hue: 0, saturation: 100, brightness: 100 }, { hue: 240, saturation: 100, brightness: 100 }],
};

const formatSpeed = (seconds) => `${seconds} s`;

function SceneDialog({ scene, showRuns, onSave, onDelete, onClose }) {
  const [name, setName] = useState(scene.name);
  const [colors, setColors] = useState(scene.colors);
  const [secondsPerColor, setSecondsPerColor] = useState(scene.secondsPerColor);
  const [moves, setMoves] = useState(Boolean(scene.colors));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const isNew = scene.id === undefined;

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
        {isNew && (
          <div className="light-choices" role="group" aria-label="Kind of scene">
            <button type="button" className="light-choice" aria-pressed={moves} onClick={() => setMoves(true)}>Moving colors</button>
            <button type="button" className="light-choice" aria-pressed={!moves} disabled={showRuns} onClick={() => setMoves(false)}>
              The lights as they are now
            </button>
          </div>
        )}
        {isNew && showRuns && <p className="lights-muted">To save the lights as they are now, stop what is running first.</p>}
        {!moves && <p className="lights-muted">{isNew ? 'Saves' : 'Brings back'} the color and brightness of every light.</p>}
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
 * The saved scenes. Pressing one starts it, pressing the running one stops it; after "Edit scenes" pressing one edits it.
 *
 * `onSave(sceneId, details)` throws when the server refuses, so the dialog can stay open and say why.
 */
export default function LightScenes({ scenes, show, groupName, usable, onStart, onChangeShow, onStop, onSave, onDelete }) {
  const [choosingToEdit, setChoosingToEdit] = useState(false);
  const [editing, setEditing] = useState(null);
  const isRunning = (scene) => show?.sceneId === scene.id && show.groupName === groupName;

  const choose = (scene) => {
    if (choosingToEdit) setEditing(scene);
    else if (isRunning(scene)) onStop();
    else onStart(scene);
  };
  const save = async (details) => {
    await onSave(editing.id, details);
    setEditing(null);
  };
  const remove = () => {
    setEditing(null);
    onDelete(editing);
  };

  return (
    <>
      <div className="light-scenes" role="group" aria-label={choosingToEdit ? 'Choose a scene to edit' : 'Scenes'}>
        {scenes.map((scene) => (
          <button
            key={scene.id}
            type="button"
            className="light-scene"
            aria-label={choosingToEdit ? `Edit ${scene.name}` : undefined}
            aria-pressed={choosingToEdit || !scene.colors ? undefined : isRunning(scene)}
            disabled={!choosingToEdit && !usable}
            onClick={() => choose(scene)}
          >
            <span className="light-scene__stripe" style={{ background: sceneStripe(scene) }} aria-hidden="true" />
            <strong>{scene.name}</strong>
            {choosingToEdit && <span className="light-scene__edit">Edit</span>}
          </button>
        ))}
      </div>
      {show?.mode === 'SCENE' && !choosingToEdit && (
        <div className="lights-panel">
          <LightSlider label="Time per color" value={show.secondsPerColor} minimum={1} maximum={60} format={formatSpeed}
                       onChange={(secondsPerColor) => onChangeShow({ secondsPerColor })} />
        </div>
      )}
      <div className="lights-actions">
        <button type="button" className="lx-btn lx-btn--secondary" onClick={() => setEditing(NEW_SCENE)}>New scene</button>
        {scenes.length > 0 && (
          <button type="button" className="lx-btn lx-btn--secondary" onClick={() => setChoosingToEdit(!choosingToEdit)}>
            {choosingToEdit ? 'Done editing' : 'Edit scenes'}
          </button>
        )}
      </div>

      {editing && (
        <SceneDialog scene={editing} showRuns={Boolean(show)} onSave={save} onDelete={remove} onClose={() => setEditing(null)} />
      )}
    </>
  );
}
