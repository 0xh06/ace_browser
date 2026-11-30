# browser — prototype Electron

Cette version reste un prototype parallèle; elle ne remplace pas le produit natif. Pour le navigateur Windows actuel, la cible recommandée est le projet C++20/Win32/WebView2 à la racine, déjà doté des onglets, du mode privé, du bloqueur, de l’historique, des favoris, de la vue scindée et de la mise en veille. Le CMake racine reste donc le point d’entrée de production. Aucun fichier Electron n’est supprimé ici.

## Architecture

```text
electron/
├── src/
│   ├── main/
│   │   ├── index.ts          # Fenêtres, browser://, sessions et IPC validé
│   │   ├── browser-host.ts   # Onglets WebContentsView, navigation, téléchargements
│   │   ├── navigation.ts     # Résolution URL/recherche
│   │   └── store.ts          # JSON versionné et coffre safeStorage
│   ├── preload/
│   │   └── index.ts          # API contextBridge limitée aux pages browser://
│   ├── renderer/
│   │   ├── App.tsx           # Barre du navigateur et pages internes React
│   │   ├── styles.css        # Tokens sémantiques et styles clair/sombre
│   │   └── index.html
│   └── shared/
│       ├── contracts.ts     # Contrats typés Main/Preload/Renderer
│       ├── routes.ts        # Allowlist des pages internes
│       └── translations.ts  # Libellés français
├── electron.vite.config.ts
└── package.json
```

### Routes internes

| Route | Contenu |
| --- | --- |
| `browser://newtab` | Recherche et raccourcis issus de l’historique local |
| `browser://history` | Recherche et suppression de l’historique |
| `browser://downloads` | Progression, pause, reprise, ouverture des téléchargements |
| `browser://bookmarks` | Ajout, ouverture et suppression des favoris |
| `browser://passwords` | Gestion des identifiants chiffrés par le système |
| `browser://extensions` | Chargement local, activation et retrait d’extensions |
| `browser://settings` | Apparence, accueil, moteur, confidentialité |

`browser://shell` est l’interface de chrome (onglets, barre d’adresse et menu), pas une page utilisateur.

## Démarrer et vérifier

Depuis `electron/` :

```powershell
npm install
npm run dev
npm run typecheck
npm test
npm run build
npm run package:win
```

Le paquet Windows non installé est créé dans `release/win-unpacked/browser.exe`. Le build n’est pas signé; Windows peut afficher un avertissement pour un binaire local non signé.

## Données et limites de sécurité

- Les données sont stockées dans `browser-data.json` sous `app.getPath('userData')`; le schéma est versionné (`version: 1`) et les écritures sont atomiques.
- Les mots de passe utilisent `safeStorage`. Si le chiffrement système est indisponible, l’enregistrement échoue au lieu d’écrire en clair.
- `contextIsolation` est activé, `nodeIntegration` désactivé et les API du preload ne sont exposées qu’aux hôtes `browser://` autorisés.
- Les requêtes IPC contrôlent l’origine, le frame principal, la fenêtre propriétaire et les types d’arguments. Les permissions web sont refusées par défaut.
- Chaque fenêtre privée utilise une partition non persistante; son historique, ses suggestions d’historique et ses téléchargements ne sont pas écrits dans le store.
- Les extensions unpacked sont chargées uniquement après sélection explicite d’un dossier local. N’ajoutez que des extensions de confiance.
- Ce prototype ne comprend pas encore de bloqueur de publicité/traqueurs, de synchronisation, de restauration des onglets fermés ni de signature de publication.
