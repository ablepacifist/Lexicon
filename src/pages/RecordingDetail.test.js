import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import RecordingDetail from './RecordingDetail';

jest.mock('../components/Navbar', () => () => null);
jest.mock('../utils/apiUrls', () => ({ getApiUrls: () => ({ lexiconApiUrl: 'https://api.example.com' }) }));

const API = 'https://api.example.com/api/recordings';
const json = (body, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => body });

const finishedRecording = {
  id: 4, type: 'DND_SESSION', title: 'The gates of Blackmoor', status: 'SUMMARIZED', summaryError: null,
  startedAt: '2026-12-15T19:00:00', endedAt: '2026-12-15T22:05:00',
  summary: '## Story\nThey met **Thorgrim**.\n## Loot and rewards\n- <img src=x onerror=alert(1)> three gold',
};

/** Answers GET /4 with `answer`, and other requests with the function named after their method and path. */
function serve(answer, otherRequests = {}) {
  global.fetch = jest.fn((url, init) => {
    const request = `${init.method} ${url.slice(API.length)}`;
    if (otherRequests[request]) return otherRequests[request](init);
    return request === 'GET /4' ? json(answer) : json({ success: false, message: `unexpected ${request}` }, 400);
  });
}

const renderPage = () => render(
  <MemoryRouter initialEntries={['/recordings/4']}>
    <Routes>
      <Route path="/recordings/:recordingId" element={<RecordingDetail />} />
      <Route path="/dnd" element={<p>the list page</p>} />
    </Routes>
  </MemoryRouter>,
);

const inDialog = () => within(screen.getByRole('dialog'));

afterEach(() => { delete global.fetch; });

test('a player reads the summary, with markup as plain text and nothing to change', async () => {
  serve({ canManage: false, recording: finishedRecording });
  renderPage();
  expect(await screen.findByRole('heading', { name: 'Story' })).toBeInTheDocument();
  expect(screen.getByText('Thorgrim').tagName).toBe('STRONG');
  expect(screen.getByRole('listitem')).toHaveTextContent('<img src=x onerror=alert(1)> three gold');
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to D&D Campaigns' })).toHaveAttribute('href', '/dnd');
});

test("a recording that isn't there says so and can be tried again", async () => {
  serve(null, { 'GET /4': () => json({ success: false, message: 'Recording not found.' }, 404) });
  renderPage();
  expect(await screen.findByRole('alert')).toHaveTextContent('Recording not found.');
  serve({ canManage: false, recording: finishedRecording });
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('heading', { name: 'The gates of Blackmoor' })).toBeInTheDocument();
});

test('a manager edits the title and summary', async () => {
  serve({ canManage: true, recording: finishedRecording }, {
    'PUT /4': (init) => json({ canManage: true, recording: { ...finishedRecording, ...JSON.parse(init.body) } }),
  });
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Session 12' } });
  fireEvent.change(screen.getByLabelText('Summary'), { target: { value: '## Story\nShorter.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('heading', { name: 'Session 12' })).toBeInTheDocument();
  expect(screen.getByText('Shorter.')).toBeInTheDocument();
});

test('deleting asks first and then goes back to the list', async () => {
  serve({ canManage: true, recording: finishedRecording }, { 'DELETE /4': () => json({ success: true }) });
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
  fireEvent.click(inDialog().getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(global.fetch).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  fireEvent.click(inDialog().getByRole('button', { name: 'Delete' }));
  expect(await screen.findByText('the list page')).toBeInTheDocument();
  expect(global.fetch).toHaveBeenLastCalledWith(`${API}/4`, expect.objectContaining({ method: 'DELETE' }));
});

test('a failed summary shows why and can be asked for again', async () => {
  const failedRecording = {
    ...finishedRecording, status: 'AWAITING_SUMMARY', summary: null, summaryError: 'The brain left out: Story.',
  };
  serve({ canManage: true, recording: failedRecording }, {
    'POST /4/request-summary': () => json({ canManage: true, recording: { ...failedRecording, summaryError: null } }),
  });
  renderPage();
  expect(await screen.findByText('The brain left out: Story.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Write the summary again' }));
  expect(await screen.findByText('Waiting for its summary.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Write the summary again' })).not.toBeInTheDocument();
});

test('the transcript loads only when asked for', async () => {
  serve({ canManage: true, recording: finishedRecording }, {
    'GET /4/transcript': () => json({
      transcript: [{ sequenceNumber: 0, secondsFromStart: 3725, text: 'I open the door.' }],
    }),
  });
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Show transcript' }));
  expect(await screen.findByText('I open the door.')).toBeInTheDocument();
  expect(screen.getByText('1:02:05')).toBeInTheDocument();
});

test('a refused change is shown and nothing is lost', async () => {
  serve({ canManage: true, recording: finishedRecording }, { 'DELETE /4': () => json(null, 500) });
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
  fireEvent.click(inDialog().getByRole('button', { name: 'Delete' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on the server');
  expect(screen.getByRole('heading', { name: 'Story' })).toBeInTheDocument();
});
