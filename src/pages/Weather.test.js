import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Weather from './Weather';

jest.mock('../components/Navbar', () => () => null);
jest.mock('../utils/apiUrls', () => ({ getApiUrls: () => ({ lexiconApiUrl: 'https://api.example.com' }) }));
// Leaflet needs a real browser; the picker's own job is only to hand back a position
jest.mock('../components/WeatherPlacePicker', () => ({ onChoose }) => (
  <button type="button" onClick={() => onChoose(44.98432, -93.26871)}>Choose Minneapolis</button>
));

const LOCATION = { placeName: 'Minneapolis, MN', latitude: 44.98, longitude: -93.27, units: 'IMPERIAL', followDeviceLocation: false };

const REPORT = {
  place: 'Minneapolis, MN', units: 'IMPERIAL', temperatureUnit: '°F', speedUnit: 'mph', amountUnit: 'in',
  updatedAt: '8:30 AM', stale: false,
  summary: 'Snow likely starting around 8 AM tomorrow. About 4.5 inches of snow in the next two days.',
  current: {
    description: 'Cloudy', temperature: 40, feelsLike: 35, humidity: 76, dewpoint: 33, windSpeed: 7, windGust: null,
    windDirection: 'E', wind: 'E 7 mph', precipitationKind: 'NONE', precipitation: null, precipitationChance: 20,
    observedAt: '7:53 AM', station: 'KMSP',
  },
  hourly: [
    { time: '2026-12-22T08:00-06:00', timeLabel: '8 AM', dayLabel: 'Tue', temperature: 40, feelsLike: 36, humidity: 92,
      precipitationChance: 20, precipitationKind: 'DRIZZLE', precipitation: 'Patchy light drizzle',
      precipitationAmount: 0, snowAmount: 0, iceAmount: 0, windSpeed: 5, windGust: 9, windDirection: 'E',
      wind: 'E 5 mph, gusts 9 mph', skyCover: 100, sky: 'Cloudy', daytime: true },
    { time: '2026-12-23T12:00-06:00', timeLabel: '12 PM', dayLabel: 'Wed', temperature: 25, feelsLike: 12, humidity: 90,
      precipitationChance: 96, precipitationKind: 'SNOW', precipitation: 'Snow', precipitationAmount: 0.06,
      snowAmount: 0.32, iceAmount: 0, windSpeed: 18, windGust: 35, windDirection: 'NNW',
      wind: 'NNW 18 mph, gusts 35 mph', skyCover: 100, sky: 'Cloudy', daytime: true },
  ],
  daily: [
    { name: 'Today', startTime: '2026-12-22T06:00-06:00', daytime: true, temperature: 43, precipitationChance: 27,
      wind: 'NNE 0 to 10 mph', shortForecast: 'Areas Of Drizzle', detailedForecast: 'Areas of drizzle. Cloudy.' },
  ],
  alerts: [
    { event: 'Winter Storm Warning', headline: 'Winter Storm Warning until Thursday', severity: 'Severe',
      description: 'Heavy snow expected.', instruction: 'Stay off the roads.', starts: 'Wed 6:00 AM',
      ends: 'Thu 6:00 AM', sender: 'NWS Twin Cities/Chanhassen MN' },
  ],
  sun: { sunrise: '7:49 AM', sunset: '4:34 PM' },
};

/** A fetch that answers like Lexicon's /api/weather; the test changes `server` to change the answers. */
let server;
function installServer() {
  global.fetch = jest.fn(async (url, init = {}) => {
    const method = init.method || 'GET';
    const path = url.replace('https://api.example.com', '');
    const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
    if (path === '/api/weather/settings' && method === 'GET') {
      return reply(200, server.enabled ? { enabled: true, location: LOCATION } : { enabled: false });
    }
    if (path === '/api/weather/settings' && method === 'PUT') {
      server.saved.push(JSON.parse(init.body));
      server.enabled = true;
      return reply(200, { enabled: true, location: LOCATION });
    }
    if (path === '/api/weather/settings' && method === 'DELETE') {
      server.enabled = false;
      return reply(200, { enabled: false });
    }
    if (path === '/api/weather') {
      if (server.weatherDown) return reply(503, { message: "The National Weather Service isn't answering right now." });
      return reply(200, server.enabled ? { enabled: true, weather: REPORT } : { enabled: false });
    }
    return reply(404, { message: 'unexpected ' + method + ' ' + path });
  });
}

beforeEach(() => {
  server = { enabled: false, weatherDown: false, saved: [] };
  installServer();
});

afterEach(() => {
  delete global.fetch;
});

const renderPage = () => render(<MemoryRouter><Weather /></MemoryRouter>);

test('without a place it explains the feature, and choosing a place turns it on', async () => {
  renderPage();
  expect(await screen.findByText(/Choose a place in the United States/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Choose Minneapolis' }));

  expect(await screen.findByRole('heading', { name: 'Minneapolis, MN' })).toBeInTheDocument();
  // The position goes to Lexicon as it is; rounding it is the server's job
  expect(server.saved).toEqual([{ latitude: 44.98432, longitude: -93.26871 }]);
});

test('shows the report exactly as the server sends it', async () => {
  server.enabled = true;
  renderPage();

  expect(await screen.findByRole('heading', { name: 'Minneapolis, MN' })).toBeInTheDocument();
  expect(screen.getByText(REPORT.summary)).toBeInTheDocument();
  expect(screen.getByText('Winter Storm Warning')).toBeInTheDocument();
  expect(screen.getByText('Wed 6:00 AM – Thu 6:00 AM')).toBeInTheDocument();
  expect(screen.getAllByText('40°F').length).toBeGreaterThan(0);
  expect(screen.getByText('E 7 mph')).toBeInTheDocument();
  expect(screen.getByText('None now')).toBeInTheDocument();
  expect(screen.getByText('Patchy light drizzle')).toBeInTheDocument();
  expect(screen.getByText('0.32 in snow')).toBeInTheDocument();
  expect(screen.getByText('Areas Of Drizzle')).toBeInTheDocument();
  expect(screen.getByText('High 43°F')).toBeInTheDocument();
  expect(screen.getByText(/Measured at KMSP at 7:53 AM/)).toBeInTheDocument();
});

test('with the weather service down the error shows and the settings still work', async () => {
  server.enabled = true;
  server.weatherDown = true;
  renderPage();

  expect(await screen.findByRole('alert')).toHaveTextContent("isn't answering");
  fireEvent.click(screen.getByRole('button', { name: 'Turn weather off' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Turn off' }));

  expect(await screen.findByText(/Choose a place in the United States/)).toBeInTheDocument();
});

test('switching units sends only the units', async () => {
  server.enabled = true;
  renderPage();
  await screen.findByRole('heading', { name: 'Minneapolis, MN' });

  fireEvent.click(screen.getByLabelText('°C, km/h, millimetres'));

  await waitFor(() => expect(server.saved).toEqual([{ units: 'METRIC' }]));
});
