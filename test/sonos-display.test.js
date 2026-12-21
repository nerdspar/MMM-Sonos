const test = require('node:test');
const assert = require('node:assert/strict');
const { sourceOf, formatDuration, describe, RECORD_PLAYER_URI } = require('../sonos-display.js');

const tvTrack = { uri: 'x-sonos-htastream:RINCON_000E58123456701400:spdif', title: '', artist: '', duration: 0 };

test('detects the home theater TV input', () => {
    assert.equal(sourceOf(tvTrack), 'tv');
});

test('detects the record player stream', () => {
    assert.equal(sourceOf({ uri: RECORD_PLAYER_URI }), 'vinyl');
});

test('treats everything else as music, including a missing uri', () => {
    assert.equal(sourceOf({ uri: 'x-sonos-spotify:spotify%3atrack%3a123' }), 'music');
    assert.equal(sourceOf({}), 'music');
    assert.equal(sourceOf(undefined), 'music');
});

test('TV row is labelled TV with a tile icon and no duration', () => {
    assert.deepEqual(describe(tvTrack), {
        source: 'tv', title: 'TV', artist: null, album: null, art: null, icon: 'tv', duration: null
    });
});

test('music row keeps its track data and formats the length', () => {
    const row = describe({ uri: 'x-sonos-spotify:abc', title: 'So What', artist: 'Miles Davis', album: 'Kind of Blue', albumArtURI: 'https://i.scdn.co/x', duration: 562 });
    assert.equal(row.title, 'So What');
    assert.equal(row.artist, 'Miles Davis');
    assert.equal(row.album, 'Kind of Blue');
    assert.equal(row.art, 'https://i.scdn.co/x');
    assert.equal(row.icon, null);
    assert.equal(row.duration, '9:22');
});

test('music without artwork falls back to an icon tile', () => {
    const row = describe({ uri: 'x-sonos-spotify:abc', title: 'Track', duration: 60 });
    assert.equal(row.art, null);
    assert.equal(row.icon, 'music');
});

test('formatDuration hides zero or missing lengths instead of showing 0:00', () => {
    assert.equal(formatDuration(0), null);
    assert.equal(formatDuration(undefined), null);
    assert.equal(formatDuration('abc'), null);
});

test('formatDuration pads seconds and never rolls to :60', () => {
    assert.equal(formatDuration(65), '1:05');
    assert.equal(formatDuration(119.6), '1:59');
});

test('relative Sonos artwork links point at the speaker, not the mirror', () => {
    const row = describe({ uri: 'x-sonos-http:song%3a1.mp4', title: 'Song', albumArtURI: '/getaa?s=1&u=abc' }, '10.0.1.209');
    assert.equal(row.art, 'http://10.0.1.209:1400/getaa?s=1&u=abc');
});

test('absolute artwork links are used as-is', () => {
    const row = describe({ uri: 'x-sonos-vli:RINCON_1', title: 'Song', albumArtURI: 'http://10.0.1.211:1400/getaa?v=0' }, '10.0.1.99');
    assert.equal(row.art, 'http://10.0.1.211:1400/getaa?v=0');
});

const { lengthOrSource, visibleItems, streamKind } = require('../sonos-display.js');
const slot = track => lengthOrSource(track, describe(track, '10.0.1.2'));

test('line-in says Line-in where the length would be', () => {
    const track = { uri: 'x-rincon-stream:RINCON_000E58123456701400', title: '', duration: 0 };
    assert.equal(sourceOf(track), 'line-in');
    assert.equal(describe(track).title, 'Line-in');
    assert.equal(describe(track).icon, 'log-in');
    assert.deepEqual(slot(track), { text: 'Line-in', icon: 'log-in' });
});

test('TV, vinyl, AirPlay and radio name their source instead of a blank length', () => {
    assert.equal(slot(tvTrack).text, 'TV');
    assert.equal(slot({ uri: RECORD_PLAYER_URI }).text, 'Vinyl');
    assert.equal(slot({ uri: 'x-sonos-vli:RINCON_1:2,airplay:abc', title: 'Song' }).text, 'AirPlay');
    assert.equal(slot({ uri: 'x-sonosapi-stream:s1234?sid=254', title: 'KEXP' }).text, 'Radio');
    assert.equal(streamKind({ uri: 'x-sonos-http:other', title: 'x' }), 'live');
});

test('a track with a length still shows the length', () => {
    assert.deepEqual(slot({ uri: 'x-sonos-spotify:abc', title: 'So What', duration: 562 }), { text: '9:22', icon: 'activity' });
});

const item = (id, state, playingSince) => ({ group: { ID: id }, state, track: { title: id }, playingSince });

test('visibleItems keeps only playing groups with a track', () => {
    const items = { a: item('a', 'playing', 1), b: item('b', 'paused', null), c: { ...item('c', 'playing', 2), track: null } };
    assert.deepEqual(visibleItems(items, 0).map(i => i.group.ID), ['a']);
});

test('maxPlayers keeps the most recently started player', () => {
    const items = { a: item('a', 'playing', 100), b: item('b', 'playing', 300), c: item('c', 'playing', 200) };
    assert.deepEqual(visibleItems(items, 1).map(i => i.group.ID), ['b']);
    assert.deepEqual(visibleItems(items, 0).map(i => i.group.ID), ['b', 'c', 'a']);
    assert.deepEqual(visibleItems(items).map(i => i.group.ID), ['b', 'c', 'a']);
});

const { escapeHtml } = require('../sonos-display.js');

test('track text is escaped so < and & show as written', () => {
    assert.equal(escapeHtml('Rock & Roll <Live>'), 'Rock &amp; Roll &lt;Live&gt;');
    assert.equal(escapeHtml('"Quoted" \'single\''), '&quot;Quoted&quot; &#39;single&#39;');
    assert.equal(escapeHtml(null), '');
});
