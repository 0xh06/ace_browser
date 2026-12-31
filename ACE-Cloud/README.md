# ACE Cloud et compagnon web 5.0.0

Ce relais facultatif permet de relier plusieurs installations d’ACE et des compagnons web dans un même groupe. Il utilise Node.js 24 et SQLite. Il fonctionne indépendamment du site Astro. Aucun serveur public et aucun compte préconfiguré ne sont fournis.

## Essai sur un seul PC

Depuis ce dossier dans PowerShell, lance le relais au premier plan.

```powershell
node server.mjs
```

Dans un second terminal, toujours depuis ce dossier, crée un groupe.

```powershell
node server.mjs --create
```

Le terminal affiche une invitation privée à usage unique valable dix minutes. Dans ACE, ouvre **Ctrl+K → ACE Cloud**, saisis un nom d’appareil, colle le lien et confirme. L’invitation devient inutilisable après la première liaison. Ne la publie pas. Relancer la commande de création génère un autre groupe.

Dans ce mode, l’adresse de bouclage ne fonctionne que sur ce PC. Pour essayer le compagnon sur le même ordinateur, génère une invitation supplémentaire depuis ACE Cloud et ouvre son lien dans un autre profil de navigateur. Le premier appareil est propriétaire du groupe. Conserve son profil. Crée un lien de récupération avant de déconnecter le propriétaire.

## Accès depuis un téléphone

Héberge le relais sur une machine de confiance. Le processus écoute uniquement sur 127.0.0.1. Configure un proxy HTTPS avec un certificat valide et une origine dédiée qui transmet la racine du site et `/api` au relais. Prévois une limite de corps HTTP d’au moins 5,6 Mo et évite de journaliser les autorisations et le contenu des requêtes. Ne publie jamais le fichier SQLite. Définis les mêmes variables dans les deux terminaux avant le lancement et la création du groupe.

```powershell
$env:ACE_ORIGIN = 'https://cloud.example.org'
$env:PORT = '3981'
$env:ACE_DB = Join-Path $HOME 'ace-cloud.sqlite'
```

Remplace le domaine d’exemple par celui du relais. L’origine sert à construire le lien d’invitation. Elle ne configure pas le proxy. Le propriétaire peut ensuite choisir **Associer un appareil par QR code**. Sur Android, scanne le code, vérifie le domaine et choisis un nom. Ouvre le menu de ton navigateur pour ajouter le compagnon à l’accueil si cette option est proposée. Le compagnon fonctionne dans un navigateur ou dans les [applications de test](../ACE-Mobile/README.md).

## Échanges et conservation

- **Liens** affiche les 50 derniers liens du groupe.
- **Live** partage les notes et les liens d’Infinity, jusqu’à 40 cartes. Le téléphone peut ajouter une note. La vue vérifie les changements toutes les cinq secondes dans le compagnon ouvert et toutes les douze secondes sur Windows. Sur Windows, importer ajoute les cartes inconnues. Publier remplace le tableau partagé après confirmation. Une version obsolète est refusée. Actualise avant de réessayer.
- **Copies** conserve la dernière copie par appareil et les trois versions précédentes. Les réglages sélectionnés, notes, favoris, projets et sessions enregistrées sont partagés avec tout le groupe. L’envoi périodique toutes les cinq minutes est facultatif et la fusion reste manuelle. La taille limite d’une copie est de 4 Mo avant chiffrement.
- Le serveur conserve les noms des appareils, dates, versions et contenus chiffrés. Les clés sont partagées entre membres du groupe. Le PC conserve ses accès via DPAPI dans le profil Windows. Le compagnon utilise le stockage local de son origine. Le serveur fournit aussi le code du compagnon, il doit donc être digne de confiance.
- Révoquer un appareil supprime son accès au relais et ses copies sur le serveur. Les données déjà reçues et la clé de groupe restent sur l’appareil. Crée un nouveau groupe pour changer de clé. Les liens et les cartes déjà partagés restent dans le groupe.
- Cette version s’adresse aux petits groupes de confiance. Elle ne fournit ni hébergement géré ni modération publique. Sauvegarde la base hors ligne avant toute migration.

## Continuity et récupération

**Liens** et **Continuity** partagent le même historique de 50 entrées. Le compagnon conserve une copie chiffrée locale des liens et de Live pour une lecture hors connexion après un premier chargement. **Transfert** remplace le dernier texte ou fichier du groupe. Un retrait d’appareil ne supprime pas ce contenu partagé. Les invitations et la gestion des appareils se trouvent dans **Appareils**.

