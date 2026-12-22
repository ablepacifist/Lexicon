import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import ConfirmDialog from '../components/ConfirmDialog';
import WeatherPlacePicker from '../components/WeatherPlacePicker';
import { getWeather, getWeatherSettings, saveWeatherSettings, turnWeatherOff } from '../utils/weatherApi';
import './PageStyles.css';
import './Weather.css';

/** How often the open page fetches the weather again. Lexicon keeps answers, so this costs the weather service nothing extra. */
const REFRESH_MS = 10 * 60 * 1000;

const UNIT_CHOICES = [
  { value: 'IMPERIAL', label: '°F, mph, inches' },
  { value: 'METRIC', label: '°C, km/h, millimetres' },
];

/** A number with its unit, or a dash when the weather service gave none. */
const withUnit = (value, unit) => (value === null || value === undefined ? '–' : `${value}${unit}`);

function Alerts({ alerts }) {
  if (!alerts.length) return null;
  return (
    <section className="weather-alerts" aria-label="Weather alerts">
      {alerts.map((alert) => (
        <details key={`${alert.event}-${alert.starts}`} className={`weather-alert weather-alert--${(alert.severity || 'unknown').toLowerCase()}`}>
          <summary>
            <strong>{alert.event}</strong>
            <span>{alert.starts}{alert.ends ? ` – ${alert.ends}` : ''}</span>
          </summary>
          {alert.headline && <p>{alert.headline}</p>}
          {alert.description && <p className="weather-alert__text">{alert.description}</p>}
          {alert.instruction && <p className="weather-alert__text">{alert.instruction}</p>}
          {alert.sender && <p className="weather-muted">{alert.sender}</p>}
        </details>
      ))}
    </section>
  );
}

