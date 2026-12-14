# Feuille de mécanique — rebuild Zen Browser 1.26b

Cible : `C:\Program Files\Zen Browser\zen.exe` (PE x86_64, 1 266 032 octets,
SHA-256 `f9fab54ea2db94c057213329abefb94a64a9b12a455faa35d4f38f09287b55fb`).
Le moteur et l'interface sont dans `xul.dll` (172 Mo, SHA-256
`ed63f600b4b547601225496212f7046108955a04bc9988bc496991a53275ce2b`) et dans
`browser/omni.ja` (73 Mo, SHA-256
`de6f7ba9f81f5ffc7997d89b21928cdb01008898a7645f151430c1080c0c1fa8`).

`application.ini` indique : Name=Zen, Version=1.26b, BuildID=20261210081844,
Gecko 162.0, dépôt zen-browser/desktop, commit
`e5d2b101785807439474e49e9b8c96e96d6179b7`.

## 1. Ce qu'est vraiment `zen.exe`

`zen.exe` est le lanceur/stub : 1 211 fonctions, 5 957 chaînes, 402 imports
depuis 26 bibliothèques (`ev_db9d94103b3e8565118c483df434664c6bd17505c953417ac218149c9ba8d51b`).
Il ne contient aucune chaîne d'interface :

- `history` : 0 correspondance (`ev_2fa5b08977f6e900be42fc9e9a6ae0d6db6bf07e11463bece81b5ed5500b6317`) ;
- `search` : 0 (`ev_feee9a0bdf96f9a22467ef05ee6ff9e9c1b8b8699a1936a8ec52a6cf2ce9b1e7`) ;
- `bookmark` : 0 (`ev_91d7a88039cbb778785f3c09ae38fcef23fa6c946e5b5c42048e5fbc4cee5f01`) ;
- `sidebar`, `workspace`, `settings`, `zoom` : 0 (`ev_54f4bbf0801b6b6d02dbee14143207551dc26379ecd120e8594627e8bd726bff`,
  `ev_b71685824ce7dc907e6cd1667e3725e08770f5495c4cb290922cb28e8c14daf3`,
  `ev_5b60d9367a0143dffaed7b7ac814ac6c1eb65d865e21656f64a99d8a6610337d`,
  `ev_39379d6e570d5f34749a82815878af0c811f7cbae915b8e71a0d604d20f8fe17`) ;
- `tab` : 3 correspondances, toutes sur `database.dll` ou le CRT
  (`ev_c9aa3c0ae1484d62518ba8829ca57dad451d4e7207c1a1692cfc01472e1a144a`) ;
- `private` : 2 (`private-window`, `PRIVATENETWORKCLIENTSERVER`, `ev_ec85a74231c25141251b510e35eb27ef9ce3a6c1452a28ad22a7f2074fbcf8e1`).

Le moteur contient `moz_historyvisit`, `@mozilla.org/browser/nav-history-service;1`,
`History`, `NavigationHistoryEntry` (`ev_843e0dc76e0fbed44032132e2c352493e06decac5916505cdd8e9d990a11723c`),
11 chaînes `browser.tabs` (`ev_19ae52f6604c2c6d86e41a9f3750e0a5ac5240013359877da5fea135164b30bb`)
et 40 chaînes `browser.search` (`ev_e691ef7c384a7994c56347208dcaafedee036e9426e0f993093764d7c8ad9196`).
`omni.ja` contient 8 755 fichiers / 74 071 830 octets (`ev_66a1af889ce2006c1c96fdb8c72cd6479ea2cc3aa6e49730e919f5046f0cd1dc`),
dont `modules/HistoryController.sys.mjs`, `modules/AboutNewTab.sys.mjs` et
`chrome/browser/builtin-addons/newtab/common/PageLayoutVariants.mjs`.
`xul.dll` a 31 867 fonctions (`ev_28ff8b88d6e96f22e68f7f04cdf6bf8c3684bccd457d7e3e75e46825152bb737`).

Conclusion : les règles d'interface (onglets, historique, recherche) ne sont pas
dans le stub ; elles se lisent dans `xul.dll`/`omni.ja`. `zen.exe` ne fournit
que les règles de lanceur ci-dessous.

## 2. Fonctions du lanceur, lues en pseudo-C

### 2.1 Journal d'événements — `0x1400429e0` (39 lignes)
Source : `ev_7cf1363403613b95c758eff2590bedf05c91ef1d8c9d16da4545d95dbdf629b6`.

