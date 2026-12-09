import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { UserContext } from '../context/UserContext';
import Profile, { formatBytes } from './Profile';
import { ensurePokemonSession } from '../hooks/usePokemonSession';

const mockAvatar = {
  avatarUrl: 'https://api.example/avatar/image/default.jpg',
  uploadAvatar: jest.fn(),
  removeAvatar: jest.fn(),
};
jest.mock('../hooks/useAvatar', () => ({
  DEFAULT_AVATAR: 'https://api.example/avatar/image/default.jpg',
  useAvatar: () => mockAvatar,
}));
jest.mock('../hooks/usePokemonSession', () => ({ ensurePokemonSession: jest.fn() }));
jest.mock('./Navbar', () => () => null);
jest.mock('./NotificationSettings', () => () => <div>notification switches</div>);
jest.mock('../context/NotificationsContext', () => ({
  useNotificationsContext: () => ({ prefs: {}, prefsStatus: 'ready', updatePrefs: jest.fn(), reloadPrefs: jest.fn() }),
}));

const json = (body, status = 200) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });

/** Answers each profile request; `overrides` maps a URL fragment to a response. */
function serve(overrides = {}) {
  global.fetch = jest.fn((url) => {
    const u = String(url);
    const hit = Object.keys(overrides).find((part) => u.includes(part));
    if (hit) return overrides[hit]();
    if (u.includes('/api/players/7')) {
      return json({ displayName: 'Alice A', email: 'a@example.com', registrationDate: '2025-03-04T10:00:00' });
    }
    if (u.includes('/api/media/user/7')) return json([{ fileSize: 1024 * 1024 * 3 }, { fileSize: 1024 * 1024 }]);
    if (u.includes('/api/playlists/user/7')) return json([{ id: 1 }]);
    if (u.includes('/api/player/7')) return json({ level: 4 });
    if (u.includes('/api/pokemon/player/stats')) {
      return json({ level: 3, xpProgress: 250, xpRequired: 1000, totalCaught: 12, coins: 40, totalKm: 2.5, team: null });
    }
    return json({});
  });
}

// CRA resets every mock before each test, so implementations are set here.
beforeEach(() => {
  ensurePokemonSession.mockResolvedValue(true);
  mockAvatar.avatarUrl = 'https://api.example/avatar/image/default.jpg';
});

afterEach(() => { delete global.fetch; });

function renderProfile(setUser = jest.fn()) {
  return render(
    <UserContext.Provider value={{ user: { id: 7, username: 'alice' }, setUser }}>
      <MemoryRouter><Profile /></MemoryRouter>
    </UserContext.Provider>,
  );
}

test('shows each app with its numbers and the account from the server', async () => {
  serve();
  renderProfile();

  expect(await screen.findByRole('heading', { name: 'Alice A' })).toBeInTheDocument();
  expect(await screen.findByText('4 MB')).toBeInTheDocument();
  expect(screen.getByText('2')).toBeInTheDocument(); // uploads
  expect(await screen.findByText('Level 3')).toBeInTheDocument(); // PokéWorld
  expect(await screen.findByText('Level 4')).toBeInTheDocument(); // Alchemy
  expect(screen.getByText('None yet')).toBeInTheDocument();
  // registrationDate is what the server sends; the old page read createdAt and never showed it.
  expect(screen.getByText('Member since')).toBeInTheDocument();
  expect(screen.getByText('a@example.com')).toBeInTheDocument();
});

test('a game server that is down shows as a failure with a retry, not as no progress', async () => {
  let pokemonUp = false;
  serve({ '/api/pokemon/player/stats': () => (pokemonUp ? json({ level: 9, xpProgress: 0, xpRequired: 0 }) : json({}, 500)) });
  renderProfile();

  expect(await screen.findByText("Couldn't load your PokéWorld stats.")).toBeInTheDocument();
  const card = screen.getByRole('article', { name: 'PokéWorld' });
  pokemonUp = true;
  fireEvent.click(within(card).getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Level 9')).toBeInTheDocument();
});

test('removing the photo asks first and says when it failed', async () => {
  serve();
  mockAvatar.avatarUrl = 'https://api.example/avatar/image/alice.jpg?t=1';
  mockAvatar.removeAvatar.mockRejectedValueOnce(new Error("Couldn't remove your photo. Try again in a minute."));
  renderProfile();

  fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
  expect(mockAvatar.removeAvatar).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove photo' }));

  expect(await screen.findByText("Couldn't remove your photo. Try again in a minute.")).toBeInTheDocument();
  expect(mockAvatar.removeAvatar).toHaveBeenCalledWith(7);
});

test('there is no Remove photo button while the default picture shows', () => {
  serve();
  renderProfile();
  expect(screen.queryByRole('button', { name: 'Remove photo' })).toBeNull();
});

test('signing out ends the session on the server, then signs out here', async () => {
  serve();
  const setUser = jest.fn();
  renderProfile(setUser);

  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

  await waitFor(() => expect(setUser).toHaveBeenCalledWith(null));
  const logout = global.fetch.mock.calls.find(([url]) => String(url).endsWith('/api/auth/logout'));
  expect(logout).toBeDefined();
  expect(logout[1]).toEqual(expect.objectContaining({ method: 'POST', credentials: 'include' }));
});

test('signing out still signs out here when the server cannot be reached', async () => {
  serve({ '/api/auth/logout': () => Promise.reject(new TypeError('Failed to fetch')) });
  const setUser = jest.fn();
  renderProfile(setUser);

  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

  await waitFor(() => expect(setUser).toHaveBeenCalledWith(null));
});

test('formatBytes reads like storage', () => {
  expect(formatBytes(0)).toBe('0 MB');
  expect(formatBytes(1536 * 1024)).toBe('1.5 MB');
  expect(formatBytes(250 * 1024 ** 3)).toBe('250 GB');
});
