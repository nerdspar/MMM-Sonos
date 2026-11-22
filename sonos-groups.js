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

module.exports = { topologyKey };
