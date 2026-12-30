# ACE Aurora · édition Chromium expérimentale

## Décision pour la 4.0.0

Le navigateur principal reste en Rust et WebView2 sur Windows. Sur le PC de test, le MSI pèse 5,4 Mo et le portable 11,5 Mo. L’archive Chromium pour Windows atteint 159 Mo. Le moteur fourni par Windows évite de redistribuer Chromium avec chaque mise à jour et conserve les intégrations existantes.

Le deuxième hôte utilise Electron 45.8.3. Il apporte un moteur commun et des vues natives sur les trois systèmes. Il faudra renouveler régulièrement les quatre archives du moteur et leurs empreintes, tester les nouvelles versions sur chaque système et signer les distributions avant toute diffusion stable. Le test de démarrage ne suffit pas pour conclure qu’un moteur est plus rapide que l’autre.

## Architecture

Le programme Rust et le script Python assemblent la même interface à partir des inclusions de `build.rs`. Les messages JSON relient cette interface à deux hôtes. Dans Electron, seule la fenêtre locale dispose du pont défini dans `preload.cjs`. Les pages distantes utilisent des `WebContentsView` sans ce pont. Le processus principal contrôle l’origine des commandes, refuse les demandes de permissions des sites et sépare les sessions standard et privée. Le test `--smoke` remplace les réponses HTTPS par des pages locales dans un profil temporaire.

La navigation HTTP et HTTPS, les onglets, les grilles, le son, les téléchargements, les espaces, les favoris, l’historique et le placement de fenêtre ont un hôte Chromium. Cette édition utilise une seule fenêtre et un profil indépendant. Les services Windows, dont les extensions WebView2, les protections natives, les mises à jour automatiques, Windows Hello et les assistants locaux, restent propres à l’édition Rust. Certains outils avancés restent visibles et signalent leur indisponibilité. La veille Chromium décharge puis recharge une page et peut perdre une saisie non envoyée. Elle est désactivée par défaut en dehors du mode ultra-léger. Les fichiers téléchargés persistent même en navigation privée.

## Construction

Depuis `ACE/app` avec Python 3.11 ou plus récent et curl, exécuter la commande suivante en ne conservant que les cibles nécessaires.

```sh
python tools/aurora.py linux-x64 darwin-arm64 darwin-x64 win32-x64
```

Le script vérifie les empreintes SHA-256 d’Electron, conserve les permissions et les liens symboliques puis relit chaque ZIP. Les archives sont sous `release/local-4.0.0/`. Le flux GitHub Actions **ACE Aurora** prépare les artefacts sans les ajouter à Git.

- Linux x64 demande les bibliothèques système de Chromium, dont GTK, NSS et ALSA. Ce ZIP vise les environnements autorisant les espaces de noms utilisateur. Lorsque la distribution exige un auxiliaire de bac à sable installé par l’administrateur, une simple extraction peut être insuffisante. Extraire le ZIP en conservant les permissions puis lancer `./ACE --smoke`.
- Sous Windows x64, extraire le ZIP dans un dossier distinct du portable Rust, puis lancer `ACE.exe --smoke`.
- Les archives macOS générées hors Mac sont des builds de développement sans signature d’application valide. Le flux sur Mac applique une signature locale, la vérifie et teste l’architecture native du runner. Il ne fournit ni certificat Developer ID ni notarisation. Sur Mac, le test se lance avec `ACE.app/Contents/MacOS/Electron --smoke` après la signature locale.

## Vérifications locales

Les archives Windows et Linux ont démarré sur Windows x64 et Ubuntu 26.04 sous WSL avec le bac à sable actif. Le scénario vérifie le chargement d’une page de test, la taille de la vue, l’absence de Node et du pont ACE sur la page, l’isolation du profil privé, la sauvegarde et l’affichage de la liste des écrans. Les deux ZIP macOS ont été relus, avec contrôle du manifeste, des permissions et des liens. Le 30 décembre 2026, le test de démarrage a réussi sur le Mac Apple Silicon de GitHub Actions. Le démarrage sur Mac Intel et les essais sur plusieurs écrans physiques à 120 ou 144 Hz restent à valider.
