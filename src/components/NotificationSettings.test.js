import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import NotificationSettings from './NotificationSettings';
import { refreshPushSubscription, subscribeToPush, unsubscribeFromPush } from '../utils/pushNotifications';

jest.mock('../utils/pushNotifications', () => ({
  subscribeToPush: jest.fn(),
  unsubscribeFromPush: jest.fn(),
  refreshPushSubscription: jest.fn(),
}));

beforeEach(() => { // mocks are reset before every test
  unsubscribeFromPush.mockResolvedValue();
  refreshPushSubscription.mockResolvedValue(false);
});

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

test('push is off in a browser that never subscribed, even though the setting is on', async () => {
  subscribeToPush.mockResolvedValueOnce({});
  const updatePrefs = jest.fn(() => Promise.resolve(true));
  render(<NotificationSettings userId={7} prefs={{ ...prefs, enablePush: true }} updatePrefs={updatePrefs} />);
  const pushSwitch = screen.getByRole('switch', { name: 'Browser / OS push' });
  await waitFor(() => expect(refreshPushSubscription).toHaveBeenCalledWith(7));
  expect(pushSwitch).not.toBeChecked();

  fireEvent.click(pushSwitch);
  await waitFor(() => expect(pushSwitch).toBeChecked());
  expect(subscribeToPush).toHaveBeenCalledWith(7);
});

test('a subscribed browser shows push as on and can turn it off', async () => {
  refreshPushSubscription.mockResolvedValueOnce(true);
  const updatePrefs = jest.fn(() => Promise.resolve(true));
  render(<NotificationSettings userId={7} prefs={{ ...prefs, enablePush: true }} updatePrefs={updatePrefs} />);
  const pushSwitch = screen.getByRole('switch', { name: 'Browser / OS push' });
  await waitFor(() => expect(pushSwitch).toBeChecked());

  fireEvent.click(pushSwitch);
  await waitFor(() => expect(unsubscribeFromPush).toHaveBeenCalled());
  expect(updatePrefs).toHaveBeenCalledWith({ ...prefs, enablePush: false });
  expect(pushSwitch).not.toBeChecked();
});

test('push stays off when the server did not keep the subscription', async () => {
  subscribeToPush.mockRejectedValueOnce(new Error('500'));
  const updatePrefs = jest.fn(() => Promise.resolve(true));
  render(<NotificationSettings userId={7} prefs={prefs} updatePrefs={updatePrefs} />);

  fireEvent.click(screen.getByRole('switch', { name: 'Browser / OS push' }));

  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save that setting");
  expect(updatePrefs).not.toHaveBeenCalled();
});

test('settings that failed to load are not shown as if they were the user\'s', () => {
  const reloadPrefs = jest.fn();
  render(<NotificationSettings userId={7} prefs={prefs} prefsStatus="error" updatePrefs={jest.fn()} reloadPrefs={reloadPrefs} />);

  expect(screen.queryByRole('switch')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(reloadPrefs).toHaveBeenCalled();
});
