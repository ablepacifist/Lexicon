import React, { useState } from 'react';
import { authFetch } from '../utils/session';
import { getApiUrls } from '../utils/apiUrls';

const { lexiconApiUrl: API_URL } = getApiUrls();

export default function MediaLinkUpload({ user, setMessage }) {
  const [linkUrl, setLinkUrl] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [mediaType, setMediaType] = useState('OTHER');
  const [downloadType, setDownloadType] = useState('AUDIO_ONLY');
  const [loading, setLoading] = useState(false);

  const handleDownloadTypeChange = (newType) => {
    setDownloadType(newType);
    if (newType === 'AUDIO_ONLY') setMediaType('MUSIC');
    else if (newType === 'VIDEO') setMediaType('VIDEO');
  };

  const handleLinkUpload = async (e) => {
    e.preventDefault();
    if (!linkUrl.trim()) { setMessage('Please provide a URL'); return; }
    if (!uploadTitle.trim()) { setMessage('Please provide a title'); return; }

    const formData = new FormData();
    formData.append('url', linkUrl);
    formData.append('userId', user.id);
    formData.append('title', uploadTitle);
    formData.append('description', uploadDescription);
    formData.append('isPublic', isPublic);
    formData.append('mediaType', mediaType);
    formData.append('downloadType', downloadType);

    try {
      setLoading(true);
      setMessage('');
      const response = await authFetch(`${API_URL}/api/media/upload-from-url`, {
        method: 'POST', body: formData,
      });
      if (response.ok) {
        setMessage('Media downloaded and uploaded successfully!');
        setLinkUrl(''); setUploadTitle(''); setUploadDescription('');
      } else {
        const error = await response.text();
        setMessage(`Download failed: ${error}`);
      }
    } catch (error) {
      setMessage('Error downloading from URL');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="upload-card">
      <h2 style={{ marginBottom: '30px', color: '#e0e0e8' }}>Download from Link</h2>
      <form className="upload-form" onSubmit={handleLinkUpload}>
        <div className="form-group">
          <label>URL *</label>
          <input type="url" className="form-input"
            placeholder="https://youtube.com/watch?v=... or other media URL"
            value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} required />
        </div>

        <div className="form-group">
          <label>Download Type</label>
          <div className="upload-mode-selector">
            <div className={`mode-button ${downloadType === 'AUDIO_ONLY' ? 'active' : ''}`}
              onClick={() => handleDownloadTypeChange('AUDIO_ONLY')}>
              <div className="mode-icon">🎵</div>Audio Only
            </div>
            <div className={`mode-button ${downloadType === 'VIDEO' ? 'active' : ''}`}
              onClick={() => handleDownloadTypeChange('VIDEO')}>
              <div className="mode-icon">🎬</div>Video + Audio
            </div>
          </div>
        </div>

        <div className="form-group">
          <label>Title *</label>
          <input type="text" className="form-input" placeholder="Enter a title for your media"
            value={uploadTitle} onChange={(e) => setUploadTitle(e.target.value)} required />
        </div>

        <div className="form-group">
          <label>Description</label>
          <textarea className="form-textarea" placeholder="Add a description (optional)"
            value={uploadDescription} onChange={(e) => setUploadDescription(e.target.value)} />
        </div>

        <div className="form-group">
          <label>Media Type</label>
          <select className="form-select" value={mediaType} onChange={(e) => setMediaType(e.target.value)}>
            <option value="OTHER">Other</option>
            <option value="MUSIC">Music</option>
            <option value="VIDEO">Video</option>
            <option value="AUDIOBOOK">Audiobook</option>
          </select>
        </div>

        <div className="checkbox-group">
          <input type="checkbox" id="linkPublic" checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)} />
          <label htmlFor="linkPublic">Make this file public (visible to all users)</label>
        </div>

        <button type="submit" className="upload-button" disabled={loading}>
          {loading ? 'Downloading...' : 'Download & Upload'}
        </button>
      </form>
    </div>
  );
}
