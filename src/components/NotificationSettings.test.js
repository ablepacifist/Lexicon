import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import NotificationSettings from './NotificationSettings';
import { subscribeToPush } from '../utils/pushNotifications';

jest.mock('../utils/pushNotifications', () => ({
  subscribeToPush: jest.fn(),
  unsubscribeFromPush: jest.fn(() => Promise.resolve()),
}));

const prefs = { enableMessage: true, enableVoiceJoin: true, enableMention: true, enableMusic: false, enablePush: false };

test('a setting the server did not keep says so', async () => {
  const updatePrefs = jest.fn(() => Promise.resolve(false));
  render(<NotificationSettings userId={7} prefs={prefs} updatePrefs={updatePrefs} />);

  fireEvent.click(screen.getByRole('switch', { name: 'Now playing (music)' }));

  expect(updatePrefs).toHaveBeenCalledWith({ ...prefs, enableMusic: true });
  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save that setting");
});

test('push stays off, and says why, when the browser refuses', async () => {
  subscribeToPush.mockResolvedValueOnce(null);
  const updatePrefs = jest.fn(() => Promise.resolve(true));
  render(<NotificationSettings userId={7} prefs={prefs} updatePrefs={updatePrefs} />);

  fireEvent.click(screen.getByRole('switch', { name: 'Browser / OS push' }));

  expect(await screen.findByRole('alert')).toHaveTextContent("didn't allow notifications");
  expect(updatePrefs).not.toHaveBeenCalled();
});

test('settings that failed to load are not shown as if they were the user\'s', () => {
  const reloadPrefs = jest.fn();
  render(<NotificationSettings userId={7} prefs={prefs} prefsStatus="error" updatePrefs={jest.fn()} reloadPrefs={reloadPrefs} />);

  expect(screen.queryByRole('switch')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(reloadPrefs).toHaveBeenCalled();
});
