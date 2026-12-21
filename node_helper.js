const NodeHelper = require('node_helper');
const { AsyncDeviceDiscovery, Listener: listener } = require('sonos');
const { topologyKey, loadGroupItems, hasChanged } = require('./sonos-groups.js');

module.exports = NodeHelper.create({

    discovery: null,
    asyncDevice: null,
    config: null,
    topology: null,      // topologyKey() of the groups currently shown
    devices: [],         // coordinator devices we attached event handlers to
    pollTimers: [],      // intervals from setListenersPolling
    refreshTimer: null,
    zonesHandlerAttached: false,

    init: function () {
        this.discovery = new AsyncDeviceDiscovery();
    },

    stop: function () {
        clearInterval(this.refreshTimer);
        this.teardownListeners();
        if (listener.isListening()) {
            listener.stopListener().then(() => {
                this.debugLog('Stopped all listeners to Sonos devices');
            }).catch(error => {
                console.error(`Failed to stop listeners to Sonos devices, connections might be dangling: ${error.message}`);
            });
        }
    },

    socketNotificationReceived: function (id, payload) {
        switch (id) {
            case 'SONOS_START':
                this.config = payload;
                this.debug = payload.debug === true;
                this.discoverGroups();
                break;
            default:
                this.debugLog(`Notification with ID "${id}" unsupported. Ignoring...`);
                break;
        }
    },

    discoverGroups: function (attempts = 0) {
        if (!this.asyncDevice) {
            this.asyncDevice = this.discovery.discover().then(device => {
                if (!this.zonesHandlerAttached) {
                    this.zonesHandlerAttached = true;
                    listener.on('ZonesChanged', () => {
                        this.debugLog(`Zones have changed. Rediscovering all groups...`);
                        this.discoverGroups();
                    });
                }
                return listener.subscribeTo(device).then(() => device);
            });
        }

        this.asyncDevice.then(device => {
            return device.getAllGroups();
        }).then(groups => {
            this.setGroups(groups);
        }).catch(error => {
            attempts++;
            const timeout = Math.min(Math.pow(attempts, 2), 30);
            console.error(`Failed to get groups: ${error.message}. Retrying in ${timeout} seconds...`);
            if (listener.isListening()) {
                listener.stopListener().then(() => {
                    this.debugLog('Stopped all listeners to Sonos devices');
                }).catch(error => {
                    console.error(`Failed to stop listeners to Sonos devices, connections might be dangling: ${error.message}`);
                });
            }
            this.asyncDevice = null;
            setTimeout(() => {
                this.discoverGroups(attempts);
            }, timeout * 1000);
        });
    },

    // Sonos only announces regrouping as an event, and a long-running mirror can
    // miss it (dropped subscription, speaker asleep), leaving stale groups on
    // screen. Check the topology on a timer and reload when it has changed.
    startGroupRefresh: function () {
        const interval = this.config && this.config.groupRefreshInterval;
        if (this.refreshTimer || !(interval > 0)) return;
        this.refreshTimer = setInterval(() => {
            if (!this.asyncDevice) return;
            this.asyncDevice
                .then(device => device.getAllGroups())
                .then(groups => {
                    if (topologyKey(groups) !== this.topology) {
                        this.debugLog(`Groups changed without an event (${topologyKey(groups)}). Reloading...`);
                        this.setGroups(groups);
                    }
                })
                .catch(error => this.debugLog(`Group refresh failed: ${error.message}`));
        }, interval);
    },

    // Drop handlers and polling from the previous set of groups, so old groups
    // can't keep feeding updates for speakers that have since been regrouped.
    teardownListeners: function () {
        this.devices.forEach(device => device.removeAllListeners());
        this.devices = [];
        this.pollTimers.forEach(timer => clearInterval(timer));
        this.pollTimers = [];
    },

    setGroups(groups) {
        this.topology = topologyKey(groups);
        this.teardownListeners();
        this.startGroupRefresh();
        loadGroupItems(groups, group => {
            const sonos = group.CoordinatorDevice();
            return Promise.all([
                sonos.currentTrack(),
                sonos.getCurrentState(),
                sonos.getVolume(),
                sonos.getMuted()
            ]).then(data => ({
                group,
                track: data[0],
                state: data[1],
                volume: data[2],
                isMuted: data[3],
            }));
        }).then(({ items, failed, errors }) => {
            if (failed.length > 0) {
                console.error(`[MMM-Sonos] Couldn't reach ${failed.length} group(s) (${errors.map(e => e.message).join('; ')}). Showing the rest; retrying on the next group check.`);
                // Forget the topology so the next group check reloads everything.
                this.topology = null;
            }
            this.sendSocketNotification('SET_SONOS_GROUPS', items.reduce((map, item) => {
                map[item.group.ID] = item;
                return map;
            }, {}));
            const loaded = items.map(item => item.group);
            if (this.config && this.config.listenWithPolling) {
                this.debugLog("Listening with polling");
                this.setListenersPolling(loaded, this.config.pollingTime);
            } else {
                this.debugLog("Listening with events");
                this.setListeners(loaded);
            }
        }).catch(error => {
            console.error(`[MMM-Sonos] Failed to load groups: ${error.message}`);
            this.topology = null;
        });
    },

    setListenersPolling: function (groups, pollingTimeout) {
        groups.forEach(group => {
            this.debugLog(`Registering listeners for group "${group.Name}" (host "${group.host}")`);

            const sonos = group.CoordinatorDevice();
            this.devices.push(sonos);
            let lastTrack;
            let lastVolume;
            let lastMute;
            let lastState;

            this.pollTimers.push(setInterval(() => {
                sonos.currentTrack().then(track => {
                    const trackKey = `${track.uri}|${track.title}|${track.artist}`;
                    if (!hasChanged(lastTrack, trackKey))
                        return;
                    this.debugLog(`[Group ${group.Name} - ${group.host}] Track changed to "${track.title}" by "${track.artist}"`);
                    lastTrack = trackKey;
                    this.sendSocketNotification('SET_SONOS_CURRENT_TRACK', {
                        group,
                        track
                    });
                }).catch(() => { });

                sonos.getVolume().then(volume => {
                    if (!hasChanged(lastVolume, volume))
                        return;
                    this.debugLog(`[Group ${group.Name} - ${group.host}] Volume changed to "${volume}"`);
                    lastVolume = volume;
                    this.sendSocketNotification('SET_SONOS_VOLUME', {
                        group,
                        volume
                    });
                }).catch(() => { });

                sonos.getMuted().then(isMuted => {
                    const currentIsMuted = isMuted ? 'muted' : 'unmuted';
                    if (!hasChanged(lastMute, currentIsMuted))
                        return;
                    this.debugLog(`[Group ${group.Name} - ${group.host}] Group is ${currentIsMuted}`);
                    lastMute = currentIsMuted;
                    this.sendSocketNotification('SET_SONOS_MUTE', {
                        group,
                        isMuted
                    });
                }).catch(() => { });

                sonos.getCurrentState().then(state => {
                    if (!hasChanged(lastState, state))
                        return;
                    this.debugLog(`[Group ${group.Name} - ${group.host}] Play state change to "${state}"`);
                    lastState = state;
                    this.sendSocketNotification('SET_SONOS_PLAY_STATE', {
                        group,
                        state
                    });
                }).catch(() => { });

            }, pollingTimeout));
        });
    },

    setListeners: function (groups) {
        groups.forEach(group => {
            this.debugLog(`Registering listeners for group "${group.Name}" (host "${group.host}")`);

            const sonos = group.CoordinatorDevice();
            this.devices.push(sonos);

            sonos.on('Mute', isMuted => {
                this.debugLog(`[Group ${group.Name} - ${group.host}] Group is ${isMuted ? 'muted' : 'unmuted'}`);
                this.sendSocketNotification('SET_SONOS_MUTE', {
                    group,
                    isMuted
                });
            });

            sonos.on('CurrentTrack', track => {
                this.debugLog(`[Group ${group.Name} - ${group.host}] Track changed to "${track.title}" by "${track.artist}"`);
                this.sendSocketNotification('SET_SONOS_CURRENT_TRACK', {
                    group,
                    track
                });
            });

            sonos.on('Volume', volume => {
                this.debugLog(`[Group ${group.Name} - ${group.host}] Volume changed to "${volume}"`);
                this.sendSocketNotification('SET_SONOS_VOLUME', {
                    group,
                    volume
                });
            });

            sonos.on('PlayState', state => {
                this.debugLog(`[Group ${group.Name} - ${group.host}] Play state change to "${state}"`);
                this.sendSocketNotification('SET_SONOS_PLAY_STATE', {
                    group,
                    state
                });
            });
        });
    },

    debugLog(message) {
        if (this.config?.debug) {
            console.log(`[MMM-Sonos] ${message}`);
        }
    }
});