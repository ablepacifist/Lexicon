import { getApiUrls } from './apiUrls';

export default async function fetchPlaylists(userId, mediaTypes) {
    const { lexiconApiUrl } = getApiUrls();
    const [userResp, publicResp] = await Promise.all([
        fetch(`${lexiconApiUrl}/api/playlists/user/${userId}`, { credentials: 'include' }),
        fetch(`${lexiconApiUrl}/api/playlists/public`, { credentials: 'include' })
    ]);

    if (!userResp.ok && !publicResp.ok) return [];

    const userPlaylists = userResp.ok ? await userResp.json() : [];
    const publicPlaylists = publicResp.ok ? await publicResp.json() : [];

    const byId = new Map();
    for (const p of userPlaylists) byId.set(p.id, p);
    for (const p of publicPlaylists) if (!byId.has(p.id)) byId.set(p.id, p);

    const types = Array.isArray(mediaTypes) ? mediaTypes : [mediaTypes];
    return [...byId.values()].filter(p => types.includes(p.mediaType));
}