function CurrentConditions({ report }) {
  const { current, temperatureUnit, speedUnit } = report;
  const facts = [
    ['Feels like', withUnit(current.feelsLike, temperatureUnit)],
    ['Precipitation', current.precipitation || 'None now'],
    ['Chance this hour', withUnit(current.precipitationChance, '%')],
    ['Wind', current.wind || '–'],
    ['Humidity', withUnit(current.humidity, '%')],
    ['Dew point', withUnit(current.dewpoint, temperatureUnit)],
  ];
  return (
    <section className="weather-panel weather-current" aria-labelledby="weather-now">
      <h2 id="weather-now">Now</h2>
      <div className="weather-current__main">
        <span className="weather-current__temperature">{withUnit(current.temperature, temperatureUnit)}</span>
        <span className={`weather-current__description weather-kind--${current.precipitationKind.toLowerCase()}`}>
          {current.description || '–'}
        </span>
      </div>
      <dl className="weather-facts">
        {facts.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      <p className="weather-muted">
        {current.observedAt ? `Measured at ${current.station} at ${current.observedAt}.` : 'From this hour’s forecast.'}
        {report.sun.sunrise && ` Sunrise ${report.sun.sunrise}, sunset ${report.sun.sunset}.`}
        {' '}Wind speeds in {speedUnit}.
      </p>
    </section>
  );
}

function Hourly({ report }) {
  const { hourly, temperatureUnit, amountUnit } = report;
  return (
    <section className="weather-panel" aria-labelledby="weather-hourly">
      <h2 id="weather-hourly">Next 48 hours</h2>
      <ol className="weather-hours">
        {hourly.map((hour, index) => (
          <li key={hour.time} className={`weather-hour weather-kind--${hour.precipitationKind.toLowerCase()}${hour.daytime ? '' : ' weather-hour--night'}`}>
            <span className="weather-hour__day">{index === 0 || hourly[index - 1].dayLabel !== hour.dayLabel ? hour.dayLabel : ' '}</span>
            <span className="weather-hour__time">{hour.timeLabel}</span>
            <span className="weather-hour__temperature">{withUnit(hour.temperature, temperatureUnit)}</span>
            <span className="weather-hour__sky">{hour.precipitation || hour.sky || '–'}</span>
            <span className="weather-hour__chance" title="Chance of precipitation">{withUnit(hour.precipitationChance, '%')}</span>
            {hour.snowAmount > 0 && <span className="weather-hour__amount">{hour.snowAmount} {amountUnit} snow</span>}
            {!(hour.snowAmount > 0) && hour.precipitationAmount > 0 && (
              <span className="weather-hour__amount">{hour.precipitationAmount} {amountUnit}</span>
            )}
            <span className="weather-hour__wind">{hour.wind || '–'}</span>
            <span className="weather-hour__humidity">{withUnit(hour.humidity, '%')} humidity</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Daily({ report }) {
  return (
    <section className="weather-panel" aria-labelledby="weather-daily">
      <h2 id="weather-daily">Seven days</h2>
      <ul className="weather-days">
        {report.daily.map((period) => (
          <li key={period.startTime}>
            <details>
              <summary>
                <span className="weather-day__name">{period.name}</span>
                <span className="weather-day__temperature">
                  {period.daytime ? 'High' : 'Low'} {withUnit(period.temperature, report.temperatureUnit)}
                </span>
                <span className="weather-day__forecast">{period.shortForecast}</span>
                <span className="weather-day__chance">{withUnit(period.precipitationChance, '%')}</span>
              </summary>
              <p>{period.detailedForecast}</p>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Weather() {
  const [settings, setSettings] = useState(null);
  const [report, setReport] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [weatherError, setWeatherError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [busy, setBusy] = useState(false);
  const [changingPlace, setChangingPlace] = useState(false);
  const [confirmingOff, setConfirmingOff] = useState(false);

  // Settings and weather separately: with the weather service down, the settings still work.
  const load = useCallback(async () => {
    let settingsAnswer;
    try {
      settingsAnswer = await getWeatherSettings();
      setSettings(settingsAnswer);
      setLoadError('');
    } catch (error) {
      setLoadError(error.message);
      return;
    }
    if (!settingsAnswer.enabled) {
      setReport(null);
      return;
    }
    try {
      const weatherAnswer = await getWeather();
      setReport(weatherAnswer.enabled ? weatherAnswer.weather : null);
      setWeatherError('');
    } catch (error) {
      setWeatherError(error.message);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const save = async (change) => {
    setBusy(true);
    setSaveError('');
    try {
      await saveWeatherSettings(change);
      setChangingPlace(false);
      await load();
    } catch (error) {
      setSaveError(error.message);
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setConfirmingOff(false);
    setBusy(true);
    try {
      await turnWeatherOff();
      await load();
    } catch (error) {
      setSaveError(error.message);
    } finally {
      setBusy(false);
    }
  };

  const location = settings?.location;
  const savedPosition = location ? [location.latitude, location.longitude] : null;

  return (
    <div className="page weather-page">
      <Navbar />
      <main className="weather-content">
        <Link to="/app-selector">← Apps</Link>

        {!settings && !loadError && (
          <div className="lx-state" aria-busy="true"><div className="lx-spinner" aria-hidden="true" /><p>Loading the weather…</p></div>
        )}
        {loadError && (
          <div className="lx-state">
            <p role="alert">{loadError}</p>
            <button type="button" className="lx-btn lx-btn--primary" onClick={load}>Try again</button>
          </div>
        )}

        {settings && !settings.enabled && (
          <section className="weather-panel">
            <h1>Weather</h1>
            <p>
              Current conditions, the next 48 hours, seven days and weather alerts, from the National Weather Service.
              Choose a place in the United States to turn it on.
            </p>
            <p className="weather-muted">It starts in °F, mph and inches; you can switch to metric afterwards.</p>
            {saveError && <p className="lx-alert lx-alert--error" role="alert">{saveError}</p>}
            <WeatherPlacePicker busy={busy} onChoose={(latitude, longitude) => save({ latitude, longitude })} />
          </section>
        )}

        {settings?.enabled && weatherError && (
          <div className="lx-alert lx-alert--error weather-error" role="alert">
            {weatherError}{' '}
            <button type="button" className="lx-btn lx-btn--secondary" onClick={load}>Try again</button>
          </div>
        )}
        {settings?.enabled && !report && !weatherError && (
          <div className="lx-state" aria-busy="true"><div className="lx-spinner" aria-hidden="true" /><p>Loading the weather…</p></div>
        )}

        {settings?.enabled && report && (
          <>
            <header className="weather-header">
              <h1>{report.place}</h1>
              <p className="weather-muted">
                Updated {report.updatedAt}
                {report.stale && ' — the National Weather Service isn’t answering, so some of this is older than usual'}
              </p>
            </header>
            <Alerts alerts={report.alerts} />
            {report.summary && <p className="weather-summary">{report.summary}</p>}
            <CurrentConditions report={report} />
            <Hourly report={report} />
            <Daily report={report} />
          </>
        )}

        {settings?.enabled && (
          <section className="weather-panel" aria-labelledby="weather-settings">
            <h2 id="weather-settings">Settings</h2>
            <p>Weather for <strong>{location.placeName}</strong>.</p>
            <UnitChoice units={location.units} disabled={busy} onChange={(units) => save({ units })} />
            {saveError && <p className="lx-alert lx-alert--error" role="alert">{saveError}</p>}
            {changingPlace ? (
              <WeatherPlacePicker savedPosition={savedPosition} busy={busy}
                onChoose={(latitude, longitude) => save({ latitude, longitude })} />
            ) : (
              <div className="weather-settings__actions">
                <button type="button" className="lx-btn lx-btn--secondary" onClick={() => setChangingPlace(true)} disabled={busy}>
                  Change place
                </button>
                <button type="button" className="lx-btn lx-btn--danger" onClick={() => setConfirmingOff(true)} disabled={busy}>
                  Turn weather off
                </button>
              </div>
            )}
            <p className="weather-muted">
              Weather alerts for this place arrive as notifications. Switch them off under Profile, Notifications.
            </p>
          </section>
        )}
      </main>
      {confirmingOff && (
        <ConfirmDialog
          title="Turn weather off?"
          message="Your weather place is forgotten and weather alerts stop. You can turn it on again any time."
          confirmLabel="Turn off"
          danger
          onConfirm={turnOff}
          onCancel={() => setConfirmingOff(false)}
        />
      )}
    </div>
  );
}

function UnitChoice({ units, disabled, onChange }) {
  return (
    <fieldset className="weather-units" disabled={disabled}>
      <legend>Units</legend>
      {UNIT_CHOICES.map((choice) => (
        <label key={choice.value}>
          <input type="radio" name="weather-units" value={choice.value} checked={units === choice.value}
            onChange={() => onChange(choice.value)} />
          {choice.label}
        </label>
      ))}
    </fieldset>
  );
}
