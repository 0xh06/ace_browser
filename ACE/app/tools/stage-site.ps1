$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$site = '../../ace-website/app'
$downloads = Join-Path $site 'public/downloads'
$version = (Get-Item 'release/ACE.exe').VersionInfo.ProductVersion
if ($version -notmatch '^(\d+\.\d+\.\d+)(?:\.0)?$') { throw 'Version incorrecte' }
$version = $Matches[1]
Copy-Item -LiteralPath 'assets/update-public.txt' -Destination "$site/src/data/update-public.txt"
Copy-Item -LiteralPath 'release/ACE.exe', "release/ACE-$version-x64.msi", 'release/update.json' -Destination $downloads
Get-FileHash -Algorithm SHA256 -Path "$downloads/ACE.exe", "$downloads/ACE-*-x64.msi" |
    ForEach-Object { "$($_.Hash)  $([IO.Path]::GetFileName($_.Path))" } |
    Set-Content "$downloads/SHA256.txt" -Encoding ascii
$env:ASTRO_TELEMETRY_DISABLED = '1'
npm --prefix $site test
if ($LASTEXITCODE) { throw 'Échec de la vérification du site et de la signature' }
