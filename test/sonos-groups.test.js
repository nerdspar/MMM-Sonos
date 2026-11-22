const test = require('node:test');
const assert = require('node:assert/strict');
const { topologyKey } = require('../sonos-groups.js');

const group = (ID, ...members) => ({ ID, ZoneGroupMember: members.map(ZoneName => ({ ZoneName })) });

test('same groups in any order give the same key', () => {
    assert.equal(
        topologyKey([group('A:1', 'Kitchen', 'Bathroom'), group('B:2', 'Bedroom')]),
        topologyKey([group('B:2', 'Bedroom'), group('A:1', 'Bathroom', 'Kitchen')])
    );
});

test('regrouping speakers changes the key', () => {
    const before = topologyKey([group('K:1', 'Kitchen'), group('B:1', 'Bathroom')]);
    const after = topologyKey([group('B:2', 'Bathroom', 'Kitchen')]);
    assert.notEqual(before, after);
});

test('a new coordinator for the same speakers changes the key', () => {
    assert.notEqual(
        topologyKey([group('K:1', 'Kitchen', 'Bathroom')]),
        topologyKey([group('B:2', 'Bathroom', 'Kitchen')])
    );
});
