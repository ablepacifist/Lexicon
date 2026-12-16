import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import VideoPlayer from './VideoPlayer';
import { UserContext } from '../context/UserContext';

jest.mock('../utils/apiUrls', () => ({
  getApiUrls: () => ({ lexiconApiUrl: 'https://api.example.com' }),
}));

const me = { id: 7, username: 'alex' };
const VIDEO = { id: 200, title: 'Holiday film', description: '', mediaType: 'VIDEO', isPublic: true };
const NO_PICTURE = /sound but not its picture/;

async function openVideo() {
  global.fetch = jest.fn((url) => Promise.resolve({
    ok: true, status: 200, json: async () => (url.endsWith('/api/media/public') ? [VIDEO] : []),
  }));
  render(
    <UserContext.Provider value={{ user: me, setUser: () => {} }}>
      <MemoryRouter><VideoPlayer /></MemoryRouter>
    </UserContext.Provider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: /Holiday film/ }));
  await screen.findByRole('button', { name: /Fullscreen/ });
  return screen.getByText(/does not support the video tag/);
}

function playWithWidth(video, videoWidth) {
  Object.defineProperty(video, 'videoWidth', { configurable: true, value: videoWidth });
  fireEvent.playing(video);
}

beforeEach(() => {
  jest.spyOn(window.HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  jest.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
  delete global.fetch;
});

test('the fullscreen button enlarges the video itself', async () => {
  const video = await openVideo();
  video.requestFullscreen = jest.fn(() => Promise.resolve());
  fireEvent.click(screen.getByRole('button', { name: /Fullscreen/ }));
  expect(video.requestFullscreen).toHaveBeenCalledTimes(1);
});

test('iPhones use their own fullscreen call', async () => {
  const video = await openVideo();
  video.webkitEnterFullscreen = jest.fn();
  fireEvent.click(screen.getByRole('button', { name: /Fullscreen/ }));
  expect(video.webkitEnterFullscreen).toHaveBeenCalledTimes(1);
});

test('a refused fullscreen says so', async () => {
  const video = await openVideo();
  video.requestFullscreen = jest.fn(() => Promise.reject(new Error('denied')));
  fireEvent.click(screen.getByRole('button', { name: /Fullscreen/ }));
  expect(await screen.findByText("Couldn't open fullscreen.")).toBeInTheDocument();
});

test('a video that plays without a picture is explained', async () => {
  const video = await openVideo();
  playWithWidth(video, 0);
  expect(screen.getByText(NO_PICTURE)).toBeInTheDocument();
});

test('a video with a picture shows no message', async () => {
  const video = await openVideo();
  playWithWidth(video, 1920);
  expect(screen.queryByText(NO_PICTURE)).not.toBeInTheDocument();
});
