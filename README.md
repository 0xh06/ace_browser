# ACE

Navigateur Windows x64 en Rust et WebView2, avec interface en français.

[Télécharger ACE pour Windows x64](https://ace-browser-rho.vercel.app/download/) · [Version sans installation](https://ace-browser-rho.vercel.app/downloads/ACE.exe) · [SHA-256 de la version publique](https://ace-browser-rho.vercel.app/downloads/SHA256.txt)

## Où trouver les fichiers

| Dossier | Contenu |
| --- | --- |
| [ACE/app/src](ACE/app/src) | Navigateur Windows en Rust |
| [ACE/app/ui](ACE/app/ui) | Interface du navigateur |
| [ACE/app/tests](ACE/app/tests) | Tests de l’interface et page de diagnostic |
| [ACE/app/tools](ACE/app/tools) | Icônes, installateur Windows et préparation de la publication |
| [ace-website/app](ace-website/app) | [Site Astro](ace-website/app/README.md) et téléchargements publics |

Sur le PC de développement, les versions d’essai sont dans `ACE/app/release/local-<version>/`. Chaque dossier contient le MSI, la version portable et leurs empreintes. Les fichiers à la racine de `release/` servent à préparer la publication. Le site distribue les fichiers de [public/downloads](ace-website/app/public/downloads).

Les captures, rapports et journaux de test locaux sont regroupés dans `ACE/app/target/qa/`. WiX place ses fichiers intermédiaires dans `ACE/app/target/wix/`. Le dossier `target/` est temporaire et peut être effacé par `cargo clean`.

## Lancement

Depuis la 0.4.0, ouvre **À propos** dans le profil principal pour vérifier la mise à jour vers la 1.3.0. Si tu vois l’erreur MSI 1619 ou utilises la 0.3.0 ou une version antérieure, ferme toutes les fenêtres ACE et lance [ACE-1.3.0-x64.msi](https://ace-browser-rho.vercel.app/downloads/ACE-1.3.0-x64.msi) sans désinstaller l’ancienne version. Avec la version portable, remplace l’ancien **ACE.exe**. Conserve ce nom dans un dossier accessible en écriture.

Le runtime Microsoft Edge WebView2 est nécessaire. Le MSI et l’exécutable ne portent pas de signature Authenticode. Windows peut afficher un avertissement lors de l’installation initiale.

## Mises à jour automatiques

À partir de la 0.4.0, les versions distribuées interrogent [le manifeste](https://ace-browser-rho.vercel.app/downloads/update.json) au lancement et toutes les six heures. Le navigateur vérifie sa signature ECDSA P-256, la version, la taille et l’empreinte SHA-256 du téléchargement. Une mise à jour prête s’installe à la fermeture ou au redémarrage demandé dans ACE. Les installations standard utilisent Windows Installer. La version portable remplace son exécutable. Le profil reste séparé.

Dans **Paramètres → Mises à jour**, tu peux désactiver les vérifications automatiques. **À propos** propose une vérification manuelle. Aucun contrôle automatique ne se lance avec `ACE_PROFILE`, les captures d’écran ou les compilations de développement.

### Code des mises à jour

[update.rs](ACE/app/src/update.rs) gère l’état de la mise à jour. [updates.js](ACE/app/ui/updates.js) gère les notifications, les commandes et les nouvelles tentatives.

| Module Rust | Rôle |
| --- | --- |
| [download.rs](ACE/app/src/update/download.rs) | Interroger le serveur et télécharger le fichier adapté à l’installation |
| [manifest.rs](ACE/app/src/update/manifest.rs) | Vérifier la signature, la version et les empreintes |
| [helper.rs](ACE/app/src/update/helper.rs) | Attendre la fermeture des fenêtres, installer et relancer ACE |
| [files.rs](ACE/app/src/update/files.rs) | Gérer les chemins, les verrous et le remplacement de la version portable |
| [msi.rs](ACE/app/src/update/msi.rs) | Piloter Windows Installer, interpréter les erreurs et conserver le journal en cas d’échec |
| [journal.rs](ACE/app/src/update/journal.rs) | Conserver les résultats de mise à jour de chaque copie d’ACE |

## Utilisation

| Commande | Action |
| --- | --- |
| Ctrl+L | Saisir une adresse ou une recherche |
| Alt+F | Ouvrir le menu ACE. Tab et Maj+Tab parcourent les commandes. Échap revient au bouton. |
| Ctrl+K | Chercher une commande |
| Ctrl+Maj+A | Rechercher parmi les onglets ouverts (1.1.0) |
| Alt+clic sur un lien | Ouvrir un aperçu dans ACE Peek |
| Ctrl+M · Échap | Activer ou quitter ACE Focus |
| Ctrl+O | Choisir un PDF local à afficher dans un onglet privé |
| Ctrl+T · Ctrl+W | Ouvrir ou fermer un onglet |
| Ctrl+N | Ouvrir une fenêtre standard du même profil à partir de la 0.8.0 |
| Ctrl+Maj+T | Rouvrir un onglet standard |
| Ctrl+Maj+N | Ouvrir un onglet privé |
| Ctrl+Tab · Ctrl+Maj+Tab | Changer d’onglet |
| Ctrl+D · Ctrl+Maj+B | Ajouter un favori ou afficher les favoris |
| Ctrl+H | Historique |
| Ctrl+J | Téléchargements |
| Ctrl+F | Chercher dans la page web qui a le focus |
| F11 | Basculer en plein écran |

### ACE 1.4.0 · version de test locale

Le dossier `ACE/app/release/local-1.4.0/` contient l’installateur x64, la version portable et leurs empreintes. Les liens de téléchargement publics ci-dessus restent sur la 1.3.0. Les deux fichiers locaux ne portent pas de signature Authenticode.

**Accueil et navigation.** Ouvre **Widgets** pour afficher l’horloge, le calendrier mensuel et le raccourci Notes. La météo reste désactivée tant que la ville est vide. Une fois activée, elle envoie la ville au [géocodeur Open-Meteo](https://open-meteo.com/en/docs/geocoding-api), puis les coordonnées de la première correspondance à [Open-Meteo](https://open-meteo.com/en/docs). L’accueil standard actualise le résultat toutes les 30 minutes. Dans Paramètres, ACE Glass règle les effets de transparence. La couleur dynamique est calculée à partir du domaine. Le mode minimaliste réduit les barres au repos. Survole le bord correspondant pour les retrouver.

**Outils.** Utilise Ctrl+E ou recherche une commande avec Ctrl+K.

- **ACE Spaces** ouvre Personnel, Travail ou Gaming dans un profil Windows WebView2 distinct. Chaque profil possède son dossier, ses comptes web, son historique, ses réglages et ses favoris. Les espaces ordinaires du même profil continuent de partager les connexions. Les profils restent accessibles au même utilisateur Windows.
- **Classer par sujet** propose des dossiers selon le titre et le domaine. Vérifie le classement avant de l’appliquer. Les groupes existants, les épingles et les onglets privés restent intacts.
- **ACE Notes** enregistre localement jusqu’à 200 notes. Sur une page standard, sélectionne un passage et choisis **Surligner dans ACE Notes** dans le menu contextuel. ACE cherche la première occurrence du passage à la réouverture de la même adresse. Les contenus dynamiques ou modifiés peuvent empêcher sa restauration.
- **Lecteurs multimédias** regroupe les onglets ayant diffusé du son dans la fenêtre, séparément pour le mode privé. La lecture et les sauts de dix secondes nécessitent un lecteur audio ou vidéo accessible dans le document principal.
- **ACE AI** permet de poursuivre une question sur les pages choisies et de retrouver les sources numérotées. Vérifie les références proposées par le modèle local. Ollama et un modèle Qwen 3 restent nécessaires pour ces réponses. L’historique facultatif garde les 20 dernières réponses sur ce PC. Les notes et les échanges IA sont stockés dans la base locale et s’effacent dans leurs panneaux respectifs.
- **ACE Flow** partage une adresse et son titre avec tous les PC reliés au même compte ACE chiffré. Vérifie les paramètres de l’adresse avant l’envoi. Les éléments restent dans le sous-dossier `ACE-Flow` jusqu’au retrait. Utilise **Actualiser** après la synchronisation du dossier. La synchronisation classique en clair ne permet pas d’utiliser Flow.
- **ACE Vault** conserve une liste séparée de favoris locaux. ACE demande une vérification [Windows Hello](https://learn.microsoft.com/en-us/windows/win32/api/userconsentverifierinterop/nf-userconsentverifierinterop-iuserconsentverifierinterop-requestverificationforwindowasync) pour chaque accès et utilise DPAPI pour le fichier du coffre. Les pages du coffre s’ouvrent en privé. Le coffre se verrouille après une minute ou à la perte du focus. Il ne retire pas les copies existantes des favoris, de l’historique ou de la synchronisation et ne protège pas contre un autre programme exécuté sous le même compte Windows.

**Ressources.** Le budget de 512 Mo à 8 Go par fenêtre déclenche une mise en veille progressive en cas de dépassement. Il mesure les processus de rendu et laisse les onglets visibles, les lectures et les transferts actifs. Le mode Gaming peut être forcé ou suivre le [signal de jeu Direct3D plein écran de Windows](https://learn.microsoft.com/en-us/windows/win32/api/shellapi/nf-shellapi-shqueryusernotificationstate). Il coupe les miniatures et réduit le délai de veille à 30 secondes. L’interface et ses images de fond sont assemblées à la compilation.

**Protection.** Le tableau de bord compte les requêtes bloquées depuis l’ouverture de la fenêtre, hors navigation privée. Tu peux télécharger, actualiser ou retirer la liste facultative [HaGeZi Multi Light](https://github.com/hagezi/dns-blocklists) depuis GitHub. Le nettoyage des liens retire les paramètres de campagne connus sur les adresses saisies et les liens ordinaires. Il préserve les signatures et jetons reconnus. Désactive-le dans Paramètres si un site rencontre un problème.

### Nouveautés de la 1.3.0

La 1.3.0 inclut les changements de la 1.2.0, restée locale. Le navigateur limite aussi le cache des miniatures aux 16 dernières par fenêtre.

**Compte ACE facultatif.** Depuis Paramètres → Synchroniser les favoris, crée un compte avec un nom et sélectionne un dossier privé synchronisé vide. Enregistre le code de liaison affiché dans un gestionnaire de mots de passe, séparément du dossier. Sur le second PC, choisis **Relier ce PC avec mon code**, puis le même dossier après synchronisation de `ACE-compte-v1.bin`.

- Il n’y a pas de service de connexion hébergé par ACE. Ton service de stockage transporte le fichier chiffré. Le code donne accès aux données avec ce fichier. Il ne faut jamais le partager ni le publier. ACE ne propose aucune récupération à distance.
- Le nom et les favoris partagés sont chiffrés avec AES-256-GCM. Windows protège la clé locale via DPAPI. La base locale du navigateur reste lisible par le compte Windows. Les mots de passe, sessions, dossiers de favoris, historiques et réglages ne sont pas partagés.
- La fusion s’effectue toutes les deux minutes. Les suppressions sont propagées. Laisse ton service de stockage synchroniser le fichier avant de changer de PC pour éviter les conflits de versions.
- Si tu utilisais le mode classique, déconnecte-le d’abord et utilise un nouveau dossier. L’ancien fichier `ACE-favoris-v1.json` reste en clair. La déconnexion ne supprime aucun fichier partagé.

### ACE 1.2.0 · incluse dans la 1.3.0

- Le MSI déclare ACE pour HTTP et HTTPS. Le choix du navigateur par défaut se fait dans Windows depuis les paramètres ACE. Les liens externes rejoignent la session ouverte du profil principal.
- **Sessions** enregistre les adresses de plusieurs fenêtres sous un nom. La restauration ouvre de nouvelles fenêtres et charge les onglets à la demande. Les onglets privés, les PDF locaux et les liens contenant des identifiants sont exclus.
- La barre des favoris peut afficher des dossiers. Les paramètres permettent aussi d’assortir la couleur au fond d’écran et de réaffecter Ctrl+Maj+F1 à F8.
- Le menu contextuel propose la lecture, une capture PNG de la partie visible et le résumé. Les téléchargements continuent après fermeture de l’onglet tant que leur fenêtre reste ouverte.
- ACE demande à WebView2 d’activer SmartScreen. Les règles de l’administrateur Windows restent prioritaires. Après deux installations ratées de la même version, ACE attend une intervention manuelle.
- **ACE AI** utilise Ollama sur ce PC. Installe Ollama, lance-le, choisis un modèle Qwen 3 et confirme son téléchargement dans ACE. La comparaison porte sur des extraits de 2 à 4 onglets standard actifs. Pour YouTube, ouvre la transcription si nécessaire. Les transcriptions longues sont condensées dans la limite de 120 000 caractères.
- La traduction sur place traite le texte visible au moment de la demande, hors formulaires, code et cadres intégrés. Limites de 4 000 blocs et 120 000 caractères. Retrouve le texte initial avec **Afficher l’original**. Les fonctions IA peuvent commettre des erreurs.

### Nouveautés de la 1.1.0

- **Onglets ouverts** recherche un titre, une adresse ou un espace dans les fenêtres du profil courant. Utilise les flèches et Entrée pour activer le résultat. Les fenêtres ne s’échangent aucun onglet privé. Dans un onglet privé, la recherche se limite aux onglets privés de cette fenêtre.
- **Téléchargements** affiche le débit et, si le serveur fournit la taille, le pourcentage et une estimation du temps restant. Les commandes Pause, Reprendre et Annuler agissent sur le fichier choisi. La reprise dépend de WebView2 et du serveur. Garde l’onglet source ouvert.
- **ACE Boost** mesure toutes les deux secondes la mémoire et la charge CPU des processus de rendu pendant que le panneau est ouvert. Lorsqu’un processus est partagé, sa consommation apparaît sur chaque onglet concerné. Évite d’additionner les lignes. La mise en veille groupée épargne les onglets visibles, les téléchargements et les lectures détectées.
- **Protection** affiche les domaines filtrés pour la page et permet une exception pour une origine précise. Cette exception s’applique au filtre local, uniquement en navigation standard. La prévention du suivi de WebView2 reste indépendante.
- **Mots de passe et saisie automatique** sépare l’enregistrement des identifiants du remplissage des coordonnées. WebView2 gère les secrets sur le PC. Désactiver les nouvelles propositions d’enregistrement laisse les identifiants existants disponibles. L’effacement de tous les mots de passe du profil exige une confirmation.
- **Favoris** affiche la date de la dernière fusion et le nombre de favoris partagés. Choisis le même dossier privé synchronisé sur chaque PC. Les changements reçus pendant une synchronisation locale sont repris au passage suivant.
- **Apparence** propose une couleur personnalisée par espace, trois réglages d’animation et le choix des boutons de la barre d’outils. Le menu ACE reste accessible avec Alt+F.
- **Mises à jour** affiche le pourcentage dans À propos et réessaie une fois un téléchargement interrompu ou invalide. Le MSI conserve l’ancienne version pendant la transaction Windows Installer. À partir de la 1.1.0, si le contrôle après installation échoue, l’assistant tente une réparation depuis le MSI vérifié. La copie portable restaure l’ancien exécutable en cas d’échec de vérification ou de lancement pendant la mise à jour. Ces mécanismes ne couvrent pas un plantage ultérieur.

### Nouveautés de la 1.0.0

- Au premier lancement sur une base existante, ACE vérifie une copie SQLite avant la migration. Une fois la transaction validée, ACE retire la copie temporaire. En cas d’échec, conserve le dossier indiqué, vérifie les droits d’écriture et l’espace libre puis relance ACE. Une copie de secours peut contenir ton historique. Garde-la sur ton PC.
- Dans **À propos**, vérifie la version de WebView2, la copie active et le journal des mises à jour. **Aperçu du diagnostic** permet de relire le texte avant de le copier, sans le chemin personnel ni les sites visités.
- Les fenêtres partagent la vérification des mises à jour et appliquent le même choix de restauration des onglets. Chaque espace garde sa couleur.
- ACE suit séparément plusieurs téléchargements lancés depuis le même onglet. Le logo du navigateur et du site utilise le A de l’icône suivi des lettres CE.

### Nouveautés de la 0.8.0

- **Installation Windows.** Le code MSI 1619 peut apparaître après un téléchargement réussi. Si le journal indique « 1324 » et « ACE/Updates », Windows Installer a refusé un séparateur dans le chemin. La 0.8.0 transmet des chemins Windows pour le paquet et le journal. L’installation depuis une version touchée nécessite de lancer le nouveau MSI une fois, sans désinstaller ACE. Le correctif intégré prend ensuite le relais pour les prochaines versions.
- **Fenêtres.** Ctrl+N ou « Nouvelle fenêtre » ouvre une fenêtre standard du même profil. Chaque fenêtre conserve ses onglets, sa disposition et sa taille. Les favoris, les réglages communs et l’historique sont partagés. Les anciens profils restent accessibles dans Paramètres.
- **Déplacement.** Faites un clic droit sur un onglet web et choisissez « Déplacer vers une autre fenêtre ». ACE déplace la page ouverte sans la recharger. Les onglets privés, les PDF locaux et les onglets en cours de téléchargement restent dans leur fenêtre. La vue partagée dispose de sa propre commande.
- **Fermeture.** La croix ferme la fenêtre courante. « Tout quitter » ferme toutes les fenêtres du profil et conserve les sessions restaurables. Une seule instance écrit dans SQLite et lance la mise à jour à la fermeture de la dernière fenêtre ou lors d’un redémarrage confirmé.

### Nouveautés de la 0.7.0

- **Recherche.** Les correspondances exactes passent en premier. Une adresse commune aux onglets, aux favoris et à l’historique occupe une seule ligne. La mention « Onglet ouvert » permet de retrouver la page dans l’espace actuel. Entrée active la ligne sélectionnée. Échap annule les suggestions en attente. Les onglets privés restent exclus.
- **Menu.** Sur une petite fenêtre, la liste défile avec le focus clavier. Les suggestions s’adaptent à la place disponible et la barre d’adresse conserve la saisie pendant le choix du moteur.
- **Vidéo.** Le plein écran du lecteur masque les autres volets. Échap rétablit la disposition précédente et conserve le mode F11 s’il était actif. F11 permet de quitter les deux niveaux ensemble. Le site doit autoriser le plein écran.

#### Améliorations de la 0.6.5 incluses dans la 0.7.0

- Les raccourcis et leurs onglets partagent l’icône la plus nette disponible. Lors d’une visite normale, ACE peut lire jusqu’à deux icônes déclarées par le site, de même origine, sans identifiants ni redirections. L’accueil utilise le cache local et affiche une initiale si l’image est trop petite pour l’écran. Une nouvelle visite permet d’améliorer les anciennes icônes.
- Le logo ACE de la fenêtre et de la barre des tâches s’adapte à l’échelle de chaque écran Windows.
- Dans **À propos**, consulte les versions active et publiée, le type d’installation et le dernier résultat. **Ouvrir le journal** affiche les 16 derniers événements locaux de cette copie d’ACE. **Copier le diagnostic** reprend les versions, le mode d’installation, les dates, les résultats et les codes MSI disponibles. Les chemins locaux, les pages visitées et les noms de comptes en sont exclus. Les anciennes versions ne renseignaient pas ce journal.

### Nouveautés de la 0.6.4

- **Mises à jour** attend la dernière fenêtre et réessaie en cas de coupure réseau, de fichier temporairement verrouillé ou de Windows Installer occupé. En cas d’échec MSI, le message indique le code et le journal disponible.
- **Vidéo** retrouve la disposition des onglets et la vue partagée à la sortie du plein écran avec Échap.
- **Recherche et menu** permet de changer de moteur en conservant le texte saisi et de choisir la position des onglets depuis le menu à trois points.
- **Profils** conserve les profils existants dans Paramètres. La création de profils a été retirée.

### Nouveautés de la 0.6.0

- **Profils** ouvre une fenêtre par profil avec ses propres comptes, favoris, historique et réglages. Le profil principal conserve tes données. Tous les profils restent accessibles depuis ton compte Windows.
- **Extensions** se règle dans Paramètres. Active la fonctionnalité, ferme puis rouvre le profil. Choisis le dossier d’une extension Manifest V3 compatible avec WebView2 et vérifie sa provenance. Garde ce dossier sur ton disque.
- **Ctrl+K** permet de rechercher les doublons, de gérer les permissions des sites HTTPS et d’ouvrir les outils de développement. **Alt+V** active la vidéo flottante sur les sites compatibles.
- **Économie d’énergie** suspend les onglets inactifs après deux minutes et désactive les miniatures. Dans **Personnaliser**, importe une image PNG, JPEG ou WebP de 12 Mo maximum comme fond d’écran.
- **ACE AI** peut répondre à une question sur la page, corriger ou reformuler un texte avec Ollama. Pour limiter le contenu analysé, sélectionne le passage avant d’ouvrir ACE AI.
- **Mises à jour** réessaie lorsque Windows Installer est occupé. Ferme les profils supplémentaires avant de redémarrer depuis le profil principal. Les nouvelles indications de diagnostic seront disponibles pour les mises à jour lancées par la 0.6.0.

### Fonctions de la 0.5.0

- **ACE Boost** affiche la mémoire des processus de rendu. Plusieurs onglets peuvent partager un processus. Les additionner compterait une partie de la mémoire plusieurs fois. Choisis le délai de mise en veille dans les paramètres.
- **Personnaliser** donne accès aux fonds d’écran et aux raccourcis de l’accueil. Les paramètres proposent aussi la réduction automatique de la barre latérale, les miniatures et Mica sur les systèmes compatibles.
- **Favoris** importe un export HTML de Chrome, Edge ou Firefox et des fichiers JSON compatibles. Pour garder les favoris sur plusieurs PC, choisis le même dossier privé synchronisé sur chaque appareil. Le fichier `ACE-favoris-v1.json` contient en clair les titres et les URL, y compris leurs paramètres. Les suppressions se propagent. Déconnecter le PC laisse le fichier en place.
- **Protection** active par défaut un filtre de domaines publicitaires et la prévention stricte du suivi. Le filtre reste partiel. Si un site fonctionne mal, désactive-le puis recharge la page. L’enregistrement des mots de passe par WebView2 est facultatif et local.
- **ACE AI** extrait des phrases clés hors ligne. Pour générer des résumés, des explications et des traductions, installe [Ollama](https://ollama.com/download/windows), puis lance `ollama pull qwen3:4b`. ACE transmet à Ollama sur ce PC au maximum 12 000 caractères de la sélection ou du contenu principal. La traduction automatique en français se règle dans les paramètres et exclut les onglets privés.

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
New-Item -ItemType Directory -Force target/qa/rapports, target/qa/captures | Out-Null
cargo run --locked --release -- --self-test target/qa/rapports/verification.json
cargo run --locked --release -- --view diagnostic --screenshot target/qa/captures/diagnostic.png
```

Le mode `--fetch` conserve un lecteur de texte indépendant du moteur interactif. Le mode `--screenshot` capture la vue demandée, soit l’interface interne, soit la page web seule.

Pour régénérer les icônes Windows et le logo du site à partir de `assets/mark.svg`, lance `npm run icons`.

### Test d’endurance local

Depuis `ACE/app`, lance le test sur un bureau Windows avec WebView2. Il ouvre trois fenêtres masquées et utilise un dossier neuf. Chaque minute, il déplace l’onglet vidéo, soumet une recherche et vérifie un téléchargement de 1 Mio. Il contrôle aussi les onglets et le favori enregistrés dans SQLite. La vidéo est synthétique et la page de résultats est simulée sur le PC.

```powershell
$previous = $env:ACE_PROFILE
try {
    $env:ACE_PROFILE = Join-Path $PWD "target/qa/profils/endurance-$([guid]::NewGuid())"
    cargo test --locked --release native_endurance -- --ignored --nocapture
} finally {
    $env:ACE_PROFILE = $previous
}
```

Le test `download_pause_resume` s’exécute avec le même bloc PowerShell et un autre dossier neuf. Il télécharge 2 Mio depuis un serveur local, demande une pause puis une reprise et contrôle chaque octet.

Le contrôle complet effectue 120 cycles d’une minute hors veille. Après un retard, le cycle suivant dispose toujours d’une minute complète. Pour un essai de quatre cycles de cinq secondes, remplace `native_endurance` par `native_rehearsal`. Une ligne du rapport correspond à un cycle vérifié. Le résultat final de Cargo confirme la fin du test.

## Publier une version Windows

1. Incrémente la version dans Cargo et npm, mets à jour leurs fichiers de verrouillage et les notes de version. Ne réutilise jamais une version déjà publiée.
2. Pour une distribution signée par Authenticode, indique l’empreinte du certificat de signature de code du magasin personnel dans `ACE_SIGNING_CERT`. Le script signe alors l’EXE puis le MSI avant de produire le manifeste.
3. Depuis `ACE/app`, utilise PowerShell 7 et le compte Windows de publication. Lance `./tools/package.ps1 -WixBin <dossier-des-outils-WiX-3.14.1>` avec Candle et Light. Le script prépare les fichiers de distribution et signe `release/update.json`.
4. Lance `./tools/stage-site.ps1`. Le script copie le manifeste, les fichiers et la clé publique vers le site, recalcule les empreintes et lance les tests du site.
5. Après validation, publie le site et les artefacts ensemble. Le déploiement de production GitHub/Vercel utilise `master` et la racine `ace-website/app`. Vérifie les téléchargements à l’adresse de production avant d’annoncer la version.

La clé privée non exportable `ACE.Browser.Update.v1` reste dans le magasin CNG du compte Windows qui l’a créée. Seule sa partie publique figure dans le dépôt. Conserve l’accès à ce compte sur cette machine. Avant de changer de machine ou de clé, publie une version de transition signée avec la clé actuelle qui reconnaît la nouvelle clé. Une perte de la clé impose une nouvelle installation manuelle pour rétablir les mises à jour.

Les sources antérieures à la 0.2 sont dans `ACE/.archives/avant-ace-0.2/`. Ces archives restent hors de Git et des distributions.
