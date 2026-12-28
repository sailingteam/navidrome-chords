# Deployment and release guide

## Viewer only

Extract the release ZIP into a dedicated folder or clone the repository. Use Docker with Compose v2. The initial build needs the Node base image. Run from the project directory.

```sh
docker compose -p navidrome-chords -f compose.viewer.yaml config
docker compose -p navidrome-chords -f compose.viewer.yaml up -d --build --wait
curl -fsS http://127.0.0.1:47832/healthz
```

Expect ok. Open http://127.0.0.1:47832/ on the Docker host. The separate simulator uses port 47831. The viewer has no music mount or stored server credentials. It starts disconnected.

## Shared chord cache

In the same directory as compose.viewer.yaml, add the following settings to .env before running the Compose command above. Use the actual address your devices enter in Connect. If the container can use the same URL, omit the internal setting. Both addresses must point to the same trusted Navidrome instance.

```dotenv
CHORDS_NAVIDROME_URL=https://music.example.org
CHORDS_NAVIDROME_INTERNAL=http://navidrome:4533
```

The internal example requires a shared Docker network. Use HTTPS outside a trusted private network. For the Docker Desktop lab, set the public address to http://127.0.0.1:47833 and the internal address to http://host.docker.internal:47833. Loopback works only on the Docker host. For multiple devices, serve the viewer and Navidrome through trusted HTTPS addresses accessible from all devices, and open that same viewer deployment everywhere.

Each device supplies its own API key. The viewer backend forwards it to the fixed upstream for getSong and, on a miss, stream. No key is stored in SQLite. Do not log request bodies. A shared server trusts authenticated users with song access to request reanalysis. Two jobs can run at once. An in-progress job can finish for other devices even if one viewer leaves.

The recognition volume stores up to 5,000 estimates at /cache/recognition.sqlite. Keep the same Compose project name and volume when upgrading. Reanalyze updates a shared estimate. Clear browser cache only affects local storage. A different server URL, missing configuration or the standalone HTML uses browser analysis. The cache is per viewer deployment, not replicated across separate installations.

For a remote host, tunnel from your workstation with `ssh -N -L 47832:127.0.0.1:47832 user@server` and open the same loopback URL locally. For phones or tablets use a trusted HTTPS reverse proxy to the loopback port. Avoid exposing an unencrypted page where users enter API keys. Override CHORDS_PORT if needed.

Choose Connect and provide your browser-accessible Navidrome HTTPS base URL and API key. Do not use a Compose service name or put secrets in YAML. The browser contacts Navidrome directly. Test search and playback following while another player is active.

Inspect with `docker compose -p navidrome-chords -f compose.viewer.yaml logs --tail 50`. Stop with `docker compose -p navidrome-chords -f compose.viewer.yaml down`. This separate project does not manage Navidrome.

## Background analysis (optional)

Configure the shared cache first. The scheduler needs its own persistent access to Navidrome even with every browser closed. Use an API key for a dedicated player with only the required library access. Store just the key in a protected UTF-8 text file outside the repository and set CHORDS_LIBRARY_KEY_FILE in .env to its absolute path. Do not place the key itself in .env. For local testing the default file is .lab/library.key. The Compose override mounts it as a read-only secret. Keep this file private and recreate the service after rotating it.

```sh
docker compose -p navidrome-chords -f compose.viewer.yaml -f compose.background.yaml up -d --build --wait
```

Use both files on subsequent deployments. Omitting the second disables the scheduler. Connect to the configured public URL with the same key to see **Library analysis**. Other authenticated players still benefit from cached results. The management key is checked on the viewer server. Rotate the mounted secret if access must be removed.

Automatic checks start disabled on a new installation. Choose an interval in minutes and a daily UTC time window, enable checks and save. Equal start and end hours allow all day. For example, 22 to 05 crosses midnight. Saving schedules an immediate check when inside the window. Later checks are timed from completion. The current track can finish at the end of a window. **Scan now** bypasses the window. **Stop after track** ends this run. Disable automatic checks to prevent future runs.

Checks page through tracks already indexed by Navidrome. Enable Navidrome's own library scanning for newly copied files. The scheduler analyzes one missing estimate at a time. A matching song ID and cache revision reuse an estimate. Changes invisible in Navidrome metadata may need manual reanalysis. The dashboard refreshes every three seconds and shows the current run, sizes of stored estimate payloads, last completion and next check in local time. The database also holds scheduling state and the latest report. Interrupted runs resume by checking the cache at the next scheduled scan. Failed tracks are retried on later scans. Tracks over 15 minutes or 100 MiB and those beyond the 5,000-entry budget are skipped.

## Lyric timing

With shared recognition configured, add the alignment override to the viewer deployment. Include compose.background.yaml as well if the scheduler is enabled.

