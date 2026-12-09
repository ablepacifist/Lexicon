import React, { useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserContext } from '../context/UserContext';
import { useNotificationsContext } from '../context/NotificationsContext';
import { useAvatar, DEFAULT_AVATAR } from '../hooks/useAvatar';
import { ensurePokemonSession } from '../hooks/usePokemonSession';
import { getApiUrls } from '../utils/apiUrls';
import apiFetch, { clearMobileToken } from '../utils/apiFetch';
import { authFetch } from '../utils/session';
import { errorMessage } from '../utils/responseError';
import Navbar from './Navbar';
import NotificationSettings from './NotificationSettings';
import { useConfirm } from './ConfirmDialog';
import { Toast, useToast } from './Toast';
import '../pages/PageStyles.css';
import './NotificationBell.css';
import './Profile.css';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

/** "1.4 GB", "820 MB": storage as people read it. */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** i;
  return `${value >= 10 || i === 0 ? Math.round(value) : Number(value.toFixed(1))} ${units[i]}`;
}

/** A date the server sent (ISO LocalDateTime), or null when missing or unreadable. */
function readDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** JSON from a response, or an Error that says which part of the profile failed. */
async function jsonOrThrow(response, what) {
  if (!response.ok) throw new Error(`Couldn't load your ${what}.`);
  return response.json();
}

/**
 * One piece of the profile loaded on its own, so a game server being down shows as that
 * card failing, with a retry, instead of a level of "—" that looks like no progress.
 */
function useLoad(load) {
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading', data: null, error: '' });
    load()
      .then((data) => { if (alive) setState({ status: 'ready', data, error: '' }); })
      .catch((e) => { if (alive) setState({ status: 'error', data: null, error: errorMessage(e) }); });
    return () => { alive = false; };
  }, [load, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}

function Card({ title, link, linkLabel, state, children }) {
  const titleId = useId();
  return (
    <article className="profile-card" aria-labelledby={titleId}>
      <header className="profile-card__head">
        <h3 id={titleId}>{title}</h3>
        <Link className="profile-card__link" to={link}>{linkLabel}</Link>
      </header>
      {state.status === 'loading' && <p className="profile-muted" aria-busy="true">Loading…</p>}
      {state.status === 'error' && (
        <div className="profile-card__error" role="alert">
          <p>{state.error}</p>
          <button type="button" className="lx-btn lx-btn--secondary" onClick={state.retry}>Try again</button>
        </div>
      )}
      {state.status === 'ready' && children(state.data)}
    </article>
  );
}

