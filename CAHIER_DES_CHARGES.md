# Cahier des Charges — browser (C++20)

## 1. Vision et Objectif
Créer **browser**, un navigateur web natif Windows rapide, léger et moderne en **C++20**, offrant une expérience complète (HTML5, CSS3, JavaScript moderne, vidéo/YouTube, WebGL) grâce au moteur **Microsoft Edge WebView2** tout en gardant une interface native Win32 réactive, un thème sombre intégré et des fonctionnalités avancées de confidentialité.

---

## 2. Architecture Technique

| Composant | Technologie choisie | Rôle |
| :--- | :--- | :--- |
| **Langage** | C++20 (`UNICODE`, `PerMonitorV2` DPI) | Performance native, gestion mémoire sûre (`ComPtr`, `std::unique_ptr`). |
| **Moteur de rendu web** | Microsoft Edge WebView2 (`158.0.4370.45` détecté) | Rendu Chromium complet sans embarquer 15 Go de binaires. |
| **Interface graphique (UI)** | Win32 API + DWM Dark Mode | Fenêtre native ultra-légère, barre d'onglets personnalisée, barre d'outils. |
| **Build System** | CMake (version `4.4.4` installée) | Configuration automatisée + téléchargement du SDK NuGet WebView2. |
| **Persistance locale** | Fichiers TSV dans `%LOCALAPPDATA%\NovaBrowser` | Sauvegarde des favoris, de l'historique et du profil WebView2. |

