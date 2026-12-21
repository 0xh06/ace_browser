# Site d’ACE

Le site statique utilise Astro. Les sept pages françaises sont à la racine et leurs versions anglaises sous `/en/`.

## Développement

Dans `ace-website/app`, exécuter `npm ci`, puis `npm run dev`. Les textes sont dans `src/components/`, les routes et les informations de version dans `src/data/siteContent.ts` et les styles dans `src/styles/global.css`.

## Vérification et publication

- `npm test` construit le site et vérifie les métadonnées, les liens internes et les téléchargements dans les deux langues.
- `npm run preview` sert la dernière compilation en local.
- Pour publier, définir la variable d’environnement `SITE_URL` avec l’adresse HTTPS publique du site, puis lancer `npm test`. Astro utilise cette adresse pour les liens canoniques, les variantes linguistiques et l’image de partage.
- Héberger le contenu de `dist/` à la racine du domaine. Les liens et les ressources utilisent des chemins absolus à partir de la racine.

## Version Windows

Déposer l’installateur `ACE-X.Y.Z-x64.msi` et le fichier autonome `ACE.exe` dans `public/downloads/`. Mettre à jour `SHA256.txt` avec une ligne par fichier, composée de l’empreinte hexadécimale, de deux espaces et du nom de fichier. Retirer les anciens fichiers qui ne doivent plus être publiés. Astro copie tout le dossier public.

Le site sélectionne la version la plus récente de l’installateur présente dans le dossier et le manifeste. Il vérifie les empreintes des deux fichiers lors de la compilation. Mettre à jour les notes de version dans `src/components/Site.astro` avant publication.