function Stats({ rows }) {
  return (
    <dl className="profile-stats">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const Profile = () => {
  const { user, setUser } = useContext(UserContext);
  const navigate = useNavigate();
  const notif = useNotificationsContext();
  const { avatarUrl, uploadAvatar, removeAvatar } = useAvatar(user?.username);
  const { confirm, confirmDialog } = useConfirm();
  const { toast, show: showToast, dismiss: dismissToast } = useToast();
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const fileInputRef = useRef(null);
  const userId = user?.id;

  const loadAccount = useCallback(async () => {
    const { lexiconApiUrl } = getApiUrls();
    return jsonOrThrow(await authFetch(`${lexiconApiUrl}/api/players/${userId}`), 'account details');
  }, [userId]);

  const loadLexicon = useCallback(async () => {
    const { lexiconApiUrl } = getApiUrls();
    const [mediaRes, playlistRes] = await Promise.all([
      authFetch(`${lexiconApiUrl}/api/media/user/${userId}`),
      authFetch(`${lexiconApiUrl}/api/playlists/user/${userId}`),
    ]);
    const media = await jsonOrThrow(mediaRes, 'Lexicon uploads');
    const playlists = await jsonOrThrow(playlistRes, 'playlists');
    const files = Array.isArray(media) ? media : [];
    return {
      uploads: files.length,
      bytes: files.reduce((sum, f) => sum + (Number(f.fileSize) || 0), 0),
      playlists: Array.isArray(playlists) ? playlists.length : 0,
    };
  }, [userId]);

  const loadAlchemy = useCallback(async () => {
    const { alchemyApiUrl } = getApiUrls();
    return jsonOrThrow(await fetch(`${alchemyApiUrl}/api/player/${userId}`), 'Alchemy level');
  }, [userId]);

  const loadPokemon = useCallback(async () => {
    // PokéWorld keeps its own session; a 401 there is not an expired Lexicon session,
    // so this signs in to it first instead of going through authFetch.
    if (!(await ensurePokemonSession())) throw new Error("Couldn't sign in to PokéWorld.");
    const { pokemonApiUrl } = getApiUrls();
    return jsonOrThrow(
      await fetch(`${pokemonApiUrl}/api/pokemon/player/stats`, { credentials: 'include' }),
      'PokéWorld stats',
    );
  }, []);

  const account = useLoad(loadAccount);
  const lexicon = useLoad(loadLexicon);
  const alchemy = useLoad(loadAlchemy);
  const pokemon = useLoad(loadPokemon);

  if (!user) return null;

  const hasCustomAvatar = avatarUrl && avatarUrl !== DEFAULT_AVATAR;
  const displayName = account.data?.displayName;
  const memberSince = readDate(account.data?.registrationDate);
  const lastLogin = readDate(account.data?.lastLoginDate);

  const handleAvatarChosen = async (e) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!file) return;
    if (file.size > MAX_AVATAR_BYTES) {
      showToast('That photo is over 2 MB. Pick a smaller one.', 'error');
      return;
    }
    setAvatarBusy(true);
    try {
      await uploadAvatar(file, userId);
      showToast('Photo updated.');
    } catch (err) {
      showToast(errorMessage(err, "Couldn't upload that photo. Try again in a minute."), 'error');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleAvatarRemove = async () => {
    const ok = await confirm({
      title: 'Remove your photo?',
      message: 'Your profile will show the default picture until you upload a new one.',
      confirmLabel: 'Remove photo',
      danger: true,
    });
    if (!ok) return;
    setAvatarBusy(true);
    try {
      await removeAvatar(userId);
      showToast('Photo removed.');
    } catch (err) {
      showToast(errorMessage(err, "Couldn't remove your photo. Try again in a minute."), 'error');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    // End the session on the server first. Clearing only local state left the session
    // and remember-me cookie alive, so the next page load's /api/auth/me signed the user
    // straight back in, and the Android shell's bearer token was never revoked. apiFetch
    // attaches that token in the shell; the server revokes it along with the session.
    try {
      const { lexiconApiUrl } = getApiUrls();
      await apiFetch(`${lexiconApiUrl}/api/auth/logout`, { method: 'POST', credentials: 'include' });
    } catch {
      // Offline or the server is down: still sign out locally rather than trap the user.
    }
    setUser(null);
    localStorage.removeItem('user');
    sessionStorage.removeItem('user');
    // Android shell: drop the bearer token too, or the app silently re-authenticates
    clearMobileToken();
    navigate('/');
  };

  const accountRows = [
    ['Username', user.username],
    displayName && displayName !== user.username && ['Display name', displayName],
    account.data?.email && ['Email', account.data.email],
    memberSince && ['Member since', memberSince.toLocaleDateString()],
    lastLogin && ['Last sign-in', lastLogin.toLocaleString()],
  ].filter(Boolean);

  return (
    <>
      <Navbar />
      <main className="profile">
        <header className="profile-header">
          <button
            type="button"
            className="profile-avatar"
            onClick={() => fileInputRef.current?.click()}
            disabled={avatarBusy}
            aria-label="Change your photo"
          >
            <img src={avatarUrl} alt="" />
            <span className="profile-avatar__hint" aria-hidden="true">Change</span>
          </button>
          <div className="profile-header__text">
            <h1>{displayName || user.username}</h1>
            <p className="profile-muted">
              @{user.username}
              {memberSince && ` · Member since ${memberSince.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`}
            </p>
            <div className="profile-header__actions">
              <button
                type="button"
                className="lx-btn lx-btn--secondary"
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarBusy}
              >
                {avatarBusy ? 'Working…' : 'Change photo'}
              </button>
              {hasCustomAvatar && (
                <button type="button" className="lx-btn lx-btn--danger" onClick={handleAvatarRemove} disabled={avatarBusy}>
                  Remove photo
                </button>
              )}
            </div>
            <p className="profile-muted profile-small">JPEG, PNG, GIF or WebP, up to 2 MB.</p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            hidden
            onChange={handleAvatarChosen}
          />
        </header>

        <section className="profile-section" aria-labelledby="profile-apps">
          <h2 id="profile-apps">Your apps</h2>
          <div className="profile-cards">
            <Card title="Lexicon" link="/lexicon-dashboard" linkLabel="Open Lexicon" state={lexicon}>
              {(d) => (
                <Stats rows={[
                  ['Uploads', d.uploads.toLocaleString()],
                  ['Storage used', formatBytes(d.bytes)],
                  ['Playlists', d.playlists.toLocaleString()],
                ]}
                />
              )}
            </Card>

            <Card title="PokéWorld" link="/pokemon" linkLabel="Open PokéWorld" state={pokemon}>
              {(d) => {
                const required = Number(d.xpRequired) || 0;
                const progress = Math.max(0, Math.min(Number(d.xpProgress) || 0, required));
                return (
                  <>
                    <p className="profile-level">Level {d.level}</p>
                    {required > 0 && (
                      <div className="profile-xp">
                        <div
                          className="profile-xp__bar"
                          role="progressbar"
                          aria-label="Experience toward the next level"
                          aria-valuemin={0}
                          aria-valuemax={required}
                          aria-valuenow={progress}
                        >
                          <span style={{ width: `${(progress / required) * 100}%` }} />
                        </div>
                        <span className="profile-muted profile-small">
                          {progress.toLocaleString()} / {required.toLocaleString()} XP to level {Number(d.level) + 1}
                        </span>
                      </div>
                    )}
                    <Stats rows={[
                      ['Caught', (d.totalCaught ?? 0).toLocaleString()],
                      ['Coins', (d.coins ?? 0).toLocaleString()],
                      ['Walked', `${d.totalKm ?? 0} km`],
                      ['Team', d.team || 'None yet'],
                    ]}
                    />
                  </>
                );
              }}
            </Card>

            <Card title="Alchemy" link="/alchemy-dashboard" linkLabel="Open Alchemy" state={alchemy}>
              {(d) => <p className="profile-level">Level {d.level}</p>}
            </Card>
          </div>
        </section>

        <section className="profile-section" aria-labelledby="profile-account">
          <h2 id="profile-account">Account</h2>
          {account.status === 'error' ? (
            <div className="profile-card__error" role="alert">
              <p>{account.error}</p>
              <button type="button" className="lx-btn lx-btn--secondary" onClick={account.retry}>Try again</button>
            </div>
          ) : (
            <Stats rows={accountRows} />
          )}
        </section>

        <section className="profile-section" aria-labelledby="profile-notifications">
          <h2 id="profile-notifications">Notifications</h2>
          {notif && (
            <NotificationSettings
              userId={userId}
              prefs={notif.prefs}
              prefsStatus={notif.prefsStatus}
              updatePrefs={notif.updatePrefs}
              reloadPrefs={notif.reloadPrefs}
            />
          )}
        </section>

        <section className="profile-section profile-signout">
          <button type="button" className="lx-btn lx-btn--secondary" onClick={handleSignOut} disabled={signingOut}>
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </section>

        {confirmDialog}
        <Toast toast={toast} onDismiss={dismissToast} />
      </main>
    </>
  );
};

export default Profile;
