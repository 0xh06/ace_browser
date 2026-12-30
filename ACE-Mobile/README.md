# ACE Everywhere 5.0.0 · téléphone et tablette

Les applications de test utilisent WKWebView sur iPhone et iPad et Android System WebView sur Android. Elles permettent de naviguer sans compte. Le menu donne accès aux favoris, aux copies texte et au verrouillage par authentification du système. Selon la configuration de l’appareil, le système propose la biométrie ou le code de déverrouillage. Les onglets mobiles restent en mémoire pendant la session. Une copie hors connexion conserve jusqu’à 150 000 caractères, sans les images ni les vidéos.

## Où trouver les applications

Ouvrir [les compilations Everywhere](https://github.com/0xh06/ace_browser/actions/workflows/mobile.yml) avec un compte GitHub. Dans la section **Artifacts** d’une exécution récente, télécharger l’archive voulue et la décompresser.

| Plateforme | Fichier | Utilisation |
| --- | --- | --- |
| iPhone et iPad, iOS ou iPadOS 17+ | ACE-iPhone-iPad-Simulator | Application pour le simulateur Xcode sur Mac |
| Android 11+ | ACE-Android-debug | APK de développement pour les essais |
| Mac Apple Silicon et Intel | [Aurora](https://github.com/0xh06/ace_browser/actions/workflows/aurora.yml) | Archives Chromium expérimentales, signature locale sans notarisation |

Aucune distribution App Store, TestFlight ou Play Store n’est configurée. L’archive pour simulateur ne s’installe pas sur un iPhone physique. Les APK de développement de deux exécutions peuvent utiliser des clés différentes. Conserver les lectures importantes avant de remplacer une installation de test.

## Utiliser Continuity

1. Configurer un [relais ACE Cloud](../ACE-Cloud/README.md) dédié sous HTTPS et créer le groupe. L’app et le site public n’hébergent aucun relais par défaut.
2. Sur Windows, ouvrir **Continuity → Appareils** et associer le premier appareil. Créer ensuite une invitation pour chaque appareil.
3. Dans le menu mobile, choisir **Configurer le relais**. Saisir uniquement l’origine HTTPS du serveur de confiance. Ouvrir **Mes appareils** ou **Continuity** puis coller l’invitation dans le compagnon. Sur Mac, utiliser **Continuity** sur l’accueil. Le compagnon peut également s’ouvrir dans Safari ou Chrome.
4. Sur une page, choisir **Envoyer cette page ou vidéo**. Vérifier le lien dans le compagnon puis valider avec **Ajouter**. La position de la première vidéo HTML de la page est convertie en paramètre YouTube ou en fragment temporel si possible. Les lecteurs intégrés, protégés ou incompatibles peuvent ignorer cette position.
5. Les 50 derniers liens partagés sont visibles dans Continuity. Le compagnon et le panneau Windows ouverts s’actualisent environ toutes les cinq secondes. L’envoi des nouvelles pages au premier plan sur Windows demande une activation explicite. Les pages privées sont exclues. Les visites mobiles restent locales jusqu’à confirmation du partage.
6. **Transfert** partage un fichier de 2 Mio au maximum ou un texte collé volontairement. Le groupe entier peut lire le dernier envoi. Pour télécharger un fichier si la vue intégrée ne gère pas le partage de fichiers, utiliser le compagnon dans Safari ou Chrome. Sur Windows, le nom d’enregistrement proposé est `ACE-recu.bin`.

## Compiler sur Mac

Dans `Apple`, avec Xcode et XcodeGen installés, lancer `xcodegen generate` et ouvrir `ACE.xcodeproj`. Choisir le schéma ACE et un simulateur. Pour un appareil physique, sélectionner son équipe de signature dans Xcode et un identifiant de bundle disponible. Le flux CI vérifie séparément la compilation pour appareil physique sans signature et le démarrage du simulateur.

## Compiler Android

Depuis `Android`, avec un JDK 17, Gradle 8.11.1 et le SDK Android 35, lancer `gradle :app:assembleDebug`. Le résultat est sous `app/build/outputs/apk/debug/app-debug.apk`. Les sites en HTTP non chiffré ne sont pas pris en charge par cette édition.
