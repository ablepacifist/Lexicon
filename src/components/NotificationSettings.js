import React, { useEffect, useState } from 'react';
import { refreshPushSubscription, subscribeToPush, unsubscribeFromPush } from '../utils/pushNotifications';

const CATEGORIES = [
  { key: 'enableMessage', label: 'Text messages' },
  { key: 'enableVoiceJoin', label: 'Voice joins' },
  { key: 'enableMention', label: 'Mentions of me' },
  { key: 'enableMusic', label: 'Now playing (music)' },
  { key: 'enableWeatherAlert', label: 'Weather alerts for my weather place' },
];

const SAVE_FAILED = "Couldn't save that setting. Check your connection and try again.";
const PUSH_REFUSED = "This browser didn't allow notifications for this site, so push is still off.";

function Switch({ label, on, onToggle, disabled }) {
  return (
    <div className="notif-setting-row">
      <span className="notif-setting-label">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={!!on}
        aria-label={label}
        className={`notif-switch ${on ? 'on' : ''}`}
        onClick={onToggle}
        disabled={disabled}
      >
        <span className="notif-switch-knob" />
      </button>
    </div>
  );
}

/**
 * Per-user notification switches. updatePrefs (from useNotifications) resolves false when
 * the server did not keep a change and has already put the old value back; this says so.
 * The push switch registers or drops this browser's Web Push subscription, and is only on
 * when this browser really has one: the saved setting is per player and on by default, and
 * turning one browser off leaves it on for the player's other devices.
 */
function NotificationSettings({ userId, prefs, prefsStatus = 'ready', updatePrefs, reloadPrefs }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [subscribed, setSubscribed] = useState(false);

  const pushWanted = prefsStatus === 'ready' && prefs.enablePush;
  useEffect(() => {
    if (!pushWanted || !userId) return undefined;
    let current = true;
    refreshPushSubscription(userId)
      .then((isSubscribed) => { if (current) setSubscribed(isSubscribed); })
      .catch(() => { if (current) setSubscribed(false); });
    return () => { current = false; };
  }, [pushWanted, userId]);

  const pushOn = pushWanted && subscribed;

  const save = async (next) => {
    setError('');
    const saved = await updatePrefs(next);
    if (!saved) setError(SAVE_FAILED);
    return saved;
  };

  const togglePush = async () => {
    const turningOn = !pushOn;
    setBusy(true);
    try {
      if (turningOn) {
        // Ask the browser first: a "push on" setting with no subscription sends nothing.
        let subscription = null;
        try {
          subscription = await subscribeToPush(userId);
        } catch (_) {
          setError(SAVE_FAILED);
          return;
        }
        if (!subscription) {
          setError(PUSH_REFUSED);
          return;
        }
        if (prefs.enablePush || await save({ ...prefs, enablePush: true })) setSubscribed(true);
      } else {
        // Only this browser stops. The setting stays on, so the player's phone and other browsers keep their push.
        setSubscribed(false);
        await unsubscribeFromPush().catch(() => {});
      }
    } finally {
      setBusy(false);
    }
  };

  // Until this user's settings arrive, the switches would show defaults as if they were theirs.
  if (prefsStatus !== 'ready') {
    return (
      <div className="notif-settings">
        <div className="notif-settings-title">Notify me about</div>
        {prefsStatus === 'loading' ? (
          <div className="notif-settings-hint" aria-busy="true">Loading your settings…</div>
        ) : (
          <>
            <div className="notif-settings-error" role="alert">Couldn't load your notification settings.</div>
            {reloadPrefs && (
              <button type="button" className="notif-settings-retry" onClick={reloadPrefs}>Try again</button>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="notif-settings">
      <div className="notif-settings-title">Notify me about</div>
      {CATEGORIES.map((c) => (
        <Switch
          key={c.key}
          label={c.label}
          on={prefs[c.key]}
          onToggle={() => save({ ...prefs, [c.key]: !prefs[c.key] })}
        />
      ))}

      <div className="notif-settings-divider" />

      <Switch label="Browser / OS push" on={pushOn} onToggle={togglePush} disabled={busy} />
      <div className="notif-settings-hint">Push lets you get notified even when this tab is closed.</div>
      {error && <div className="notif-settings-error" role="alert">{error}</div>}
    </div>
  );
}

export default NotificationSettings;
