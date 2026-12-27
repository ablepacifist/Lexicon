import React, { useState, useEffect, useCallback, useRef } from 'react';
import UploadProgressBar from '../components/UploadProgressBar';
import { authFetch } from '../utils/session';
import { getApiUrls } from '../utils/apiUrls';

const { lexiconApiUrl: API_URL } = getApiUrls();

const torrentBarStatus = (torrent) => {
  if (torrent.status === 'FAILED') return 'error';
  if (torrent.status === 'COMPLETED') return 'completed';
  if (torrent.status === 'IMPORTING') return 'assembling';
  if (torrent.stalled) return 'paused';
  return 'uploading';
};

const torrentStatusText = (torrent) => {
  if (torrent.status === 'FAILED') return 'Failed';
  if (torrent.status === 'COMPLETED') return 'Added to your library';
  if (torrent.status === 'IMPORTING') return 'Adding to Lexicon...';
  if (torrent.status === 'PREPARING') return 'Looking up the torrent...';
  if (torrent.stalled) return 'Stalled -- check that the VPN is still connected';
  const speed = torrent.downloadSpeed > 0
    ? `${(torrent.downloadSpeed / (1024 * 1024)).toFixed(1)} MB/s`
    : 'no peers yet';
  return `${torrent.percent}% - ${speed}`;
};

const torrentRowStyle = {
  border: '1px solid #e0e0e0', borderRadius: '10px',
  padding: '14px', marginBottom: '12px', background: 'rgba(255, 255, 255, 0.03)',
};

const torrentRemoveStyle = {
  background: 'none', border: '1px solid #c62828', color: '#fca5a5',
  borderRadius: '6px', padding: '4px 10px', cursor: 'pointer', whiteSpace: 'nowrap',
};

