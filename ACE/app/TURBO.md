# ACE 10.1.0 Turbo pour Windows

Dans les réglages, chercher **Profil de performances**. Les profils remplacent les deux interrupteurs Économie d’énergie et Mode ultra-léger. Si l’un des deux était activé, ACE conserve le choix d’économiser les ressources. Les autres profils existants passent sur Équilibré.

| Profil | Veille automatique | Libération après la mise en veille | Aperçus conservés au maximum |
| --- | --- | --- | --- |
| Économie | 1 minute, limite adaptée au matériel si aucun plafond manuel | 5 minutes | 0 |
| Équilibré | Délai configuré, adapté aux habitudes si activé | 30 minutes | 4 |
| Performance | Pas de minuterie ordinaire | Aucune | 16 |

Les budgets explicites et le mode Gaming peuvent avancer la mise en veille. Choisir **Jamais** désactive la veille automatique. Le contrôle des délais se fait toutes les 30 secondes. Les pages visibles, épinglées, privées, PDF, en chargement, en lecture ou en téléchargement sont exclues de la veille automatique. ACE vérifie aussi les saisies, les formulaires modifiés, les cadres et la lecture multimédia avant de demander la suspension à WebView2.

La veille conserve la page. Une fois la vue libérée, le navigateur recharge son adresse au prochain accès. Cela nécessite parfois une connexion ou une nouvelle authentification. ACE conserve les vues avec historique précédent ou suivant et celles où il détecte un état de navigation ou un canevas. Un site peut garder un travail en mémoire sans champ de saisie détectable. **Épingler les pages critiques** reste conseillé. Le panneau ACE Boost distingue une vue libérée d’une page en veille.

Le nouvel onglet conserve les raccourcis choisis. Les trois raccourcis automatiques Infinity, Agenda et Memory restent accessibles dans ONE. Les panneaux Intelligence et Cloud sont chargés à la demande sur Windows. Creator s’ouvrait déjà à la demande. Les fonds intégrés sont maintenant des ressources locales distinctes et le profil Économie masque les photos et les widgets.

## Choix inspirés d’autres navigateurs

- [Chrome](https://support.google.com/chrome/answer/12929150?hl=fr) propose plusieurs niveaux d’économie de mémoire et des exceptions liées à l’activité. ACE distingue trois profils et protège les saisies détectées.
- [Edge](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/SleepingTabsEnabled) suspend les onglets inactifs. Sa [libération automatique](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/AutoDiscardSleepingTabsEnabled) distingue la veille de la fermeture de la vue. Les délais choisis ici sont propres à ACE.
- [Firefox](https://support.mozilla.org/en-US/kb/unload-inactive-tabs-save-system-memory-firefox) libère des onglets sous pression mémoire et les recharge à la demande. ACE donne priorité aux pages les moins récemment utilisées lorsqu’un budget est dépassé.

## Mesures sur un PC Windows

Mémoire résidente privée en Mio, somme du compteur Windows WorkingSetPrivate du processus ACE et de ses descendants WebView2. Une exécution par scénario et par version dans un profil neuf, médiane de trois relevés espacés de deux secondes après démarrage. Ces résultats ponctuels varient avec le PC et le contenu chargé.

| Scénario | 10.0.0 | 10.1.0 Équilibré |
| --- | ---: | ---: |
| Accueil seul | 201,6 | 207,8 |
| Site ACE ouvert depuis un nouvel onglet | 330,3 | 314,0 |
| Session de 100 onglets restaurés et site ACE ouvert en plus | 337,6 | 315,8 |

En Économie, l’accueil seul a utilisé 166,5 Mio. Le scénario de restauration compte 101 onglets au total, dont une seule page web chargée. Les mesures ne permettent pas de classer ACE par rapport à Chrome.

## Vérifier la libération

Le test Windows ci-dessous utilise dix documents de diagnostic locaux, avance les délais et vérifie que WebView2 passe de dix vues de contenu à une seule. Il teste aussi le fond d’écran et le chargement différé de l’éditeur. Les deux exécutions ont libéré neuf vues. La somme des jeux de travail du second essai est passée de 1 313,9 à 849,5 Mio. Cette mesure de diagnostic inclut de la mémoire partagée qui peut être comptée plusieurs fois. Elle ne se compare pas directement aux chiffres de mémoire privée du tableau.

Depuis le dossier ACE/app, dans un nouveau terminal PowerShell, avec un profil temporaire distinct du profil habituel

```powershell
$env:ACE_PROFILE = Join-Path $PWD ('target/qa/life-' + [guid]::NewGuid())
cargo test --locked turbo_lifecycle -- --ignored --nocapture
```