```sh
docker compose -p navidrome-chords -f compose.viewer.yaml -f compose.background.yaml -f compose.alignment.yaml up -d --build --wait
```

The optional CPU container downloads a pinned [Wav2Vec2 English speech model](https://huggingface.co/Xenova/wav2vec2-base-960h) at build time and verifies its digest. It receives decoded audio only on an internal Docker network. The viewer backend matches the model output to existing English words, filtering chord rows. It saves estimated times, offsets and support scores in SQLite. No transcription service is used. The release ZIP excludes model weights, private audio and lyrics.

While following playback, the viewer uses existing line timestamps when supplied and interpolates word positions. Untimed alignment requires the first lyrics set to be tagged eng or en. The first pass reads the track again, even if chord detection is cached. Timings are computed on demand, one track at a time. Mixed music, long solos and omitted or repeated lyrics can cause substantial drift. This is an experimental viewer feature. It does not write tags, sidecars or synchronized lyrics to the Subsonic API.

## TV lyrics

Install the updated plugin as described below. Enable shared recognition, background management and English alignment. Create a private directory shared between the viewer and the plugin at `<DataFolder>/plugins/chords/storage/tv`. Set CHORDS_TV_DIR to its absolute host path. If using a named data volume, bind that same directory into the Navidrome service at `/data/plugins/chords/storage/tv` as well. The viewer's node user needs write access and Navidrome needs read access. In the local lab create `.lab/storage/tv` before starting the viewer. The lab already mounts its parent folder.

```sh
docker compose -p navidrome-chords -f compose.viewer.yaml -f compose.background.yaml -f compose.alignment.yaml -f compose.tv.yaml up -d --build --wait
```

Connect using the library management key and follow playback with automatic analysis enabled. For eligible untimed English charts, wait for word alignment. Choose a TV lyrics format and click **Apply for all players**. This saves the estimated concert-pitch arrangement with the current timing offset. Capo, transposition and font settings remain local. Exports contain original text and generated chart data, so keep the directory private and out of source control. Each export is a snapshot. Apply again to update it. Restore original and apply to remove the override before changing source lyrics.

Navidrome receives one SRT cue per phrase. Inline places bracketed chords within the text. Chords above puts both rows in a single cue and protects indentation with an invisible word joiner. The original unsynced chart is offered as a second set. This affects all users requesting lyrics for that track. Clients choose the set and may flatten newlines or use proportional fonts. Prefer inline for TV. Allow up to five minutes for Navidrome's plugin cache and refresh lyrics in the client. The OpenSubsonic API has been tested locally. Android TV application rendering has not been tested.

## Optional lyrics plugin

Back up the Navidrome configuration and data before changes. Confirm the server supports lyrics plugins and private storage. Keep the existing Compose project name, environment files and any other overrides in every command.

1. Copy chords.ndp and compose.chords.yaml alongside your existing base Compose file. The override assumes service navidrome, a writable persistent /data, and default plugin folder. Adapt it to your paths. Preserve any custom lyrics priority after chords. Avoid a second mount if the plugin is already installed.
2. From the original stack, review the merge locally. Resolved Compose output can include secrets. Substitute your base filename and service name as needed.

```sh
docker compose -f compose.yaml -f compose.chords.yaml config --quiet
docker compose -f compose.yaml -f compose.chords.yaml up -d --no-deps navidrome
docker compose -f compose.yaml -f compose.chords.yaml logs --tail 100 navidrome
```

3. Approve storage access and enable the plugin in Navidrome. Follow README.md for chart names and settings under /data/plugins/chords/storage. Test a matching track and one without a chart. Check normal playback and existing lyrics fallback. Keep using the override on subsequent updates.
4. To roll back, disable the plugin and run the original stack command without compose.chords.yaml to recreate only the Navidrome service. Keep its data volume and chart directory.

## Build and publish from the source repository

On Windows with Go 1.26, Node 24, Edge and PowerShell, run the following.

```powershell
npm install --prefix .tools/viewtest playwright-core@1.66.1
./release.ps1
Get-Content dist/SHA256SUMS
```

The build runs Go, WASM, production HTTP and simulator/browser checks. The deployment ZIP contains only explicitly selected files. From the dist folder verify with `sha256sum -c SHA256SUMS` where available.

Review the Git author, tracked files and MIT license before publishing. Create an empty GitHub repository and set origin to its URL. Push the current branch with `git push -u origin HEAD`. Wait for both checks to pass. Create a draft prerelease tagged v0.1.0 at that commit and attach the four files produced by the same CI artifact. Include the live-server testing limitation. The workflow never publishes a release or pushes images. For future versions update both manifest.json and the image tag in compose.viewer.yaml.
