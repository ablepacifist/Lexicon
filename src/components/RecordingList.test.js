import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RecordingList from './RecordingList';

jest.mock('../utils/apiUrls', () => ({ getApiUrls: () => ({ lexiconApiUrl: 'https://api.example.com' }) }));

const API = 'https://api.example.com/api/recordings';
const json = (body, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => body });

const finishedRecording = {
  id: 4, type: 'DND_SESSION', title: 'The gates of Blackmoor', status: 'SUMMARIZED', summary: null,
  startedAt: '2026-12-15T19:00:00', endedAt: '2026-12-15T22:05:00',
};
const failedRecording = {
  id: 5, type: 'DND_SESSION', title: 'D&D session', status: 'AWAITING_SUMMARY', summary: null,
  summaryError: 'No such model.', startedAt: '2026-12-16T19:00:00', endedAt: '2026-12-16T19:30:00',
};

const renderList = () => render(
  <MemoryRouter>
    <RecordingList type="DND_SESSION" emptyText="No session notes yet." howToRecord="Say start the session." />
  </MemoryRouter>,
);

afterEach(() => { delete global.fetch; });

test('a player sees the finished recordings and no controls', async () => {
  global.fetch = jest.fn(() => json({ canManage: false, recordings: [finishedRecording] }));
  renderList();
  const link = await screen.findByRole('link', { name: /The gates of Blackmoor/ });
  expect(link).toHaveAttribute('href', '/recordings/4');
  expect(link).toHaveTextContent('3 h 5 min');
  expect(global.fetch).toHaveBeenCalledWith(`${API}?type=DND_SESSION`, expect.anything());
  expect(screen.queryByText('Summary ready')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Names and words' })).not.toBeInTheDocument();
});

test('a manager sees the status of each recording', async () => {
  global.fetch = jest.fn(() => json({
    canManage: true, recordings: [failedRecording, finishedRecording], vocabulary: '',
  }));
  renderList();
  expect(await screen.findByText('No summary')).toBeInTheDocument();
  expect(screen.getByText('Summary ready')).toBeInTheDocument();
  expect(screen.getByText('Say start the session.')).toBeInTheDocument();
});

test('a manager edits the names, and a refusal keeps what was typed', async () => {
  let refuse = true;
  global.fetch = jest.fn((url, init) => {
    if (init.method !== 'PUT') return json({ canManage: true, recordings: [], vocabulary: 'Strahd' });
    if (refuse) return json({ success: false, message: 'Keep the list under 1000 characters.' }, 400);
    return json({ success: true, vocabulary: JSON.parse(init.body).vocabulary });
  });
  renderList();
  expect(await screen.findByText('No session notes yet.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Names and words' }));
  const input = screen.getByRole('textbox');
  expect(input).toHaveValue('Strahd');
  fireEvent.change(input, { target: { value: 'Strahd, Blackmoor' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('Keep the list under 1000 characters.')).toBeInTheDocument();
  expect(input).toHaveValue('Strahd, Blackmoor');

  refuse = false;
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(global.fetch).toHaveBeenLastCalledWith(`${API}/vocabulary`, expect.objectContaining({
    method: 'PUT', body: JSON.stringify({ type: 'DND_SESSION', vocabulary: 'Strahd, Blackmoor' }),
  }));
});

test('a failed load can be tried again', async () => {
  global.fetch = jest.fn(() => Promise.reject(new TypeError('Failed to fetch')));
  renderList();
  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't reach the server");
  global.fetch = jest.fn(() => json({ canManage: false, recordings: [finishedRecording] }));
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('The gates of Blackmoor')).toBeInTheDocument();
});
