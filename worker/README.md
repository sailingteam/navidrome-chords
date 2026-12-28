# Optional playback worker

Run this experimental worker from the project root on a trusted PC with Node 24,
Docker Desktop and SSH access to your own Linux Navidrome host. The host needs
Python 3, Docker log access, read access to the media and database, and write
access to the plugin storage directory. Use a trusted SSH alias with a verified
host key and an unlocked agent. Do not put passwords in scripts.

Start the viewer and local aligner per DEPLOY.md. The worker expects the
navidrome-chords_alignment compose network and a container named navidrome on
the remote host. The current implementation follows Chora in library 1, based
on English Now Playing logs, and skips ambiguous artist/title matches.
Set CHORDS_DATA and CHORDS_MUSIC to absolute Linux paths on the server. Configure CHORDS_HOST (SSH alias), CHORDS_SSH (SSH executable), CHORDS_DATA
(Navidrome data directory), CHORDS_MUSIC (root of library 1), and CHORDS_IMAGE
(viewer image tag) if the defaults in pc.mjs differ from your setup.

    $env:CHORDS_DATA='/example/navidrome/data'
    $env:CHORDS_MUSIC='/example/music'
    node worker/pc.mjs --preview
    node worker/pc.mjs --watch --chords-only

The first command inspects the latest Chora event from the past 30 minutes,
caches estimates on the server and previews a chart in .lab/worker. The second
polls while running. Stop with Ctrl+C. A valid SSH session must remain available.
This is a foreground process. Errors stop it. No inbound port is required.

When suitable English lyrics are available in the library database the worker
attempts an inline chart. Otherwise --chords-only permits publishing just the
timed chord changes. To add your own plain lyrics, save a UTF-8 file with one
line per phrase at .lab/worker/TRACK_ID.txt and rerun while the track is current.
This can upgrade a worker-generated chord-only chart. Forced alignment needs
the audio again. Existing manual charts are preserved. Results are estimates,
especially during instrumental breaks. Reopen Lyrics after a first analysis.

The server stores estimates in chords-analysis next to the data folder, and
private charts in plugins/chords/storage/tv under the data folder. Charts are
available to users of that track. Never commit the private cache or exports.
