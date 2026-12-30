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
const card = (id) => within(screen.getByTestId(`light-${id}`));
const changes = () => requests.filter((request) => request.key.startsWith('PUT'));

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

test('each light offers only what it can do', async () => {
  renderAs(admin);
  await screen.findByTestId('light-1');
  expect(card(1).getByText('On, 60%')).toBeInTheDocument();
  expect(card(1).getByLabelText('Color')).toHaveValue('240');
  expect(card(2).getByText('Off')).toBeInTheDocument();
  expect(card(2).queryByLabelText('Color')).not.toBeInTheDocument();
  expect(card(2).queryByLabelText('White')).not.toBeInTheDocument();
  expect(card(3).getByText('Not reachable')).toBeInTheDocument();
  expect(card(3).getByRole('switch')).toBeDisabled();
  expect(card(3).getByLabelText('Brightness')).toBeDisabled();
});

test('a switch shows the change at once and sends it', async () => {
  renderAs(admin);
  await screen.findByTestId('light-2');
  fireEvent.click(card(2).getByRole('switch', { name: 'Hall' }));
  expect(card(2).getByRole('switch')).toBeChecked();
  await waitFor(() => expect(changes()).toEqual([{ key: 'PUT /devices/2/state', body: { on: true } }]));
});

test('dragging a slider sends one change, and turns the light on', async () => {
  renderAs(admin);
  await screen.findByTestId('light-2');
  jest.useFakeTimers();
  const slider = card(2).getByLabelText('Brightness');
  [50, 40, 30].forEach((value) => fireEvent.change(slider, { target: { value } }));
  expect(slider).toHaveValue('30');
  expect(changes()).toEqual([]);
  await act(async () => { jest.advanceTimersByTime(300); });
  expect(changes()).toEqual([{ key: 'PUT /devices/2/state', body: { brightness: 30, on: true } }]);
  expect(card(2).getByText('On, 30%')).toBeInTheDocument();
});

test('a color picked just before is kept when its strength changes', async () => {
  renderAs(admin);
  await screen.findByTestId('light-1');
  jest.useFakeTimers();
  fireEvent.click(card(1).getByRole('button', { name: 'Green' }));
  fireEvent.change(card(1).getByLabelText('Color strength'), { target: { value: 40 } });
  await act(async () => { jest.advanceTimersByTime(300); });
  expect(changes().map((request) => request.body)).toEqual([
    { hue: 120, saturation: 100, on: true },
    { hue: 120, saturation: 40, on: true },
  ]);
});

test('all lights and a group are changed with one request each', async () => {
  answers['PUT /groups/all/state'] = { body: { success: true, message: 'OK', skipped: ['Porch'] } };
  renderAs(admin);
  const all = within(await screen.findByRole('region', { name: 'All lights' }));
  expect(all.getByText('Color changes only Lamp.')).toBeInTheDocument();
  fireEvent.click(all.getByRole('button', { name: 'Off' }));
  expect(await screen.findByText('Not reachable: Porch.')).toBeInTheDocument();
  expect(card(1).getByRole('switch')).not.toBeChecked();

  fireEvent.click(within(screen.getByRole('region', { name: 'Office' })).getByRole('button', { name: 'On' }));
  await waitFor(() => expect(changes()).toEqual([
    { key: 'PUT /groups/all/state', body: { on: false } },
    { key: 'PUT /groups/Office/state', body: { on: true } },
  ]));
});

