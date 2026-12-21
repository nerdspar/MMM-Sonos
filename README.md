# MagicMirror Module: Sonos

`MMM-Sonos` is a module for [MagicMirror](https://github.com/MichMich/MagicMirror) that allows you to display playing tracks on your Sonos network.
It support the display of different rooms and track information.

![Screenshot of the Sonos module](./screenshot.png)

## Usage

### Setup

Clone this module into your MagicMirror's `modules` directory and install dependencies:

```sh
cd modules
git clone https://github.com/nerdspar/MMM-Sonos
cd MMM-Sonos
npm i
```

then add the module to your MagicMirror's configuration. Here is an example:

```javascript
/* MagicMirror/config/config.js */
{
    /* ...your other config here */

    modules: [

        /* ...your other modules here */

        {
            module: 'MMM-Sonos',
            header: 'Now playing',
            position: 'top_left',
            config: {
                animationSpeed: Number,
                showFullGroupName: Boolean,
                showArtist: Boolean,
                showAlbum: Boolean,
                showMetadata: Boolean,
                maxPlayers: Number,
                debug: false
            }
        }
    ]
}
```

### Configuration options

| Configuration key | Description | Default | Required |
| --- | --- | --- | --- |
| animationSpeed | Animation speed to display/hide the module when tracks change. This value is in _milliseconds_ | 1000 | No |
| showFullGroupName | Whether or not to display all devices in the group. If false, the group name will be `<coordinator-name> +<number-other-devices>`, e.g. `Kitchen +2`. | `false` | No |
| showArtist | Whether or not to display the artist name | `true` | No |
| showAlbum | Whether or not to display the album name | `true` | No |
| showMetadata | Whether or not to display the track metadata, i.e. room where it's played, length, volume. The length is left out when there isn't one (TV, live streams) | `true` | No |
| listenWithPolling | When the default events won't work with the sonos, it is possible to poll the data | `false` | No |
| pollingTimeout | Polling timeout in millisecond, only workd when `listenWithPolling` is set to `true` | 5000 | No |
| maxPlayers | Most players to show at once, newest first. Use `1` where the module only has room for one row. `0` shows every playing player | `0` | No |
| groupRefreshInterval | How often to check whether speakers were grouped or ungrouped, in milliseconds. Catches regrouping that Sonos didn't announce. `0` turns it off | 60000 | No |

### TV, line-in and tracks without artwork

When a soundbar is playing its TV input, the row shows a **TV** tile in place of album art. Analog line-in gets a **Line-in** tile. Tracks without artwork get a music-note tile the same size, so rows stay aligned.

When there's no track length (TV, line-in, vinyl, AirPlay, radio), the spot where the length goes names the source instead.

### Tests

```sh
npm test
```
