param([Parameter(Mandatory)][string]$WixBin)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
# Keep packaging independent of a running development build.
$previousDistribution = $env:ACE_DISTRIBUTION
$env:ACE_DISTRIBUTION = '1'
try { cargo build --release --locked --target-dir target/package }
finally { $env:ACE_DISTRIBUTION = $previousDistribution }
if ($LASTEXITCODE) {throw 'Compilation interrompue'}
$version = (Get-Item target/package/release/ace.exe).VersionInfo.ProductVersion
if ($version -notmatch '^\d+\.\d+\.\d+') {throw "Version illisible $version"}
$version = $Matches[0]
New-Item -ItemType Directory -Force release | Out-Null
Copy-Item -LiteralPath target/package/release/ace.exe -Destination release/ACE.exe
& (Join-Path $WixBin 'candle.exe') -nologo -arch x64 "-dVersion=$version" -out target/ace.wixobj tools/ace.wxs
if ($LASTEXITCODE) {throw 'Erreur WiX Candle'}
& (Join-Path $WixBin 'light.exe') -nologo -sval -out "release/ACE-$version-x64.msi" -pdbout target/ace.wixpdb target/ace.wixobj
if ($LASTEXITCODE) {throw 'Erreur WiX Light'}
& "$PSScriptRoot/sign-update.ps1"
Get-FileHash -Algorithm SHA256 -Path release/ACE.exe,"release/ACE-$version-x64.msi" | ForEach-Object { "$($_.Hash)  $([IO.Path]::GetFileName($_.Path))" } | Set-Content release/SHA256.txt -Encoding ascii