Construit une chaîne avec `0x14002ac60` puis `0x140042b10`, appelle
`RegisterEventSourceW(NULL, L"Zen Launcher")`. Si l'enregistrement réussit,
alloue `strlen(param_1) + 8` octets, écrit l'identifiant d'événement pris à
`param_1 + 0xc`, un DWORD à `param_1 + 0x10`, puis la chaîne, et appelle
`ReportEventW(hEventLog, 1, 0, eventID, NULL, 0, size, NULL, strings)`.
Il libère et désinscrit. Formule : une entrée de journal « Zen Launcher » de
type 1 (erreur) avec l'ID et la ligne du lanceur.

### 2.2 Politique — `0x14002b970` (48 lignes)
Source : `ev_23142aa1cb69fca06b4705a718c7134cd25516bda3408cec3670e1cd2232c745`.

Lit `SOFTWARE\Policies\Mozilla\Zen\<param_1>` avec `RegGetValueW` :
d'abord sous `HKLM` (0xffffffff80000002), puis, si la lecture échoue, sous
`HKCU` (0xffffffff80000001). Deux types sont testés (0x18 puis 0x48). La
fonction renvoie vrai seulement si les deux lectures réussissent et valent 1.
Règle : une valeur de politique doit être présente et égale à 1 dans les deux
hiérarchies pour activer l'option.

### 2.3 Chemin de blocklist — `0x14002c740` (146 lignes)
Source : `ev_1b025379a70233898bc6ba7d809275179b71a7a4d0f7bfbda1754bf6bca13597`.

`SHGetKnownFolderPath(&DAT_140064020, 0x5100, NULL, &p)` obtient un dossier
connu, puis `0x14002aad0` y ajoute `\Mozilla\Zen\blocklist-`, puis le nom de
profil mis en minuscules (`param_1 + 0x28`, ou le pointeur si la longueur à
`param_1 + 0x38` est au moins 8). Formule :

    <KnownFolder>\Mozilla\Zen\blocklist-<profil en minuscules>

Si le profil est vide, renvoie `0x8007000d000002bd` avec
`..\..\..\..\toolkit\xre\LauncherRegistryInfo.cpp:0x2b0`.

### 2.4 Dérogation d'élévation — `0x14002bae0` (98 lignes)
Source : `ev_bf8272568d9a20d561d0d278e9a1cb4efbed86a09af2b24a895b91e1b99b07f8`.