export default function MediaTorrentPanel({ user, setMessage, confirm }) {
  const [torrentFile, setTorrentFile] = useState(null);
  const [torrentUrl, setTorrentUrl] = useState('');
  const [torrentTitle, setTorrentTitle] = useState('');
  const [torrentIsPublic, setTorrentIsPublic] = useState(false);
  const [torrents, setTorrents] = useState([]);
  const [torrentReady, setTorrentReady] = useState(null);
  const [torrentBlockedReason, setTorrentBlockedReason] = useState('');
  const [loading, setLoading] = useState(false);
  const torrentsRef = useRef(torrents);
  torrentsRef.current = torrents;

  const refreshTorrents = useCallback(async (signal) => {
    if (!user) return;
    const response = await authFetch(`${API_URL}/api/torrents/active/${user.id}`, {
      cache: 'no-store', signal,
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const data = await response.json();
    setTorrents(data.torrents || []);
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    let timer = null;
    const controller = new AbortController();

    const check = async () => {
      try {
        const response = await authFetch(`${API_URL}/api/torrents/status`, {
          cache: 'no-store', signal: controller.signal,
        });
        const data = await response.json();
        if (!active) return;
        setTorrentReady(Boolean(data.ready));
        setTorrentBlockedReason(data.ready ? '' : (data.message || 'Torrent downloads are unavailable.'));
      } catch (error) {
        if (active) {
          setTorrentReady(false);
          setTorrentBlockedReason('Could not reach the server.');
        }
      }
    };

    const poll = async () => {
      try { await refreshTorrents(controller.signal); }
      catch (error) { /* next poll usually succeeds */ }
      finally { if (active) timer = setTimeout(poll, 3000); }
    };

    check();
    poll();
    return () => { active = false; if (timer) clearTimeout(timer); controller.abort(); };
  }, [user, refreshTorrents]);

  const handleTorrentFileSelect = (e) => {
    const file = e.target.files[0];
    setTorrentFile(file || null);
    if (file) {
      setTorrentUrl('');
      if (!torrentTitle) setTorrentTitle(file.name.replace(/\.torrent$/i, ''));
    }
  };

  const handleTorrentSubmit = async (e) => {
    e.preventDefault();
    if (!torrentFile && !torrentUrl.trim()) {
      setMessage('Choose a .torrent file or paste a magnet link');
      return;
    }
    const formData = new FormData();
    if (torrentFile) formData.append('file', torrentFile);
    else formData.append('url', torrentUrl.trim());
    formData.append('userId', user.id);
    formData.append('title', torrentTitle);
    formData.append('isPublic', torrentIsPublic);

    try {
      setLoading(true); setMessage('');
      const response = await authFetch(`${API_URL}/api/torrents`, { method: 'POST', body: formData });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.success) {
        setMessage(`Downloading "${data.name}". Only .mp3, .mp4 and .mkv files will be added; .mkv videos are converted to .mp4 first.`);
        setTorrentFile(null); setTorrentUrl(''); setTorrentTitle('');
        refreshTorrents().catch(() => {});
      } else {
        setMessage(data.error || 'Could not queue that torrent');
      }
    } catch (error) {
      setMessage('Error talking to the server');
    } finally { setLoading(false); }
  };

  const handleTorrentRemove = async (infoHash) => {
    if (!(await confirm({
      title: 'Remove this torrent?',
      message: 'This removes the torrent and everything it downloaded.',
      confirmLabel: 'Remove', danger: true,
    }))) return;
    try {
      const response = await authFetch(`${API_URL}/api/torrents/${infoHash}?userId=${user.id}`, {
        method: 'DELETE',
      });
      if (response.ok) { setMessage('Torrent removed'); refreshTorrents().catch(() => {}); }
      else setMessage('Could not remove that torrent');
    } catch (error) { setMessage('Error talking to the server'); }
  };

  return (
    <div className="upload-card">
      <h2 style={{ marginBottom: '10px', color: '#e0e0e8' }}>Torrent</h2>
      <p className="info-note" style={{ marginBottom: '24px' }}>
        This machine downloads the torrent over its VPN and adds only the
        <strong> .mp3, .mp4 and .mkv </strong> files to Lexicon -- nothing else in the torrent is
        downloaded at all. An .mkv video is converted to .mp4 so every browser can play it, which
        can take a while for long or 4K videos. Deleting an added file later also removes it from
        the torrent.
      </p>

      {torrentReady === false && (
        <div className="info-note" style={{
          background: 'rgba(239, 68, 68, 0.12)', color: '#fca5a5',
          marginBottom: '20px', fontWeight: 600,
        }}>
          {torrentBlockedReason}
        </div>
      )}

      <form className="upload-form" onSubmit={handleTorrentSubmit}>
        <div className="form-group">
          <label>.torrent file</label>
          <div className={`file-upload-area ${torrentFile ? 'has-file' : ''}`}
            onClick={() => document.getElementById('torrentFileInput').click()}>
            <div className="file-upload-icon">🧲</div>
            <div className="file-upload-text">{torrentFile ? torrentFile.name : 'Choose a .torrent file'}</div>
            <div className="file-upload-hint">or paste a magnet link below</div>
            <input id="torrentFileInput" type="file" accept=".torrent,application/x-bittorrent"
              style={{ display: 'none' }} onChange={handleTorrentFileSelect} />
          </div>
        </div>

        <div className="form-group">
          <label>Magnet link or .torrent URL</label>
          <input type="text" className="form-input"
            placeholder="magnet:?xt=urn:btih:... or https://example.org/file.torrent"
            value={torrentUrl} onChange={(e) => { setTorrentUrl(e.target.value); if (e.target.value) setTorrentFile(null); }} />
        </div>

        <div className="form-group">
          <label>Name (optional)</label>
          <input type="text" className="form-input" placeholder="Defaults to the torrent's own name"
            value={torrentTitle} onChange={(e) => setTorrentTitle(e.target.value)} />
        </div>

        <div className="checkbox-group">
          <input type="checkbox" id="torrentPublic" checked={torrentIsPublic}
            onChange={(e) => setTorrentIsPublic(e.target.checked)} />
          <label htmlFor="torrentPublic">Make the added files public (visible to all users)</label>
        </div>

        <button type="submit" className="upload-button" disabled={loading || torrentReady === false}>
          {loading ? 'Adding...' : 'Start download'}
        </button>
      </form>

      {torrents.length > 0 && (
        <div style={{ marginTop: '30px' }}>
          <h3 style={{ color: '#e0e0e8', marginBottom: '14px' }}>Your torrents</h3>
          {torrents.map((torrent) => (
            <div key={torrent.infoHash} style={torrentRowStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                <strong style={{ wordBreak: 'break-word' }}>{torrent.name}</strong>
                <button type="button" onClick={() => handleTorrentRemove(torrent.infoHash)}
                  style={torrentRemoveStyle}>Remove</button>
              </div>
              <UploadProgressBar progress={torrent.percent} status={torrentBarStatus(torrent)} showDetails={false} />
              <div style={{ fontSize: '0.85rem', color: '#a0a0b0', marginTop: '6px' }}>
                {torrentStatusText(torrent)}
                {torrent.mediaFileIds && torrent.mediaFileIds.length > 0
                  && ` - ${torrent.mediaFileIds.length} in Lexicon`}
              </div>
              {torrent.error && (
                <div style={{ fontSize: '0.85rem', color: '#fca5a5', marginTop: '4px' }}>{torrent.error}</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
