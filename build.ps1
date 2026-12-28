$ErrorActionPreference = 'Stop'
$oldPath = $env:PATH
if (Test-Path "$PSScriptRoot/.tools/go/bin/go.exe") {
    $env:PATH = "$PSScriptRoot/.tools/go/bin;$oldPath"
}
Push-Location $PSScriptRoot
$oldOS = $env:GOOS
$oldArch = $env:GOARCH
try {
    go test ./...
    if ($LASTEXITCODE) { throw 'Tests failed' }
    $env:GOOS = 'wasip1'
    $env:GOARCH = 'wasm'
    go build -trimpath -buildvcs=false -buildmode=c-shared -o plugin.wasm .
    if ($LASTEXITCODE) { throw 'Build failed' }
    node compat/portable.mjs plugin.wasm portable.tmp
    if ($LASTEXITCODE) { throw 'Portable conversion failed' }
    Move-Item -Force portable.tmp plugin.wasm
    node smoke.mjs
    if ($LASTEXITCODE) { throw 'Smoke test failed' }
    Compress-Archive -Path manifest.json,plugin.wasm -DestinationPath chords.zip -Force
    Move-Item -LiteralPath chords.zip -Destination chords.ndp -Force
} finally {
    $env:PATH = $oldPath
    $env:GOOS = $oldOS
    $env:GOARCH = $oldArch
    Pop-Location
}
