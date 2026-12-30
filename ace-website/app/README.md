# Site d’ACE

Le site statique utilise Astro. Les onze pages françaises sont à la racine et leurs versions anglaises sous `/en/`.

## Développement

Dans `ace-website/app`, exécuter `npm ci`, puis `npm run dev`. Les textes sont dans `src/components/`, les routes et les informations de version dans `src/data/siteContent.ts` et les styles dans `src/styles/global.css`.

## Vérification et publication

- `npm test` construit le site et vérifie les métadonnées, les liens internes et les téléchargements dans les deux langues.
- `npm run preview` sert la dernière compilation en local.
- Pour publier, définir la variable d’environnement `SITE_URL` avec l’adresse HTTPS publique du site, puis lancer `npm test`. Astro utilise cette adresse pour les liens canoniques, les variantes linguistiques et l’image de partage.
- Héberger le contenu de `dist/` à la racine du domaine. Les liens et les ressources utilisent des chemins absolus à partir de la racine.

## Version Windows

Depuis `ACE/app`, produire les binaires et le manifeste signé avec `tools/package.ps1` puis exécuter `tools/stage-site.ps1`. Les étapes détaillées figurent dans le [guide de publication](../../README.md#publier-une-version-windows).

Le site vérifie la signature de `public/downloads/update.json` avec la clé publique de `src/data/update-public.txt`. La version, la taille et les empreintes des deux fichiers doivent correspondre au manifeste signé et à `SHA256.txt`. Mettre à jour les notes de version dans `src/components/Site.astro` avant publication.
