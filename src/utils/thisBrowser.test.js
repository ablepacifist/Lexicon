import { thisBrowserId, thisBrowserName } from './thisBrowser';

test('the id stays the same after a reload', () => {
  const id = thisBrowserId();
  expect(id).toMatch(/^web-\w+$/);
  expect(thisBrowserId()).toBe(id);
});

test('the name says which browser it is and what it runs on', () => {
  const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36';
  expect(thisBrowserName(chrome)).toBe('Chrome on Windows');
  expect(thisBrowserName(`${chrome} Edg/143.0`)).toBe('Edge on Windows');
  expect(thisBrowserName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Safari/604.1')).toBe('Safari on iPhone');
  expect(thisBrowserName('something else')).toBe('Browser on another device');
});