### Structure actuelle du projet
- [CMakeLists.txt](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/CMakeLists.txt) : Configuration CMake + récupération automatique du SDK WebView2.
- [src/main.cpp](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/src/main.cpp) : Point d'entrée `wWinMain`, boucle de messages et gestion des raccourcis clavier.
- [src/BrowserWindow.hpp](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/src/BrowserWindow.hpp) & [src/BrowserWindow.cpp](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/src/BrowserWindow.cpp) : Fenêtre principale, barre d'onglets, barre d'adresse, boutons et menus.
- [src/TabManager.hpp](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/src/TabManager.hpp) & [src/TabManager.cpp](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/src/TabManager.cpp) : Gestion multi-onglets, navigation, zoom, mode privé, page d'accueil.
- [src/AdBlocker.hpp](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/src/AdBlocker.hpp) & [src/AdBlocker.cpp](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/src/AdBlocker.cpp) : Filtre réseau natif sur les requêtes WebView2.
- [src/Storage.hpp](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/src/Storage.hpp) & [src/Storage.cpp](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/src/Storage.cpp) : Sauvegarde et chargement des favoris et de l'historique.
- [src/Theme.hpp](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/src/Theme.hpp) & [src/Theme.cpp](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/src/Theme.cpp) : Moteur de thèmes personnalisables, dispositions (onglets en haut/à gauche, mode compact) et persistance dans `theme.ini`.
- [src/DesignTokens.hpp](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/src/DesignTokens.hpp) : Source unique des couleurs sémantiques des six thèmes, de la marque, de la typographie, des espacements, des rayons et des durées d’animation.
- [tools/check_theme_contrast.py](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/tools/check_theme_contrast.py) : Vérifie les seuils de contraste WCAG AA des palettes ; lancer avec `python tools\check_theme_contrast.py`.
- [tools/benchmark_browser.py](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/tools/benchmark_browser.py) : Mesure le baseline Windows dans un profil temporaire isolé ; rapport enregistré dans `tools\benchmark_baseline.json`. Lancer avec `python tools\benchmark_browser.py` (le scénario d’inactivité dure un peu plus de 5 minutes).
- [src/ComHelpers.hpp](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/src/ComHelpers.hpp) : Utilitaires COM portables (`ComPtr`, `MakeCallback`).
- [src/app.manifest](file:///c:/Users/an06s/OneDrive/Desktop/BROWSER/src/app.manifest) : Support DPI haute résolution (`PerMonitorV2`).

---

## 3. Spécifications Fonctionnelles (Version 1 — Implémentée)

1. **Navigation & Barre d'adresse intelligente**
   - Boutons `Précédent` (`←`), `Suivant` (`→`), `Actualiser / Stop` (`↻` / `✕`), `Accueil` (`⌂`), `Mode Lecture` (`📖`), `Fire Button` (`🔥`).
   - Détection automatique : URL directe (`https://...` ajouté si besoin) ou recherche web (DuckDuckGo).
   - **Autocomplétion instantanée** en mémoire sur les **onglets ouverts** (bascule directe), les **favoris** et l'**historique**.
   - **Bangs rapides** : `g <requête>` (Google), `yt <requête>` (YouTube), `w <requête>` (Wikipédia), `gh <requête>` (GitHub), `ddg <requête>` (DuckDuckGo).
   - **Nettoyage d'URL** automatique (`utm_*`, `fbclid`, `gclid`, `mc_cid`, `mc_eid`, `igshid`).
   - **Suivi des téléchargements** natif via `ICoreWebView2_4::add_DownloadStarting`.
   - Page d'accueil intégrée en thème sombre avec barre de recherche et raccourcis rapides.
2. **Gestion Multi-Onglets & Basse RAM (2 niveaux)**
   - Création (`+` ou `Ctrl+T`), fermeture (`×`, clic molette ou `Ctrl+W`), changement d'onglet (`Ctrl+Tab`).
   - Ouverture des liens `target="_blank"` directement dans un nouvel onglet du navigateur.
   - **Niveau 1 — Tab Sleeping (`💤`)** après 30s d'inactivité (`TrySuspend` / `Resume` via `ICoreWebView2_3`).
   - **Niveau 2 — Cold Tabs (`❄`)** après 5 min d'inactivité : déchargement complet du contrôleur (**0 Mo de RAM**), réveil au clic.
   - **Flags Chromium basse RAM** (`--process-per-site`, `--renderer-process-limit=2`, `--enable-low-end-device-mode`, `--disable-background-networking`).
3. **UI Personnalisable (`Apparence & UI`)**
   - 6 thèmes intégrés : **Sombre**, **OLED Midnight**, **Nord**, **Dracula**, **Cyberpunk**, **Clair**.
   - **Onglets horizontaux (haut)** ou **Onglets verticaux (gauche)** façon Arc/Zen en 1 clic.
   - **Barre de favoris rapide** (`Ctrl+Shift+B`) et **Mode compact**.
   - Personnalisation complète (couleurs hexadécimales, police `font_name`, taille `font_size`, largeur `sidebar_width`) dans `%LOCALAPPDATA%\NovaBrowser\theme.ini` avec rechargement à chaud.
   - Les palettes natives et les styles de l’accueil/du mode lecture utilisent les tokens de `DesignTokens.hpp`. Les anciennes clés de couleur de `theme.ini` restent lues et écrites.
3. **Bloqueur de Publicités & Traqueurs (AdBlocker)**
   - Interception des requêtes réseau via `WebResourceRequested` avant leur chargement.
   - Bouton ON/OFF avec compteur en temps réel (`🛡 N`).
4. **Mode Navigation Privée**
   - Onglets isolés (`🕵` ou `Ctrl+Shift+N`) via `IsInPrivateModeEnabled`, sans écriture dans l'historique local.
5. **Favoris & Historique**
   - Ajout/retrait rapide via l'étoile (`☆` / `★`).
   - Menu déroulant (`☰`) donnant accès aux favoris, aux 25 dernières pages visitées et à l'effacement de l'historique.
6. **Raccourcis clavier & Outils avancés**
   - `Ctrl+L` (barre d'adresse), `Ctrl+R` / `F5` (actualiser), `Ctrl++` / `Ctrl+-` / `Ctrl+0` (zoom), `F12` (DevTools Chromium).

---

## 4. Points à Discuter / Évolutions V2

Voici les axes d'amélioration sur lesquels nous pouvons décider ensemble :
1. **Interface & Design (UI/UX)** :
   - Garder la barre d'onglets en haut ou ajouter un mode **onglets verticaux** (type Arc / Edge) ?
   - Passer le rendu de la barre d'outils en **Direct2D / WinUI 3** pour des animations fluides, icônes vectorielles et coins arrondis ?
2. **Fonctionnalités avancées** :
   - **Gestionnaire de téléchargements** (barre de progression en bas + dossier de destination).
   - **Moteur de recherche configurable** (Google, DuckDuckGo, Bing, Brave Search, Ecosia).
   - **Listes de blocage EasyList** téléchargeables/mises à jour automatiquement pour l'AdBlocker.
   - **Barre de favoris permanente** sous la barre d'adresse.
   - **Multi-profils** (Travail, Perso, Gaming) avec sessions séparées.
3. **Sécurité & Vie privée** :
   - Forçage HTTPS automatique (HTTPS-Only mode).
   - Nettoyage automatique des cookies/cache à la fermeture.

---

## 5. Prérequis pour Compiler & Tester

Lors de l'analyse de votre machine, **CMake** (`4.4.4`) et **WebView2 Runtime** (`158.0.4370.45`) sont déjà installés, mais **aucun compilateur C++ (`cl.exe`, `g++`, `clang++`) n'est encore présent**.

### Option recommandée : Installer Visual Studio Build Tools (MSVC)
Exécuter dans PowerShell :
```powershell
winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

### Commandes de compilation (une fois le compilateur installé)
```powershell
cmake -B build -A x64
cmake --build build --config Release
.\build\Release\browser.exe
```
