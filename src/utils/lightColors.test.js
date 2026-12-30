import { fromHex, toHex } from './lightColors';

test('colors survive the trip to the color picker and back', () => {
  expect(toHex({ hue: 0, saturation: 100, brightness: 100 })).toBe('#ff0000');
  expect(toHex({ hue: 240, saturation: 100, brightness: 50 })).toBe('#000080');
  expect(toHex({ hue: 90, saturation: 0, brightness: 100 })).toBe('#ffffff');
  [0, 25, 55, 120, 180, 230, 275, 320].forEach((hue) => {
    const color = { hue, saturation: 80, brightness: 90 };
    const back = fromHex(toHex(color));
    expect(Math.abs(back.hue - hue)).toBeLessThanOrEqual(1);
    expect(Math.abs(back.saturation - 80)).toBeLessThanOrEqual(1);
    expect(back.brightness).toBe(90);
  });
});

test('black and white have no hue, and black stays a brightness the lights accept', () => {
  expect(fromHex('#ffffff')).toEqual({ hue: 0, saturation: 0, brightness: 100 });
  expect(fromHex('#000000')).toEqual({ hue: 0, saturation: 0, brightness: 1 });
});
