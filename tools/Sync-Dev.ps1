<#
.SYNOPSIS
    Sync this repo into the local Foundry as the dev build, <id>-dev.

.DESCRIPTION
    Mirrors the runtime files into <DataPath>\Data\modules\<id>-dev and writes a module.json with
    id "<id>-dev", title "<title> (dev)" and version "X.Y.Z-dev.N". X.Y.Z is the version in the
    repo's module.json. N counts up from the installed dev build while X.Y.Z stays the same and
    starts at 1 when it changes; -Build sets it. manifest and download are dropped so Foundry
    never offers to replace the dev build with a release.

    Left out: dotfiles, .git, src, docs, media, tools, node_modules, *.zip.

    packs\ (compendiums) are LevelDB folders that Foundry keeps open while it runs, and mirroring them
    into a live install can replace files under it and corrupt the pack. So they are copied only when
    their content changed since the last copy (a hash is kept in <dest>\.packs-hash), and when they
    changed and a copy already exists, only with -Packs: stop Foundry, run with -Packs, restart. The
    first copy (no packs folder installed yet) needs no switch. A changed pack needs a Foundry restart.

    Foundry serves the files as they are on disk: reload the browser to pick up changes. A new
    module folder needs a Foundry restart into a world (Restart-Foundry.ps1 -World <id>).

.EXAMPLE
    ./tools/Sync-Dev.ps1
    ./tools/Sync-Dev.ps1 -Build 5
    ./tools/Sync-Dev.ps1 -DataPath D:\foundry-data
#>
[CmdletBinding()]
param(
    [string] $DataPath = 'H:\fvtt-data',
    [int]    $Build = 0,
    [switch] $Packs
)
$ErrorActionPreference = 'Stop'

$repo     = Split-Path $PSScriptRoot -Parent
$manifest = Get-Content (Join-Path $repo 'module.json') -Raw | ConvertFrom-Json -AsHashtable
$prodId   = $manifest.id
$devId    = "$prodId-dev"
$base     = $manifest.version -replace '-.*$', ''
$modules  = Join-Path $DataPath 'Data\modules'
$dest     = Join-Path $modules $devId

if (-not (Test-Path $modules)) { throw "No modules folder at $modules" }

if ($Build -le 0) {
    $Build = 1
    $installed = Join-Path $dest 'module.json'
    if (Test-Path $installed) {
        $old = (Get-Content $installed -Raw | ConvertFrom-Json).version
        if ($old -match "^$([regex]::Escape($base))-dev\.(\d+)$") { $Build = [int]$Matches[1] + 1 }
    }
}
$version = "$base-dev.$Build"

# Mirror runtime files. robocopy exit codes below 8 mean success.
$null = New-Item -ItemType Directory -Force $dest
$excludeDirs  = '.git', '.github', '.vscode', 'src', 'docs', 'media', 'tools', 'node_modules', 'packs'
$excludeFiles = '.*', '*.zip', 'module.json'
robocopy $repo $dest /MIR /NJH /NJS /NP /NDL /XD @excludeDirs /XF @excludeFiles | Out-Host
if ($LASTEXITCODE -ge 8) { throw "robocopy failed with exit code $LASTEXITCODE" }
$global:LASTEXITCODE = 0

# Packs: see the note above. Copy only what changed, and never over a live pack without -Packs.
function Get-PackHash([string] $dir) {
    $lines = Get-ChildItem $dir -Recurse -File | Sort-Object FullName | ForEach-Object {
        '{0}:{1}' -f $_.FullName.Substring($dir.Length).TrimStart('\'), (Get-FileHash $_.FullName -Algorithm SHA256).Hash
    }
    $bytes = [Text.Encoding]::UTF8.GetBytes(($lines -join "`n"))
    -join ([Security.Cryptography.SHA256]::Create().ComputeHash($bytes) | ForEach-Object { $_.ToString('x2') })
}
$packsSrc = Join-Path $repo 'packs'
$node     = Join-Path $env:LOCALAPPDATA 'Programs\node24\node.exe'
if (-not (Test-Path $node)) { $node = 'node' }
if (Test-Path $packsSrc) {
    $packsDest = Join-Path $dest 'packs'
    $stamp     = Join-Path $dest '.packs-hash'
    $hash      = Get-PackHash $packsSrc
    $have      = if (Test-Path $stamp) { (Get-Content $stamp -Raw).Trim() } else { '' }
    $installed = Test-Path $packsDest
    if ($installed -and $have -eq $hash) {
        Write-Host 'packs unchanged: left alone'
    } elseif ($installed -and -not $Packs) {
        if ($have) { Write-Warning 'packs changed but not copied: Foundry may hold them open. Stop Foundry, rerun with -Packs, then start it again.' }
        else { Write-Warning 'packs not tracked yet: stop Foundry and run once with -Packs to record them. This warning repeats until then.' }
    } else {
        # Built rather than copied: images the packs point at live under the dev id here.
        & $node (Join-Path $PSScriptRoot 'build-packs.mjs') --id $devId --dest $dest | Out-Host
        if ($LASTEXITCODE -ne 0) { throw "building packs failed with exit code $LASTEXITCODE" }
        [IO.File]::WriteAllText($stamp, $hash + "`n", [Text.UTF8Encoding]::new($false))
        Write-Host 'packs copied: restart Foundry to load the changed compendium'
    }
}

$manifest.id      = $devId
$manifest.title   = "$($manifest.title) (dev)"
$manifest.version = $version
$manifest.Remove('manifest')
$manifest.Remove('download')
$json = $manifest | ConvertTo-Json -Depth 20
[IO.File]::WriteAllText((Join-Path $dest 'module.json'), $json + "`n", [Text.UTF8Encoding]::new($false))

Write-Host "Synced $devId $version to $dest"
