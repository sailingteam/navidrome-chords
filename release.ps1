$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    & ./build.ps1
    foreach ($script in 'viewer/package.mjs','viewer/serve.test.mjs','viewer/library.test.mjs','viewer/align.test.mjs','viewer/tv.test.mjs','viewer/test.mjs') {
        node $script
        if ($LASTEXITCODE) { throw "Failed $script" }
    }
    $version = (Get-Content manifest.json -Raw | ConvertFrom-Json).version
    $zip = "navidrome-chords-$version.zip"
    New-Item -ItemType Directory -Force -Path dist | Out-Null
    Copy-Item chords.ndp,Navidrome-Chords.html dist
    $files = 'Dockerfile','.dockerignore','compose.viewer.yaml','compose.chords.yaml','chords.ndp','Navidrome-Chords.html','LICENSE','README.md','DEPLOY.md',
        'examples/settings.json','examples/Signal - Beacon.txt','examples/Harbor Lights - Empty Pier.cho',
        'viewer/index.html','viewer/style.css','viewer/app.js','viewer/connect.js','viewer/serve.mjs','viewer/demo.mjs',
        'viewer/engine.js','viewer/cache.mjs','viewer/analyze.mjs','viewer/library.mjs','compose.background.yaml',
        'viewer/align.mjs','compose.alignment.yaml','alignment/Dockerfile','alignment/server.mjs',
        'viewer/tv.mjs','compose.tv.yaml','worker/pc.mjs','worker/home.py','worker/README.md'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $stream = [IO.File]::Create((Join-Path $PWD "dist/$zip"))
    try {
        $archive = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create)
        try {
            foreach ($item in $files) {
                [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,(Join-Path $PWD $item),$item) | Out-Null
            }
        } finally { $archive.Dispose() }
    } finally { $stream.Dispose() }
    Push-Location dist
    try {
        Get-FileHash -Algorithm SHA256 -Path $zip,chords.ndp,Navidrome-Chords.html | ForEach-Object {
            $_.Hash.ToLowerInvariant() + '  ' + (Split-Path $_.Path -Leaf)
        } | Set-Content SHA256SUMS -Encoding ascii
    } finally { Pop-Location }
} finally { Pop-Location }
