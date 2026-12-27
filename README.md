# Romajin

English | [한국어](README.ko.md)

![Logo](docs/romajin.png)

A [Spicetify](https://spicetify.app) extension that adds furigana, romaji and translations to Japanese lyrics, and gives Spotify an Apple Music look.

This is a fork of [Richie-Z/romajin](https://github.com/Richie-Z/romajin), updated for current Spotify versions. Tested with Spotify 1.3.14 and Spicetify 2.46.7 on macOS. The installation is tested automatically on Windows.

![Lyrics with furigana next to the player](docs/screenshots/lyrics.jpg)

## Features

### Lyrics

- Furigana above the original kanji, or hiragana, katakana or romaji below each line
- Optional translation above each line, by Google Translate, or by Gemini, OpenAI or Claude with your own API key
- Right-click a Japanese song title and choose **Show reading and translation** to see its reading and translation

Readings come from a dictionary, so they can be wrong where a singer uses an unusual reading.

### Apple Music look

- Full page lyrics next to the cover and playback controls, over a blurred cover
- The current line is highlighted, the next ones are blurred by distance
- Matching cover and artist photo modes, and a centered player for tracks without lyrics
- Canvas mode with the video next to the player
- Queue and device buttons in the player that open Spotify's own panels
- Home page with large covers, picture tiles in search, and a floating playback bar
- Colors, fonts, corners and motion across the whole app

The look can be turned off in the settings, separately for the whole app and for the lyrics page. While it is on, its colors take precedence over Marketplace color schemes.

![Artist photo mode](docs/screenshots/artist.jpg)
![Album page](docs/screenshots/album.jpg)

## Install

The version in the Spicetify Marketplace is the original one. To install this fork:

### Windows

Install Spotify from spotify.com, log in, then run this in PowerShell (not as administrator):

```powershell
iwr -useb https://raw.githubusercontent.com/chorok446/romajin/master/install.ps1 | iex
```

### Manual

1. Copy [romajin.js](https://github.com/chorok446/romajin/releases/latest/download/romajin.js) into the `Extensions` folder of your Spicetify directory. `spicetify config-dir` opens that directory.
2. Enable it:

```sh
spicetify config extensions romajin.js
spicetify apply
```

If the extension disappears after a Spotify update, run `spicetify backup apply`.

## Settings

Open the profile menu and choose **Romajin Settings**. The extension uses Spotify's language if it is English, Korean or Japanese, and English otherwise.

| Setting | Description |
| --- | --- |
| Enabled | Turns the translation on or off |
| Engine | Google Translate, Gemini, OpenAI or Claude |
| Translate to | Language of the translation. Spotify's language by default |
| Translation size | Size of the translation above each line |
| Script | Hiragana, katakana or romaji |
| Display | Shows the reading above the kanji or below the line |
| Furigana size | Size of the reading above the kanji |
| Apple Music look | Colors, home, search and the playback bar |
| Lyrics page | Shows the player next to the lyrics and highlights the current line |
| Hide sung lines | Hides lines that are over until you scroll |
| Blur other lines | Blurs lines more the further they are from the current one |
| Lyrics size | Size of the lyrics on the lyrics page |

When the translation is enabled, the lyrics are sent to the chosen engine. The dictionary is loaded from jsDelivr.

### AI translation

Gemini, OpenAI and Claude read the whole song before they translate it, so they usually sound more natural than Google Translate. Choose one under **Engine** and enter your API key. The settings link to the page where you can create one.

| Setting | Description |
| --- | --- |
| Store the API key | Off by default, so the key is forgotten when Spotify closes. A stored key isn't encrypted, and other Spicetify extensions can read it |
| Model | The first one is the cheapest |
| Style | Literal, natural, emotional, meaning, or your own instructions |
| Use Google if it fails | Off by default |
| Save translations | Keeps translated songs on your computer, so that each is only paid for once |
| Translate this song again | Asks for a new translation |

The song title and artist are sent along with the lyrics. The provider charges you for the usage. Gemini also has a free tier, where Google uses what you send to improve its products.

## Troubleshooting

**No readings or translations**: Open **Romajin Settings**. If something could not be loaded, it is listed at the top with a button to try again.

**"Couldn't load the lyrics for this song"**: Spotify sometimes limits how often lyrics can be requested, for example after many restarts. Wait a while and try again.

## Development

```sh
npm install
npm run build        # builds romajin.js
npm test             # tests the built romajin.js
npm run build-local  # builds into the Spicetify Extensions folder
```

Commit `romajin.js` along with the sources. CI checks that it is up to date and tests the installer on Windows. Every push to `master` that passes and changes `romajin.js` is released.

## Credits

Romajin was created by [Richie-Z](https://github.com/Richie-Z). It uses [Kuroshiro](https://github.com/hexenq/kuroshiro) and [kuromoji.js](https://github.com/takuyaa/kuromoji.js) for the readings.
