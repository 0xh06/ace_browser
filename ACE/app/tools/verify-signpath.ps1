#requires -Version 7.0
[CmdletBinding(DefaultParameterSetName='Verify')]
param(
    [Parameter(Mandatory)][string]$Directory,
    [Parameter(Mandatory,ParameterSetName='Verify')]
    [Parameter(Mandatory,ParameterSetName='DryRun')]
    [Parameter(Mandatory,ParameterSetName='Import')]
    [string]$WixBin,
    [Parameter(Mandatory,ParameterSetName='Exe')][switch]$ExeOnly,
    [Parameter(Mandatory,ParameterSetName='DryRun')][switch]$CheckUnsigned,
    [Parameter(Mandatory,ParameterSetName='Import')][switch]$ImportRelease
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$version = (Get-Content "$root/package.json" -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Unexpected version' }
$exe = Join-Path $Directory 'ACE.exe'
$msi = Join-Path $Directory "ACE-$version-x64.msi"
$mode = $PSCmdlet.ParameterSetName

function Assert-AceSignature([string]$Path) {
    $sig = Get-AuthenticodeSignature -LiteralPath $Path
    if ($mode -eq 'DryRun') {
        if ($sig.Status -ne 'NotSigned') { throw "Expected unsigned input: $Path" }
        return
    }
    if ($sig.Status -ne 'Valid' -or !$sig.TimeStamperCertificate -or
        $sig.SignerCertificate.GetNameInfo('SimpleName', $false) -cne 'SignPath Foundation') {
        throw "Expected a valid, timestamped SignPath Foundation signature: $Path"
    }
}

Assert-AceSignature $exe
$info = (Get-Item -LiteralPath $exe).VersionInfo
if ($info.ProductName -cne 'ACE' -or $info.ProductVersion -cne $version -or
    $info.FileVersion -cne $version -or $info.OriginalFilename -cne 'ace.exe') {
    throw 'Incorrect ACE executable metadata'
}
if ($mode -eq 'Exe') { return }
Assert-AceSignature $msi
# Read the embedded payload without installing or executing it.
$work = Join-Path $root ("target/verify-" + [guid]::NewGuid())
$null = New-Item -ItemType Directory -Path $work
& (Join-Path $WixBin 'dark.exe') -nologo -x "$work/files" $msi -o "$work/installer.wxs"
if ($LASTEXITCODE) { throw 'WiX extraction failed' }
$product = ([xml](Get-Content "$work/installer.wxs" -Raw)).Wix.Product
if ($product.Name -cne 'ACE' -or $product.Version -cne $version -or
    $product.Package.Description -cne 'Navigateur ACE' -or $product.Manufacturer -cne 'ACE') {
    throw 'Incorrect MSI metadata'
}
$payload = @(Get-ChildItem -LiteralPath "$work/files/File" -File -Recurse)
if ($payload.Count -ne 1 -or $payload[0].Name -cne 'Browser' -or
    (Get-FileHash -LiteralPath $payload[0].FullName).Hash -ne (Get-FileHash -LiteralPath $exe).Hash) {
    throw 'MSI payload does not match ACE.exe'
}
Write-Output "ACE $version - MSI contents verified"
if ($mode -eq 'Import') {
    $release = Join-Path $root 'release'
    $null = New-Item -ItemType Directory -Force -Path $release
    Copy-Item -LiteralPath $exe,$msi -Destination $release
    & "$PSScriptRoot/sign-update.ps1"
    Get-FileHash -LiteralPath "$release/ACE.exe","$release/ACE-$version-x64.msi" |
        ForEach-Object { "$($_.Hash)  $([IO.Path]::GetFileName($_.Path))" } |
        Set-Content "$release/SHA256.txt" -Encoding ascii
}
