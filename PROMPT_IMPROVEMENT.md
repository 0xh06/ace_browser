# Prompt d'Amélioration pour le Navigateur "browser"

## Contexte du Projet

**browser** est un navigateur de bureau Windows natif (C++17/Win32) utilisant **Microsoft Edge WebView2** comme moteur de rendu (Chromium). L'architecture suit un modèle mono-fenêtre avec gestion d'onglets intégrée, thémage personnalisé, blocage de publicités, et surveillance de performance temps-réel.

### Stack Technique
- **Langage** : C++17 (MSVC)
- **UI** : Win32 API pur (pas de framework Qt/WTL/MFC) — dessin personnalisé DPI-aware
- **Moteur** : WebView2 (Chromium Evergreen)
- **Build** : CMake + vcpkg (dépendances : WebView2 SDK, nlohmann/json)
- **Stockage** : JSON fichiers locaux (bookmarks, history, sessions, settings)

### Composants Principaux

| Fichier | Responsabilité |
|---------|---------------|
| `main.cpp` | Point d'entrée, parsing `--user-data-dir`, boucle de messages |
| `BrowserWindow.cpp/hpp` | Fenêtre principale, procédures de fenêtre (main, settings, performance), thémage, raccourcis, UI onglets/barre d'adresse/find bar, onglets settings (General/Appearance/Privacy/Downloads/About), moniteur CPU/RAM temps-réel |
| `TabManager.cpp/hpp` | Cycle de vie onglets, split view, onglets privés, suspension/déchargement mémoire, navigation, reader mode, find-in-page, téléchargements, historical new-tab page |
| `AdBlocker.cpp/hpp` | Blocage par listes d'hôtes (StevenBlack), mise à jour automatique, stats |
| `Theme.cpp/hpp` | 6 thèmes preset (System, Light, Dark, Nord, Dracula, Tokyo Night), tokens CSS, persistance |
| `Storage.cpp/hpp` | Bookmarks, history, sessions, settings JSON |

### Fonctionnalités Existantes
- ✅ Onglets + split view (2 panneaux)
- ✅ Navigation privée (InPrivate WebView2)
- ✅ Thèmes (6 presets + tokens CSS injectés dans new-tab page & reader mode)
- ✅ Blocage publicités/trackers (listes hôtes, mise à jour auto)
- ✅ Page Nouvel Onglet personnalisée (recherche DuckDuckGo, sites récents, bouton personnaliser)
- ✅ Barre d'adresse avec suggestions (history/bookmarks), bangs de recherche (`g`, `yt`, `w`, `gh`, `ddg`)
- ✅ Find-in-page, Reader mode, Zoom
- ✅ Raccourcis clavier complets (Ctrl+T/W/L/F/Tab/Shift+Tab/1-9/N/T/R/B/D/K/J/H/Y/etc.)
- ✅ Fenêtre Settings avec recherche/filtre temps-réel
- ✅ Moniteur performance (RAM process + CPU history graph)
- ✅ Gestion téléchargements (progression, state)
- ✅ Suspension onglets inactifs (TrySuspend) + déchargement mémoire
- ✅ Réouverture onglet fermé (Ctrl+Shift+T)
- ✅ Nettoyage données navigation
- ✅ DPI-aware custom drawing (icônes SVG→path, boutons, onglets, scrollbars)

---

## Prompt pour Amélioration Assistée par IA

> **Utilisez ce prompt comme base pour demander des améliorations à un assistant IA (Claude, GPT, etc.). Adaptez les sections selon vos priorités.**

---

### 🎯 Prompt Principal (Copier-Coller)

