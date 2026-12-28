$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    if (!(Test-Path chords.ndp)) { & ./build.ps1 }
    New-Item -ItemType Directory -Force .lab/music,.lab/storage | Out-Null
    foreach ($item in (Get-ChildItem examples -File)) {
        if (!(Test-Path ".lab/storage/$($item.Name)")) { Copy-Item -LiteralPath $item.FullName -Destination .lab/storage }
    }
    foreach ($song in 'Harbour Lights|Empty Pier','Signal|Beacon','Signal|Fallback','Signal|No Chart') {
        $artist,$title = $song -split '\|'
        if (Test-Path ".lab/music/$title.flac") { continue }
        docker run --rm --network none -v "${PWD}/.lab/music:/out" --entrypoint ffmpeg deluan/navidrome:0.66.0 -loglevel error -f lavfi -i 'sine=frequency=330:duration=8' -af volume=0.1 -metadata "artist=$artist" -metadata "title=$title" -metadata album=Lab -metadata album_artist=Lab "/out/$title.flac"
        if ($LASTEXITCODE) { throw 'Could not generate test track' }
    }
    Set-Content .lab/music/Fallback.txt 'Local fallback verified' -Encoding ascii
    docker compose -f compose.lab.yaml up -d
    if ($LASTEXITCODE) { throw 'Lab startup failed' }
    Start-Sleep 5
    node lab.mjs
    if ($LASTEXITCODE) { throw 'Lab checks failed' }
} finally { Pop-Location }
