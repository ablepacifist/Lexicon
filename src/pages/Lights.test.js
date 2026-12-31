import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Lights from './Lights';
import { UserContext } from '../context/UserContext';
import { thisBrowserId, thisBrowserName } from '../utils/thisBrowser';

jest.mock('../components/Navbar', () => () => null);
jest.mock('../utils/apiUrls', () => ({ getApiUrls: () => ({ lexiconApiUrl: 'https://api.example.com' }) }));

const API = 'https://api.example.com/api/lights';
const admin = { id: 1, username: 'zx', permissions: ['MANAGE_LIGHTS'] };
const player = { id: 2, username: 'bob', permissions: [] };

const state = (values) => ({
  on: true, brightness: 60, hue: null, saturation: null, colorTemperatureKelvin: null, ...values,
});
const LAMP = {
  id: 1, name: 'Lamp', type: 'TAPO', groupName: 'Office', supportsColor: true, supportsColorTemperature: true,
  reachable: true, state: state({ hue: 240, saturation: 80 }),
};
const HALL = {
  id: 2, name: 'Hall', type: 'ZIGBEE', groupName: null, supportsColor: false, supportsColorTemperature: false,
  reachable: true, state: state({ on: false }),
};
const PORCH = { ...HALL, id: 3, name: 'Porch', reachable: false };

const COLORS = [{ hue: 0, saturation: 100, brightness: 100 }, { hue: 240, saturation: 100, brightness: 100 }];
const SUNSET = { id: 5, name: 'Sunset', colors: COLORS, secondsPerColor: 10, savedLights: null };
const EVENING = { id: 6, name: 'Evening', colors: null, secondsPerColor: null, savedLights: { 1: state({ hue: 30, saturation: 90 }), 2: state({}) } };
const show = (values) => ({
  mode: 'SCENE', sceneId: 5, deviceId: null, groupName: 'all', brightness: 100, secondsPerColor: 10, timingMillis: 0, ...values,
});

const LEXI = { id: 'lexi', name: 'Lexi Pi', mode: 'PLAYBACK', available: true, playing: null };
const ALISON = { id: 'game-alison', name: 'Alison', mode: 'GAME', available: false, playing: null };

let home;
let requests;
let answers;

/** Answers like Lexicon's /api/lights; `answers` replaces the answer to one "METHOD /path". */
function installServer() {
  home = { hubConnected: true, lights: [LAMP, HALL, PORCH], groups: ['Office'], scenes: [SUNSET, EVENING], syncDevices: [LEXI, ALISON] };
  requests = [];
  answers = {};
  global.fetch = jest.fn(async (url, init = {}) => {
    const key = `${init.method || 'GET'} ${url.replace(API, '')}`;
    requests.push({ key, body: init.body && JSON.parse(init.body) });
    const { status = 200, body = key === 'GET ' ? home : { success: true, message: 'OK', skipped: [] } } = answers[key] || {};
    return { ok: status < 400, status, json: async () => body };
  });
}

/** The browser's event stream, which the test environment lacks. */
class FakeEventSource {
  static CLOSED = 2;
  static opened = [];
  constructor(url) {
    this.url = url;
    this.listeners = {};
    this.close = jest.fn();
    FakeEventSource.opened.push(this);
  }
  addEventListener(name, listener) { this.listeners[name] = listener; }
  send(update) { act(() => this.listeners.lights({ data: JSON.stringify(update) })); }
}

const renderAs = (user) => render(
  <UserContext.Provider value={{ user, setUser: () => {} }}>
    <MemoryRouter><Lights /></MemoryRouter>
  </UserContext.Provider>,
);
const row = (id) => within(screen.getByTestId(`light-${id}`));
const dialog = () => within(screen.getByRole('dialog'));
/** Presses something on the `screen`, or only within one part of it. */
// eslint-disable-next-line testing-library/prefer-screen-queries
const press = (part, role, name) => fireEvent.click(part.getByRole(role, { name }));
const sent = (key) => requests.filter((request) => request.key === key).map((request) => request.body);
const changes = () => requests.filter((request) => request.key.startsWith('PUT'));
const running = () => within(screen.getByRole('region', { name: 'Running now' }));
const update = (values) => FakeEventSource.opened[0].send({ ...home, ...values });

