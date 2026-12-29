import React, { useState } from 'react';
import ChunkedUpload from '../components/ChunkedUpload';
import UploadProgressBar from '../components/UploadProgressBar';
import formatBytes from '../utils/formatBytes';
import { getApiUrls } from '../utils/apiUrls';

const { lexiconApiUrl: API_URL } = getApiUrls();
const LARGE_FILE_THRESHOLD = 100 * 1024 * 1024;

export default function MediaFileUpload({ user, setMessage }) {
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [mediaType, setMediaType] = useState('OTHER');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [bytesUploaded, setBytesUploaded] = useState(0);
  const [uploadStatus, setUploadStatus] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    setUploadFile(file);
    if (file && !uploadTitle) {
      setUploadTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
    setMessage('');
    setUploadProgress(0);
  };

  const handleFileUpload = async (e) => {
    e.preventDefault();
    if (!uploadFile) { setMessage('Please select a file'); return; }
    if (!uploadTitle.trim()) { setMessage('Please provide a title'); return; }
    if (uploadFile.size >= LARGE_FILE_THRESHOLD) {
      setMessage('Large file detected - using chunked upload for better reliability');
      return;
    }

    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('userId', user.id);
    formData.append('title', uploadTitle);
    formData.append('description', uploadDescription);
    formData.append('isPublic', isPublic);
    formData.append('mediaType', mediaType);

    setIsUploading(true);
    setUploadProgress(0);
    setBytesUploaded(0);
    setUploadStatus('uploading');
    setMessage('');

    const xhr = new XMLHttpRequest();
    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable) {
        setUploadProgress(Math.round((e.loaded / e.total) * 100));
        setBytesUploaded(e.loaded);
      }
    });
    xhr.addEventListener('load', () => {
      setIsUploading(false);
      if (xhr.status === 200) {
        setUploadStatus('completed');
        setMessage('File uploaded successfully!');
        setUploadFile(null);
        setUploadTitle('');
        setUploadDescription('');
        setUploadProgress(0);
        setBytesUploaded(0);
      } else {
        setUploadStatus('error');
        setMessage(`Upload failed: ${xhr.responseText}`);
        setUploadProgress(0);
      }
    });
    xhr.addEventListener('error', () => {
      setIsUploading(false);
      setUploadProgress(0);
      setMessage('Error uploading file - connection failed');
    });
    xhr.addEventListener('timeout', () => {
      setIsUploading(false);
      setUploadProgress(0);
      setMessage('Upload timed out - file may be too large');
    });
    xhr.open('POST', `${API_URL}/api/media/upload`);
    xhr.timeout = 30 * 60 * 1000;
    xhr.withCredentials = true;
    xhr.send(formData);
  };

  return (
    <div className="upload-card">
      <h2 style={{ marginBottom: '30px', color: '#e0e0e8' }}>Upload File</h2>
      <form className="upload-form" onSubmit={handleFileUpload}>
        <div
          className={`file-upload-area ${uploadFile ? 'has-file' : ''}`}
          onClick={() => document.getElementById('fileInput').click()}
        >
          <div className="file-upload-icon">{uploadFile ? '✅' : '📤'}</div>
          <div className="file-upload-text">
            {uploadFile ? `Selected: ${uploadFile.name}` : 'Click to select a file'}
          </div>
          <div className="file-upload-hint">
            {uploadFile
              ? `Size: ${(uploadFile.size / 1024 / 1024).toFixed(2)} MB`
              : 'Supports audio, video, and other media files'}
          </div>
          <input id="fileInput" type="file" onChange={handleFileSelect} style={{ display: 'none' }} />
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
          <input type="checkbox" id="filePublic" checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)} />
          <label htmlFor="filePublic">Make this file public (visible to all users)</label>
        </div>

        {uploadFile && (
          <div style={{
            margin: '15px 0', padding: '10px',
            backgroundColor: uploadFile.size >= LARGE_FILE_THRESHOLD ? '#fff3cd' : '#d4edda',
            borderRadius: '5px', fontSize: '14px'
          }}>
            <strong>File Size:</strong> {formatBytes(uploadFile.size)}<br />
            {uploadFile.size >= LARGE_FILE_THRESHOLD
              ? <span style={{ color: '#fde68a' }}><strong>Large file detected</strong> - will use chunked upload for better reliability and resumability</span>
              : <span style={{ color: '#a5d6a7' }}><strong>Standard upload</strong> - file will be uploaded normally</span>}
          </div>
        )}

        {uploadFile && uploadFile.size >= LARGE_FILE_THRESHOLD && uploadTitle.trim() && (
          <ChunkedUpload
            file={uploadFile} title={uploadTitle} description={uploadDescription}
            isPublic={isPublic} mediaType={mediaType}
            onSuccess={(mediaFile) => {
              setMessage(`Large file uploaded successfully! File: ${mediaFile.filename}`);
              setUploadFile(null); setUploadTitle(''); setUploadDescription('');
              setUploadProgress(0); setIsUploading(false);
            }}
            onError={(error) => { setMessage(`Chunked upload failed: ${error}`); setIsUploading(false); }}
            onProgress={(progress) => setUploadProgress(progress)}
          />
        )}

        {isUploading && uploadFile && uploadFile.size < LARGE_FILE_THRESHOLD && (
          <UploadProgressBar progress={uploadProgress} bytesUploaded={bytesUploaded}
            totalBytes={uploadFile.size} status={uploadStatus} filename={uploadFile.name} showDetails={true} />
        )}

        {(!uploadFile || uploadFile.size < LARGE_FILE_THRESHOLD) && (
          <button type="submit" className="upload-button" disabled={!uploadFile || isUploading}>
            {isUploading ? `Uploading ${uploadProgress}%` : 'Upload File'}
          </button>
        )}
      </form>
    </div>
  );
}
