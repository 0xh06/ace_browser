[CmdletBinding(DefaultParameterSetName='Local')]
param(
    [Parameter(Mandatory, ParameterSetName='Local')]
    [Parameter(Mandatory, ParameterSetName='Installer')]
    [string]$WixBin,
    [Parameter(ParameterSetName='Local')]
    [string]$CertificateThumbprint = $env:ACE_SIGNING_CERT,
    [Parameter(Mandatory, ParameterSetName='Executable')]
    [switch]$BuildExeOnly,
    [Parameter(Mandatory, ParameterSetName='Installer')]
    [switch]$BuildMsiOnly
)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
function Set-AceSignature([string]$Path) {
    if (-not $CertificateThumbprint) { return }
    $cert = Get-Item -LiteralPath "Cert:\CurrentUser\My\$CertificateThumbprint"
    if (-not $cert.HasPrivateKey -or $cert.NotAfter -lt (Get-Date)) { throw 'Certificat de signature inutilisable' }
    $signature = Set-AuthenticodeSignature -FilePath $Path -Certificate $cert -HashAlgorithm SHA256 -TimestampServer 'http://timestamp.digicert.com'
    if ($signature.Status -ne 'Valid' -or (Get-AuthenticodeSignature $Path).Status -ne 'Valid') {throw "Signature incorrecte pour $Path"}
}
# SignPath signs the portable executable before WiX embeds it.
$destination = if ($PSCmdlet.ParameterSetName -eq 'Local') { 'release' } else { 'target/signpath' }
if ($PSCmdlet.ParameterSetName -ne 'Installer') {
    # Keep packaging independent of a running development build.
    $previousDistribution = $env:ACE_DISTRIBUTION
    $env:ACE_DISTRIBUTION = '1'
    try { cargo build --release --locked --target-dir target/package }
    finally { $env:ACE_DISTRIBUTION = $previousDistribution }
    if ($LASTEXITCODE) {throw 'Compilation interrompue'}
    New-Item -ItemType Directory -Force $destination | Out-Null
    Copy-Item -LiteralPath target/package/release/ace.exe -Destination "$destination/ACE.exe"
    if ($PSCmdlet.ParameterSetName -eq 'Executable') { return }
    Set-AceSignature 'release/ACE.exe'
}
$version = (Get-Item "$destination/ACE.exe").VersionInfo.ProductVersion
if ($version -notmatch '^\d+\.\d+\.\d+') {throw "Version illisible $version"}
$version = $Matches[0]
New-Item -ItemType Directory -Force target/wix | Out-Null
& (Join-Path $WixBin 'candle.exe') -nologo -arch x64 "-dVersion=$version" "-dExecutable=$destination/ACE.exe" -out target/wix/ace.wixobj tools/ace.wxs
if ($LASTEXITCODE) {throw 'Erreur WiX Candle'}
& (Join-Path $WixBin 'light.exe') -nologo -sval -out "$destination/ACE-$version-x64.msi" -pdbout target/wix/ace.wixpdb target/wix/ace.wixobj
if ($LASTEXITCODE) {throw 'Erreur WiX Light'}
if ($PSCmdlet.ParameterSetName -eq 'Installer') { return }
Set-AceSignature "release/ACE-$version-x64.msi"
& "$PSScriptRoot/sign-update.ps1"
Get-FileHash -Algorithm SHA256 -Path release/ACE.exe,"release/ACE-$version-x64.msi" | ForEach-Object { "$($_.Hash)  $([IO.Path]::GetFileName($_.Path))" } | Set-Content release/SHA256.txt -Encoding ascii
