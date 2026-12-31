# ACE 10.0.0 · ONE

Cette livraison réunit les cinq étapes de la feuille de route dans une version Windows x64 et ses outils web. Les numéros 6 à 9 désignent les étapes de développement. Aucun programme d’installation intermédiaire n’est distribué. Les clients mobiles conservent leur version 5.0.0. Les expérimentations Chromium utilisent l’interface commune avec un sous-ensemble des services Windows.

Depuis un onglet standard, ouvrir **ACE ONE** ou saisir `ace://one`. Le champ de filtrage recherche un outil. Toutes les options de synchronisation, de classement par fréquence, de surveillance et d’accès au microphone sont facultatives.

## 6 · Intelligence

**Research** compare les extraits de deux à quatre onglets ouverts. Sélectionner les sources et préciser la question. L’assistant demande au modèle de citer les pages, de signaler les incertitudes et de relever les contradictions. Vérifier les citations dans les onglets. Les réponses peuvent contenir des erreurs.

**Intelligence** produit des documents Markdown, des diapositives séparées par une ligne `---` et des propositions de code. On peut modifier le résultat, l’exporter ou l’épingler au bureau. Le calcul de sommes et moyennes fonctionne sans IA avec un tableau simple à en-têtes, séparé par tabulations, points-virgules ou virgules. Les champs entre guillemets ne sont pas pris en charge.

**Assistant** et **Vision** utilisent Ollama sur le PC. La recommandation de modèle dépend du nombre de processeurs logiques et de la mémoire indiquée par le moteur. Elle ne télécharge rien. Les images utilisent le modèle de vision séparé. Le texte saisi pour cette session disparaît à la fermeture du panneau, sauf enregistrement explicite. Les options de l’historique de conversation et de Memory restent indépendantes.

Les comptes rendus de réunion et les sous-titres demandent le consentement de tous les participants. Le microphone utilise la reconnaissance locale si le moteur et le pack de langue la proposent. **Interpréter** traite l’anglais vers le français par segments avec Ollama. La lecture audio nécessite une voix française locale. Sans prise en charge, coller la transcription. ACE ne capte pas directement le son des autres applications.

## 7 · Automate

Cocher les pages présentes ou activer la capture des prochaines adresses. Elle mémorise jusqu’à quinze adresses HTTPS standard sans paramètres, fragment ni identifiants, saisies dans ACE. Arrêter la capture, vérifier la liste et nommer la routine. Les saisies dans les sites, mots de passe et clics sur des formulaires sont exclus. Un lancement manuel affiche les destinations avant ouverture.

Pour un lancement quotidien, choisir une heure locale et autoriser les ouvertures pour cette routine. La fenêtre principale doit être ouverte, déverrouillée et hors navigation privée à l’heure choisie. Les lancements manqués ne sont pas rejoués. Suspendre ou supprimer chaque routine dans le même panneau.

La veille examine chaque minute le texte lisible de dix pages ouvertes au maximum, sans les recharger. La détection de prix utilise le premier montant en euros suivi de € ou EUR. Vérifier le produit et le tarif dans la page. Le journal local contient les cent derniers événements de création, d’autorisation, de lancement et de veille. Il est effaçable.

Le tri facultatif place les nouveaux documents, images, archives et médias dans des sous-dossiers du dossier de destination proposé par WebView2. Les formats inconnus, les exécutables et les noms déjà présents suivent le traitement ordinaire. Aucun fichier existant n’est déplacé.

## 8 · Connect

[Installer le relais privé et ouvrir Rooms](ACE-Cloud/README.md#rooms-et-meet). Les appareils associés partagent les espaces Équipe, Classe, Famille et Store. Les espaces sont des rubriques d’un même groupe. Utiliser des groupes différents pour isoler les participants. Les liens restent à ouvrir volontairement. On peut commenter une URL, dessiner, publier une note ou une diapositive et consulter l’historique.

Meet établit un appel direct entre deux appareils connectés ou un partage d’écran à l’initiative de l’émetteur. Il n’y a pas de serveur TURN fourni. Certains pare-feu ou réseaux mobiles empêchent les connexions directes.

## 9 · Creator

[Ouvrir ACE Creator](https://ace-browser-rho.vercel.app/creator/). Les blocs visuels ajoutent du HTML et du JavaScript modifiables. L’aperçu utilise une iframe isolée. Vérifier tout code importé avant exécution ou installation. Tester à 320, 390 ou 768 pixels, puis lancer l’audit indicatif. Les mesures portent sur l’aperçu local. Les commandes `help`, `run`, `audit`, `size`, `save` et `clear` n’accèdent pas au terminal système.

Enregistrer conserve jusqu’à 25 projets sur cet appareil. Exporter produit le JSON `ace.creator/1` partageable dans Rooms. Créer le ZIP fournit un projet autonome ou une extension Manifest V3 à fenêtre contextuelle sans permission déclarée. Décompresser avant une installation de développeur. Aucun code de projet reçu n’est installé automatiquement. Le créateur peut joindre un lien de soutien HTTPS. Aucun paiement n’est encaissé ou réparti par ACE.

### SDK 1

Le [SDK](ace-website/app/public/creator/sdk.js) est chargé avant le JavaScript de l’application. `ACE.on` branche un gestionnaire sur un élément existant, `ACE.text` remplace son texte et `ACE.log` écrit dans la console. Ces fonctions n’ouvrent aucun accès au profil ACE.

```js
ACE.on("bouton", "click", () => {
  ACE.text("etat", "Enregistré")
  ACE.log("Clic reçu")
})
```

## 10 · ONE

- **[ACE Search](ACE-Search/README.md)** utilise un catalogue consultable hors ligne dans ACE. Les sites et guides sont sélectionnés. Le moteur ne parcourt pas tout Internet.
- **Infinity X** permet de déplacer une carte en plaçant le focus sur son en-tête puis en utilisant les flèches. Maj augmente le pas.
- **Recherche partagée** cherche parmi les liens et notes publiés. Un bouton distinct inclut les favoris, notes et projets des copies des appareils. Aucun accès au contenu non publié des autres appareils.
- **Applications** conserve des raccourcis HTTPS dans ONE. Creator est également installable comme application web sur les navigateurs compatibles.
- **Sans synchronisation** suspend les échanges automatiques, utilise l’index local et coupe les suggestions distantes. Les mises à jour du logiciel et les pages visitées restent connectées. Les options de synchronisation doivent être réactivées manuellement.
- **Ressources** affiche les relevés locaux. Le budget adaptatif tient compte du matériel et de la batterie et protège notamment les pages visibles, épinglées et en lecture.
- **Commande vocale** reconnaît les noms des outils, quelques commandes de navigation et « recherche » suivi d’un sujet, selon le support local. La saisie clavier reste possible.

### Étude d’interface en réalité mixte

Un premier prototype pourrait reprendre les cartes 2D d’Infinity sur un panneau WebXR, avec mise au point au clavier, sélection par contrôleur et recentrage. Conserver le rendu classique pour la saisie et les demandes d’autorisation. Avant toute distribution, valider sur casque la lisibilité, la latence et l’arrêt immédiat de la session. Cette version ne contient pas de client casque.