test('coloring every light leaves white-only bulbs alone, without a warning', async () => {
  answers['PUT /groups/all/state'] = { body: { success: true, message: 'OK', skipped: ['Hall', 'Porch'] } };
  renderAs(admin);
  const all = within(await screen.findByRole('region', { name: 'All lights' }));
  fireEvent.click(all.getByRole('button', { name: 'Red' }));
  await waitFor(() => expect(changes()).toEqual([{ key: 'PUT /groups/all/state', body: { hue: 0, saturation: 100 } }]));
  expect(card(1).getByLabelText('Color')).toHaveValue('0');
  expect(card(2).getByText('Off')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('a refused change says why and shows the real state again', async () => {
  answers['PUT /devices/1/state'] = { status: 503, body: { success: false, message: 'The light hub on the Pi is not connected.' } };
  renderAs(admin);
  await screen.findByTestId('light-1');
  fireEvent.click(card(1).getByRole('switch'));
  expect(await screen.findByText('The light hub on the Pi is not connected.')).toBeInTheDocument();
  await waitFor(() => expect(card(1).getByRole('switch')).toBeChecked());
});

test('changes made elsewhere arrive by themselves, and the stream closes with the page', async () => {
  const { unmount } = renderAs(admin);
  await screen.findByTestId('light-1');
  const [stream] = FakeEventSource.opened;
  expect(stream.url).toBe(`${API}/updates`);
  stream.send({ ...home, lights: [{ ...LAMP, state: state({ on: false }) }] });
  expect(card(1).getByText('Off')).toBeInTheDocument();
  stream.send({ ...home, hubConnected: false });
  expect(screen.getByRole('alert')).toHaveTextContent('hub on the Pi is not connected');
  unmount();
  expect(stream.close).toHaveBeenCalled();
});

test('a light can be renamed and grouped, and a refusal stays in the dialog', async () => {
  answers['PUT /devices/2'] = { status: 400, body: { success: false, message: 'Choose another group name.' } };
  renderAs(admin);
  await screen.findByTestId('light-2');
  fireEvent.click(card(2).getByRole('button', { name: 'Edit Hall' }));
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.change(sceneDialog().getByLabelText('Name'), { target: { value: 'Stairs' } });
  fireEvent.change(sceneDialog().getByLabelText(/Group/), { target: { value: 'all' } });
  fireEvent.click(sceneDialog().getByRole('button', { name: 'Save' }));
  expect(await dialog.findByText('Choose another group name.')).toBeInTheDocument();

  delete answers['PUT /devices/2'];
  fireEvent.change(sceneDialog().getByLabelText(/Group/), { target: { value: 'Upstairs' } });
  fireEvent.click(sceneDialog().getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(changes().pop()).toEqual({ key: 'PUT /devices/2', body: { name: 'Stairs', groupName: 'Upstairs' } });
});

test('removing a light asks first', async () => {
  renderAs(admin);
  await screen.findByTestId('light-2');
  fireEvent.click(card(2).getByRole('button', { name: 'Edit Hall' }));
  fireEvent.click(screen.getByRole('button', { name: 'Remove light' }));
  expect(await screen.findByText('Remove Hall?')).toBeInTheDocument();
  expect(requests.some((request) => request.key.startsWith('DELETE'))).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
  expect(await screen.findByText('Hall was removed.')).toBeInTheDocument();
  expect(requests.some((request) => request.key === 'DELETE /devices/2')).toBe(true);
});

test('adding a light opens the hub for new bulbs', async () => {
  answers['POST /pairing'] = { body: { success: true, message: 'Switch the new bulb on near the Pi.', seconds: 240 } };
  renderAs(admin);
  fireEvent.click(await screen.findByRole('button', { name: 'Add a light' }));
  expect(await screen.findByText(/Switch the new bulb on near the Pi\./)).toBeInTheDocument();
});

const PANEL = ['region', { name: 'Sync and scenes' }];
const panel = () => within(screen.getByRole(...PANEL));
const sceneDialog = () => within(screen.getByRole('dialog'));
const sent = (key) => requests.filter((request) => request.key === key).map((request) => request.body);

test('a white bulb says why it has no colors', async () => {
  renderAs(admin);
  await screen.findByTestId('light-2');
  expect(card(2).getByText(/can't show colors/)).toBeInTheDocument();
  expect(card(1).queryByText(/can't show colors/)).not.toBeInTheDocument();
});

test('a scene starts with one press, for the chosen lights, and stops with another', async () => {
  renderAs(admin);
  await screen.findByRole(...PANEL);
  fireEvent.change(panel().getByLabelText('Which lights'), { target: { value: 'Office' } });
  fireEvent.click(panel().getByRole('button', { name: /^Sunset/ }));
  await waitFor(() => expect(sent('PUT /show')).toEqual([{ mode: 'SCENE', sceneId: 5, groupName: 'Office' }]));

  FakeEventSource.opened[0].send({ ...home, show: show({ groupName: 'Office' }) });
  expect(panel().getByText('Sunset is moving on Office.')).toBeInTheDocument();
  expect(panel().getByRole('button', { name: /^Sunset/ })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(panel().getByRole('button', { name: /^Sunset/ }));
  await waitFor(() => expect(sent('DELETE /show')).toHaveLength(1));
});

test('speed changes while the scene keeps running', async () => {
  home.show = show({ brightness: 70 });
  renderAs(admin);
  await screen.findByRole(...PANEL);
  fireEvent.change(panel().getByLabelText('Time per color'), { target: { value: '3' } });
  await waitFor(() => expect(sent('PUT /show')).toEqual([
    { mode: 'SCENE', sceneId: 5, deviceId: null, groupName: 'all', brightness: 70, secondsPerColor: 3, timingMillis: 0 },
  ]));
});

const syncTo = (name) => within(panel().getByRole('group', { name: 'Sync the lights to' })).getByRole('button', { name });

test('the lights sync to the chosen device and say what they follow', async () => {
  renderAs(admin);
  await screen.findByRole(...PANEL);
  expect(syncTo(/^This website/)).toHaveTextContent('Nothing playing');
  expect(syncTo(/^Alison/)).toBeDisabled();
  fireEvent.click(syncTo(/^Lexi Pi/));
  await waitFor(() => expect(sent('PUT /show')).toEqual([{ mode: 'PLAYBACK', groupName: 'all', deviceId: 'lexi' }]));

  const update = (values) => FakeEventSource.opened[0].send({ ...home, ...values });
  const following = (deviceId, mode = 'PLAYBACK') => show({ mode, sceneId: null, deviceId });
  update({ show: following('lexi') });
  expect(panel().getByText('Waiting for Lexi Pi to play something.')).toBeInTheDocument();
  update({ show: following('lexi'), syncDevices: [{ ...LEXI, playing: 'A song' }, ALISON] });
  expect(panel().getByText('Synced to "A song" on Lexi Pi, on all lights.')).toBeInTheDocument();
  expect(panel().getByLabelText('Timing')).toHaveAttribute('aria-valuetext', 'Normal');
  fireEvent.click(syncTo(/^Lexi Pi/));
  await waitFor(() => expect(sent('DELETE /show')).toHaveLength(1));

  update({ show: following('game-alison', 'GAME') });
  expect(panel().getByText(/^Waiting for Alison/)).toBeInTheDocument();
  update({ show: following('game-alison', 'GAME'), syncDevices: [LEXI, { ...ALISON, available: true }] });
  expect(panel().getByText('Synced to the game on Alison, on all lights.')).toBeInTheDocument();
});

test('this website is offered once, by that name, also before it played anything', async () => {
  home.syncDevices = [LEXI, { ...LEXI, id: thisBrowserId(), name: 'Chrome on Windows', playing: 'A film' }];
  renderAs(admin);
  await screen.findByRole(...PANEL);
  expect(syncTo(/^This website/)).toHaveTextContent('Playing "A film"');
  expect(panel().queryByText('Chrome on Windows')).not.toBeInTheDocument();
  fireEvent.click(syncTo(/^This website/));
  await waitFor(() => expect(sent('PUT /show')).toEqual([
    { mode: 'PLAYBACK', groupName: 'all', deviceId: thisBrowserId(), deviceName: thisBrowserName() },
  ]));
});

test('a new moving scene is saved with its colors and speed', async () => {
  renderAs(admin);
  await screen.findByRole(...PANEL);
  fireEvent.click(panel().getByRole('button', { name: 'New moving scene' }));
  expect(screen.getByRole('dialog', { name: 'New scene' })).toBeInTheDocument();
  fireEvent.change(sceneDialog().getByLabelText('Name'), { target: { value: 'Lava' } });
  fireEvent.change(sceneDialog().getByLabelText('Color 2'), { target: { value: '#ff8000' } });
  fireEvent.click(sceneDialog().getByRole('button', { name: 'Add a color' }));
  fireEvent.click(sceneDialog().getByRole('button', { name: 'Remove color 1' }));
  fireEvent.click(sceneDialog().getByRole('button', { name: 'Save' }));
  const orange = { hue: 30, saturation: 100, brightness: 100 };
  await waitFor(() => expect(sent('POST /scenes')).toEqual([{ name: 'Lava', colors: [orange, orange], secondsPerColor: 5 }]));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

test('a refused scene keeps the dialog open and says why', async () => {
  answers['PUT /scenes/5'] = { status: 400, body: { success: false, message: 'Choose 2 to 12 colors.' } };
  renderAs(admin);
  await screen.findByRole(...PANEL);
  fireEvent.click(panel().getByRole('button', { name: 'Edit Sunset' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('Choose 2 to 12 colors.')).toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'Edit Sunset' })).toBeInTheDocument();
});

test('the current look can be saved, brought back and deleted', async () => {
  renderAs(admin);
  await screen.findByRole(...PANEL);
  fireEvent.click(panel().getByRole('button', { name: 'Save how the lights are now' }));
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Movie night' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(sent('POST /scenes')).toEqual([{ name: 'Movie night' }]));

  fireEvent.click(panel().getByRole('button', { name: /^Evening/ }));
  await waitFor(() => expect(sent('POST /scenes/6/apply')).toHaveLength(1));

  fireEvent.click(panel().getByRole('button', { name: 'Edit Evening' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete scene' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(sent('DELETE /scenes/6')).toHaveLength(1));
});
