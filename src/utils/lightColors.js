// Colors as the lights know them: hue 0-360, saturation and brightness 1-100.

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
