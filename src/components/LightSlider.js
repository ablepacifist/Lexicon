import React, { useEffect, useId, useRef, useState } from 'react';

/** How long a slider rests before its value is sent, so a drag is one change and not fifty. */
const SLIDER_REST_MS = 250;

export default function LightSlider({ label, value, minimum, maximum, step = 1, format, disabled, className = '', onChange }) {
  const id = useId();
  const [dragged, setDragged] = useState(null);
  const restTimer = useRef(null);
  useEffect(() => () => clearTimeout(restTimer.current), []);

  const drag = (event) => {
    const next = Number(event.target.value);
    setDragged(next);
    clearTimeout(restTimer.current);
    restTimer.current = setTimeout(() => {
      setDragged(null);
      onChange(next);
    }, SLIDER_REST_MS);
  };

  const shown = dragged ?? value;
  return (
    <div className="light-slider">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        className={className}
        min={minimum}
        max={maximum}
        step={step}
        value={shown}
        aria-valuetext={format(shown)}
        disabled={disabled}
        onChange={drag}
      />
      <span aria-hidden="true">{format(shown)}</span>
    </div>
  );
}