/** Opens the page as an admin, on one of its tabs. */
async function openPage(tab = 'Lights') {
  const view = renderAs(admin);
  fireEvent.click(await screen.findByRole('tab', { name: tab }));
  return view;
}
/** Opens what one light can do. */
function openLight(id) {
  fireEvent.click(row(id).getAllByRole('button')[0]);
  return dialog();
}

beforeEach(() => {
  FakeEventSource.opened = [];
  global.EventSource = FakeEventSource;
  installServer();
});
afterEach(() => {
  jest.useRealTimers();
  delete global.fetch;
  delete global.EventSource;
});

test('a player who is not an admin sees no controls and nothing is asked', () => {
  renderAs(player);
  expect(screen.getByText('Admins only')).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalled();
  expect(FakeEventSource.opened).toHaveLength(0);
});

test('the page shows one tab at a time', async () => {
  await openPage();
  expect(screen.getByTestId('light-1')).toBeInTheDocument();
  expect(screen.queryByText('Sunset')).not.toBeInTheDocument();
  expect(screen.queryByText('Lexi Pi')).not.toBeInTheDocument();
  press(screen, 'tab', 'Scenes');
  expect(screen.getByText('Sunset')).toBeInTheDocument();
  expect(screen.queryByTestId('light-1')).not.toBeInTheDocument();
});

test('a row says how its light is, with the lights out of reach last', async () => {
  home.lights = [PORCH, LAMP, HALL];
  await openPage();
  expect(row(1).getByText('On, 60% · Office')).toBeInTheDocument();
  expect(row(2).getByText('Off')).toBeInTheDocument();
  expect(row(3).getByText('Not reachable')).toBeInTheDocument();
  expect(row(3).getByRole('switch')).toBeDisabled();
  expect(screen.getAllByRole('listitem').map((item) => item.dataset.testid)).toEqual(['light-1', 'light-2', 'light-3']);
});

test('each light offers only what it can do', async () => {
  await openPage();
  expect(openLight(1).getByLabelText('Color')).toHaveValue('240');
  expect(dialog().queryByLabelText('Warm to cool')).not.toBeInTheDocument();
  press(dialog(), 'button', 'White');
  expect(dialog().getByLabelText('Warm to cool')).toBeInTheDocument();
  expect(dialog().queryByLabelText('Color')).not.toBeInTheDocument();
  press(dialog(), 'button', 'Done');

  expect(openLight(2).getByText("This bulb can't show colors.")).toBeInTheDocument();
  expect(dialog().queryByLabelText('Color')).not.toBeInTheDocument();
  expect(dialog().queryByLabelText('Warm to cool')).not.toBeInTheDocument();
  press(dialog(), 'button', 'Done');

  expect(openLight(3).getByLabelText('Brightness')).toBeDisabled();
});

test('a switch shows the change at once and sends it', async () => {
  await openPage();
  press(row(2), 'switch', 'Hall');
  expect(row(2).getByRole('switch')).toBeChecked();
  await waitFor(() => expect(changes()).toEqual([{ key: 'PUT /devices/2/state', body: { on: true } }]));
});

test('dragging a slider sends one change, and turns the light on', async () => {
  await openPage();
  jest.useFakeTimers();
  const slider = openLight(2).getByLabelText('Brightness');
  [50, 40, 30].forEach((value) => fireEvent.change(slider, { target: { value } }));
  expect(slider).toHaveValue('30');
  expect(changes()).toEqual([]);
  await act(async () => { jest.advanceTimersByTime(300); });
  expect(changes()).toEqual([{ key: 'PUT /devices/2/state', body: { brightness: 30, on: true } }]);
  expect(row(2).getByText('On, 30%')).toBeInTheDocument();
});

test('a color picked just before is kept when its strength changes', async () => {
  await openPage();
  jest.useFakeTimers();
  press(openLight(1), 'button', 'Green');
  fireEvent.change(dialog().getByLabelText('Color strength'), { target: { value: 40 } });
  await act(async () => { jest.advanceTimersByTime(300); });
  expect(changes().map((request) => request.body)).toEqual([
    { hue: 120, saturation: 100, on: true },
    { hue: 120, saturation: 40, on: true },
  ]);
});

