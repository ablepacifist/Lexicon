import React, { useState } from 'react';
import LightSlider from './LightSlider';
import { COOLEST_KELVIN, cssColor, WARMEST_KELVIN } from '../utils/lightColors';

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

export function BrightnessSlider({ value, disabled, onChange }) {
  return (
    <LightSlider
      label="Brightness"
      value={value ?? 100}
      minimum={1}
      maximum={100}
      format={(percent) => `${percent}%`}
      disabled={disabled}
      onChange={(brightness) => onChange({ brightness })}
    />
  );
}

/** Brightness, and either colors or white where a light can show them. `state` is what the sliders start from. */
export default function LightControls({ state, supportsColor, supportsColorTemperature, disabled, onChange }) {
  const [showsWhite, setShowsWhite] = useState(supportsColorTemperature && (!supportsColor || state.hue == null));
  const hue = state.hue ?? 0;
  const saturation = state.saturation ?? 100;
  return (
    <div className="light-controls">
      <BrightnessSlider value={state.brightness} disabled={disabled} onChange={onChange} />
      {supportsColor && supportsColorTemperature && (
        <div className="light-choices" role="group" aria-label="Color or white">
          <button type="button" className="light-choice" aria-pressed={!showsWhite} onClick={() => setShowsWhite(false)}>Color</button>
          <button type="button" className="light-choice" aria-pressed={showsWhite} onClick={() => setShowsWhite(true)}>White</button>
        </div>
      )}
      {supportsColorTemperature && showsWhite && (
        <LightSlider
          label="Warm to cool"
          className="light-slider__temperature"
          value={state.colorTemperatureKelvin ?? WARMEST_KELVIN}
          minimum={WARMEST_KELVIN}
          maximum={COOLEST_KELVIN}
          step={100}
          format={(kelvin) => `${kelvin} K`}
          disabled={disabled}
          onChange={(colorTemperatureKelvin) => onChange({ colorTemperatureKelvin })}
        />
      )}
      {supportsColor && !showsWhite && (
        <>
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
        </>
      )}
    </div>
  );
}