Le lien de récupération contient la clé du groupe et un secret à usage unique. Il permet de reprendre le rôle et les copies de cet appareil, y compris le rôle de propriétaire. Conserve-le hors ligne, hors du groupe, et ne l’envoie jamais via Continuity. En générer un nouveau annule le précédent. Pour récupérer l’accès, colle le lien dans le champ d’invitation d’un profil non associé. Le relais invalide l’ancienne session et le lien lors de cette opération. Une révocation annule aussi la récupération de l’appareil. Sans lien ni session du propriétaire, il faut créer un nouveau groupe.

Sauvegarde la base avant de mettre à jour le serveur. Au démarrage, la version 5 ajoute la table de récupération à la base existante. Les anciens clients restent compatibles avec les échanges de liens, de tableaux et de copies.

## Tests

```powershell
node --test test.mjs
$env:ACE_TEST_DESKTOP = '1'
node --test test.mjs
Remove-Item Env:ACE_TEST_DESKTOP
```

La seconde commande ajoute le client Rust sur Windows. Le test ouvre un relais temporaire sur la boucle locale, utilise SQLite en mémoire et vérifie un échange chiffré avec Web Crypto. Les tests d’interface dans `ACE/app` exécutent également le code de deux compagnons simulés. Ils ne remplacent pas un essai sur un téléphone physique.

## Tableau de bord ACE Web

Par défaut, le relais accepte son propre compagnon. Pour utiliser également le tableau de bord du site, le propriétaire du relais peut autoriser une seule origine de confiance. Dans le terminal du serveur, après la configuration HTTPS, définir la variable avant de démarrer ou redémarrer le relais.

```powershell
$env:ACE_SITE_ORIGIN = 'https://ace-browser-rho.vercel.app'
node server.mjs
```

Utiliser exactement l’origine du site, sans chemin ni barre finale. `ACE_ORIGIN` désigne toujours le relais. Supprimer `ACE_SITE_ORIGIN` puis redémarrer pour désactiver cet accès. Cette autorisation CORS ne remplace pas l’authentification des requêtes.

Depuis ACE, générer une invitation privée et la coller dans [Mon espace](https://ace-browser-rho.vercel.app/account/). Le tableau de bord devient un appareil du groupe. La session et la clé sont conservées dans `sessionStorage` pour cet onglet. Créer et conserver hors ligne un lien de récupération avant de le fermer, surtout pour un propriétaire. Utiliser le lien remplace l’accès précédent de cet appareil. Fermer la session ne révoque pas l’appareil.

Le site déchiffre localement les sauvegardes avant téléchargement. Le fichier JSON obtenu contient des données privées en clair. La révocation supprime les copies de l’appareil sur le relais, y compris les versions antérieures. Les fichiers déjà téléchargés restent sur les appareils.

## Rooms et Meet

Mettre à jour le serveur et les fichiers de `public/` ensemble. Le serveur crée automatiquement deux tables SQLite pour les droits et l’historique des projets. Les anciens enregistrements de sauvegarde restent utilisables. Depuis le compagnon web associé au groupe, ouvrir **Rooms**. Donner à chaque appareil une invitation distincte.

Les espaces Équipe, Classe, Famille et Store sont visibles par tous les membres associés au groupe. Pour séparer deux équipes, créer deux groupes. Par défaut, les membres peuvent publier. Dans **Appareils**, le propriétaire peut limiter un membre à la lecture dans Rooms, rétablir son accès ou le révoquer. Les droits de publication Rooms sont indépendants des échanges existants dans Live et Continuity.

Les messages, commentaires, diapositives, dessins et fichiers de projet sont chiffrés sur l’appareil. Le serveur attribue l’auteur à partir du jeton et conserve jusqu’à 200 événements par rubrique. Les métadonnées de groupe, d’appareil, d’espace, d’heure et de taille restent visibles côté serveur. Effacer le dessin réinitialise la vue, sans supprimer immédiatement les événements passés. L’actualisation a lieu toutes les 1,5 secondes lorsque l’espace est affiché.

Pour Meet, les deux participants ouvrent Rooms sur la même origine HTTPS ou en local. Sélectionner un appareil puis **Caméra et micro** ou **Partager mon écran**. L’autre appareil doit accepter. La signalisation chiffrée transite par le relais. Les événements de signalisation de plus de 90 secondes sont purgés à la lecture du canal. Les médias utilisent WebRTC en liaison directe et ne sont pas archivés par le serveur. Sans relais TURN, une connexion peut échouer selon les réseaux. Raccrocher ou quitter Rooms arrête les pistes locales.

Pour le Store du groupe, exporter un JSON dans [Creator](https://ace-browser-rho.vercel.app/creator/), puis le publier dans Rooms. La taille maximale est de 42 Ko. Le destinataire importe volontairement le JSON et examine son code avant exécution. Les projets sont partagés entre membres et ne font pas l’objet d’une certification ACE.
