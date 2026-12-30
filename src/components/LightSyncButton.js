import React, { useContext, useEffect, useState } from 'react';
import { UserContext } from '../context/UserContext';
import { getLights, PERMISSION_MANAGE_LIGHTS, startShow, stopShow } from '../utils/lightsApi';
import { hasPermission } from '../utils/sessionUser';
import { thisBrowserId, thisBrowserName } from '../utils/thisBrowser';

/** On a page that plays something: syncs the lights to it. Only shown to players who may manage the lights. */
export default function LightSyncButton() {
  const { user } = useContext(UserContext);
  const mayManageLights = hasPermission(user, PERMISSION_MANAGE_LIGHTS);
  const [synced, setSynced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!mayManageLights) return undefined;
    let left = false;
    getLights().then(({ show }) => {
      if (!left) setSynced(show?.deviceId === thisBrowserId());
    }).catch(() => {}); // pressing the button then says what is wrong
    return () => { left = true; };
  }, [mayManageLights]);

  if (!mayManageLights) return null;

  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      if (synced) {
        await stopShow();
      } else {
        await startShow({ mode: 'PLAYBACK', groupName: 'all', deviceId: thisBrowserId(), deviceName: thisBrowserName() });
      }
      setSynced(!synced);
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };

  return (
    <>
      {error && <span className="light-sync-error" role="alert">{error}</span>}
      <button type="button" className="back-button light-sync-button" aria-pressed={synced} disabled={busy} onClick={toggle}>
        {synced ? 'Lights are synced' : 'Sync lights'}
      </button>
    </>
  );
}
