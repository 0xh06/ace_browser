# ACE Web 10.0.0

Le site Astro sert vingt et une pages par langue et l’atelier francophone `/creator/`. Le français utilise la racine, les autres langues les préfixes `/en/`, `/es/`, `/de/`, `/pt/` et `/ar/`. Les guides historiques et les notes détaillées restent disponibles intégralement en français et en anglais. Les nouvelles langues en proposent des résumés. La version du site évolue indépendamment de la version du navigateur.

## Développement

Depuis `ace-website/app`, lancer `npm ci` puis `npm run dev`. Les traductions sont dans `src/data/words.ts`, `src/data/pages.ts` et les composants. Respecter l’ordre français, anglais, espagnol, allemand, portugais, arabe. La liste des routes est dans `src/data/siteContent.ts`.

La démo Continuity simule le transfert de lecture localement. Le site conserve la langue, le mode clair ou sombre, le thème de démonstration et les favoris dans le stockage local. La page Confidentialité permet de les effacer. La page Statut vérifie depuis le navigateur les réponses HTTP du site et des fichiers Windows.

Le tableau de bord **Mon espace** utilise un [relais ACE Cloud configuré par le propriétaire](../../ACE-Cloud/README.md#tableau-de-bord-ace-web). Aucun service central de comptes n’est nécessaire. Les changements sont vérifiés toutes les 30 secondes quand l’onglet est visible.

## Vérification et publication

- `npm test` construit le site et vérifie les 126 pages localisées, les métadonnées, les liens internes et les téléchargements.
- Pour le test facultatif sous Chromium avec Node.js 24, installer Playwright avec `python -m pip install playwright` puis `python -m playwright install chromium`. Après compilation, exécuter `python tests/browser.py`. Le test utilise deux profils et un relais éphémère en mémoire. Il couvre aussi le menu mobile arabe, ACE Search, Continuity et Studio. Exécuter aussi `python -B tests/one.py` pour Creator, les présentations et un appel WebRTC à deux profils simulés.
- `npm run preview` sert la dernière compilation en local.
- La production utilise `https://ace-browser-rho.vercel.app`. Pour un autre domaine, définir `SITE_URL` avant compilation et mettre à jour `public/robots.txt`. Publier le contenu de `dist/` à la racine.

## Version Windows

Depuis `ACE/app`, produire les binaires et le manifeste signé avec `tools/package.ps1` puis exécuter `tools/stage-site.ps1`. Les étapes détaillées figurent dans le [guide de publication](../../README.md#publier-une-version-windows).

Le site vérifie la signature de `public/downloads/update.json` avec la clé publique de `src/data/update-public.txt`. La version, la taille et les empreintes des deux fichiers doivent correspondre au manifeste signé et à `SHA256.txt`. Mettre à jour les notes de version dans `src/components/Site.astro` avant publication.
