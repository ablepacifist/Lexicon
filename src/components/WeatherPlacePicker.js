import React, { useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

/** The middle of the contiguous United States, for a map with no place chosen yet. */
const UNITED_STATES = { center: [39.8, -98.6], zoom: 4 };

function ClickToChoose({ onChoose }) {
  useMapEvents({ click: (event) => onChoose([event.latlng.lat, event.latlng.lng]) });
  return null;
}

/**
 * Chooses a place for the weather: the browser's own position, or a tap on the map. The same OpenStreetMap
 * tiles as the PokéWorld map, and no address lookup. Lexicon checks the place and names the nearest town.
 */
export default function WeatherPlacePicker({ savedPosition, busy, onChoose }) {
  const [chosen, setChosen] = useState(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationError("This browser can't share its location. Choose the place on the map instead.");
      return;
    }
    setLocating(true);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        onChoose(position.coords.latitude, position.coords.longitude);
      },
      () => {
        setLocating(false);
        setLocationError("Your location wasn't shared. Choose the place on the map instead.");
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 },
    );
  };

  const start = savedPosition ? { center: savedPosition, zoom: 10 } : UNITED_STATES;

  return (
    <div className="weather-picker">
      <button type="button" className="lx-btn lx-btn--primary" onClick={useCurrentLocation} disabled={busy || locating}>
        {locating ? 'Finding you…' : 'Use my current location'}
      </button>
      {locationError && <p className="lx-alert lx-alert--error" role="alert">{locationError}</p>}
      <p className="weather-picker__hint">Or tap the map where you want the weather for.</p>
      <MapContainer center={start.center} zoom={start.zoom} className="weather-picker__map" scrollWheelZoom>
        {/* The credit is required by OpenStreetMap's tile usage policy. */}
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <ClickToChoose onChoose={setChosen} />
        {savedPosition && !chosen && <CircleMarker center={savedPosition} radius={9} pathOptions={{ color: '#8b8bf5' }} />}
        {chosen && <CircleMarker center={chosen} radius={9} pathOptions={{ color: '#f59e0b' }} />}
      </MapContainer>
      <button
        type="button"
        className="lx-btn lx-btn--secondary"
        onClick={() => onChoose(chosen[0], chosen[1])}
        disabled={busy || !chosen}
      >
        Use the place I tapped
      </button>
    </div>
  );
}
