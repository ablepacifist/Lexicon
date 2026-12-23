import { useEffect } from 'react';
import { useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { getApiUrls } from '../utils/apiUrls';

const { pokemonApiUrl } = getApiUrls();

export const INTERACTION_RANGE_M = 200;
export const POLL_INTERVAL_MS = 30_000;
export const TEAM_COLOR = { VALOR: '#ef4444', MYSTIC: '#3b82f6', INSTINCT: '#eab308' };

export async function asArray(response) {
    if (!response.ok) return [];
    try {
        const data = await response.json();
        return Array.isArray(data) ? data : [];
    } catch {
        return [];
    }
}

export function haversineM(lat1, lng1, lat2, lng2) {
    const R = 6_371_000;
    const p1 = lat1 * Math.PI / 180, p2 = lat2 * Math.PI / 180;
    const dp = (lat2 - lat1) * Math.PI / 180;
    const dl = (lng2 - lng1) * Math.PI / 180;
    const a  = Math.sin(dp/2)**2 + Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

export function MapRefCapture({ mapRef: mRef }) {
    const map = useMap();
    useEffect(() => { mRef.current = map; }, [map, mRef]);
    return null;
}

export function RecenterMap({ position }) {
    const map = useMap();
    useEffect(() => { if (position) map.setView(position, map.getZoom()); }, [position, map]);
    return null;
}

export function MapClickHandler({ active, onMapClick }) {
    useMapEvents({ click(e) { if (active) onMapClick(e.latlng); } });
    return null;
}

const spawnIconCache = {};
export function spawnIcon(spriteKey) {
    if (!spawnIconCache[spriteKey]) {
        spawnIconCache[spriteKey] = L.icon({
            iconUrl: `${pokemonApiUrl}/api/pokemon/sprites/${spriteKey}`,
            iconSize: [48, 48], iconAnchor: [24, 48], popupAnchor: [0, -48],
        });
    }
    return spawnIconCache[spriteKey];
}

export function stopIcon(canSpin, isLured) {
    if (isLured) {
        return L.divIcon({
            className: '',
            html: `<div style="width:36px;height:36px;background:#ec4899;border:3px solid white;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:18px;animation:lurePulse 1.5s ease-out infinite">🌸</div>`,
            iconSize: [36, 36], iconAnchor: [18, 18],
        });
    }
    const bg = canSpin ? '#3b82f6' : '#6b7280';
    return L.divIcon({
        className: '',
        html: `<div style="width:32px;height:32px;background:${bg};border:3px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;font-size:16px">📦</div>`,
        iconSize: [32, 32], iconAnchor: [16, 16],
    });
}

export function gymIcon(team) {
    const bg = TEAM_COLOR[team] || '#6b7280';
    return L.divIcon({
        className: '',
        html: `<div style="display:flex;flex-direction:column;align-items:center">
            <div style="width:40px;height:40px;background:${bg};border:3px solid white;border-radius:8px;box-shadow:0 3px 10px rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;font-size:22px">🏛️</div>
            <div style="width:3px;height:8px;background:${bg}"></div>
        </div>`,
        iconSize: [40, 48], iconAnchor: [20, 48],
    });
}

const _playerIconCache = {};
export function playerIcon(avatarUrl) {
    const key = avatarUrl || '__default__';
    if (!_playerIconCache[key]) {
        const imgHtml = avatarUrl
            ? `<img src="${avatarUrl}" style="width:100%;height:100%;object-fit:cover;" onerror="this.style.display='none';this.parentElement.style.background='#ef4444'" />`
            : '';
        _playerIconCache[key] = L.divIcon({
            className: '',
            html: `<div style="width:42px;height:42px;border-radius:50%;border:3px solid white;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,.7);background:#1e293b;">${imgHtml}</div>`,
            iconSize: [42, 42], iconAnchor: [21, 21],
        });
    }
    return _playerIconCache[key];
}

export function pendingStopIcon() {
    return L.divIcon({
        className: '',
        html: '<div style="width:32px;height:32px;background:#f59e0b;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;font-size:16px">❓</div>',
        iconSize: [32, 32], iconAnchor: [16, 16],
    });
}

export const mapStyles = {
    input:     { width: '100%', padding: '10px 12px', marginBottom: 12, border: '1px solid rgba(255, 255, 255, 0.14)', borderRadius: 8, fontSize: 14, boxSizing: 'border-box', background: '#12121a', color: '#f0f0f5' },
    btn:       { width: '100%', padding: '12px', background: '#ef4444', color: 'white', border: 'none', borderRadius: 8, fontSize: 15, cursor: 'pointer', fontWeight: 'bold' },
    catchBtn:  { display: 'block', width: '100%', padding: '8px 0', background: '#ef4444', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 13, fontWeight: 'bold' },
    levelBadge:    { position: 'absolute', top: 16, left: 16, zIndex: 1000, background: 'rgba(0,0,0,.78)', color: 'white', borderRadius: 20, padding: '7px 16px', fontSize: 14, fontWeight: 700, backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', pointerEvents: 'none' },
    exitBtn:       { position: 'absolute', top: 16, right: 16, zIndex: 1000, background: 'rgba(0,0,0,.78)', color: 'white', border: '1px solid rgba(255,255,255,.2)', borderRadius: 20, padding: '7px 14px', fontSize: 13, fontWeight: 700, cursor: 'pointer', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' },
    tapHint:       { position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)', background: 'rgba(245,158,11,.9)', color: 'white', padding: '8px 20px', borderRadius: 20, fontSize: 14, fontWeight: 'bold', zIndex: 1001, whiteSpace: 'normal', maxWidth: '88vw', textAlign: 'center', pointerEvents: 'none' },
    fabContainer:  { position: 'absolute', bottom: 24, right: 14, zIndex: 1000, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 },
    fabBtn:        { width: 50, height: 50, borderRadius: '50%', background: 'rgba(15,23,42,.78)', border: '1px solid rgba(255,255,255,.15)', color: 'white', fontSize: 28, lineHeight: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 16px rgba(0,0,0,.45)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)', transition: 'transform .2s, background .2s', fontWeight: 300 },
    fabMenu:       { display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' },
    fabMenuItem:   { padding: '9px 16px', borderRadius: 20, border: 'none', color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', boxShadow: '0 2px 12px rgba(0,0,0,.4)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' },
    sightingsToggle: { position: 'absolute', bottom: 24, left: 14, zIndex: 1000, background: 'rgba(10,14,26,.45)', border: '1px solid rgba(255,255,255,.1)', borderRadius: 20, padding: '6px 14px', color: '#94a3b8', fontSize: 13, cursor: 'pointer', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' },
    overlay:   { position: 'absolute', inset: 0, background: 'rgba(0,0,0,.4)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center' },
    dialog:    { background: '#0e0e14', color: '#e0e0e8', border: '1px solid rgba(255,255,255,.1)', borderRadius: 14, padding: 24, width: 300, maxWidth: '90vw', boxShadow: '0 8px 32px rgba(0,0,0,.5)' },
    toast:      { position: 'absolute', bottom: 90, left: '50%', transform: 'translateX(-50%)', background: 'rgba(0,0,0,.8)', color: 'white', padding: '10px 20px', borderRadius: 20, fontSize: 14, zIndex: 1001, whiteSpace: 'normal', maxWidth: '88vw', textAlign: 'center', pointerEvents: 'none' },
    gpsOverlay:    { position: 'absolute', inset: 0, zIndex: 1500, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,.65)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' },
    gpsCard:       { background: 'rgba(15,23,42,.96)', color: 'white', padding: '32px 40px', borderRadius: 20, textAlign: 'center', boxShadow: '0 12px 40px rgba(0,0,0,.6)', maxWidth: 300, width: '90%' },
    gpsBtn:        { background: '#ef4444', color: 'white', border: 'none', borderRadius: 12, padding: '14px 32px', fontSize: 16, cursor: 'pointer', fontWeight: 'bold' },
    sightings:     { position: 'absolute', bottom: 70, left: 14, zIndex: 1000, background: 'rgba(10,14,26,.82)', borderRadius: 14, padding: '8px 6px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,.07)' },
    sightingsLabel:{ color: '#a0a0b0', fontSize: 11, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 2 },
    sightingsItem: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, cursor: 'pointer', padding: '3px 5px', borderRadius: 8, background: 'rgba(255,255,255,.04)' },
};
