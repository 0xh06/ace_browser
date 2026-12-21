# ACE

Navigateur Windows x64 en Rust et WebView2, avec interface en français.

[Télécharger ACE pour Windows x64](https://github.com/0xh06/ace_browser/raw/refs/heads/master/ace-website/app/public/downloads/ACE-0.3.0-x64.msi) · [Version sans installation](https://github.com/0xh06/ace_browser/raw/refs/heads/master/ace-website/app/public/downloads/ACE.exe) · [SHA-256](ace-website/app/public/downloads/SHA256.txt)

## Lancement

Dans `ACE/app/release`, ouvre **ACE.exe** pour utiliser le navigateur sans installation. Le fichier **ACE-0.3.0-x64.msi** installe ACE pour le compte Windows actuel et ajoute des raccourcis sur le Bureau et dans le menu Démarrer. Pour une mise à jour, ferme ACE et ouvre le nouveau MSI. Aucune mise à jour automatique n’est configurée.

Le runtime Microsoft Edge WebView2 est nécessaire. Le MSI et l’exécutable produits localement ne sont pas signés. Le site publie une copie des binaires dans `ace-website/app/public/downloads`.

## Utilisation

| Commande | Action |
| --- | --- |
| Ctrl+L | Saisir une adresse ou une recherche |
| Ctrl+K | Chercher une commande |
| Ctrl+T · Ctrl+W | Ouvrir ou fermer un onglet |
| Ctrl+Maj+T | Rouvrir un onglet standard |
| Ctrl+Maj+N | Ouvrir un onglet privé |
| Ctrl+Tab · Ctrl+Maj+Tab | Changer d’onglet |
| Ctrl+D · Ctrl+Maj+B | Ajouter un favori ou afficher les favoris |
| Ctrl+H | Historique |
| Ctrl+J | Téléchargements |
| Ctrl+F | Chercher dans la page web qui a le focus |
| F11 | Basculer en plein écran |

Fais un clic droit sur un onglet pour l’épingler, le dupliquer ou le classer dans un dossier. Glisse un onglet vers un autre pour le déplacer. Pour comparer deux pages, ouvre deux sites de même mode dans un espace puis choisis la vue partagée.

Les espaces séparent les listes d’onglets et leur couleur. Les sites des espaces standards partagent le même profil WebView2, ainsi que les favoris et l’historique ACE. Les onglets privés utilisent le mode InPrivate de WebView2. ACE les exclut de sa session, de son historique et des onglets à rouvrir. Les fichiers téléchargés restent sur le disque.

## Accueil et recherche

Un profil neuf démarre sans raccourcis. ACE classe les sites de l’historique local par fréquence puis par dernière visite, en regroupant les pages du même site. Jusqu’à six raccourcis apparaissent avec leur icône locale ou leur initiale. « Personnaliser » permet d’épingler des adresses en premier et de désactiver le classement. Les onglets privés affichent uniquement les épingles. Effacer l’historique supprime les compteurs, les icônes mémorisées et les raccourcis automatiques.

Brave Search est le moteur par défaut des nouveaux profils. Dans Paramètres → Navigation, choisis entre Brave Search, Startpage, Google, Bing et DuckDuckGo. Les suggestions utilisent les favoris et l’historique local. L’option « Locales et Startpage » transmet les termes saisis à Startpage après trois caractères et une pause de 300 ms, quel que soit le moteur de destination. Les onglets privés désactivent toutes les suggestions.

La page `ace://search` permet de lancer une recherche avec le moteur de son choix. Sans clé, Entrée ouvre Brave Search. Pour afficher les résultats directement dans ACE, définis la variable d’environnement `BRAVE_SEARCH_API_KEY` sur le PC avant de lancer ACE avec une clé personnelle compatible avec [Brave Web Search](https://api-dashboard.search.brave.com/documentation/services/web-search). Cette option envoie les recherches validées à l’API Brave et utilise le quota associé à la clé. La clé reste hors du profil et de la distribution.

## Profil

Le profil par défaut se trouve dans `%LOCALAPPDATA%\ACE\Profil`. SQLite conserve les préférences, les onglets standards, les favoris et les 300 dernières URL distinctes. L’historique affiche les 60 derniers jours. Les données des sites sont gérées séparément par WebView2. Au premier démarrage, ACE importe les préférences compatibles de `%APPDATA%\ACE\Settings\settings.json` si ce fichier existe. Il reste intact.

La variable d’environnement `ACE_PROFILE` permet de choisir un dossier de test distinct, sans importer les anciennes données.

## Développement

Utilise Windows x64, Rust stable MSVC avec les outils de compilation C++ et le SDK Windows. Les ressources de l’interface sont intégrées au binaire. Node.js 24 sert aux tests d’interface et à la préparation des ressources.

```powershell
Set-Location ACE/app
npm ci
npm test
cargo fmt --check
cargo clippy --locked --release --all-targets -- -D warnings
cargo test --locked --release
cargo build --locked --release
cargo run --locked --release -- --self-test target/verification.json
cargo run --locked --release -- --view diagnostic --screenshot target/diagnostic.png
```

Le mode `--fetch` conserve un lecteur de texte indépendant du moteur interactif. Le mode `--screenshot` capture la vue demandée, soit l’interface interne, soit la page web seule.

Pour régénérer les icônes Windows et le logo du site à partir de `assets/mark.svg`, lance `npm run icons`.

Pour produire le MSI et les empreintes SHA-256, exécute `./tools/package.ps1 -WixBin <dossier-des-outils-WiX-3.14.1>` depuis `ACE/app`. Le dossier doit contenir Candle et Light.

Les archives locales antérieures à cette version se trouvent dans `ACE/.archives/avant-ace-0.2`. Elles sont exclues de la compilation, de Git et des distributions.
