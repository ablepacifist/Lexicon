import React, { useState, useContext } from 'react';
import { useConfirm } from '../components/ConfirmDialog';
import Navbar from '../components/Navbar';
import { Link } from 'react-router-dom';
import { UserContext } from '../context/UserContext';
import '../styles/MediaUploadDownload.css';
import MediaFileUpload from './MediaFileUpload';
import MediaLinkUpload from './MediaLinkUpload';
import MediaPlaylistImport from './MediaPlaylistImport';
import MediaTorrentPanel from './MediaTorrentPanel';
import MediaBrowse from './MediaBrowse';

const MediaUploadDownload = () => {
  const { user } = useContext(UserContext);
  const { confirm, confirmDialog } = useConfirm();
  const [activeMode, setActiveMode] = useState('file');
  const [message, setMessage] = useState('');

  return (
    <>
    <Navbar />
    <div className="upload-download-container">
      <div className="upload-header">
        <h1>Upload & Download Media</h1>
        <p>Manage your media files and import from YouTube</p>
        <Link to="/lexicon-dashboard" className="back-button">
          ← Back to Dashboard
        </Link>
      </div>

      <div className="upload-content">
        <div className="upload-tabs">
          <div className={`upload-tab ${activeMode === 'file' ? 'active' : ''}`}
            onClick={() => setActiveMode('file')}>Upload File</div>
          <div className={`upload-tab ${activeMode === 'link' ? 'active' : ''}`}
            onClick={() => setActiveMode('link')}>Download from Link</div>
          <div className={`upload-tab ${activeMode === 'playlist' ? 'active' : ''}`}
            onClick={() => setActiveMode('playlist')}>Import YouTube Playlist</div>
          <div className={`upload-tab ${activeMode === 'torrent' ? 'active' : ''}`}
            onClick={() => setActiveMode('torrent')}>Torrent</div>
          <div className={`upload-tab ${activeMode === 'browse' ? 'active' : ''}`}
            onClick={() => setActiveMode('browse')}>Browse & Download</div>
        </div>

        {message && (
          <div className="upload-card" style={{
            background: message.includes('successfully') || message.includes('complete')
              ? 'rgba(76, 175, 80, 0.12)'
              : message.includes('Starting') || message.includes('Connecting') || message.includes('Downloading')
                ? 'rgba(56, 189, 248, 0.1)'
                : 'rgba(239, 68, 68, 0.12)',
            color: message.includes('successfully') || message.includes('complete')
              ? '#a5d6a7'
              : message.includes('Starting') || message.includes('Connecting') || message.includes('Downloading')
                ? '#bae6fd' : '#fca5a5',
            fontWeight: '600', fontSize: '1.1rem', padding: '20px'
          }}>
            {message}
          </div>
        )}

        {activeMode === 'file' && <MediaFileUpload user={user} setMessage={setMessage} />}
        {activeMode === 'link' && <MediaLinkUpload user={user} setMessage={setMessage} />}
        {activeMode === 'playlist' && <MediaPlaylistImport user={user} setMessage={setMessage} />}
        {activeMode === 'torrent' && <MediaTorrentPanel user={user} setMessage={setMessage} confirm={confirm} />}
        {activeMode === 'browse' && <MediaBrowse user={user} setMessage={setMessage} confirm={confirm} />}
      </div>
      {confirmDialog}
    </div>
    </>
  );
};

export default MediaUploadDownload;