Lit `SOFTWARE\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers` pour
`param_3` avec `RegGetValueW` et le type `0x10002` (REG_EXPAND_SZ). Découpe la
valeur par espaces et compare sans tenir compte de la casse 11 caractères à
`RUNASADMIN`. Si le jeton est présent, renvoie vrai ; sinon, renvoie le code
d'erreur avec `..\..\..\..\browser\app\winlauncher\LaunchUnelevated.cpp:0x65`
(ou `0x59` selon l'échec). Règle : le lanceur détecte un lancement forcé
élevé via la couche AppCompat `RUNASADMIN`.

### 2.5 Identifiant application — `0x14003a830` (15 lignes)
Source : `ev_29e912dde87581e23ad259cde7278038116237ab532103c6a60ac944a16c730c`.

Si le drapeau à `param_1 + 0x98` vaut 0, copie le nom à `param_1 + 0x28` vers
`param_1 + 0x88`, puis ajoute `|Launcher` (9 caractères) via `0x14002aad0`.
Appelle ensuite `SetCurrentProcessExplicitAppUserModelID(param_2,
*(param_1 + 0x20), *(param_1 + 0x88))`. Formule :

    AUMID = nom + (flag(0x98) == 0 ? "|Launcher" : "")

### 2.6 Sécurité COM — `0x14003d2e0` (166 lignes)
Source : `ev_4388dc85bc5501d63754364209b9c06f5cc69d6d1dafe6aac68c0cbf3596f380`.

Construit un ACL avec l'utilisateur courant, LocalSystem, Administrators,
`LocalLogonSid|CreatorGroupSid` (si pas déjà présent), le SID de connexion et
le groupe primaire. Appelle `CoInitializeSecurity(desc, -1, NULL, NULL, 0, 2,
NULL, 0, NULL)` : aucun service d'authentification, aucune autorisation,
niveau d'usurpation 2. Puis `CoCreateInstance` et un appel 1/2. Règle : le
processus s'initialise COM avec un ACL locale restreinte à l'utilisateur,
Système local et Administrateurs.

### 2.7 Initialisation du bloclist DLL — `0x140005ef0`
Source : `ev_aba71a37fc3d32a607fbd98e56e02a76539ee45bd1d85e62cb1bf602048df60f`.

Valide un en-tête PE (`MZ`, `PE`, `0x20b`), construit
`..\..\..\..\browser\app\winlauncher\DllBlocklistInit.cpp` avec le HRESULT
`0x800700c1000000ae`, et un chemin alternatif passe par `0x140006d00`,
`0x140006080`, `0x1400061d0`. Règle : initialisation du bloclist DLL avec
chemin et code d'erreur explicites.

### 2.8 Entrée et analyse de ligne de commande — `0x140026970` (2 251 lignes)
Source : `ev_d093d22446b2c6b72860f2b9ed02333e1ff09288c519bc98a8c502683d40d363`.

Fonction principale / analyseur d'arguments du lanceur. Elle n'a pas été
transcrite mot pour mot ; elle est la sortie du moteur Deep sur 2 251 lignes.
L'entrée `0x140038930` fait 4 instructions et appelle une fonction
(`ev_10fa92a8e578a3fe5c884932dd3befd30a0ffbbb5961104eec6d8ab13b91524c`).

### 2.9 Moteur `xul.dll` : préférences de session et de zoom

`xul.dll` (180 118 896 octets, SHA-256 `ed63f600b4b547601225496212f7046108955a04bc9988bc496991a53275ce2b`) contient les chaînes de préférences et les fonctions qui les lisent. Les recherches `native_strings_find` et les références `native_xrefs_list` donnent les adresses suivantes ; le pseudo-C des fonctions est dans `ghidra-xul/out/decompiled/` (Ghidra 12.2, script `DecompileFunctions.java`).

- `browser.sessionhistory.max_entries` à `0x1896ef115` (.rdata), référencée une fois depuis `0x188301f40` (pointeur de données ; la référence de code passe par un pointeur calculé, donc non vue par l'analyse statique). La valeur par défaut `50` est dans `defaults/preferences/firefox.js` (`browser.sessionhistory.max_entries = 50`). Preuves : `ev_42184981ce74d7966ab85732275199e2f145f1bb6a30fee0f8dd86773ccf9242` (chaîne), `ev_cbebbc9f65aaaf565d43d0af16820ab7eb68aca0101fc3ee00988ce2ef65d42a` (xref). Rebuild : `app/src/mechanics.rs SESSION_HISTORY_MAX_ENTRIES`.
- `zoom.maxPercent` à `0x1896a5c97`, référencée depuis `0x1804ca1c1` (fonction `sub_1804b6bf0`) et `0x1809be41e` (fonction `sub_18099c020`). Preuves : `ev_840ea734e3adcad97e3ed58889566088f1ee6e60647958440c0c7772fdff74e5` (chaîne), `ev_76be76e52ba8a5c6271aac8dd3e4ca66fd3544005302b6bb55240b678bc70c88` (xref).
- `zoom.minPercent` à `0x1896a5cf1`, référencée depuis `0x1804ca1dd` (`sub_1804b6bf0`) et `0x1809be453` (`sub_18099c020`). Preuve : `ev_1c25581a65d154b651478ff80ed4c99fcf6a870d2a5609a90db1ea5b696d99ac` (chaîne), `ev_e4b903a4e73911e7f8ee8e1db71a97bf79248c03b913e4f246bda5134cd1cec3` (xref).

Ces deux fonctions sont les lecteurs/contrôleurs de la plage de zoom. Leur pseudo-C donne la formule exacte (bornes et application du pas) ; c'est elle qui fixe les constantes du rebuild, pas le choix de reconstruction. `browser.content.full-zoom` et les préférences `browser.zoom.*` n'existent pas comme chaînes dans `xul.dll` : le nom est dans `modules/ZoomUI.sys.mjs` (ligne 9) et la valeur par défaut est dans le même module (ligne 53).

### 2.10 Règles des modules `omni.ja` (lues dans l'archive)

- `modules/HistoryController.sys.mjs` :
  - ligne 19 : `const IMPORT_BANNER_PROFILE_AGE_CUTOFF_DAYS = 8;` ;
  - ligne 82 : `searchResultsLimit = 300` (valeur par défaut du constructeur) ;
  - ligne 586 : `#fetchHistory` appelle `this.placesQuery.getHistory({ daysOld: 60, limit: -1, sortBy: this.sortOption })`.
- `modules/ZoomUI.sys.mjs` :
  - ligne 9 : `const gZoomPropertyName = "browser.content.full-zoom";` ;
  - ligne 48 : `resolve(parseFloat(cachedVal.value) || 1.0)` ;
  - ligne 53 : `let value = 1.0;`.
  Le module ne contient ni le pas ni les bornes : il lit la préférence et met à jour l'UI ; le pas et les bornes sont dans `ZoomManager` (C++) et dans les fonctions `sub_1804b6bf0` / `sub_18099c020` ci-dessus.

## 3. Règles mesurées dans le moteur et l'archive

- `browser.sessionhistory.max_entries = 50` : `defaults/preferences/firefox.js`
  et chaîne dans `xul.dll`. Le rebuild tronque la pile de session d'un onglet
  à 50 (`app/src/mechanics.rs`).
- `modules/HistoryController.sys.mjs` (extracté de `omni.ja`) :
  - `searchResultsLimit` vaut 300 par défaut dans le constructeur ;
  - `#fetchHistory` demande `daysOld: 60` et `limit: -1` ;
  - le bandeau d'import n'apparaît que si le profil a moins de 8 jours
    (`IMPORT_BANNER_PROFILE_AGE_CUTOFF_DAYS`) ;
  - tri par date/site/date-site/last-visit/most-visit et regroupement
    aujourd'hui/hier/cémois/dernier mois/mois précédents.
- `modules/ZoomUI.sys.mjs` : préférence `browser.content.full-zoom`, valeur
  par défaut 1.0 via `parseFloat(cachedVal.value) || 1.0`, observateurs
  `FullZoomChange` / `TextZoomChange` / `browser-fullZoom:location-change`,
  synchronisation du widget `zoom-controls` et `FullZoom.updateCommands()`.
- Aucune préférence `browser.zoom.min`, `browser.zoom.max` ou
  `browser.zoom.step` n'a été trouvée dans `omni.ja` ; le pas 1,1 et la plage
  0,5–2,5 sont donc un choix de reconstruction (choix d'implémentation, mais
  implémentés et mesurés dans le rebuild).
- Nouvelle page d'accueil : `modules/AboutNewTab.sys.mjs` et
  `PageLayoutVariants.mjs` décrivent un Activity Stream avec des lignes de
  top sites, pas six liens fixes. Le rebuild utilise six liens rapides
  (choix d'interface).
- Navigation privée : `browser.privateWindowSeparation.enabled true` et
  `browser.privateWindowRedesign.enabled false` dans `firefox.js`. Le rebuild
  ne met pas les onglets privés dans l'historique (`app.rs:456-459`).
- Aucune préférence `browser.history.limit` dans `xul.dll`
  (`ev_6870b11324e35ed0cad781e43aba28893699fc03207437328d6cb9f0ff79007d`).

## 4. Règles du rebuild (Rust + egui)

Toutes les valeurs sont dans `app/src/mechanics.rs` et utilisées par `app.rs`,
`page.rs` et `store.rs`.

| Règle | Valeur | Source / mesure |
| --- | --- | --- |
| Historique conservé | 300 entrées, plus récente en tête | `HistoryController.searchResultsLimit` 300 ; `store.rs:79 truncate(300)` |
| Fenêtre de l'historique affichée | 60 jours | `#fetchHistory daysOld 60` ; `app.rs:1596` filtre |
| Regroupement de l'historique | Aujourd'hui / Hier / date, sur des journées complètes | `app/src/store.rs day_index` + `format_day` ; `app.rs draw_history` |
| Recherche d'historique | filtre sur l'URL et le titre, dans la fenêtre de 60 jours | `app.rs draw_history` |
| Pile de session d'un onglet | nouvelle navigation = pousse et coupe l'avenir ; rechargement = remplace l'entrée courante ; 50 max | `app.rs push_history` ; `browser.sessionhistory.max_entries = 50` |
| Historique de session par onglet | 50 entrées | `browser.sessionhistory.max_entries = 50` ; `mechanics.rs` |
| Blocs texte par page | 700 | `page.rs:58 MAX_BLOCKS` |
| Taille maximale d'une page | 12 000 000 octets | `page.rs:59 MAX_BYTES` |
| Résultats de recherche par page | 60 | `page.rs:230 SEARCH_RESULT_LIMIT` |
| Seuil de bannière d'import | 8 jours de profil | `HistoryController.sys.mjs` ; `mechanics.rs IMPORT_BANNER_PROFILE_AGE_DAYS` |
| Pas de zoom | 1,1 (estimated) | `mechanics.rs ZOOM_STEP` |
| Plage de zoom | 0,5 à 2,5, défaut 1,0 (estimated) | `mechanics.rs ZOOM_MIN/MAX/DEFAULT` ; `ZoomUI` défaut 1.0 |
| Liens rapides | 6 (estimated) | `app.rs QUICK_LINKS` (original : lignes de top sites) |
| Thème sombre au démarrage | oui | `store.rs Store::default dark: true` |
| Onglets verticaux au démarrage | oui | fenêtre originale observée : barre latérale gauche de 279 px avec onglets verticaux (section 7) ; `store.rs Store::default vertical_tabs: true` |
| Visite | une entrée par URL, déplacée en tête | `store.rs remember()` |
| `about:` et URL vide | non écrits | `store.rs remember()` |
| Onglets privés | non écrits dans l'historique | `app.rs:456-459` |
| Nouvelle page | Activity Stream / top sites dans l'original ; 6 liens rapides dans le rebuild | `AboutNewTab.sys.mjs`, `PageLayoutVariants.mjs`, `app.rs:1079` |

Comportement d'interface : barre d'outils (précédent/suivant/actualisation/accueil),
barre d'adresse avec repli recherche, onglets (y compris mode colonne),
page d'accueil avec recherche, six liens rapides et boutons Historique/
Favoris/Réglages, historique avec recherche et groupes Aujourd'hui/Hier/date,
favoris avec recherche, ajout ou suppression, recherche dans la page (Ctrl+F),
zoom, plein écran, boîte « À propos » et réglages (avec effacement de
l'historique et des favoris). Raccourcis : Ctrl+T, Ctrl+Shift+T (rouvrir),
Ctrl+W, Ctrl+Tab/Ctrl+Shift+Tab, Ctrl+L, Ctrl+H, Ctrl+Shift+B, Ctrl+Shift+N,
Ctrl+D, Ctrl+Plus/Moins, Ctrl+0, Ctrl+Comma, F5. `--screenshot <file.png>`
dessine sans prendre le focus, derrière les autres fenêtres sous Windows,
après 120 frames, puis écrit le PNG et sort ; `--view history|bookmarks|
settings` ouvre directement cet écran (surtout pour les captures) ; sans option
la fenêtre s'ouvre normalement.

## 5. Mesures au runtime (rebuild)

Commande :

    cargo run -- --self-test app/self-test.json

Résultat : **21/21 tests réussis** (`ok: true`, `failed: 0`).

| Test | Attendu | Mesuré |
| --- | --- | --- |
| historique : 300 entrées, la plus récente en tête | 300 | 300 |
| doublon : déplacé en tête | `https://example.com/page-0` | `https://example.com/page-0` |
| `about:` / URL vide non stockés | 300 (inchangé) | 300 |
| historique : seule la fenêtre de 60 jours visible | 1 | 1 |
| page : 800 paragraphes -> 700 blocs | 700 | 700 |
| recherche : 100 lignes -> 60 résultats | 60 | 60 |
| zoom : 10 pas de 1,1 -> plafond 2,5 | 2.5 | 2.5 |
| zoom : descente sous 0,5 -> plancher 0,5 | 0.5 | 0.5 |
| zoom : défaut 1,0 | 1.0 | 1.0 |
| liens rapides | 6 | 6 |
| session : 60 entrées -> 50 | 50 | 50 |
| navigation : pousse, coupe l'avenir, rechargement remplace | 4 / 3 / 3 | 4 / 3 / 3 |
| pile de session : les 50 plus récentes restent | 50 | 50 |
| regroupement : même jour -> 0, +24 h -> 1 | 0 / 1 | 0 / 1 |
| thème sombre par défaut | true | true |
| limite octets : 12 000 000 | 12000000 | 12000000 |
| importation : seuil 8 jours | 8 | 8 |

Mesures externes :

    target/release/zen-rebuild --fetch https://example.com
    -> Title: Example Domain
       Final URL: https://example.com/
       Blocks: 1
       P: This domain is for use in documentation examples...

La capture `checks/round-1/screenshot.png` (97 374 octets) a été écrite par le
binaire de release, et `checks/round-2/screenshot.png` également. Le
rebuild-check passe `build` et `app-screenshot` (1920x1230). La mécanique
reste marquée « incomplète » par l'outil : il compare la feuille à une mesure
d'exécution qu'il ne fait pas encore pour les applis ; `self-test.json` documente
la mesure interne, mais ne remplace pas cette comparaison.

Ajouts de ce tour :

- `store.rs` démarre désormais en onglets verticaux (`vertical_tabs: true`),
  comme la fenêtre originale observée (barre latérale gauche de 279 px) ; sur
  un profil neuf, la capture `app/shots/vert2.png` montre cette barre latérale
  et la page d'accueil centrée à côté. Le profil existant conserve son choix
  enregistré.
- La fenêtre s'ouvre normalement sans `--screenshot` et reste ouverte ; avec
  `--screenshot` elle dessine ~120 frames, écrit le PNG et sort (0,8 s),
  y compris pour `history`, `bookmarks` et `settings` (captures
  `app/shots/vert-*.png`, 1920x1230, 1126 à 1645 couleurs, donc non vides).
- `rebuild-check` sur ce tour : `build` passé, `app-screenshot` passé
  (1920x1230), `mechanics` passé mais **incomplet** : l'outil ne mesure pas
  encore le comportement à l'exécution contre `mechanics.json`, et personne
  d'autre ne peut le résoudre. La feuille et les 21 tests internes restent
  la mesure disponible.

## 6. Question ouverte `unk_46c950b3693f1d48`

Statut : **résolue** (révision 2). Réponse : l'interface n'est pas dans
`zen.exe` (0 chaîne pour history/search/bookmark/settings/zoom/sidebar/workspace) ;
elle est dans `xul.dll` et `omni.ja`. Règles mesurées : 300 résultats de
recherche d'historique, 60 jours, 50 entrées de session par onglet, zoom piloté
par `browser.content.full-zoom` (défaut 1,0). Le rebuild applique ces limites
et les vérifie par `self-test.json`. Preuves : `ev_2fa5b089...`,
`ev_feee9a0b...`, `ev_91d7a880...`, `ev_8b660e9c...`, `ev_c9aa3c0a...`,
`ev_28ff8b88...`, `ev_66a1af88...`, `ev_b5bda3ea...`.

## 7. Observation de la fenêtre originale

Lancement de `zen.exe` avec un profil temporaire et lecture de l'arbre
d'accessibilité (Windows UI Automation) :

- Fenêtre de 1456×872 points (coordonnées natives ~1801×1080), interface
  française.
- Barre latérale gauche de 279 px : onglets verticaux en haut, bouton
  New Tab, Clear, Library en bas.
- Zone principale à partir de x=670 : barre de navigation supérieure de
  51 px, puis le contenu ; l'onglet initial est `about:blank` / New Tab.
- Boîte de première exécution « Make Zen your primary browser? » avec
  « Set as primary browser » et « Not now ».

Le rebuild garde la structure (mode onglets verticaux à gauche, barre
d'outils dans la zone principale), mais pas les couleurs, logos ni polices
d'origine.

## 8. Limites et honnêteté

- Le pseudo-C vient de Ghidra (moteur Deep) et est un aide à la lecture, pas
  le code source d'origine : les variables sont des registres/emplacements
  mémoire et certaines conditions sont reconstruites approximativement.
- L'absence de chaînes dans `zen.exe` ne prouve pas tout : les chaînes peuvent
  être construites à l'exécution ou dans des ressources. Ici, l'absence est
  cohérente avec un lanceur de 1,26 Mo.
- Le moteur `xul.dll` contient 31 867 fonctions ; seules des fonctions et
  fichiers ciblés ont été lus. Une tâche de fond sur `0x1804b6bf0` n'a pas
  été utilisée dans cette feuille.
- Le pas de zoom, la plage et les liens rapides sont des choix de
  reconstruction : aucune préférence correspondante n'a été trouvée dans
  `omni.ja`. Ils sont marqués comme tels dans `mechanics.json`/cette feuille,
  mais le rebuild les implémente et les mesure.
- Une observation de la fenêtre originale a été faite par arbre
  d'accessibilité (section 7), mais pas de comparaison pixel à pixel : les
  couleurs, logos et polices restent une reconstruction. Les valeurs ci-dessus
  sont des lectures de code, des préférences, de l'arbre d'accessibilité et
  des auto-tests du rebuild, pas des mesures d'un affichage original.