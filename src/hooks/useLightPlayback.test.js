import React, { useRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import useLightPlayback from './useLightPlayback';
import { UserContext } from '../context/UserContext';
import { reportPlayback } from '../utils/lightsApi';

jest.mock('../utils/lightsApi', () => ({ PERMISSION_MANAGE_LIGHTS: 'MANAGE_LIGHTS', reportPlayback: jest.fn() }));

function Player({ mediaId }) {
  const mediaRef = useRef(null);
  useLightPlayback(mediaRef, mediaId);
  // eslint-disable-next-line jsx-a11y/media-has-caption
  return <audio ref={mediaRef} data-testid="audio" />;
}

const page = (permissions, mediaId) => (
  <UserContext.Provider value={{ user: { id: 1, permissions } }}><Player mediaId={mediaId} /></UserContext.Provider>
);
const reports = () => reportPlayback.mock.calls.map(([{ deviceId, deviceName, ...report }]) => report);

beforeEach(() => {
  reportPlayback.mockClear();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

test('reports play, jumps, every ten seconds, and pause', () => {
  render(page(['MANAGE_LIGHTS'], 7));
  const audio = screen.getByTestId('audio');
  act(() => jest.advanceTimersByTime(30000));
  fireEvent.seeked(audio);
  expect(reports()).toEqual([]);

  fireEvent.playing(audio);
  audio.currentTime = 42;
  fireEvent.seeked(audio);
  act(() => jest.advanceTimersByTime(10000));
  fireEvent.pause(audio);
  fireEvent.ended(audio);
  expect(reports()).toEqual([
    { mediaId: 7, positionSeconds: 0, playing: true },
    { mediaId: 7, positionSeconds: 42, playing: true },
    { mediaId: 7, positionSeconds: 42, playing: true },
    { mediaId: 7, positionSeconds: 42, playing: false },
  ]);
});

test('leaving the page says that it stopped', () => {
  const { unmount } = render(page(['MANAGE_LIGHTS'], 7));
  fireEvent.playing(screen.getByTestId('audio'));
  unmount();
  expect(reports()[1]).toMatchObject({ mediaId: 7, playing: false });
});

test('a player who may not manage the lights sends nothing', () => {
  render(page([], 7));
  fireEvent.playing(screen.getByTestId('audio'));
  act(() => jest.advanceTimersByTime(30000));
  expect(reportPlayback).not.toHaveBeenCalled();
});
