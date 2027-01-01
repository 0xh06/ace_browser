# SignPath pour ACE Windows

Le workflow [ACE Windows SignPath](https://github.com/0xh06/ace_browser/actions/workflows/signpath.yml) peut construire et contrôler un paquet sans compte SignPath. Une modification de la procédure sur master lance ce test. Seul un lancement manuel avec `sign` coché peut demander des signatures. Aucune exécution ne publie de fichiers sur le site.

## Dossier de candidature

Le propriétaire peut utiliser les éléments suivants dans le [formulaire officiel](https://signpath.org/apply) après lecture des [conditions](https://signpath.org/terms). Renseigner les coordonnées du responsable dans le formulaire privé. Les chiffres de téléchargements, références externes et autres preuves de réputation doivent être vérifiables. La décision revient à la Fondation.

| Champ | Valeur |
| --- | --- |
| Project name | ACE |
| Maintainer and signing approver | [0xh06](https://github.com/0xh06) |
| Project URL | https://ace-browser-rho.vercel.app/ |
| Repository | https://github.com/0xh06/ace_browser |
| License | [MIT](https://github.com/0xh06/ace_browser/blob/master/LICENSE) |
| Public downloads | https://ace-browser-rho.vercel.app/download/ |
| Release history | https://ace-browser-rho.vercel.app/release-notes/ |
| Privacy policy | https://ace-browser-rho.vercel.app/privacy-policy/ |
| Code signing policy | https://github.com/0xh06/ace_browser/blob/master/CODE_SIGNING.md |
| Build system | GitHub Actions, Windows x64, Rust and WiX 3.14.1 |

### Description en anglais pour le formulaire

ACE is a desktop web browser for Windows built in Rust with the Microsoft Edge WebView2 runtime. It supports tab management, local bookmarks, private browsing and configurable memory saving. The project requests free Authenticode signing for its own Windows executable and per-user MSI installer. The build uses GitHub-hosted runners, a locked Cargo dependency graph and a pinned WiX archive. The maintainer will approve each signing request separately. The installer embeds the signed executable. Our verification step compares the embedded file with the signed portable copy. The update manifest is signed separately on the release workstation.

## Configuration après acceptation

1. Activer l’authentification multifacteur sur GitHub et SignPath pour toute l’équipe. Vérifier les droits des dépendances et des ressources distribuées. Signaler à SignPath tout composant qui nécessite une clarification.
2. Associer le dépôt public au projet SignPath via le système de compilation de confiance [GitHub.com](https://docs.signpath.io/trusted-build-systems/github). Pour l’évaluation du journal d’audit, autoriser l’application GitHub de SignPath sur ce seul dépôt. Limiter la politique de production à ce workflow sur master et aux runners hébergés par GitHub.
3. Configurer deux artefacts ZIP avec les identifiants `ace-exe` et `ace-msi` à partir de [exe.xml](exe.xml) et [msi.xml](msi.xml). La variable `version` est obligatoire. Activer l’horodatage. Réserver l’approbation manuelle à 0xh06 et donner uniquement le droit de soumettre au compte technique.
4. Dans [GitHub Actions](https://github.com/0xh06/ace_browser/settings/secrets/actions), créer le secret `SIGNPATH_API_TOKEN` avec le jeton du compte technique. Dans les variables Actions, renseigner `SIGNPATH_ORGANIZATION_ID`, `SIGNPATH_PROJECT_SLUG` et `SIGNPATH_SIGNING_POLICY_SLUG`. Ne jamais publier le jeton, ni exporter la clé locale du manifeste.
5. Préparer une nouvelle version, vérifier le commit et lancer le workflow sur master avec `sign` coché. Contrôler la provenance puis approuver l’EXE et ensuite le MSI dans SignPath. Chaque attente est limitée à une heure. En cas de refus ou d’expiration, aucune publication n’est faite.
6. Extraire uniquement l’artefact final `ACE-signed-VERSION` de cette exécution dans `ACE/app/target/approved`. Sur le compte de publication, depuis `ACE/app` au même commit, exécuter dans PowerShell 7 avec WiX 3.14.1 installé dans `target/wix/v314`

```powershell
./tools/verify-signpath.ps1 -Directory target/approved -WixBin target/wix/v314 -ImportRelease
./tools/stage-site.ps1
```

Le premier script contrôle les signatures, les versions et le contenu du MSI avant de copier les fichiers et de signer le manifeste localement. Le second prépare le site et ses tests. Mettre à jour la politique et les mentions de signature pour la version effectivement signée avant publication. Ne pas republier la 10.1.0 sous le même numéro.

## Test local sans signature

Depuis `ACE/app` dans PowerShell 7 avec Rust MSVC et WiX 3.14.1

```powershell
./tools/package.ps1 -BuildExeOnly
./tools/package.ps1 -BuildMsiOnly -WixBin target/wix/v314
./tools/verify-signpath.ps1 -Directory target/signpath -WixBin target/wix/v314 -CheckUnsigned
```

Ce mode écrit dans `target/signpath` et ne peut pas être combiné avec `-ImportRelease`. Les fichiers de test ne doivent pas être distribués.
