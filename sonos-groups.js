// Group topology helpers for node_helper.js (Node only).

// A string that changes whenever speakers are grouped, ungrouped, or a group
// gets a new coordinator. Group IDs include the coordinator and a counter that
// Sonos bumps on every regroup, so they carry most of the signal; members are
// included too so the key is readable in debug logs.
function topologyKey(groups) {
    return (groups || [])
        .map(group => {
            const members = (group.ZoneGroupMember || []).map(m => m.ZoneName).sort();
            return `${group.ID}=${members.join('+')}`;
        })
        .sort()
        .join('|');
}

// Load every group's state, leaving out groups whose speaker doesn't answer
// instead of failing them all. `failed` lists the group IDs that were skipped.
function loadGroupItems(groups, load) {
    return Promise.all((groups || []).map(group =>
        Promise.resolve()
            .then(() => load(group))
            .then(item => ({ item }), error => ({ group, error }))
    )).then(results => ({
        items: results.filter(r => r.item).map(r => r.item),
        failed: results.filter(r => r.error).map(r => r.group.ID),
        errors: results.filter(r => r.error).map(r => r.error)
    }));
}

// For polling: true when a value differs from the last one seen. 0 and false
// count as values, so a muted or zero-volume speaker isn't resent every poll.
function hasChanged(previous, next) {
    return previous === undefined || previous !== next;
}

module.exports = { topologyKey, loadGroupItems, hasChanged };
