# ACE Search · Origin

[Essayer le moteur](https://ace-browser-rho.vercel.app/search/)

ACE Search utilise un catalogue de sites et de guides. Les entrées externes viennent de la sélection éditoriale `directory.tsv`. Les entrées ACE proviennent des titres et descriptions des pages du site, en six langues. Les rubriques Images, Vidéos et Actualités ouvrent des sites spécialisés. Elles ne contiennent ni fichiers multimédias ni flux de nouvelles en temps réel.

L’application Windows embarque le catalogue. Le site le télécharge uniquement sur les pages de recherche. Les deux utilisent le même classement JavaScript, avec priorité aux titres, au nom de domaine puis à la description. Les traductions d’une même page sont regroupées. Les requêtes tapées dans cette interface restent sur l’appareil. Un clic ouvre le site de destination. Sur le site, un lien comportant `#q=python` préremplit la recherche. Ce fragment peut rester dans l’historique.

## Dans ACE 10.0.0

- Ouvrir `ace://search` ou choisir **ACE Search · local** depuis le sélecteur de moteur. Brave reste le moteur général des nouveaux profils. Les moteurs externes et l’option Brave API sont distincts de la recherche locale.
- Essayer `Python`, `site:python.org`, `ACE Cloud` ou `12 × (5 + 3)`.
- **Synthèse sur le tableau** rassemble jusqu’à cinq titres, extraits et adresses sur une carte privée au profil, partageable volontairement via ACE Live. **Créer une routine** mémorise ces pages et demande confirmation avant leur ouverture.
- Depuis un nouvel onglet, **ACE ONE → Créer un outil de recherche** enregistre un sujet ou un domaine. Les outils, routines et fiches ne sont pas proposés en navigation privée.

## Index de développement

Depuis la racine du dépôt, avec Python 3.12 et SQLite FTS5, construire d’abord le site avec `npm --prefix ace-website/app run build`. La création et la consultation de la base locale ne nécessitent aucun service réseau ni aucune clé.

```powershell
python ACE-Search/indexer.py --build ace-website/app/dist --query Python
python ACE-Search/indexer.py --query météo
```

Une reconstruction remplace le contenu de la base choisie. Utiliser `--db` pour séparer les essais. La recherche SQLite utilise BM25. L’export portable pour le navigateur et le site contient uniquement les métadonnées.

## Exploration facultative

Utiliser uniquement des sites publics dont on est propriétaire ou pour lesquels on a l’autorisation. L’exploration est désactivée par défaut. Chaque option `--allow` indique explicitement une page de départ. Le programme reste sur cette origine HTTPS, refuse les redirections et les adresses non publiques, consulte `robots.txt` et respecte les restrictions des pages. Un échec de lecture des règles interrompt l’exploration, sauf en cas de fichier absent (404). La limite est de dix URL par origine par défaut et de cent au maximum. Aucun serveur de collecte ne tourne en continu.

```powershell
python -m pip install -r ACE-Search/requirements.txt
python ACE-Search/test_indexer.py
python ACE-Search/indexer.py --db ACE-Search/test.sqlite --build ace-website/app/dist --allow https://ace-browser-rho.vercel.app/ --limit 3
```

Garder les bases de travail hors du dépôt. Avant publication, contrôler les droits et le contenu des métadonnées exportées. Pour reconstruire la sélection publique, exécuter la commande ci-dessous, puis reconstruire l’application et le site. L’export est intégré au binaire à la compilation.

```powershell
python ACE-Search/indexer.py --build ace-website/app/dist --export ace-website/app/public/origin/catalog.js
```
