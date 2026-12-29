import React, { useState, useRef, useEffect } from 'react';
import { authFetch } from '../utils/session';
import { getApiUrls } from '../utils/apiUrls';

const { lexiconApiUrl: API_URL } = getApiUrls();

export default function MediaPlaylistImport({ user, setMessage }) {
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [playlistName, setPlaylistName] = useState('');
  const [playlistIsPublic, setPlaylistIsPublic] = useState(true);
  const [mediaIsPublic, setMediaIsPublic] = useState(false);
  const [playlistMediaType, setPlaylistMediaType] = useState('MUSIC');
  const [playlistDownloadType, setPlaylistDownloadType] = useState('AUDIO_ONLY');
  const [loading, setLoading] = useState(false);
  const importStreamRef = useRef(null);

  useEffect(() => () => {
    if (importStreamRef.current) importStreamRef.current.close();
  }, []);

  const handleDownloadTypeChange = (newType) => {
    setPlaylistDownloadType(newType);
    if (newType === 'AUDIO_ONLY') setPlaylistMediaType('MUSIC');
    else if (newType === 'VIDEO') setPlaylistMediaType('VIDEO');
  };

  const handlePlaylistImport = async (e) => {
    e.preventDefault();
    if (!playlistUrl.trim()) { setMessage('Please provide a playlist URL'); return; }

    try {
      setLoading(true);
      setMessage('Starting playlist import... This may take several minutes.');

      const params = new URLSearchParams({
        url: playlistUrl, userId: user.id, isPublic: playlistIsPublic,
        mediaIsPublic, mediaType: playlistMediaType, downloadType: playlistDownloadType
      });
      if (playlistName.trim()) params.append('playlistName', playlistName);

      const response = await authFetch(`${API_URL}/api/playlists/import-youtube?${params}`, {
        method: 'POST',
      });

      if (response.ok) {
        const result = await response.json();
        const importId = result.importId;

        if (importId) {
          setMessage('Connecting to progress stream...');
          const eventSource = new EventSource(`${API_URL}/api/playlists/import-progress/${importId}`);
          importStreamRef.current = eventSource;

          eventSource.addEventListener('connected', () => {
            setMessage('Connected! Waiting for playlist processing to begin...');
          });

          eventSource.addEventListener('progress', (event) => {
            try {
              const data = JSON.parse(event.data);
              const percent = data.total > 0 ? Math.round((data.successful / data.total) * 100) : 0;
              setMessage(`${data.message} (${data.successful}/${data.total} - ${percent}%)`);
            } catch (e) { console.error('Error parsing progress data:', e); }
          });

          eventSource.onmessage = (event) => {
            try {
              const data = JSON.parse(event.data);
              if (data.type === 'progress') {
                const percent = data.total > 0 ? Math.round((data.successful / data.total) * 100) : 0;
                setMessage(`${data.message} (${data.successful}/${data.total} - ${percent}%)`);
              } else if (data.type === 'completion') {
                const r = data.result;
                setMessage(r.success
                  ? `Import complete! ${r.successfulDownloads}/${r.totalTracks} tracks imported successfully.`
                  : `Import failed: ${r.errorMessage || 'Unknown error'}`);
                eventSource.close();
                setLoading(false);
                setPlaylistUrl(''); setPlaylistName('');
              } else if (data.type === 'error') {
                setMessage(`Import error: ${data.message}`);
                eventSource.close();
                setLoading(false);
              } else if (data.type === 'connected') {
                setMessage('Connected! Waiting for playlist processing to begin...');
              }
            } catch (e) { console.error('Error parsing SSE data:', e, event.data); }
          };

          eventSource.onerror = () => {
            if (eventSource.readyState === EventSource.CLOSED) {
              setMessage('Connection lost - playlist processing may continue in background. Check your playlists in a few minutes.');
            } else if (eventSource.readyState === EventSource.CONNECTING) {
              setMessage('Reconnecting to progress stream...');
              return;
            } else {
              setMessage('Connection unstable - progress updates may be delayed');
              return;
            }
            eventSource.close();
            setLoading(false);
          };

          setTimeout(() => {
            if (eventSource.readyState !== EventSource.CLOSED) {
              setMessage('Progress stream timeout - playlist may still be processing');
              eventSource.close();
              setLoading(false);
            }
          }, 600000);
        } else {
          setMessage('Playlist import started! Check your playlists in a few minutes.');
          setPlaylistUrl(''); setPlaylistName('');
          setLoading(false);
        }
      } else {
        const error = await response.text();
        setMessage(`Import failed: ${error}`);
        setLoading(false);
      }
    } catch (error) {
      setMessage('Error importing playlist');
      setLoading(false);
    }
  };

  return (
    <div className="upload-card">
      <h2 style={{ marginBottom: '30px', color: '#e0e0e8' }}>Import YouTube Playlist</h2>
      <form className="upload-form" onSubmit={handlePlaylistImport}>
        <div className="form-group">
          <label>Playlist URL *</label>
          <input type="url" className="form-input"
            placeholder="https://music.youtube.com/playlist?list=..."
            value={playlistUrl} onChange={(e) => setPlaylistUrl(e.target.value)} required />
        </div>

        <div className="form-group">
          <label>Playlist Name (optional)</label>
          <input type="text" className="form-input" placeholder="Leave empty to use original playlist name"
            value={playlistName} onChange={(e) => setPlaylistName(e.target.value)} />
        </div>

        <div className="form-group">
          <label>Download Type</label>
          <div className="upload-mode-selector">
            <div className={`mode-button ${playlistDownloadType === 'AUDIO_ONLY' ? 'active' : ''}`}
              onClick={() => handleDownloadTypeChange('AUDIO_ONLY')}>
              <div className="mode-icon">🎵</div>Audio Only
            </div>
            <div className={`mode-button ${playlistDownloadType === 'VIDEO' ? 'active' : ''}`}
              onClick={() => handleDownloadTypeChange('VIDEO')}>
              <div className="mode-icon">🎬</div>Video + Audio
            </div>
          </div>
        </div>

        <div className="form-group">
          <label>Media Type</label>
          <select className="form-select" value={playlistMediaType}
            onChange={(e) => setPlaylistMediaType(e.target.value)}>
            <option value="MUSIC">Music</option>
            <option value="VIDEO">Video</option>
            <option value="AUDIOBOOK">Audiobook</option>
            <option value="OTHER">Other</option>
          </select>
        </div>

        <div className="checkbox-group">
          <input type="checkbox" id="playlistPublic" checked={playlistIsPublic}
            onChange={(e) => setPlaylistIsPublic(e.target.checked)} />
          <label htmlFor="playlistPublic">Make playlist public (others can see and play it)</label>
        </div>

        <div className="checkbox-group">
          <input type="checkbox" id="mediaPublic" checked={mediaIsPublic}
            onChange={(e) => setMediaIsPublic(e.target.checked)} />
          <label htmlFor="mediaPublic">Make individual songs public (others can see them in library)</label>
        </div>

        <div className="playlist-import-note">
          <div className="note-title">How Playlist Import Works</div>
          <ul>
            <li><strong>Download Type:</strong> Choose Audio Only (music/audiobooks) or Video + Audio (full videos)</li>
            <li><strong>Media Type:</strong> Categorize your content (Music, Video, Audiobook, Other)</li>
            <li><strong>Playlist visibility:</strong> Controls who can see and play the playlist</li>
            <li><strong>Media visibility:</strong> Controls who can see individual items in the media library</li>
            <li><strong>Recommended:</strong> Playlist Public, Media Private</li>
            <li><strong>Processing time:</strong> Large playlists may take 10-30 minutes to import</li>
            <li><strong>Note:</strong> Video downloads take longer and use more storage space</li>
          </ul>
        </div>

        <button type="submit" className="upload-button" disabled={loading}>
          {loading ? 'Starting Import...' : 'Import Playlist'}
        </button>
      </form>
    </div>
  );
}
