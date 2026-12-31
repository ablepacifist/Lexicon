// Colors as the lights know them: hue 0-360, saturation and brightness 1-100.

export const WARMEST_KELVIN = 2500;
export const COOLEST_KELVIN = 6500;

export const isOn = (light) => light.reachable && light.state.on === true;

export const cssColor = (hue, saturation) => `hsl(${hue}, 100%, ${100 - saturation / 2}%)`;

/** The color of a light that is on. */
export function shownColor({ hue, saturation, colorTemperatureKelvin }) {
  if (hue !== null) return cssColor(hue, saturation);
  const coolness = ((colorTemperatureKelvin || WARMEST_KELVIN) - WARMEST_KELVIN) / (COOLEST_KELVIN - WARMEST_KELVIN);
  return `hsl(35, 100%, ${72 + 25 * coolness}%)`;
}

/** The "#rrggbb" that the browser and its color picker use. */
export function toHex({ hue, saturation, brightness }) {
  const channel = (offset) => {
    const position = (offset + hue / 60) % 6;
    const share = 1 - (saturation / 100) * Math.max(0, Math.min(1, position, 4 - position));
    return Math.round(255 * (brightness / 100) * share).toString(16).padStart(2, '0');
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`;
}

export function fromHex(hex) {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  const highest = Math.max(red, green, blue);
  const range = highest - Math.min(red, green, blue);
  let sixths = 0;
  if (range > 0) {
    if (highest === red) sixths = ((green - blue) / range + 6) % 6;
    else if (highest === green) sixths = (blue - red) / range + 2;
    else sixths = (red - green) / range + 4;
  }
  return {
    hue: Math.round(sixths * 60),
    saturation: highest === 0 ? 0 : Math.round((100 * range) / highest),
    brightness: Math.max(1, Math.round(100 * highest)),
  };
}

/** The colors a scene shows, as a stripe. A still scene shows the colors its lights had. */
export function sceneStripe({ colors, savedLights }) {
  const shown = colors || Object.values(savedLights)
    .filter((light) => light.on)
    .map(({ hue, saturation, brightness }) => ({ hue: hue ?? 35, saturation: hue === null ? 25 : saturation, brightness: brightness ?? 100 }));
  if (shown.length === 0) return '#3a3a4a';
  const stops = (colors ? [...shown, shown[0]] : [...shown, shown[shown.length - 1]]).map(toHex);
  return `linear-gradient(to right, ${stops.join(', ')})`;
}
