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

const { loadGroupItems, hasChanged } = require('../sonos-groups.js');

test('a group whose speaker does not answer is left out, the rest still load', async () => {
    const groups = [group('A:1', 'Kitchen'), group('B:1', 'Bedroom')];
    const load = g => g.ID === 'A:1' ? Promise.reject(new Error('timeout')) : Promise.resolve({ group: g, state: 'playing' });
    const { items, failed } = await loadGroupItems(groups, load);
    assert.deepEqual(items.map(i => i.group.ID), ['B:1']);
    assert.deepEqual(failed, ['A:1']);
});

test('hasChanged treats 0 and false as real values', () => {
    assert.equal(hasChanged(undefined, 0), true);
    assert.equal(hasChanged(0, 0), false);
    assert.equal(hasChanged(false, false), false);
    assert.equal(hasChanged(30, 31), true);
});