```
Je développe "browser", un navigateur Windows natif en C++17/Win32 utilisant WebView2 (Chromium).
Architecture : mono-fenêtre, onglets + split view, thémage CSS token-based (6 thèmes), ad-blocking host-based,
settings UI complète, performance monitoring temps-réel, stockage JSON local.

Fichiers clés : main.cpp, BrowserWindow.cpp/hpp (2570 lignes), TabManager.cpp/hpp, AdBlocker.cpp/hpp,
Theme.cpp/hpp, Storage.cpp/hpp.

**Objectif** : Améliorer le navigateur de manière incrémentale. Pour chaque session, proposez **une** amélioration
concrète (code + explications) dans l'ordre de priorité ci-dessous. Réspectez le style existant :
- Win32 pur, pas de framework UI externe
- RAII, smart pointers (ComPtr, unique_ptr), callbacks std::function
- Dessin custom DPI-aware (GDI/D2D), pas de XAML
- Tokens CSS pour thémage ({{token}} remplacé à la volée)
- Pas d'exceptions, HRESULT pour erreurs COM
- Commentaires minimaux, code auto-documenté

---

### 📋 BACKLOG PRIORISÉ (à traiter un par un)

#### 🔴 PRIORITÉ HAUTE — Fondations & Qualité

1. **Tests unitaires & CI/CD**
   - Ajouter Catch2 ou doctest pour TabManager, AdBlocker, Theme, Storage, URL normalization
   - GitHub Actions : build MSVC x64, run tests, static analysis (clang-tidy/cppcheck)
   - Code coverage minimal 60% sur logique métier (non-UI)

2. **Gestion d'erreurs robuste & Logging**
   - Remplacer MessageBox d'erreur par système de notifications in-app (toast/banner)
   - Logging structuré (spdlog) vers fichier + OutputDebugString, niveaux Debug/Info/Warn/Error
   - Crash reporting basique (minidump + upload optionnel)

3. **Profil mémoire & Optimisations WebView2**
   - Audit flags Chromium actuels (`--process-per-site --renderer-process-limit=2 --enable-low-end-device-mode`)
   - Ajouter `--disable-gpu-compositing` optionnel, `--mem-pressure-gc-threshold`
   - Implémenter `ICoreWebView2MemoryUsageTargetLevel` pour pression mémoire
   - Mesurer RSS/WS avant/après suspension onglets

4. **Accessibilité (a11y)**
   - ARIA labels sur tous contrôles custom (onglets, boutons, find bar, settings)
   - Support Narrator/UIA pour tree view onglets, address bar, settings panels
   - Focus visible cohérent (outline accent), ordre de tab logique
   - Respect `prefers-reduced-motion` (déjà dans CSS new-tab, étendre aux animations Win32)

#### 🟠 PRIORITÉ MOYENNE — Fonctionnalités Utilisateur

5. **Groupes d'onglets / Workspaces**
   - UI : barre latérale ou zone au-dessus onglets pour groupes nommés (couleur + icône)
   - Persistance dans Storage (session + workspace.json)
   - Raccourcis : Ctrl+Shift+G (nouveau groupe), Ctrl+Alt+1-9 (basculer groupe)
   - Drag-drop onglets entre groupes

6. **Gestionnaire de mots de passe basique**
   - Détection formulaires login via `AddScriptToExecuteOnDocumentCreated`
   - Stockage chiffré (DPAPI `CryptProtectData`) dans `Storage`
   - UI dans Settings > Privacy > Mots de passe enregistrés
   - Auto-remplissage (postMessage vers page)

7. **Command Palette (Ctrl+Shift+P / F1)**
   - Recherche fuzzy actions : onglets, settings, bookmarks, history, extensions futures
   - Architecture extensible : `std::vector<Command>` avec callback + mots-clés
   - UI overlay centré, navigation clavier, exécution Enter

8. **Side Panel (Ctrl+Shift+B / B)**
   - Conteneur latéral redimensionnable (bookmarks, history, downloads, reading list, AI chat futur)
   - Onglets dans le panel, persistance largeur
   - API pour ajouter panneaux personnalisés

9. **Vertical Tabs (Optionnel)**
   - Mode latéral gauche (comme Edge), toggle dans Settings > Appearance
   - Réutiliser TabManager, nouveau layout dans BrowserWindow
   - Compacité : favicon + titre tronqué, tooltip complet au survol

10. **Meilleur Download Manager**
    - Fenêtre dédiée (Ctrl+J) avec liste persistante, filtres, recherche
    - Pause/reprise/annulation via `ICoreWebView2DownloadOperation`
    - Dossier par défaut configurable, "Ouvrir dossier" context menu

11. **Reading List / "Lire plus tard"**
    - Ajout via menu contextuel / raccourci (Ctrl+Shift+S)
    - Stockage local + sync futur, lecture offline (lecteur mode auto)
    - UI dans side panel

12. **Traduction intégrée**
    - Détection langue page (`navigator.language` + heuristique)
    - Appel API locale (Windows Translator) ou cloud (optionnel, opt-in)
    - Barre d'infobulle non-intrusive, raccourci Ctrl+Shift+T

13. **Picture-in-Picture vidéo**
    - Détection `<video>` via script injection
    - Bouton PiP overlay + raccourci Ctrl+Shift+P
    - Fenêtre always-on-top, redimensionnable

#### 🟢 PRIORITÉ BASSE — Expérience & Différenciation

14. **Système d'Extensions (MVP)**
    - Manifest V3-like : `manifest.json` + background/content scripts
    - API limitées : tabs, storage, webRequest (blocking), scripting
    - Isolation processus : WebView2 par extension (ou même processus, sandbox JS)
    - Store local (dossier `Extensions`), chargement développeur

15. **Sync Cloud (Optionnel, Opt-in)**
    - Chiffrement côté client (age/rage ou libsodium)
    - Backend : Firebase / Supabase / self-hosted WebDAV
    - Sync : bookmarks, history, sessions, settings, passwords, extensions

16. **DevTools Améliorés**
    - Raccourci F12 ouvre DevTools WebView2 natif
    - Panel "browser" custom : onglets actifs, mémoire par onglet, ad-block stats, network log
    - Console injectée dans page pour logs `browser.*`

17. **AI Assistant Sidebar (Expérimental)**
    - Intégration API locale (Ollama/LM Studio) ou cloud (opt-in)
    - Contexte : page courante, sélection, onglets ouverts
    - Actions : résumer, expliquer, coder, chercher

18. **Performances Avancées**
    - Back/forward cache (bfcache) via WebView2
    - Prerendering liens probables (hover > 200ms)
    - Lazy-loading images via script injection (IntersectionObserver)
    - Benchmark suite automatisée (navigation, tab switch, memory)

19. **Internationalisation (i18n)**
    - Extraire toutes chaînes UI vers `.json` par locale
    - Support RTL, fallback anglais
    - Outils : `msgfmt` / custom extractor

20. **Package & Distribution**
    - MSIX packaging (Microsoft Store + sideload)
    - Auto-update via WebView2 Bootstrapper + GitHub Releases
    - Signature code (certificat EV), SmartScreen reputation

---

### 🛠️ CONTRAINTES TECHNIQUES À RESPECTER

| Contrainte | Détail |
|------------|--------|
| **Pas de exceptions** | Utiliser `HRESULT` / `std::expected` (C++23) / `bool` + out-param |
| **Win32 pur** | Pas de MFC, WTL, Qt, WinUI, XAML. GDI/D2D seulement. |
| **DPI-aware** | `SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2)` déjà fait. Tout dessin doit scaler. |
| **Thémage tokens** | Nouvelles surfaces UI → utiliser `ThemeTokens` + `ApplyColorTokens` + CSS variables. |
| **WebView2 async** | Tous callbacks COM → `MakeCallback` + `weak_ptr` lifetime. |
| **Stockage JSON** | `nlohmann::json`, atomic write (temp + rename), schema versioning. |
| **Raccourcis** | Centralisés dans `BrowserWindow::HandleShortcut` + `TabManager` pour actions onglet. |
| **Private tabs** | Isolation profil WebView2 (ICoreWebView2Environment10::CreateCoreWebView2ControllerWithOptions). |
| **Performance** | Éviter allocations dans boucles chaudes (WM_PAINT, WM_TIMER, ResizeActiveTab). |

---

### 📝 FORMAT DE RÉPONSE ATTENDU

Pour chaque amélioration demandée, fournissez :

1. **Analyse** : Pourquoi cette amélioration, impact utilisateur/technique
2. **Fichiers modifiés** : Liste précise (ex: `BrowserWindow.cpp:1200-1350`, `TabManager.hpp`)
3. **Code complet** : Implémentation compilable, style projet respecté
4. **Tests** : Cas de test unitaires (Catch2) + scénarios manuels
5. **Risques/Régressions** : Points d'attention, migrations données si breaking change
6. **Suivant suggéré** : Prochaine amélioration logique dans le backlog

---

### 🚀 DÉMARRAGE

**Première tâche recommandée** : **Tests unitaires + CI/CD** (fondation pour tout le reste).
Commencez par configurer Catch2, écrire tests pour `TabManager::NormalizeInputToUrl`, `AdBlocker::ShouldBlock`, `Theme::Current`, `Storage::LoadSession`, `TabManager::StripTrackingParams`.

---

### 💡 CONSEILS POUR L'IA

- **Lisez d'abord** les fichiers concernés avant de proposer du code (style, patterns, types)
- **Un fichier à la fois** pour les grosses modifications (évite les conflits)
- **Compilez mentalement** : vérifiez includes, namespaces (`nova::`), lifetime COM
- **Pas de sur-ingénierie** : YAGNI, une PR = une feature testable
- **Respectez l'existant** : ne refactorisez que si nécessaire pour la feature
- **Français OK** : code commentaires en français, variables anglaises (style projet mixte)

---

## 📜 HISTORIQUE / CHANGELOG

### 2026-11-28 — Création du prompt d'amélioration
**Session initiale** : Exploration complète du codebase + rédaction du prompt structuré.

**Ce qui a été fait :**
- ✅ Lecture et analyse de tous les fichiers sources (`main.cpp`, `BrowserWindow.cpp/hpp`, `TabManager.cpp/hpp`, `AdBlocker.cpp/hpp`, `Theme.cpp/hpp`, `Storage.cpp/hpp`)
- ✅ Documentation de l'architecture complète (stack, composants, fonctionnalités existantes)
- ✅ Création du backlog priorisé (20 items sur 3 niveaux : Haute/Moyenne/Basse)
- ✅ Définition des contraintes techniques strictes à respecter
- ✅ Format de réponse standardisé pour les futures sessions IA
- ✅ Identification de la première tâche : Tests unitaires + CI/CD

**Fichier créé :** `PROMPT_IMPROVEMENT.md` à la racine du projet

**Prochaine étape recommandée** : Implémenter les tests unitaires (Catch2) + GitHub Actions CI/CD pour valider la base avant d'ajouter des features.