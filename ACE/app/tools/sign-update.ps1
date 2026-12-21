# PowerShell 7. The signing key stays in the current Windows account's CNG key store.
param([switch]$Initialize)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$keyName = 'ACE.Browser.Update.v1'
$public = 'assets/update-public.txt'
if (-not [System.Security.Cryptography.CngKey]::Exists($keyName)) {
    if (-not $Initialize -or (Test-Path $public)) {
        throw "Clé de publication absente de ce compte Windows. Publication interrompue."
    }
    $parameters = [System.Security.Cryptography.CngKeyCreationParameters]::new()
    $parameters.ExportPolicy = [System.Security.Cryptography.CngExportPolicies]::None
    $parameters.KeyUsage = [System.Security.Cryptography.CngKeyUsages]::Signing
    $key = [System.Security.Cryptography.CngKey]::Create([System.Security.Cryptography.CngAlgorithm]::ECDsaP256, $keyName, $parameters)
} else {
    $key = [System.Security.Cryptography.CngKey]::Open($keyName)
}
$signer = [System.Security.Cryptography.ECDsaCng]::new($key)
try {
    $point = $signer.ExportParameters($false).Q
    $encoded = [Convert]::ToBase64String([byte[]](@(4) + $point.X + $point.Y))
    if ($Initialize -and -not (Test-Path $public)) {
        Set-Content -LiteralPath $public -Value $encoded -Encoding ascii
    }
    if ($encoded -cne (Get-Content -LiteralPath $public -Raw).Trim()) { throw 'Clé de publication incorrecte' }
    if ($Initialize) { return }
    $version = (Get-Item release/ACE.exe).VersionInfo.ProductVersion
    if ($version -notmatch '^(\d+\.\d+\.\d+)(?:\.0)?$') {throw 'Version incorrecte'}
    $version = $Matches[1]
    function Get-AceArtifact([string]$Path) {
        return [ordered]@{ size=(Get-Item -LiteralPath $Path).Length; sha256=(Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() }
    }
    $manifest = [ordered]@{
        product='ace-windows-x64-v1'
        version=$version
        exe=(Get-AceArtifact 'release/ACE.exe')
        msi=(Get-AceArtifact "release/ACE-$version-x64.msi")
    }
    $bytes = [Text.Encoding]::UTF8.GetBytes(($manifest | ConvertTo-Json -Compress))
    $signature = $signer.SignData($bytes,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.DSASignatureFormat]::IeeeP1363FixedFieldConcatenation)
    [ordered]@{payload=[Convert]::ToBase64String($bytes); signature=[Convert]::ToBase64String($signature)} | ConvertTo-Json | Set-Content -LiteralPath 'release/update.json' -Encoding utf8
} finally {
    $signer.Dispose()
    $key.Dispose()
}
