import React, { useState } from 'react';
import { authFetch } from '../utils/session';
import { getApiUrls } from '../utils/apiUrls';

const { lexiconApiUrl: API_URL } = getApiUrls();

export default function MediaBrowse({ user, setMessage, confirm }) {
  const [mediaFiles, setMediaFiles] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMediaType, setFilterMediaType] = useState('ALL');
  const [editingFile, setEditingFile] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editIsPublic, setEditIsPublic] = useState(true);
  const [loading, setLoading] = useState(false);

  const fetchMyMedia = async () => {
    try {
      setLoading(true);
      const response = await authFetch(`${API_URL}/api/media/user/${user.id}`);
      if (response.ok) setMediaFiles(await response.json());
    } catch (error) { setMessage('Error fetching media'); }
    finally { setLoading(false); }
  };

  const fetchPublicMedia = async () => {
    try {
      setLoading(true);
      const response = await authFetch(`${API_URL}/api/media/public`);
      if (response.ok) setMediaFiles(await response.json());
    } catch (error) { setMessage('Error fetching public media'); }
    finally { setLoading(false); }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) { setMessage('Please enter a search term'); return; }
    try {
      setLoading(true);
      const response = await authFetch(`${API_URL}/api/media/search?q=${encodeURIComponent(searchQuery)}`);
      if (response.ok) setMediaFiles(await response.json());
    } catch (error) { setMessage('Error searching media'); }
    finally { setLoading(false); }
  };

  const handleDownload = async (mediaId, filename) => {
    try {
      const response = await authFetch(`${API_URL}/api/media/${mediaId}/download`);
      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click();
        window.URL.revokeObjectURL(url); document.body.removeChild(a);
      }
    } catch (error) { setMessage('Error downloading file'); }
  };

  const handleEdit = (file) => {
    setEditingFile(file);
    setEditTitle(file.title);
    setEditDescription(file.description || '');
    setEditIsPublic(file.isPublic);
  };

  const handleSaveEdit = async () => {
    try {
      const response = await authFetch(`${API_URL}/api/media/${editingFile.id}?userId=${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: editTitle, description: editDescription, isPublic: editIsPublic })
      });
      if (response.ok) {
        setMessage('File updated successfully!');
        setEditingFile(null);
        if (mediaFiles.length > 0) fetchMyMedia();
      } else {
        const errorText = await response.text();
        setMessage('Failed to update file: ' + (errorText || 'Permission denied'));
      }
    } catch (error) { setMessage('Error updating file: ' + error.message); }
  };

  const handleCancelEdit = () => {
    setEditingFile(null);
    setEditTitle(''); setEditDescription(''); setEditIsPublic(true);
  };

  const handleDelete = async (mediaId) => {
    if (!(await confirm({
      title: 'Delete this file?',
      message: "It's removed from the server for everyone. This can't be undone.",
      confirmLabel: 'Delete', danger: true,
    }))) return;
    try {
      const response = await authFetch(`${API_URL}/api/media/${mediaId}?userId=${user.id}`, {
        method: 'DELETE',
      });
      if (response.ok) {
        setMessage('File deleted successfully!');
        setMediaFiles(prev => prev.filter(f => f.id !== mediaId));
      } else { setMessage('Failed to delete file'); }
    } catch (error) { setMessage('Error deleting file'); }
  };

  const getFilteredFiles = () => {
    if (filterMediaType === 'ALL') return mediaFiles;
    return mediaFiles.filter(f => (f.mediaType || f.fileType) === filterMediaType);
  };

  return (
    <div className="upload-card">
      <h2 style={{ marginBottom: '30px', color: '#e0e0e8' }}>Browse & Download Media</h2>

      <div style={{ display: 'flex', gap: '15px', marginBottom: '30px', flexWrap: 'wrap' }}>
        <button onClick={fetchMyMedia} className="upload-button" disabled={loading}>My Files</button>
        <button onClick={fetchPublicMedia} className="upload-button" disabled={loading}>Public Files</button>
      </div>

      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
        <input type="text" className="form-input" placeholder="Search by title or description..."
          value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
          onKeyPress={(e) => e.key === 'Enter' && handleSearch()} style={{ flex: 1 }} />
        <button onClick={handleSearch} className="upload-button" disabled={loading}>Search</button>
      </div>

      <div style={{ marginBottom: '30px' }}>
        <label style={{ display: 'block', marginBottom: '10px', fontWeight: '600', color: '#e0e0e8' }}>Filter by Type:</label>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {['ALL', 'MUSIC', 'VIDEO', 'AUDIOBOOK', 'OTHER'].map(type => (
            <button key={type} onClick={() => setFilterMediaType(type)} style={{
              padding: '10px 20px',
              border: filterMediaType === type ? '3px solid #667eea' : '2px solid #e0e0e0',
              borderRadius: '8px',
              background: filterMediaType === type ? '#667eea' : 'white',
              color: filterMediaType === type ? 'white' : '#333',
              fontWeight: '600', cursor: 'pointer', transition: 'all 0.3s ease'
            }}>{type}</button>
          ))}
        </div>
      </div>

      {loading && <div style={{ textAlign: 'center', padding: '40px', color: '#8b8bf5', fontSize: '1.2rem' }}>Loading...</div>}

      {!loading && mediaFiles.length === 0 && (
        <div style={{ textAlign: 'center', padding: '40px', color: '#a0a0b0' }}>
          No files to display. Click a button above to browse.
        </div>
      )}

      {!loading && getFilteredFiles().length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          {getFilteredFiles().map((file) => (
            <div key={file.id} style={{
              background: 'rgba(255, 255, 255, 0.03)', padding: '20px',
              borderRadius: '12px', border: '2px solid #e0e0e0'
            }}>
              {editingFile && editingFile.id === file.id ? (
                <div>
                  <div style={{ marginBottom: '15px' }}>
                    <label style={{ display: 'block', marginBottom: '5px', fontWeight: '600', color: '#e0e0e8' }}>Title *</label>
                    <input type="text" className="form-input" value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)} />
                  </div>
                  <div style={{ marginBottom: '15px' }}>
                    <label style={{ display: 'block', marginBottom: '5px', fontWeight: '600', color: '#e0e0e8' }}>Description</label>
                    <textarea className="form-textarea" value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)} style={{ minHeight: '100px' }} />
                  </div>
                  <div className="checkbox-group" style={{ marginBottom: '15px' }}>
                    <input type="checkbox" id={`edit-public-${file.id}`} checked={editIsPublic}
                      onChange={(e) => setEditIsPublic(e.target.checked)} />
                    <label htmlFor={`edit-public-${file.id}`}>Make this file public (visible to all users)</label>
                  </div>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button onClick={handleSaveEdit} className="upload-button" style={{ padding: '10px 20px' }}>
                      Save Changes
                    </button>
                    <button onClick={handleCancelEdit} className="upload-button"
                      style={{ padding: '10px 20px', background: '#2a2a35' }}>Cancel</button>
                  </div>
                </div>
              ) : (
                <div>
                  <h3 style={{ color: '#8b8bf5', marginBottom: '10px' }}>{file.title}</h3>
                  <p style={{ color: '#a0a0b0', marginBottom: '10px' }}>{file.description || 'No description'}</p>
                  <p style={{ fontSize: '0.9rem', color: '#a0a0b0', marginBottom: '15px' }}>
                    Type: {file.mediaType || file.fileType} | Size: {(file.fileSize / 1024 / 1024).toFixed(2)} MB |
                    {file.isPublic ? ' Public' : ' Private'}
                  </p>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <button onClick={() => handleDownload(file.id, file.originalFilename || file.title)}
                      className="upload-button" style={{ padding: '10px 20px', fontSize: '1rem' }}>Download</button>
                    {file.uploadedBy === user.id && (
                      <>
                        <button onClick={() => handleEdit(file)} className="upload-button"
                          style={{ padding: '10px 20px', fontSize: '1rem', background: '#6366f1' }}>Edit</button>
                        <button onClick={() => handleDelete(file.id)} className="upload-button"
                          style={{ padding: '10px 20px', fontSize: '1rem', background: '#b91c1c' }}>Delete</button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