test('all lights and a group are changed with one request each', async () => {
  answers['PUT /groups/all/state'] = { body: { success: true, message: 'OK', skipped: ['Porch'] } };
  await openPage();
  expect(screen.getByText('1 of 3 on')).toBeInTheDocument();
  press(screen, 'switch', 'All lights');
  expect(await screen.findByText('Not reachable: Porch.')).toBeInTheDocument();
  expect(row(1).getByRole('switch')).not.toBeChecked();

  press(screen, 'button', 'Office');
  expect(screen.queryByTestId('light-2')).not.toBeInTheDocument();
  expect(row(1).getByRole('switch')).toBeInTheDocument();
  await waitFor(() => expect(changes()).toEqual([{ key: 'PUT /groups/all/state', body: { on: false } }]));
});

test('a group of several lights has its own switch', async () => {
  home.lights = [LAMP, { ...HALL, groupName: 'Office' }, PORCH];
  await openPage();
  press(screen, 'button', 'Office');
  expect(screen.getByText('1 of 2 on')).toBeInTheDocument();
  press(screen, 'switch', 'Office');
  await waitFor(() => expect(changes()).toEqual([{ key: 'PUT /groups/Office/state', body: { on: false } }]));
});

test('coloring every light leaves white-only bulbs alone, without a warning', async () => {
  answers['PUT /groups/all/state'] = { body: { success: true, message: 'OK', skipped: ['Hall', 'Porch'] } };
  await openPage();
  press(within(screen.getByRole('region', { name: 'All lights' })), 'button', 'Color');
  expect(dialog().getByText('Color changes only Lamp.')).toBeInTheDocument();
  press(dialog(), 'button', 'Red');
  await waitFor(() => expect(changes()).toEqual([{ key: 'PUT /groups/all/state', body: { hue: 0, saturation: 100 } }]));
  expect(dialog().getByLabelText('Color')).toHaveValue('0');
  expect(row(2).getByText('Off')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('a refused change says why and shows the real state again', async () => {
  answers['PUT /devices/1/state'] = { status: 503, body: { success: false, message: 'The light hub on the Pi is not connected.' } };
  await openPage();
  press(row(1), 'switch', 'Lamp');
  expect(await screen.findByText('The light hub on the Pi is not connected.')).toBeInTheDocument();
  await waitFor(() => expect(row(1).getByRole('switch')).toBeChecked());
});

test('changes made elsewhere arrive by themselves, and the stream closes with the page', async () => {
  const { unmount } = await openPage();
  const [stream] = FakeEventSource.opened;
  expect(stream.url).toBe(`${API}/updates`);
  update({ lights: [{ ...LAMP, state: state({ on: false }) }] });
  expect(row(1).getByText('Off · Office')).toBeInTheDocument();
  update({ hubConnected: false });
  expect(screen.getByRole('alert')).toHaveTextContent('hub on the Pi is not connected');
  unmount();
  expect(stream.close).toHaveBeenCalled();
});

test('a light can be renamed and grouped, and a refusal stays in the dialog', async () => {
  answers['PUT /devices/2'] = { status: 400, body: { success: false, message: 'Choose another group name.' } };
  await openPage();
  press(openLight(2), 'button', 'Name and group');
  fireEvent.change(dialog().getByLabelText('Name'), { target: { value: 'Stairs' } });
  fireEvent.change(dialog().getByLabelText(/Group/), { target: { value: 'all' } });
  press(dialog(), 'button', 'Save');
  expect(await dialog().findByText('Choose another group name.')).toBeInTheDocument();

  delete answers['PUT /devices/2'];
  fireEvent.change(dialog().getByLabelText(/Group/), { target: { value: 'Upstairs' } });
  press(dialog(), 'button', 'Save');
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(changes().pop()).toEqual({ key: 'PUT /devices/2', body: { name: 'Stairs', groupName: 'Upstairs' } });
});

test('removing a light asks first', async () => {
  await openPage();
  press(openLight(2), 'button', 'Name and group');
  press(dialog(), 'button', 'Remove light');
  expect(await screen.findByText('Remove Hall?')).toBeInTheDocument();
  expect(requests.some((request) => request.key.startsWith('DELETE'))).toBe(false);
  press(screen, 'button', 'Remove');
  expect(await screen.findByText('Hall was removed.')).toBeInTheDocument();
  expect(requests.some((request) => request.key === 'DELETE /devices/2')).toBe(true);
});

test('adding a light opens the hub for new bulbs, also when there are no lights yet', async () => {
  answers['POST /pairing'] = { body: { success: true, message: 'Switch the new bulb on near the Pi.', seconds: 240 } };
  home = { ...home, lights: [], groups: [] };
  renderAs(admin);
  fireEvent.click(await screen.findByRole('button', { name: 'Add a light' }));
  expect(await screen.findByText(/Switch the new bulb on near the Pi\./)).toBeInTheDocument();
  expect(screen.queryByRole('tab')).not.toBeInTheDocument();
});

test('a scene starts with one press, for the chosen lights, and stops with another', async () => {
  await openPage('Scenes');
  press(screen, 'button', 'Office');
  press(screen, 'button', 'Sunset');
  await waitFor(() => expect(sent('PUT /show')).toEqual([{ mode: 'SCENE', sceneId: 5, groupName: 'Office' }]));

  update({ show: show({ groupName: 'Office' }) });
  expect(running().getByText('Moving on Office')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sunset' })).toHaveAttribute('aria-pressed', 'true');
  press(screen, 'button', 'Sunset');
  await waitFor(() => expect(sent('DELETE /show')).toHaveLength(1));
});

test('a scene that runs for one group starts for all lights when they are chosen', async () => {
  home.show = show({ groupName: 'Office' });
  await openPage('Scenes');
  expect(screen.getByRole('button', { name: 'Sunset' })).toHaveAttribute('aria-pressed', 'false');
  press(screen, 'button', 'Sunset');
  await waitFor(() => expect(sent('PUT /show')).toEqual([{ mode: 'SCENE', sceneId: 5, groupName: 'all' }]));
  expect(sent('DELETE /show')).toEqual([]);
});

test('what runs can be dimmed and stopped on every tab, and its speed changed with the scenes', async () => {
  home.show = show({ brightness: 70 });
  await openPage();
  // The brightness of the lights themselves would end the scene
  expect(screen.getAllByLabelText('Brightness')).toHaveLength(1);
  fireEvent.change(running().getByLabelText('Brightness'), { target: { value: '50' } });
  const settings = { mode: 'SCENE', sceneId: 5, deviceId: null, groupName: 'all', timingMillis: 0 };
  await waitFor(() => expect(sent('PUT /show')).toEqual([{ ...settings, brightness: 50, secondsPerColor: 10 }]));

  press(screen, 'tab', 'Scenes');
  fireEvent.change(screen.getByLabelText('Time per color'), { target: { value: '3' } });
  await waitFor(() => expect(sent('PUT /show').pop()).toEqual({ ...settings, brightness: 70, secondsPerColor: 3 }));
  press(running(), 'button', 'Stop');
  await waitFor(() => expect(sent('DELETE /show')).toHaveLength(1));
});

const syncTo = (name) => within(screen.getByRole('group', { name: 'Sync the lights to' })).getByRole('button', { name });

test('the lights sync to the chosen device and say what they follow', async () => {
  await openPage('Sync');
  expect(syncTo(/^This website/)).toHaveTextContent('Nothing playing');
  expect(syncTo(/^Alison/)).toBeDisabled();
  expect(screen.queryByLabelText('Timing')).not.toBeInTheDocument();
  fireEvent.click(syncTo(/^Lexi Pi/));
  await waitFor(() => expect(sent('PUT /show')).toEqual([{ mode: 'PLAYBACK', groupName: 'all', deviceId: 'lexi' }]));

  const following = (deviceId, mode = 'PLAYBACK') => show({ mode, sceneId: null, deviceId });
  update({ show: following('lexi') });
  expect(running().getByText('Synced to Lexi Pi')).toBeInTheDocument();
  expect(running().getByText('Waiting for it to play something.')).toBeInTheDocument();
  update({ show: following('lexi'), syncDevices: [{ ...LEXI, playing: 'A song' }, ALISON] });
  expect(running().getByText('Playing "A song" on all lights')).toBeInTheDocument();
  expect(screen.getByLabelText('Timing')).toHaveAttribute('aria-valuetext', 'Normal');
  fireEvent.click(syncTo(/^Lexi Pi/));
  await waitFor(() => expect(sent('DELETE /show')).toHaveLength(1));

  update({ show: following('game-alison', 'GAME') });
  expect(running().getByText(/^Waiting: it isn't connected/)).toBeInTheDocument();
  update({ show: following('game-alison', 'GAME'), syncDevices: [LEXI, { ...ALISON, available: true }] });
  expect(running().getByText('Following the game on all lights')).toBeInTheDocument();
});

test('this website is offered once, by that name, also before it played anything', async () => {
  home.syncDevices = [LEXI, { ...LEXI, id: thisBrowserId(), name: 'Chrome on Windows', playing: 'A film' }];
  await openPage('Sync');
  expect(syncTo(/^This website/)).toHaveTextContent('Playing "A film"');
  expect(screen.queryByText('Chrome on Windows')).not.toBeInTheDocument();
  fireEvent.click(syncTo(/^This website/));
  await waitFor(() => expect(sent('PUT /show')).toEqual([
    { mode: 'PLAYBACK', groupName: 'all', deviceId: thisBrowserId(), deviceName: thisBrowserName() },
  ]));
});

test('a new moving scene is saved with its colors and speed', async () => {
  await openPage('Scenes');
  press(screen, 'button', 'New scene');
  fireEvent.change(dialog().getByLabelText('Name'), { target: { value: 'Lava' } });
  fireEvent.change(dialog().getByLabelText('Color 2'), { target: { value: '#ff8000' } });
  press(dialog(), 'button', 'Add a color');
  press(dialog(), 'button', 'Remove color 1');
  press(dialog(), 'button', 'Save');
  const orange = { hue: 30, saturation: 100, brightness: 100 };
  await waitFor(() => expect(sent('POST /scenes')).toEqual([{ name: 'Lava', colors: [orange, orange], secondsPerColor: 5 }]));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

test('a refused scene keeps the dialog open and says why', async () => {
  answers['PUT /scenes/5'] = { status: 400, body: { success: false, message: 'Choose 2 to 12 colors.' } };
  await openPage('Scenes');
  press(screen, 'button', 'Edit scenes');
  press(screen, 'button', 'Edit Sunset');
  press(dialog(), 'button', 'Save');
  expect(await screen.findByText('Choose 2 to 12 colors.')).toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'Edit Sunset' })).toBeInTheDocument();
  expect(sent('PUT /show')).toEqual([]);
});

test('the current look can be saved, brought back and deleted', async () => {
  await openPage('Scenes');
  press(screen, 'button', 'New scene');
  press(dialog(), 'button', 'The lights as they are now');
  fireEvent.change(dialog().getByLabelText('Name'), { target: { value: 'Movie night' } });
  press(dialog(), 'button', 'Save');
  await waitFor(() => expect(sent('POST /scenes')).toEqual([{ name: 'Movie night' }]));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

  press(screen, 'button', 'Evening');
  await waitFor(() => expect(sent('POST /scenes/6/apply')).toHaveLength(1));

  press(screen, 'button', 'Edit scenes');
  press(screen, 'button', 'Edit Evening');
  press(dialog(), 'button', 'Delete scene');
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(sent('DELETE /scenes/6')).toHaveLength(1));
});

test('the lights as they are now can only be saved while nothing moves them', async () => {
  home.show = show();
  await openPage('Scenes');
  press(screen, 'button', 'New scene');
  expect(dialog().getByRole('button', { name: 'The lights as they are now' })).toBeDisabled();
  expect(dialog().getByText(/stop what is running first/)).toBeInTheDocument();
});
