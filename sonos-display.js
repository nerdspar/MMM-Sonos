/*
 * Pure display logic for MMM-Sonos, shared by the browser module (loaded as a
 * script, exposes `SonosDisplay`) and the tests (required as CommonJS).
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.SonosDisplay = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    // Home theater (soundbar TV input), e.g. "x-sonos-htastream:RINCON_XXX01400:spdif"
    const TV_URI_PREFIX = 'x-sonos-htastream:';
    const RECORD_PLAYER_URI = 'x-rincon-mp3radio://http://sonos.local:8000/rapi.mp3';
    const RECORD_PLAYER_ART = '/modules/MMM-Sonos/record.png';

    // Analog line-in on a Sonos (Port, Five, Amp...), e.g. "x-rincon-stream:RINCON_XXX01400"
    const LINE_IN_URI_PREFIX = 'x-rincon-stream:';
    const AIRPLAY_URI_PREFIX = 'x-sonos-vli:';
    const RADIO_URI_PREFIXES = ['x-sonosapi-stream:', 'x-sonosapi-radio:', 'x-rincon-mp3radio:', 'aac:', 'hls-radio:'];

    function sourceOf(track) {
        const uri = (track && track.uri) || '';
        if (uri.startsWith(TV_URI_PREFIX)) return 'tv';
        if (uri === RECORD_PLAYER_URI) return 'vinyl';
        if (uri.startsWith(LINE_IN_URI_PREFIX)) return 'line-in';
        return 'music';
    }

    // Where a length-less track comes from, shown in place of the length:
    // { label, icon }. Null when the track has a length to show instead.
    const SOURCE_LABELS = {
        tv: { label: 'TV', icon: 'tv' },
        vinyl: { label: 'Vinyl', icon: 'disc' },
        'line-in': { label: 'Line-in', icon: 'log-in' },
        airplay: { label: 'AirPlay', icon: 'airplay' },
        radio: { label: 'Radio', icon: 'radio' },
        live: { label: 'Live', icon: 'radio' }
    };

    function streamKind(track) {
        const source = sourceOf(track);
        if (source !== 'music') return source;
        const uri = (track && track.uri) || '';
        if (uri.startsWith(AIRPLAY_URI_PREFIX)) return 'airplay';
        if (RADIO_URI_PREFIXES.some(prefix => uri.startsWith(prefix))) return 'radio';
        return 'live';
    }

    // "3:07" for a positive length in seconds; null when there is no length (TV, streams).
    function formatDuration(seconds) {
        const total = Math.floor(Number(seconds));
        if (!Number.isFinite(total) || total <= 0) return null;
        return `${Math.floor(total / 60)}:${(total % 60).toString().padStart(2, '0')}`;
    }

    // Sonos often reports artwork as a path on the speaker ("/getaa?..."). Left
    // relative, the mirror's browser would look for it on the MagicMirror server.
    function artUrl(uri, host) {
        if (!uri) return null;
        if (/^https?:\/\//i.test(uri)) return uri;
        if (!host) return null;
        return `http://${host}:1400${uri.startsWith('/') ? '' : '/'}${uri}`;
    }

    // What a row shows for a playing item. `art` is an image URL; `icon` is a
    // feather icon drawn in a tile when there is no artwork.
    function describe(track, host) {
        switch (sourceOf(track)) {
            case 'tv':
                return { source: 'tv', title: 'TV', artist: null, album: null, art: null, icon: 'tv', duration: null };
            case 'vinyl':
                return { source: 'vinyl', title: 'Record Player', artist: 'Vinyl', album: 'Now Spinning', art: RECORD_PLAYER_ART, icon: null, duration: null };
            case 'line-in': {
                const art = artUrl(track.albumArtURI, host);
                return { source: 'line-in', title: track.title || 'Line-in', artist: track.artist || null, album: null, art, icon: art ? null : 'log-in', duration: null };
            }
            default: {
                const art = artUrl(track.albumArtURI, host);
                return {
                    source: 'music',
                    title: track.title || '',
                    artist: track.artist || null,
                    album: track.album || null,
                    art,
                    icon: art ? null : 'music',
                    duration: formatDuration(track.duration)
                };
            }
        }
    }

    // Track titles and names come from music services and can contain < or &.
    function escapeHtml(text) {
        if (text === null || text === undefined) return '';
        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // What fills the length slot in the room/volume line: the length when there
    // is one, otherwise where the sound comes from ("Line-in", "TV"...).
    function lengthOrSource(track, row) {
        if (row.duration) return { text: row.duration, icon: 'activity' };
        const { label, icon } = SOURCE_LABELS[streamKind(track)];
        return { text: label, icon };
    }

    // The rows to draw: playing groups with a track, most recently started
    // first, capped at maxPlayers (0 or unset means no cap).
    function visibleItems(items, maxPlayers) {
        const playing = Object.values(items || {})
            .filter(item => item.state === 'playing' && item.track)
            .map((item, index) => ({ item, index }))
            .sort((a, b) => ((b.item.playingSince || 0) - (a.item.playingSince || 0)) || (a.index - b.index))
            .map(entry => entry.item);
        return maxPlayers > 0 ? playing.slice(0, maxPlayers) : playing;
    }

    return { escapeHtml, sourceOf, streamKind, formatDuration, artUrl, describe, lengthOrSource, visibleItems, TV_URI_PREFIX, RECORD_PLAYER_URI };
}));
