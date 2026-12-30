import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import LightSyncButton from './LightSyncButton';
import { UserContext } from '../context/UserContext';
import { getLights, startShow, stopShow } from '../utils/lightsApi';
import { thisBrowserId } from '../utils/thisBrowser';

jest.mock('../utils/lightsApi', () => ({
  PERMISSION_MANAGE_LIGHTS: 'MANAGE_LIGHTS', getLights: jest.fn(), startShow: jest.fn(), stopShow: jest.fn(),
}));

const renderAs = (permissions) => render(
  <UserContext.Provider value={{ user: { id: 1, permissions } }}><LightSyncButton /></UserContext.Provider>,
);

beforeEach(() => {
  getLights.mockReset().mockResolvedValue({});
  startShow.mockReset().mockResolvedValue({});
  stopShow.mockReset().mockResolvedValue({});
});

test('syncs the lights to this browser and stops again', async () => {
  renderAs(['MANAGE_LIGHTS']);
  fireEvent.click(screen.getByRole('button', { name: 'Sync lights' }));
  const stop = await screen.findByRole('button', { name: 'Lights are synced', pressed: true });
  expect(startShow).toHaveBeenCalledWith(
    { mode: 'PLAYBACK', groupName: 'all', deviceId: thisBrowserId(), deviceName: expect.any(String) },
  );
  fireEvent.click(stop);
  await screen.findByRole('button', { name: 'Sync lights', pressed: false });
  expect(stopShow).toHaveBeenCalledTimes(1);
});

test('knows that the lights already follow this browser', async () => {
  getLights.mockResolvedValue({ show: { mode: 'PLAYBACK', deviceId: thisBrowserId() } });
  renderAs(['MANAGE_LIGHTS']);
  expect(await screen.findByRole('button', { name: 'Lights are synced' })).toBeInTheDocument();
});

test('says why the lights could not be synced', async () => {
  startShow.mockRejectedValue(new Error('None of those lights can be reached.'));
  renderAs(['MANAGE_LIGHTS']);
  fireEvent.click(screen.getByRole('button', { name: 'Sync lights' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('None of those lights can be reached.');
  expect(screen.getByRole('button', { name: 'Sync lights' })).toBeEnabled();
});

test('is only there for players who may manage the lights', () => {
  renderAs([]);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(getLights).not.toHaveBeenCalled();
});
