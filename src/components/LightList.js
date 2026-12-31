import React, { useState } from 'react';
import Dialog from './Dialog';
import LightControls, { BrightnessSlider } from './LightControls';
import { isOn, shownColor } from '../utils/lightColors';

const OFF_COLOR = '#3a3a4a';

function describeLight({ reachable, state, groupName }) {
  const level = state.brightness ? `On, ${state.brightness}%` : 'On';
  const status = !reachable ? 'Not reachable' : state.on ? level : 'Off';
  return groupName ? `${status} · ${groupName}` : status;
}

function LightSwitch({ name, on, disabled, onChange }) {
  return (
    <button type="button" role="switch" className="light-switch" aria-checked={on} aria-label={name} disabled={disabled}
            onClick={() => onChange({ on: !on })} />
  );
}

/** Everything one light can do, or for several lights what any of them can. */
function LightDialog({ title, lights, onChange, onEdit, onClose }) {
  const reachable = lights.filter((light) => light.reachable);
  const offered = reachable.length ? reachable : lights;
  const colorLights = offered.filter((light) => light.supportsColor);
  const startFrom = (candidates) => (candidates.find(isOn) || candidates[0])?.state;
  const on = reachable.some(isOn);
  return (
    <Dialog
      title={title}
      onClose={onClose}
      size="sm"
      actions={(
        <>
          {onEdit && <button type="button" className="lx-btn lx-btn--secondary" onClick={onEdit}>Name and group</button>}
          <button type="button" className="lx-btn lx-btn--primary" onClick={onClose}>Done</button>
        </>
      )}
    >
      <div className="light-dialog__switch">
        <span>{!reachable.length ? 'Not reachable' : on ? 'On' : 'Off'}</span>
        <LightSwitch name={title} on={on} disabled={!reachable.length} onChange={onChange} />
      </div>
      <LightControls
        state={{ ...startFrom(colorLights), brightness: startFrom(offered)?.brightness }}
        supportsColor={colorLights.length > 0}
        supportsColorTemperature={offered.some((light) => light.supportsColorTemperature)}
        disabled={!reachable.length}
        onChange={onChange}
      />
      {colorLights.length === 0 && <p className="lights-muted">{lights.length > 1 ? "These bulbs can't show colors." : "This bulb can't show colors."}</p>}
      {colorLights.length > 0 && colorLights.length < lights.length && (
        <p className="lights-muted">Color changes only {colorLights.map((light) => light.name).join(', ')}.</p>
      )}
    </Dialog>
  );
}

/** One switch and brightness for all the lights shown, then a short row for each. Pressing a row opens the rest. */
export default function LightList({ title, lights, showRuns, onChangeAll, onChangeLight, onEdit }) {
  const [openedId, setOpenedId] = useState(null); // a light's id, or 'all'
  const reachable = lights.filter((light) => light.reachable);
  const lit = reachable.filter(isOn);
  const opened = lights.find((light) => light.id === openedId);
  const close = () => setOpenedId(null);
  // A light that is off would keep a new color to itself
  const adjust = (light) => (change) => onChangeLight(light, 'on' in change ? change : { ...change, on: true });

  return (
    <>
      {lights.length > 1 && (
        <section className="lights-panel" aria-label={title}>
          <div className="lights-panel__top">
            <div className="lights-panel__name">
              <h2>{title}</h2>
              <p className="lights-muted">{lit.length ? `${lit.length} of ${lights.length} on` : 'All off'}</p>
            </div>
            {lights.some((light) => light.supportsColor || light.supportsColorTemperature) && (
              <button type="button" className="lx-btn lx-btn--secondary" onClick={() => setOpenedId('all')}>Color</button>
            )}
            <LightSwitch name={title} on={lit.length > 0} disabled={!reachable.length} onChange={onChangeAll} />
          </div>
          {!showRuns && (
            <BrightnessSlider value={(lit[0] || reachable[0])?.state.brightness} disabled={!reachable.length} onChange={onChangeAll} />
          )}
        </section>
      )}
      <ul className="light-rows">
        {[...reachable, ...lights.filter((light) => !light.reachable)].map((light) => (
          <li key={light.id} className="light-row" data-testid={`light-${light.id}`}>
            <button type="button" className="light-row__open" onClick={() => setOpenedId(light.id)}>
              <span className="light-row__dot" style={{ background: isOn(light) ? shownColor(light.state) : OFF_COLOR }} aria-hidden="true" />
              <span className="light-row__name">
                <strong>{light.name}</strong>
                <span>{describeLight(light)}</span>
              </span>
            </button>
            <LightSwitch name={light.name} on={isOn(light)} disabled={!light.reachable} onChange={adjust(light)} />
          </li>
        ))}
      </ul>

      {openedId === 'all' && <LightDialog title={title} lights={lights} onChange={onChangeAll} onClose={close} />}
      {opened && (
        <LightDialog title={opened.name} lights={[opened]} onChange={adjust(opened)} onClose={close}
                     onEdit={() => { close(); onEdit(opened); }} />
      )}
    </>
  );
}
