# Core 2 Duo compatibility build

For Navidrome 0.66.0 on a P7350, use the portable build under the original filename
`chords.ndp` so the plugin ID, storage directory and lyrics priority stay the same.
Keep only one copy in the active plugins directory. Keep backups elsewhere.
The manifest retains the source version. Compare hashes to distinguish packages.

Run build.ps1 with native WABT 1.0.37 on PATH. Portable conversion runs by default since v0.1.1. The converter uses WABT's flat text format, appends software
bit counters and verifies the result has no popcnt instructions. WABT round trips
drop optional custom sections such as debug names.

## Local regression test

Run the same Navidrome 0.66.0 Linux amd64 executable for each package under
`qemu-x86_64-static -cpu core2duo,+sse4.1,-popcnt /app/navidrome`.
Use an isolated copy of a lab database, private storage and test credentials.
Enable the plugin after changing files and wait for the Loaded plugin log message.
The default QEMU core2duo model alone did not reproduce this issue.

Request getLyricsBySongId for both test charts and compare the synced flag,
all line values and millisecond start times with the exported SRT. Exercise other
tracks without charts too. Check the server log for SIGILL and restart to retest.
Stock v0.1.0 crashed at F3 49 0F B8 CB. The portable build replaces nine
WebAssembly population counts. This mitigation applies only to this module.
