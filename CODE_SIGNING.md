# Code signing policy

ACE is preparing to apply for the free [SignPath Foundation program](https://signpath.org/terms). **The Foundation has not approved ACE or signed a release.** The Windows 10.1.0 downloads do not have Authenticode signatures. ACE verifies its update manifest separately.

## Scope and responsibilities

This policy covers the Windows x64 browser built from the [public source repository](https://github.com/0xh06/ace_browser) and its WiX installer. It excludes third-party binaries, other platforms and user uploads.

- Author and maintainer — [0xh06](https://github.com/0xh06)
- Reviewer of outside contributions, including build changes — [0xh06](https://github.com/0xh06)
- Release and signature approver — [0xh06](https://github.com/0xh06)

Maintainers must use multifactor authentication on GitHub and SignPath. The approver must review the exact commit, workflow, test results and version before approving each request. Only GitHub-hosted builds of the master branch are eligible. Each signature is requested separately. The installer must contain the verified portable executable byte for byte. Signing does not publish a release.

If accepted, the attribution for releases actually signed under this policy will be “Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/)”.

## Privacy and installation

See the [ACE privacy policy](https://ace-browser-rho.vercel.app/privacy-policy/) for local storage, browsing, search and automatic update checks. Update checks contact the ACE site on [Vercel](https://vercel.com/legal/privacy-policy) by default and can be disabled in Settings. ACE uses [Microsoft WebView2](https://www.microsoft.com/privacy/privacystatement). External searches go to the chosen provider, such as [Brave](https://search.brave.com/help/privacy-policy), [Google](https://policies.google.com/privacy), [DuckDuckGo](https://duckduckgo.com/privacy) or Microsoft. Optional online suggestions use [Startpage](https://www.startpage.com/privacy-policy/). Weather requests use [Open-Meteo](https://open-meteo.com/en/terms). A chosen sync server and installed extensions have their own policies.

The MSI installs for the current Windows user, adds shortcuts and registers ACE as an available browser. Windows controls the default browser. Remove ACE through Windows Settings → Apps → Installed apps. The portable executable does not require the installer.

## Verification

Download from the [ACE download page](https://ace-browser-rho.vercel.app/download/). Check the release notes before expecting a signature. For a signed release, open file properties and check the Digital Signatures tab for SignPath Foundation and a valid timestamp. Report unexpected files or discrepancies through the [project issue tracker](https://github.com/0xh06/ace_browser/issues) without attaching credentials or profile data.
