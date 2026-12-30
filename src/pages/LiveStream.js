import React, { useState, useEffect, useRef, useContext, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserContext } from '../context/UserContext';
import useLightPlayback from '../hooks/useLightPlayback';
import { getApiUrls } from '../utils/apiUrls';
import { authFetch } from '../utils/session';
import '../styles/MediaPlayer.css';
import devLog from '../utils/devLog';
import LightSyncButton from '../components/LightSyncButton';
import ModalFrame from '../components/ModalFrame';

function LiveStream({ channel }) {
    const isVideo = channel === 'video';
    const mediaType = isVideo ? 'VIDEO' : 'MUSIC';

    const { user } = useContext(UserContext);
    const navigate = useNavigate();

    const [streamState, setStreamState] = useState(null);
    const [queue, setQueue] = useState([]);
    const [currentMedia, setCurrentMedia] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');
    const [connectionStatus, setConnectionStatus] = useState('connecting');
    const [lastSyncTime, setLastSyncTime] = useState(null);

    const [availableMedia, setAvailableMedia] = useState([]);
    const [showAddModal, setShowAddModal] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState('title');
    const [addingId, setAddingId] = useState(null);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [showPlaylistModal, setShowPlaylistModal] = useState(false);
    const [publicPlaylists, setPublicPlaylists] = useState([]);
    const [addingPlaylistId, setAddingPlaylistId] = useState(null);

    const mediaRef = useRef(null);
    useLightPlayback(mediaRef, currentMedia?.id);
    const playerContainerRef = useRef(null);
    const eventSourceRef = useRef(null);
    const syncIntervalRef = useRef(null);
    const reconnectTimeoutRef = useRef(null);
    const hasSyncedRef = useRef(false);
    const mediaEndedInProgressRef = useRef(false);
    const skipHandledRef = useRef(false);
    const prevMediaIdRef = useRef(null);
    const serverSnapshotRef = useRef({ positionMs: 0, receivedAt: 0 });

    const lexiconApiUrl = getApiUrls().lexiconApiUrl;

    const fetchStreamState = useCallback(async () => {
        try {
            const response = await authFetch(`${lexiconApiUrl}/api/livestream/state?channel=${channel}`);
            if (response.ok) {
                const data = await response.json();
                if (data.success) {
                    if (data.calculatedPositionMs != null) {
                        serverSnapshotRef.current = {
                            positionMs: data.calculatedPositionMs,
                            receivedAt: Date.now(),
                        };
                    }
                    setStreamState(data.state);
                    if (data.state?.currentMediaId) {
                        const mediaResponse = await authFetch(
                            `${lexiconApiUrl}/api/media/${data.state.currentMediaId}`
                        );
                        if (mediaResponse.ok) {
                            const mediaData = await mediaResponse.json();
                            setCurrentMedia(mediaData);
                        }
                    }
                }
            }
        } catch (err) {
            console.error('Error fetching stream state:', err);
        }
    }, [lexiconApiUrl, channel]);

    const fetchQueue = useCallback(async () => {
        try {
            const response = await authFetch(`${lexiconApiUrl}/api/livestream/queue?channel=${channel}`);
            if (response.ok) {
                const data = await response.json();
                if (data.success) {
                    setQueue(data.queue || []);
                }
            }
        } catch (err) {
            console.error('Error fetching queue:', err);
        }
    }, [lexiconApiUrl, channel]);

    const fetchAvailableMedia = useCallback(async () => {
        try {
            const response = await authFetch(`${lexiconApiUrl}/api/livestream/eligible-media?channel=${channel}`);
            if (response.ok) {
                const data = await response.json();
                if (data.success && data.media) {
                    setAvailableMedia(data.media);
                }
            }
        } catch (err) {
            console.error('Error fetching available media:', err);
        }
    }, [lexiconApiUrl, channel]);

    const fetchPublicPlaylists = useCallback(async () => {
        try {
            const response = await authFetch(`${lexiconApiUrl}/api/playlists/public?mediaType=${mediaType}`);
            if (response.ok) {
                const data = await response.json();
                setPublicPlaylists(data || []);
            }
        } catch (err) {
            console.error('Error fetching public playlists:', err);
        }
    }, [lexiconApiUrl, mediaType]);

    useEffect(() => {
        if (!user) return;

        let retryCount = 0;
        const baseRetryDelay = 1000;
        let lastHeartbeat = Date.now();
        let staleCheckInterval = null;

        const setupSSE = () => {
            setConnectionStatus('connecting');

            const eventSource = new EventSource(`${lexiconApiUrl}/api/livestream/updates?channel=${channel}`);
            eventSourceRef.current = eventSource;

            eventSource.addEventListener('heartbeat', () => {
                lastHeartbeat = Date.now();
                retryCount = 0;
            });

            eventSource.addEventListener('init', (event) => {
                const data = JSON.parse(event.data);
                if (data.calculatedPositionMs != null) {
                    serverSnapshotRef.current = {
                        positionMs: data.calculatedPositionMs,
                        receivedAt: Date.now(),
                    };
                }
                if (data.state) {
                    setStreamState(data.state);
                    if (data.state.currentMedia) {
                        setCurrentMedia(data.state.currentMedia);
                    }
                }
                if (data.queue) setQueue(data.queue);
                setIsLoading(false);
                setConnectionStatus('connected');
                setLastSyncTime(new Date());
                retryCount = 0;

                if (data.state?.currentMediaId) {
                    if (data.state.currentMedia) {
                        setCurrentMedia(data.state.currentMedia);
                    } else {
                        authFetch(`${lexiconApiUrl}/api/media/${data.state.currentMediaId}`)
                        .then(res => res.ok ? res.json() : null)
                        .then(mediaData => { if (mediaData) setCurrentMedia(mediaData); })
                        .catch(console.error);
                    }
                }
            });

            eventSource.addEventListener('state-update', (event) => {
                const data = JSON.parse(event.data);
                if (data.data) {
                    if (data.data.calculatedPositionMs != null) {
                        serverSnapshotRef.current = {
                            positionMs: data.data.calculatedPositionMs,
                            receivedAt: Date.now(),
                        };
                    }
                    setStreamState(data.data);
                    setLastSyncTime(new Date());

                    if (data.data.currentMedia) {
                        setCurrentMedia(data.data.currentMedia);
                    } else if (data.data.currentMediaId) {
                        authFetch(`${lexiconApiUrl}/api/media/${data.data.currentMediaId}`)
                        .then(res => res.ok ? res.json() : null)
                        .then(mediaData => { if (mediaData) setCurrentMedia(mediaData); })
                        .catch(console.error);
                    }
                }
            });

            eventSource.addEventListener('queue-update', (event) => {
                const data = JSON.parse(event.data);
                if (data.data) {
                    const queueData = data.data;
                    if (Array.isArray(queueData)) {
                        setQueue(queueData);
                    } else if (queueData.items && Array.isArray(queueData.items)) {
                        setQueue(queueData.items);
                    }
                    setLastSyncTime(new Date());
                }
            });

            eventSource.onopen = () => {
                setConnectionStatus('connected');
                lastHeartbeat = Date.now();
                retryCount = 0;
            };

            eventSource.onerror = () => {
                setConnectionStatus('disconnected');
                eventSource.close();

                const delay = Math.min(baseRetryDelay * Math.pow(2, Math.min(retryCount, 5)), 30000);
                retryCount++;
                reconnectTimeoutRef.current = setTimeout(setupSSE, delay);
            };

            if (staleCheckInterval) clearInterval(staleCheckInterval);
            staleCheckInterval = setInterval(() => {
                if (Date.now() - lastHeartbeat > 90000) {
                    devLog('SSE stale -- no heartbeat in 90s, reconnecting');
                    if (eventSourceRef.current) eventSourceRef.current.close();
                    setConnectionStatus('disconnected');
                    retryCount = 0;
                    lastHeartbeat = Date.now();
                    setupSSE();
                }
            }, 15000);
        };

        setupSSE();

        return () => {
            if (eventSourceRef.current) eventSourceRef.current.close();
            if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
            if (staleCheckInterval) clearInterval(staleCheckInterval);
        };
    }, [user, lexiconApiUrl, channel]);

    useEffect(() => {
        if (user === undefined) return;
        if (user === null) { navigate('/login'); return; }
        fetchStreamState();
        fetchQueue();
    }, [user, navigate, fetchStreamState, fetchQueue]);

    const calculateCurrentPosition = useCallback(() => {
        const snap = serverSnapshotRef.current;
        if (!snap.receivedAt) return 0;
        return Math.max(0, snap.positionMs + (Date.now() - snap.receivedAt));
    }, []);

    const seekToServerPosition = useCallback(() => {
        if (!mediaRef.current) return;
        const serverPosition = calculateCurrentPosition();
        mediaRef.current.currentTime = serverPosition / 1000;
    }, [calculateCurrentPosition]);

    useEffect(() => {
        if (!mediaRef.current || !streamState || !currentMedia) return;

        const syncPlayback = () => {
            if (!mediaRef.current) return;
            const serverPosition = calculateCurrentPosition();
            const currentPosition = mediaRef.current.currentTime * 1000;
            const drift = Math.abs(currentPosition - serverPosition);
            if (drift > 2000) {
                mediaRef.current.currentTime = serverPosition / 1000;
            }
        };

        syncIntervalRef.current = setInterval(syncPlayback, 10000);
        return () => { if (syncIntervalRef.current) clearInterval(syncIntervalRef.current); };
    }, [streamState, currentMedia, calculateCurrentPosition]);

    useEffect(() => { hasSyncedRef.current = false; }, [currentMedia?.id]);

    useEffect(() => {
        if (!currentMedia || !mediaRef.current) return;
        if (currentMedia.id === prevMediaIdRef.current) return;
        prevMediaIdRef.current = currentMedia.id;
        if (skipHandledRef.current) {
            skipHandledRef.current = false;
            return;
        }
        const el = mediaRef.current;
        const newSrc = `${lexiconApiUrl}/api/media/stream/${currentMedia.id}`;
        if (el.src !== newSrc) {
            el.src = newSrc;
        }

        const onReady = () => {
            el.removeEventListener('loadedmetadata', onReady);
            seekToServerPosition();
            hasSyncedRef.current = true;
            el.play().catch(e => devLog('Auto-play after track change:', e));
        };
        el.addEventListener('loadedmetadata', onReady);
        el.load();
    }, [currentMedia, lexiconApiUrl, seekToServerPosition]);

    const handleSkip = useCallback(async () => {
        try {
            const response = await authFetch(`${lexiconApiUrl}/api/livestream/skip?channel=${channel}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: user.id })
            });
            const data = await response.json();
            if (!data.success) {
                setError(data.message || 'Failed to skip');
                return null;
            }
            hasSyncedRef.current = false;
            const stateResp = await authFetch(`${lexiconApiUrl}/api/livestream/state?channel=${channel}`);
            if (stateResp.ok) {
                const stateData = await stateResp.json();
                if (stateData.success) {
                    if (stateData.calculatedPositionMs != null) {
                        serverSnapshotRef.current = {
                            positionMs: stateData.calculatedPositionMs,
                            receivedAt: Date.now(),
                        };
                    }
                    setStreamState(stateData.state);
                    if (stateData.state?.currentMediaId) {
                        const mediaResp = await authFetch(`${lexiconApiUrl}/api/media/${stateData.state.currentMediaId}`);
                        if (mediaResp.ok) {
                            const newMedia = await mediaResp.json();
                            setCurrentMedia(newMedia);
                            fetchQueue();
                            return newMedia;
                        }
                    }
                }
            }
            fetchQueue();
            return null;
        } catch (err) {
            setError('Error skipping: ' + err.message);
            return null;
        }
    }, [lexiconApiUrl, user, fetchQueue, channel]);

    useEffect(() => {
        if (!('mediaSession' in navigator) || !currentMedia) return;

        const streamLabel = isVideo ? 'Video Live Stream' : 'Music Live Stream';
        const unknownLabel = isVideo ? 'Unknown Video' : 'Unknown Track';

        navigator.mediaSession.metadata = new MediaMetadata({
            title: currentMedia.title || currentMedia.originalFilename || unknownLabel,
            artist: currentMedia.description || streamLabel,
            album: 'Lexicon Live Stream',
            artwork: [
                { src: '/logo.webp', sizes: '512x512', type: 'image/webp' }
            ]
        });

        navigator.mediaSession.setActionHandler('play', () => {
            if (mediaRef.current) mediaRef.current.play();
        });
        navigator.mediaSession.setActionHandler('pause', () => {
            if (mediaRef.current) mediaRef.current.pause();
        });
        navigator.mediaSession.setActionHandler('nexttrack', async () => {
            if (mediaRef.current) mediaRef.current.pause();
            navigator.mediaSession.playbackState = 'paused';
            skipHandledRef.current = true;
            const newMedia = await handleSkip();
            if (newMedia && mediaRef.current) {
                mediaRef.current.src = `${lexiconApiUrl}/api/media/stream/${newMedia.id}`;
                mediaRef.current.currentTime = 0;
                try { await mediaRef.current.play(); } catch (e) { devLog('Lock screen play failed:', e); }
                navigator.mediaSession.playbackState = 'playing';
            }
        });

        const el = mediaRef.current;
        if (el) {
            const onPlay = () => { navigator.mediaSession.playbackState = 'playing'; };
            const onPause = () => { navigator.mediaSession.playbackState = 'paused'; };
            el.addEventListener('play', onPlay);
            el.addEventListener('pause', onPause);
            navigator.mediaSession.playbackState = el.paused ? 'paused' : 'playing';
            return () => {
                el.removeEventListener('play', onPlay);
                el.removeEventListener('pause', onPause);
            };
        }
    }, [currentMedia, handleSkip, lexiconApiUrl, isVideo]);

    const handleMediaLoad = useCallback(() => {
        if (mediaRef.current && streamState) {
            const serverPosition = calculateCurrentPosition();
            if (serverPosition > 15000) {
                mediaRef.current.currentTime = serverPosition / 1000;
            } else {
                mediaRef.current.currentTime = 0;
            }
            mediaRef.current.play().catch(err => devLog('Autoplay prevented:', err));
        }
    }, [streamState, calculateCurrentPosition]);

    const handleMediaEnded = useCallback(async () => {
        if (mediaEndedInProgressRef.current) return;
        mediaEndedInProgressRef.current = true;

        try {
            const response = await authFetch(`${lexiconApiUrl}/api/livestream/media-ended?channel=${channel}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });
            if (!response.ok) {
                fetchStreamState();
                fetchQueue();
            }
        } catch (err) {
            console.error('Error notifying server of media end:', err);
            fetchStreamState();
            fetchQueue();
        } finally {
            setTimeout(() => { mediaEndedInProgressRef.current = false; }, 2000);
        }
    }, [lexiconApiUrl, fetchStreamState, fetchQueue, channel]);

    const toggleFullscreen = useCallback(() => {
        if (!isVideo) return;
        const container = playerContainerRef.current;
        if (!container) return;

        if (!document.fullscreenElement) {
            container.requestFullscreen().then(() => setIsFullscreen(true))
                .catch(err => console.error('Error entering fullscreen:', err));
        } else {
            document.exitFullscreen().then(() => setIsFullscreen(false))
                .catch(err => console.error('Error exiting fullscreen:', err));
        }
    }, [isVideo]);

    useEffect(() => {
        if (!isVideo) return;
        const handleFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }, [isVideo]);

    const handleAddToQueue = async (mediaFileId) => {
        if (addingId) return;
        setAddingId(mediaFileId);
        try {
            const response = await authFetch(`${lexiconApiUrl}/api/livestream/queue?channel=${channel}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: user.id, mediaFileId })
            });
            const data = await response.json();
            if (data.success) {
                fetchQueue();
            } else {
                setError(data.message || 'Failed to add to queue');
            }
        } catch (err) {
            setError('Error adding to queue: ' + err.message);
        } finally {
            setAddingId(null);
        }
    };

    const handleRemoveFromQueue = async (queueId) => {
        try {
            const response = await authFetch(
                `${lexiconApiUrl}/api/livestream/queue/${queueId}?userId=${user.id}&channel=${channel}`,
                { method: 'DELETE' }
            );
            const data = await response.json();
            if (data.success) fetchQueue();
            else setError(data.message || 'Failed to remove from queue');
        } catch (err) {
            setError('Error removing from queue: ' + err.message);
        }
    };

    const handleAddPlaylistToQueue = async (playlistId) => {
        if (addingPlaylistId) return;
        setAddingPlaylistId(playlistId);
        try {
            const response = await authFetch(`${lexiconApiUrl}/api/livestream/queue/playlist?channel=${channel}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: user.id, playlistId })
            });
            const data = await response.json();
            if (data.success) {
                fetchQueue();
                setShowPlaylistModal(false);
            } else {
                setError(data.message || 'Failed to add playlist to queue');
            }
        } catch (err) {
            setError('Error adding playlist to queue: ' + err.message);
        } finally {
            setAddingPlaylistId(null);
        }
    };

    const filteredMedia = availableMedia
        .filter(media => {
            if (!searchQuery) return true;
            const q = searchQuery.toLowerCase();
            return (media.title || '').toLowerCase().includes(q) ||
                   (media.originalFilename || '').toLowerCase().includes(q) ||
                   (media.description || '').toLowerCase().includes(q);
        })
        .sort((a, b) => {
            if (sortBy === 'title') return (a.title || a.originalFilename || '').localeCompare(b.title || b.originalFilename || '');
            if (sortBy === 'newest') return (b.id || 0) - (a.id || 0);
            if (sortBy === 'oldest') return (a.id || 0) - (b.id || 0);
            return 0;
        });

    const containerClass = isVideo ? 'video-livestream-container' : 'music-livestream-container';
    const layoutClass = isVideo ? 'video-livestream-layout' : 'music-livestream-layout';
    const playerSectionClass = isVideo ? 'video-player-section' : 'music-player-section';
    const streamTitle = isVideo ? 'Video Live Stream' : 'Music Live Stream';
    const streamIcon = isVideo ? '🎬' : '🎵';
    const connectingText = isVideo ? 'Connecting to Video Stream...' : 'Connecting to Music Stream...';
    const syncSubtext = isVideo ? 'Syncing with other viewers' : 'Syncing with other listeners';
    const noMediaText = isVideo ? 'No video currently playing' : 'No music currently playing';
    const emptyQueueText = isVideo ? 'Random videos will play when queue is empty' : 'Random music will play when queue is empty';
    const mediaLabel = isVideo ? 'videos' : 'tracks';
    const addModalTitle = isVideo ? 'Add Video to Queue' : 'Add Music to Queue';

    if (isLoading) {
        return (
            <div className={`media-player-container ${containerClass}`}>
                <div className="loading-container">
                    <div className="loading-spinner-animation"></div>
                    <p className="loading-text">{connectingText}</p>
                    <p className="loading-subtext">{syncSubtext}</p>
                </div>
            </div>
        );
    }

    return (
        <div className={`media-player-container ${containerClass}`}>
            <div className="media-player-header">
                <h1>{streamIcon} {streamTitle}</h1>
                <div className="header-right">
                    <span className={`connection-status ${connectionStatus}`}>
                        {connectionStatus === 'connected' ? '🟢 Connected' :
                         connectionStatus === 'connecting' ? '🟡 Connecting...' :
                         '🔴 Disconnected'}
                    </span>
                    <LightSyncButton />
                    <button className="back-button" onClick={() => navigate('/lexicon-dashboard')}>
                        Back to Dashboard
                    </button>
                </div>
            </div>

            {error && (
                <div className="error-message">
                    <span>{error}</span>
                    {error.includes('Lost connection') ? (
                        <button className="reconnect-button" onClick={() => window.location.reload()}>
                            🔄 Reconnect
                        </button>
                    ) : (
                        <button className="dismiss-button" onClick={() => setError('')}>{'✕'}</button>
                    )}
                </div>
            )}

            {connectionStatus === 'disconnected' && !error && (
                <div className="warning-banner">
                    <span>{'⚠️'} Connection lost. Attempting to reconnect...</span>
                </div>
            )}

            <div className={layoutClass}>
                <div className={`player-section ${playerSectionClass}`}>
                    <div className="now-playing-header">
                        <span className="live-indicator">{'●'} LIVE</span>
                        <h2>Now Playing</h2>
                        {lastSyncTime && (
                            <span className="last-sync">
                                Last sync: {lastSyncTime.toLocaleTimeString()}
                            </span>
                        )}
                    </div>

                    {currentMedia ? (
                        isVideo ? (
                            <div className={`video-player-wrapper ${isFullscreen ? 'fullscreen' : ''}`} ref={playerContainerRef}>
                                <video
                                    ref={mediaRef}
                                    className="video-player"
                                    src={`${lexiconApiUrl}/api/media/stream/${currentMedia.id}`}
                                    autoPlay
                                    muted={false}
                                    playsInline
                                    onLoadedData={handleMediaLoad}
                                    onEnded={handleMediaEnded}
                                    onError={(e) => console.error('Video error:', e)}
                                />
                                <div className="video-controls">
                                    <h3>{currentMedia.title || currentMedia.originalFilename}</h3>
                                    <p>{currentMedia.description || 'No description'}</p>
                                </div>
                            </div>
                        ) : (
                            <div className="music-player-wrapper">
                                <div className="music-artwork">
                                    <div className="music-icon-large">{'🎵'}</div>
                                    <div className="music-visualizer">
                                        <div className="viz-bar"></div>
                                        <div className="viz-bar"></div>
                                        <div className="viz-bar"></div>
                                        <div className="viz-bar"></div>
                                        <div className="viz-bar"></div>
                                    </div>
                                </div>
                                <div className="music-info">
                                    <h3>{currentMedia.title || currentMedia.originalFilename}</h3>
                                    <p>{currentMedia.description || 'No description'}</p>
                                </div>
                                <audio
                                    ref={mediaRef}
                                    src={`${lexiconApiUrl}/api/media/stream/${currentMedia.id}`}
                                    autoPlay
                                    controls
                                    onLoadedData={handleMediaLoad}
                                    onEnded={handleMediaEnded}
                                    onError={(e) => console.error('Audio error:', e)}
                                    style={{ width: '100%', marginTop: '15px' }}
                                />
                            </div>
                        )
                    ) : (
                        <div className="no-media-message">
                            <p>{noMediaText}</p>
                            <p>Add something to the queue to start!</p>
                        </div>
                    )}

                    <div className="stream-controls">
                        <button className="skip-button" onClick={handleSkip}>
                            {'⏭'} Skip
                        </button>
                        {isVideo && (
                            <button
                                className="fullscreen-button"
                                onClick={toggleFullscreen}
                            >
                                {isFullscreen ? '⛶ Exit Fullscreen' : '⛶ Fullscreen'}
                            </button>
                        )}
                        <button
                            className="add-to-queue-button"
                            onClick={() => {
                                setShowPlaylistModal(true);
                                if (publicPlaylists.length === 0) fetchPublicPlaylists();
                            }}
                        >
                            {'📋'} Add Playlist
                        </button>
                        <button
                            className="add-to-queue-button"
                            onClick={() => {
                                setShowAddModal(true);
                                if (availableMedia.length === 0) fetchAvailableMedia();
                            }}
                        >
                            {'➕'} Add to Queue
                        </button>
                        <button
                            className="queue-manager-button"
                            onClick={() => navigate('/queue-manager')}
                        >
                            {'🎵'} Manage Queue
                        </button>
                    </div>
                </div>

                <div className="queue-section">
                    <h2>Up Next ({queue.filter(q => q.status === 'QUEUED').length})</h2>

                    <div className="queue-list">
                        {queue.filter(q => q.status === 'QUEUED').length === 0 ? (
                            <div className="empty-queue">
                                <p>Queue is empty</p>
                                <p>{emptyQueueText}</p>
                            </div>
                        ) : (
                            queue.filter(q => q.status === 'QUEUED').map((item, index) => (
                                <div key={item.id} className="queue-item">
                                    <span className="queue-position">{index + 1}</span>
                                    <div className="queue-item-info">
                                        <span className="queue-item-title">
                                            {item.mediaFile?.title || `Media #${item.mediaFileId}`}
                                        </span>
                                        <span className="queue-item-added">
                                            Added by User #{item.addedBy}
                                        </span>
                                    </div>
                                    {item.addedBy === user?.id && (
                                        <button
                                            className="remove-queue-button"
                                            onClick={() => handleRemoveFromQueue(item.id)}
                                        >{'✕'}</button>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>

            {showAddModal && (
                <ModalFrame onClose={() => setShowAddModal(false)} overlayClassName="modal-overlay" className="add-queue-modal">
                        <div className="modal-header">
                            <h2>{streamIcon} {addModalTitle}</h2>
                            <button className="modal-close-x" onClick={() => setShowAddModal(false)}>{'✕'}</button>
                        </div>

                        <div className="search-controls">
                            <input
                                type="text"
                                className="search-input"
                                placeholder="Search by title or description..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                autoFocus
                            />
                            <div className="sort-controls">
                                <span className="sort-label">Sort:</span>
                                {['title', 'newest', 'oldest'].map(s => (
                                    <button
                                        key={s}
                                        className={`sort-btn ${sortBy === s ? 'active' : ''}`}
                                        onClick={() => setSortBy(s)}
                                    >
                                        {s === 'title' ? '🔤 A-Z' : s === 'newest' ? '🆕 Newest' : '📅 Oldest'}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="media-results-count">
                            {filteredMedia.length} of {availableMedia.length} {mediaLabel}
                        </div>

                        <div className="media-list-scroll">
                            {filteredMedia.length === 0 ? (
                                <div className="no-results">
                                    <p>No {mediaLabel} found{searchQuery ? ` matching "${searchQuery}"` : ''}</p>
                                </div>
                            ) : (
                                filteredMedia.map(media => (
                                    <div key={media.id} className="media-list-item">
                                        <div className="media-list-icon">{streamIcon}</div>
                                        <div className="media-list-info">
                                            <span className="media-list-title">{media.title || media.originalFilename}</span>
                                            {media.description && (
                                                <span className="media-list-desc">{media.description}</span>
                                            )}
                                        </div>
                                        <button
                                            className="media-add-btn"
                                            onClick={() => handleAddToQueue(media.id)}
                                            disabled={addingId === media.id}
                                        >
                                            {addingId === media.id ? '...' : '+ Add'}
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    </ModalFrame>
            )}

            {showPlaylistModal && (
                <ModalFrame onClose={() => setShowPlaylistModal(false)} overlayClassName="modal-overlay" className="add-queue-modal">
                        <div className="modal-header">
                            <h2>{'📋'} Add Playlist to Queue</h2>
                            <button className="modal-close-x" onClick={() => setShowPlaylistModal(false)}>{'✕'}</button>
                        </div>

                        <div className="media-results-count">
                            {publicPlaylists.length} public {channel} playlist{publicPlaylists.length !== 1 ? 's' : ''}
                        </div>

                        <div className="media-list-scroll">
                            {publicPlaylists.length === 0 ? (
                                <div className="no-results">
                                    <p>No public {channel} playlists found</p>
                                </div>
                            ) : (
                                publicPlaylists.map(playlist => (
                                    <div key={playlist.id} className="media-list-item">
                                        <div className="media-list-icon">{'📋'}</div>
                                        <div className="media-list-info">
                                            <span className="media-list-title">{playlist.name}</span>
                                            <span className="media-list-desc">
                                                {playlist.itemCount || 0} {mediaLabel}{playlist.description ? ` • ${playlist.description}` : ''}
                                            </span>
                                        </div>
                                        <button
                                            className="media-add-btn"
                                            onClick={() => handleAddPlaylistToQueue(playlist.id)}
                                            disabled={addingPlaylistId === playlist.id}
                                        >
                                            {addingPlaylistId === playlist.id ? '...' : '+ Queue All'}
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    </ModalFrame>
            )}
        </div>
    );
}

export default LiveStream;
