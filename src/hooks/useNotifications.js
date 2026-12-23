import { useState, useEffect, useRef, useCallback } from 'react';
import { getApiUrls } from '../utils/apiUrls';
import { authFetch } from '../utils/session';

const { lexiconApiUrl } = getApiUrls();

const DEFAULT_PREFS = {
  enableMessage: true,
  enableVoiceJoin: true,
  enableMention: true,
  enableMusic: false,
  enablePush: true,
  enableWeatherAlert: true,
};

/**
 * Manages the notification stream for a logged-in user:
 * - loads history + unread count + preferences
 * - opens the SSE stream for live delivery (bell badge + toasts)
 * - exposes markAllRead / updatePrefs / reloadPrefs
 *
 * Delivery/preference rules and self-exclusion are enforced server-side; this
 * hook only calls the REST endpoints on NotificationController.
 */
export function useNotifications(user) {
  const userId = user?.id;
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  // 'loading' | 'ready' | 'error'. The defaults above are not this user's settings, so a
  // settings screen must not show them as if they were.
  const [prefsStatus, setPrefsStatus] = useState('loading');
  const [toasts, setToasts] = useState([]);
  const esRef = useRef(null);
  const toastTimers = useRef({});

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t._toastId !== id));
    if (toastTimers.current[id]) {
      clearTimeout(toastTimers.current[id]);
      delete toastTimers.current[id];
    }
  }, []);

  const pushToast = useCallback((n) => {
    const toastId = `${n.id}-${Date.now()}`;
    const toast = { ...n, _toastId: toastId };
    setToasts((prev) => [toast, ...prev].slice(0, 4));
    toastTimers.current[toastId] = setTimeout(() => dismissToast(toastId), 6000);
  }, [dismissToast]);

  // Load history + unread + prefs, then open the live stream.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    async function loadInitial() {
      try {
        const [histRes, unreadRes, prefsRes] = await Promise.all([
          fetch(`${lexiconApiUrl}/api/notifications?userId=${userId}&limit=30`, { credentials: 'include' }),
          fetch(`${lexiconApiUrl}/api/notifications/unread-count?userId=${userId}`, { credentials: 'include' }),
          fetch(`${lexiconApiUrl}/api/notifications/prefs?userId=${userId}`, { credentials: 'include' }),
        ]);
        if (cancelled) return;
        if (histRes.ok) setNotifications(await histRes.json());
        if (unreadRes.ok) setUnreadCount((await unreadRes.json()).count || 0);
        if (prefsRes.ok) {
          setPrefs({ ...DEFAULT_PREFS, ...(await prefsRes.json()) });
          setPrefsStatus('ready');
        } else {
          setPrefsStatus('error');
        }
      } catch (e) {
        // Backend unreachable: the bell stays empty and the settings say they failed.
        if (!cancelled) setPrefsStatus('error');
      }
    }
    loadInitial();

    // No EventSource (very old browsers, and the test environment): history and counts
    // still load above; only live delivery is skipped.
    if (typeof EventSource === 'undefined') {
      return () => { cancelled = true; };
    }

    // withCredentials: the API is a different origin from the site, so without it the
    // session cookie is not sent and the server cannot tell whose stream this is. The
    // server takes the user from that session; userId is kept only for older servers.
    const es = new EventSource(`${lexiconApiUrl}/api/notifications/stream?userId=${userId}`, { withCredentials: true });
    esRef.current = es;

    es.addEventListener('init', (e) => {
      try {
        const d = JSON.parse(e.data);
        if (typeof d.unreadCount === 'number') setUnreadCount(d.unreadCount);
      } catch (_) {}
    });

    es.addEventListener('notification', (e) => {
      try {
        const n = JSON.parse(e.data);
        setNotifications((prev) => [n, ...prev].slice(0, 100));
        setUnreadCount((c) => c + 1);
        pushToast(n);
      } catch (_) {}
    });

    return () => {
      cancelled = true;
      es.close();
      esRef.current = null;
      Object.values(toastTimers.current).forEach(clearTimeout);
      toastTimers.current = {};
    };
  }, [userId, pushToast]);

  const markAllRead = useCallback(async () => {
    if (!userId) return;
    setUnreadCount(0);
    try {
      await fetch(`${lexiconApiUrl}/api/notifications/read-all?userId=${userId}`, { method: 'POST', credentials: 'include' });
    } catch (_) {}
  }, [userId]);

  /** Fetches the settings again, after a failed load. */
  const reloadPrefs = useCallback(async () => {
    if (!userId) return;
    setPrefsStatus('loading');
    try {
      const res = await authFetch(`${lexiconApiUrl}/api/notifications/prefs?userId=${userId}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setPrefs({ ...DEFAULT_PREFS, ...(await res.json()) });
      setPrefsStatus('ready');
    } catch (_) {
      setPrefsStatus('error');
    }
  }, [userId]);

  /**
   * Saves new settings, showing them at once. Resolves true when the server kept them; on
   * false they are put back, so a switch never shows a setting that was not saved.
   */
  const updatePrefs = useCallback(async (next) => {
    if (!userId) return false;
    const previous = prefs;
    setPrefs(next);
    try {
      const res = await authFetch(`${lexiconApiUrl}/api/notifications/prefs?userId=${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      if (res.ok) return true;
    } catch (_) {
      // Unreachable: handled below like a refusal.
    }
    setPrefs(previous);
    return false;
  }, [userId, prefs]);

  return {
    notifications, unreadCount, prefs, prefsStatus, toasts, markAllRead, updatePrefs, reloadPrefs, dismissToast,
  };
}
