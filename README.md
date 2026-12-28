# Navidrome Chords

**v0.1.1** builds portable WebAssembly for older CPUs and adds an optional [PC playback worker](worker/README.md). Chord charts remain on the server after the PC disconnects.

**TV lyrics** lets the library manager export a synchronized inline or chords-above arrangement for an individual track. See [TV setup and limitations](DEPLOY.md#tv-lyrics). The companion viewer retains its original chart switch.

An experimental guitar companion for Navidrome. Read local chord charts, try alternate fingerings, transpose for a capo and estimate basic chords from recordings on your device. The viewer runs independently of the server plugin.

See [Docker deployment and release guide](DEPLOY.md) for installation, verification and rollback. Version 0.1.0 was tested with Navidrome 0.66.0 in a local Docker lab. No external chord catalogues are enabled.

## Isolated integration lab (source checkout)

With Docker Desktop, Node 24 and chords.ndp present, run `./lab.ps1` from PowerShell. This starts a separate Compose project on http://127.0.0.1:47833 with its own database, four synthetic tone files and sample charts. It creates a lab admin and player, enables the plugin and checks exact lyric lines. Keep the ignored .lab/login.json private. Use its apiKey with the viewer's Connect form and the lab URL. Search for Empty Pier, Beacon, Fallback or No Chart. Use `node lab.mjs --verify-only` to repeat the checks after startup. Stop with `docker compose -f compose.lab.yaml stop` and resume with `docker compose -f compose.lab.yaml start`. Keep the volume and local credentials together.

## Shared chord recognition

For optional English word alignment, see [lyric timing](DEPLOY.md#lyric-timing). Follow playback with automatic analysis enabled. **Original chart** restores the server text. **Detected chords** shows estimates above words. The ≈ marker indicates weak acoustic support. Use the half-second controls for a constant timing offset. These viewer controls do not modify Navidrome lyrics or other players.

For unattended library scans, see [background analysis](DEPLOY.md#background-analysis-optional). The optional Compose override adds a scheduled worker and a Library analysis dashboard with manual controls, current track, progress and cache statistics.

Enable [the Docker cache](DEPLOY.md#shared-chord-cache) to analyze once for all authorized devices. The viewer backend checks track access with Navidrome, uses FFmpeg and the same detector on a cache miss, and returns estimates. Server cache indicates a saved result. Server analysis and Shared analysis indicate a new or concurrent job. A device needs access to the configured viewer and Navidrome. The first job reads the recording into memory without saving it to the volume.

## Browser chord recognition (experimental)

Connect to your Navidrome server and play a track in a reporting player. Auto-analyze playback is on by default. On a cache miss the viewer requests the full recording directly from your server for local analysis. No audio is sent to a recognition service. The simulator has no recordings. The timeline uses the reported playback position when available, otherwise an approximate clock from first detection. Pauses and seeks depend on player reporting and may lag one polling interval. Clicking a remote timestamp inspects its chord without controlling the other player.

For offline use choose Open audio and then Detect chords. Local timestamps seek within that file. Opening a local recording pauses server following. Use Follow playback to resume.

IndexedDB keeps up to 200 estimates in the current browser profile and origin. The cache stores chord timing, confidence and estimated key, with a hashed lookup key. Server entries depend on the server, API key, song ID, available revision metadata and engine version. Local entries use filename, size and modification time. Reanalyze refreshes stale results. Clear chord cache removes saved estimates across accounts in this browser origin. Browser storage limits, eviction and private browsing may prevent persistence. The application does not write audio or API credentials to the cache.

The browser decodes the recording into memory (up to 15 minutes and 100 MiB). A worker measures semitone energy in half-second windows, estimates a major or minor key and scores major, minor, 7, maj7, m7, sus2 and sus4 templates. Sustained bass notes can suggest inversions. Smoothing suppresses brief changes and may miss quick transitions. Confidence is a heuristic, not a measured probability. The timeline shows concert pitch regardless of chart transposition or capo. A dash indicates silence or an unclear result. Complex mixes and alternate tuning can produce errors. This does not align chords with lyric syllables. Cancel stops the worker or discards a pending browser decode.

## Practice and performance

Refresh the running demo or open the portable HTML file. Smart capo compares frets 0–7 for the current key, favoring open shapes and penalizing missing diagrams. Choose one of the three suggestions to apply it. Tap a chord and use Next to cycle available fingerings. The diagrams use standard tuning and fret numbers relative to the capo.

Save arrangement adds a favorite with a copy of the chart, selected fingerings, transpose and capo. Saving the same song, key and capo updates that copy. My songbook restores it and pauses playback following. Font size, notation and scroll speed persist separately. Reset clears the current musical adjustments. Browser storage is local to the browser profile and origin, so the portable HTML and simulator may have separate libraries. Clearing site data removes these copies.

Performance mode hides the controls and requests fullscreen where available. A keyboard or Bluetooth pedal sending Page Down or right/down arrows advances 65% of the screen. Page Up or left/up arrows go back. Use Escape or Exit performance to return.

## Simulated Navidrome

Run `node viewer/demo.mjs` from this folder with Node 24. Open http://127.0.0.1:47831/ and stop the server with Ctrl+C. The server listens only on loopback and signs in with the dummy key `demo`. Never enter real credentials in demo mode. Next demo track cycles through two charts, a missing chart and an idle player. Search for `zuti` to try regional matching. Choosing a result pauses following until you click Follow playback.

The offline version below also has a Connect form for an HTTPS Navidrome base URL and an OpenSubsonic API key. Requests use POST bodies and the key stays in page memory. The viewer polls the first getNowPlaying entry every five seconds and displays the first lyrics set. Search selects a chart without starting playback.

For integration tests on Windows with Edge, run `npm install --prefix .tools/viewtest playwright-core` and `node viewer/test.mjs`. The test starts and stops its own isolated simulator.

## Offline guitar viewer

Open [viewer/index.html](viewer/index.html) in a browser. Run `node viewer/package.mjs` to generate a portable Navidrome-Chords.html. No server or network is needed. Use Open chart for an international-notation ChordPro or TXT file and Open audio for a separate browser-compatible recording. Scrolling is manual-speed and independent of playback. The illustrated cover is a placeholder.

Transpose changes the sounding key. Capo changes the fingering while keeping that key. Imported ChordPro capo directives set the starting fret. The B/H selector changes display only. Tap a chord to enlarge its shape. Diagrams cover common chords and selected slash chords. Navidrome playback integration is pending.

## Server plugin

Experimental local lyrics provider for guitarists. No network access or external accounts. The MIT license applies to the project code. Keep personal charts outside the repository.

## Install

1. Use a Navidrome build supporting both lyrics plugins and the [storage permission](https://github.com/navidrome/navidrome/blob/master/plugins/README.md#storage). Copy `chords.ndp` to its configured plugins directory.
2. Enable plugins and prepend `chords,` to the existing top-level LyricsPriority value. For example, merge these settings into navidrome.toml without duplicating existing tables.

   ```toml
   LyricsPriority = "chords,.ttml,.yaml,.yml,.elrc,.lrc,.srt,.txt,embedded"

   [Plugins]
   Enabled = true
   ```

3. Restart Navidrome, approve storage access and enable the plugin in administration.
4. Place UTF-8 files named `Artist - Title.cho` or `Artist - Title.txt` directly in `<DataFolder>/plugins/chords/storage/` on the server. Use the data volume for Docker. To try a chart, copy the sample .cho there and rename it to match an existing track's artist and title.
5. Request the track's lyrics in an OpenSubsonic client supporting getLyricsBySongId and unsynced lyrics. A miss returns an empty list for fallback. Clients may trim spaces, wrap lines or use proportional fonts. The built-in player may not show plugin lyrics.

## Formats and settings

ChordPro subset (.cho, .pro, .chordpro) supports inline chords, slash bass, comments, key and capo labels. Other standalone directives are skipped. Plain .txt expects separate chord rows with space-separated symbols. Only rows consisting entirely of recognized chords are transposed. Use ChordPro for ambiguous lines. Keep files under 256 KiB.

For the tested setup, copy [settings.json](examples/settings.json) into the same storage folder and replace `files` with your exact chart filenames, including extensions. Update this list whenever you add or rename a file. Omitting `files` enables directory scanning, which failed under Node WASI on Windows. Settings apply to all songs and users.

- `transpose` is a signed semitone offset. Capo labels remain unchanged.
- `input` defaults to `international` (B, Bb). Choose `european` for H, B. Use one convention per collection.
- `output` accepts either convention or `original` to keep the input convention. Transposition may change enharmonic spelling.
- `aliases` maps alternative artist names from track tags to chart artist names.

Matching ignores case, punctuation and spaces, folds č/ć/š/ž/đ and transliterates Serbian Cyrillic. Exact normalized titles precede remaster fallback. ChordPro wins ties with TXT. Equally ranked duplicates produce an error.

## Development

Install Go 1.26 and Node.js 24. Install native WABT 1.0.37 with wasm2wat and wat2wasm on PATH. Run `./build.ps1` in PowerShell to test, build the WASI reactor, run a simulated Extism request and package chords.ndp. For a local toolchain prepend the Go bin directory to PATH. The plugin implements the Extism host imports directly. The smoke test does not simulate Navidrome's parsing or client layout.

New providers implement Provider.Lookup and are passed to resolve in priority order. Only Local is enabled. No charts are bundled in the archive.
