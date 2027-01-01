"use strict";
// Text only. Do not translate user-entered values, site titles or document content.
const messages = new Map(
  (
    "Agenda|Planner|الأجندة\n" +
    "Agenda et rappels|Planner and reminders|الأجندة والتذكيرات\n" +
    "Aperçu|Preview|معاينة\n" +
    "Annoter|Annotate|تعليق\n" +
    "Éditer|Edit|تحرير\n" +
    "Rappel|Reminder|تذكير\n" +
    "Quelle est la prochaine étape ?|What’s next?|ما هي الخطوة التالية؟\n" +
    "Enregistrer hors connexion|Save offline|حفظ دون اتصال\n" +
    "Bibliothèque hors connexion|Offline library|مكتبة دون اتصال\n" +
    "Supprimer cette copie|Delete this copy|حذف هذه النسخة\n" +
    "Inclure l’historique local|Include local history|تضمين السجل المحلي\n" +
    "Accueil épuré|Minimal home page|صفحة رئيسية مبسطة\n" +
    "Rappels de l’agenda|Planner reminders|تذكيرات الأجندة\n" +
    "Lire les réponses à voix haute|Read replies aloud|قراءة الردود بصوت عالٍ\n" +
    "Animation pendant la lecture|Animate during playback|الحركة أثناء التشغيل\n" +
    "Onglets actifs par fenêtre|Active tabs per window|علامات التبويب النشطة لكل نافذة\n" +
    "Raccourcis de l’accueil|Home shortcuts|اختصارات الصفحة الرئيسية\n" +
    "Analyse en cours…|Analysing…|جارٍ التحليل…\n" +
    "Analyser une image|Analyze an image|تحليل صورة\n" +
    "Analyser|Analyze|تحليل\n" +
    "Préparer des actions|Prepare actions|إعداد الإجراءات\n" +
    "Vérifier le plan|Review plan|مراجعة الخطة\n" +
    "Confirmer ces actions ?|Confirm these actions?|تأكيد هذه الإجراءات؟\n" +
    "Lancer les actions|Run actions|تنفيذ الإجراءات\n" +
    "Dicter avec Windows|Dictate with Windows|الإملاء عبر ويندوز\n" +
    "Lire ou arrêter la lecture|Read aloud or stop|قراءة أو إيقاف\n" +
    "Windows Hello au démarrage|Windows Hello at startup|Windows Hello عند بدء التشغيل\n" +
    "Activer le verrou|Enable lock|تفعيل القفل\n" +
    "Désactiver le verrou|Disable lock|إيقاف القفل\n" +
    "Bilan des sept derniers jours|Last seven days|آخر سبعة أيام\n" +
    "Profils isolés|Isolated profiles|ملفات شخصية منفصلة\n" +
    "Mode cinéma|Cinema mode|وضع السينما\n" +
    "Son de cette page|Page audio|صوت الصفحة\n" +
    "Graves|Bass|صوت منخفض\n" +
    "Aigus|Treble|صوت مرتفع\n" +
    "Appliquer|Apply|تطبيق\n" +
    "Vidéo flottante|Picture in picture|صورة داخل صورة\n" +
    "Réduire les distractions|Reduce distractions|تقليل المشتتات\n" +
    "Nom de cet appareil|Device name|اسم الجهاز\n" +
    "Relier cet appareil|Pair this device|ربط الجهاز\n" +
    "Déconnecter ce PC|Disconnect this PC|فصل هذا الحاسوب\n" +
    "Publier toutes les cinq minutes|Publish every five minutes|النشر كل خمس دقائق\n" +
    "Partager une copie chiffrée|Share an encrypted copy|مشاركة نسخة مشفرة\n" +
    "Associer un appareil par QR code|Pair a device using a QR code|ربط جهاز عبر رمز QR\n" +
    "Examiner la copie|Review copy|مراجعة النسخة\n" +
    "Révoquer|Revoke|إلغاء الوصول\n" +
    "Connexion…|Connecting…|جارٍ الاتصال…\n" +
    "Essayer un exemple|Try an example|جرّب مثالاً\n" +
    "Fais glisser le fond pour te déplacer et utilise Ctrl + molette pour zoomer.|Drag the background to pan. Use Ctrl and the scroll wheel to zoom.|اسحب الخلفية للتحريك واستخدم Ctrl مع عجلة الماوس للتكبير.\n" +
    "Aucun résultat.|No results.|لا توجد نتائج.\n" +
    "Nom de la routine|Routine name|اسم الروتين\n" +
    "Mémoriser ces pages|Remember these pages|تذكر هذه الصفحات\n" +
    "Ouvrir ces pages|Open these pages|فتح هذه الصفحات\n" +
    "Zoom avant|Zoom in|تكبير\n" +
    "Zoom arrière|Zoom out|تصغير\n" +
    "Revenir à l’origine|Reset view|إعادة ضبط العرض\n" +
    "Cadrer toutes les cartes|Fit all cards|عرض كل البطاقات\n" +
    "Extensions intégrées|Bundled extensions|الإضافات المدمجة\n" +
    "Configurer l’accueil|Customize home|تخصيص الرئيسية\n" +
    "Égaliseur et volume de la page|Page volume and equalizer|مستوى الصوت ومعادل الصفحة\n" +
    "Gérer mes extensions|Manage extensions|إدارة الإضافات\n" +
    "Fond global|Default background|الخلفية الافتراضية\n" +
    "Ajouter une note|Add a note|أضف ملاحظة\n" +
    "Nouvel onglet|New tab|علامة تبويب جديدة\n" +
    "Langue|Language|اللغة\n" +
    "Installer|Install|تثبيت\n" +
    "Bibliothèque d’extensions|Extension library|مكتبة الإضافات\n" +
    "Ajouter une page|Add a page|إضافة صفحة\n" +
    "Adresse|Address|العنوان\n" +
    "Rouvrir le dernier onglet|Reopen last tab|إعادة فتح آخر علامة تبويب\n" +
    "Toutes les commandes|All commands|كل الأوامر\n" +
    "Configurer ACE|Set up ACE|إعداد ACE\n" +
    "Confirmer cette action ?|Confirm this action?|تأكيد هذا الإجراء؟\n" +
    "Couleur de l’espace|Space color|لون مساحة العمل\n" +
    "Instantanés toutes les cinq minutes|Snapshots every five minutes|لقطة كل خمس دقائق\n" +
    "Créer un instantané|Create snapshot|إنشاء لقطة\n" +
    "Effacer la chronologie|Clear timeline|مسح المخطط الزمني\n" +
    "24 instantanés maximum par fenêtre. Les onglets privés et les PDF sont exclus.|Up to 24 snapshots per window. Private tabs and PDFs are excluded.|حتى 24 لقطة لكل نافذة باستثناء علامات التبويب الخاصة وملفات PDF.\n" +
    "Ajoute une à trois pages à la page active.|Add one to three pages alongside the current page.|أضف من صفحة إلى ثلاث صفحات بجانب الصفحة الحالية.\n" +
    "Largeur à gauche|Left width|عرض الجهة اليسرى\n" +
    "Hauteur en haut|Top height|ارتفاع الجزء العلوي\n" +
    "Afficher|Show|عرض\n" +
    "Appareils et sauvegardes|Devices and backups|الأجهزة والنسخ الاحتياطية\n" +
    "Sur ce PC|On this PC|على هذا الحاسوب\n" +
    "Sauvegarder le profil|Back up profile|نسخ الملف الشخصي احتياطيًا\n" +
    "Restaurer une sauvegarde|Restore backup|استعادة نسخة احتياطية\n" +
    "Relier un compte chiffré|Link an encrypted account|ربط حساب مشفّر\n" +
    "Synchroniser les favoris|Sync bookmarks|مزامنة المفضلة\n" +
    "Partager une copie|Share a copy|مشاركة نسخة\n" +
    "Nom de ce PC|PC name|اسم الحاسوب\n" +
    "Retirer la copie|Remove copy|إزالة النسخة\n" +
    "Envoyer cet onglet|Send this tab|إرسال علامة التبويب\n" +
    "Consulter et fusionner|Review and merge|مراجعة ودمج\n" +
    "Fusionner|Merge|دمج\n" +
    "Conserver ACE AI à côté des pages|Keep ACE AI beside pages|إبقاء ACE AI بجانب الصفحات\n" +
    "Rechercher une visite|Find a visit|البحث عن زيارة\n" +
    "Sites de cuisine visités hier|Cooking sites visited yesterday|مواقع الطبخ التي زرتها أمس\n" +
    "Lire cette page et choisir le modèle|Read this page and choose a model|قراءة الصفحة واختيار نموذج\n" +
    "Résumer un PDF ou un texte|Summarize a PDF or text|تلخيص ملف PDF أو نص\n" +
    "Filtres et statistiques|Filters and statistics|المرشحات والإحصائيات\n" +
    "Verrouiller|Lock|قفل\n" +
    "Verrouiller les fenêtres du profil ?|Lock profile windows?|قفل نوافذ الملف الشخصي؟\n" +
    "Windows Hello sera nécessaire pour reprendre cette session. En cas d’indisponibilité, quitte puis relance ACE.|Windows Hello is required to resume this session. If unavailable, quit and restart ACE.|يلزم Windows Hello لاستئناف الجلسة. إذا لم يكن متاحًا، أغلق ACE وأعد تشغيله.\n" +
    "Choisir un fichier|Choose a file|اختر ملفًا\n" +
    "Exporte les favoris au format HTML, puis sélectionne le fichier. Les doublons sont ignorés.|Export your bookmarks as HTML and select the file. Duplicates are skipped.|صدّر المفضلة بصيغة HTML ثم اختر الملف. يتم تجاهل الروابط المكررة.\n" +
    "Bienvenue dans ACE|Welcome to ACE|مرحبًا بك في ACE\n" +
    "Choisis ton moteur de recherche et ton thème. Tu pourras les modifier à tout moment.|Choose your search engine and theme. You can change them at any time.|اختر محرك البحث والمظهر. يمكنك تغييرهما في أي وقت.\n" +
    "Disposition|Layout|التخطيط\n" +
    "Onglets en haut|Tabs on top|علامات التبويب في الأعلى\n" +
    "Onglets sur le côté|Side tabs|علامات التبويب الجانبية\n" +
    "Commencer|Get started|ابدأ\n" +
    "Importer mes favoris|Import bookmarks|استيراد المفضلة\n" +
    "Paramètres|Settings|الإعدادات\n" +
    "Accueil|Home|الرئيسية\n" +
    "Recherche|Search|بحث\n" +
    "Rechercher|Search|بحث\n" +
    "Général|General|عام\n" +
    "Personnalisation|Personalization|التخصيص\n" +
    "Apparence|Appearance|المظهر\n" +
    "Thème|Theme|السمة\n" +
    "Clair|Light|فاتح\n" +
    "Sombre|Dark|داكن\n" +
    "Système|System|النظام\n" +
    "Activé|On|مفعّل\n" +
    "Désactivé|Off|معطّل\n" +
    "Activée|Enabled|مفعّلة\n" +
    "Désactivée|Disabled|معطلة\n" +
    "Visible|Visible|ظاهر\n" +
    "Masqué|Hidden|مخفي\n" +
    "Masquée|Hidden|مخفية\n" +
    "Protection et données|Protection and data|الحماية والبيانات\n" +
    "Lecture et ressources|Reading and resources|القراءة والموارد\n" +
    "Mises à jour|Updates|التحديثات\n" +
    "Au démarrage|On startup|عند بدء التشغيل\n" +
    "Chercher un réglage|Search settings|بحث في الإعدادات\n" +
    "Rechercher ou saisir une adresse|Search or enter an address|ابحث أو أدخل عنواناً\n" +
    "Personnaliser|Customize|تخصيص\n" +
    "Widgets|Widgets|عناصر الواجهة\n" +
    "Notes|Notes|ملاحظات\n" +
    "Calendrier|Calendar|التقويم\n" +
    "Horloge|Clock|الساعة\n" +
    "Widgets de l’accueil|Home widgets|عناصر الصفحة الرئيسية\n" +
    "Ville pour la météo|Weather city|مدينة الطقس\n" +
    "Moteur de recherche|Search engine|محرك البحث\n" +
    "Onglets ouverts|Open tabs|علامات التبويب المفتوحة\n" +
    "Rechercher dans les onglets|Search tabs|البحث في علامات التبويب\n" +
    "Historique|History|السجل\n" +
    "Téléchargements|Downloads|التنزيلات\n" +
    "Favoris|Bookmarks|المفضلة\n" +
    "Barre de favoris|Bookmarks bar|شريط المفضلة\n" +
    "Importer les favoris|Import bookmarks|استيراد المفضلة\n" +
    "Ajouter aux favoris|Bookmark this page|إضافة إلى المفضلة\n" +
    "Protection|Protection|الحماية\n" +
    "Protection de la navigation|Browsing protection|حماية التصفح\n" +
    "Navigation privée|Private browsing|تصفح خاص\n" +
    "Onglet privé|Private tab|علامة تبويب خاصة\n" +
    "Nouvelle fenêtre|New window|نافذة جديدة\n" +
    "Fenêtre|Window|نافذة\n" +
    "Fermer|Close|إغلاق\n" +
    "Fermer ACE|Close ACE|إغلاق ACE\n" +
    "Réduire|Minimize|تصغير\n" +
    "Agrandir|Maximize|تكبير\n" +
    "Restaurer|Restore|استعادة\n" +
    "Précédent|Back|رجوع\n" +
    "Suivant|Forward|التالي\n" +
    "Actualiser|Refresh|تحديث\n" +
    "Tout quitter|Quit all|إغلاق الكل\n" +
    "Annuler|Cancel|إلغاء\n" +
    "Supprimer|Delete|حذف\n" +
    "Modifier|Edit|تعديل\n" +
    "Retirer|Remove|إزالة\n" +
    "Enregistrer|Save|حفظ\n" +
    "Ouvrir|Open|فتح\n" +
    "Envoyer|Send|إرسال\n" +
    "Ajouter|Add|إضافة\n" +
    "Outils ACE|ACE tools|أدوات ACE\n" +
    "Plus d’outils|More tools|المزيد من الأدوات\n" +
    "Votre ACE|Your ACE|متصفحك\n" +
    "Outils et actions|Tools and actions|الأدوات والإجراءات\n" +
    "Menu ACE|ACE menu|قائمة ACE\n" +
    "Espaces de travail|Workspaces|مساحات العمل\n" +
    "Créer un espace|Create a space|إنشاء مساحة\n" +
    "Nom du nouvel espace|Space name|اسم المساحة\n" +
    "Sessions enregistrées|Saved sessions|الجلسات المحفوظة\n" +
    "Raccourcis clavier|Keyboard shortcuts|اختصارات لوحة المفاتيح\n" +
    "Mode lecture|Reader mode|وضع القراءة\n" +
    "Capturer la page|Capture page|التقاط الصفحة\n" +
    "Vue partagée|Split view|تقسيم الشاشة\n" +
    "Quitter la vue partagée|Exit split view|إنهاء التقسيم\n" +
    "Plein écran|Full screen|ملء الشاشة\n" +
    "Note|Note|ملاحظة\n" +
    "Page web|Web page|صفحة ويب\n" +
    "Image|Image|صورة\n" +
    "Écrire une note…|Write a note…|اكتب ملاحظة…\n" +
    "Charger ici|Load here|تحميل هنا\n" +
    "Ajoute une note ou une page, puis déplace-la par son titre.|Add a note or page and drag its title to move it.|أضف ملاحظة أو صفحة واسحب عنوانها لتحريكها.\n" +
    "Enregistrer cette fenêtre|Save this window|حفظ النافذة\n" +
    "Nom du projet|Project name|اسم المشروع\n" +
    "Barre d’adresse flottante|Floating address bar|شريط عناوين عائم\n" +
    "Fond animé|Animated background|خلفية متحركة\n" +
    "Position des widgets|Widget position|موضع العناصر\n" +
    "Mode compact|Compact mode|الوضع المصغر\n" +
    "Mode minimaliste|Minimal mode|الوضع المبسط\n" +
    "À gauche|Left|يسار\n" +
    "À droite|Right|يمين\n" +
    "Mes appareils et sauvegardes|Devices and backups|الأجهزة والنسخ الاحتياطية\n" +
    "Processus et performances|Processes and performance|العمليات والأداء\n" +
    "Données et confidentialité|Data and privacy|البيانات والخصوصية\n" +
    "Économie sur batterie|Battery saver|توفير البطارية\n" +
    "Profil de performances|Performance profile|ملف الأداء\n" +
    "Économie|Efficiency|توفير الطاقة\n" +
    "Équilibré|Balanced|متوازن\n" +
    "Performance|Performance|أداء عالٍ\n" +
    "Libéré · rechargement au retour|Unloaded · reloads when selected|محرّر · يعاد تحميله عند العودة\n" +
    "Économie allège l’accueil et suspend les pages après une minute. Sur Windows, les pages compatibles se rechargent au retour après 5 minutes de veille en Économie ou 30 en Équilibré. Performance les garde en mémoire. Épingle une page pour la préserver.|Efficiency simplifies Home and sleeps idle pages after one minute. On Windows, eligible tabs reload on return after 5 minutes asleep in Efficiency or 30 in Balanced. Performance keeps them in memory. Pin a tab to keep it loaded.|يبسّط وضع توفير الطاقة الصفحة الرئيسية ويعلّق الصفحات بعد دقيقة. في ويندوز يعاد تحميل الصفحات المؤهلة عند العودة بعد 5 دقائق من السكون في وضع التوفير أو 30 في الوضع المتوازن. يحتفظ وضع الأداء بها في الذاكرة. ثبّت علامة التبويب لإبقائها نشطة.\n" +
    "Veille adaptative|Adaptive sleep|السكون التكيفي\n" +
    "Nettoyer à la fermeture|Clear on exit|المسح عند الإغلاق\n" +
    "Vider le cache disque|Clear disk cache|مسح ذاكرة التخزين المؤقت\n" +
    "Cookies de ce site|Site cookies|ملفات تعريف الارتباط\n" +
    "Permissions du site|Site permissions|أذونات الموقع\n" +
    "Une fois|Once|مرة واحدة\n" +
    "Bloquer|Block|حظر\n" +
    "Réinitialiser|Reset|إعادة تعيين\n" +
    "Zoom|Zoom|التكبير\n" +
    "Verrouiller avec Windows Hello|Lock with Windows Hello|قفل عبر Windows Hello\n" +
    "Déverrouiller avec Windows Hello|Unlock with Windows Hello|فتح القفل عبر Windows Hello\n" +
    "Quitter ACE|Quit ACE|إغلاق ACE\n" +
    "Traduire vers|Translate into|الترجمة إلى\n" +
    "Traduction automatique|Automatic translation|الترجمة التلقائية\n" +
    "Demander à ACE|Ask ACE|اسأل ACE\n" +
    "Demander à ACE AI|Ask ACE AI|اسأل ACE AI\n" +
    "Conversation locale|Local chat|محادثة محلية\n" +
    "Résumer|Summarize|تلخيص\n" +
    "Expliquer|Explain|شرح\n" +
    "Nouvelle conversation|New chat|محادثة جديدة\n" +
    "Poser une question…|Ask a question…|اطرح سؤالاً…\n" +
    "Résumer un document|Summarize a document|تلخيص مستند\n" +
    "Comparer des produits|Compare products|مقارنة المنتجات\n" +
    "Rechercher dans l’historique|Search history|البحث في السجل\n" +
    "Classer les favoris|Organize bookmarks|ترتيب المفضلة\n" +
    "Classer les onglets par sujet|Group tabs by topic|ترتيب علامات التبويب حسب الموضوع\n" +
    "Lecteurs multimédias|Media controls|التحكم بالوسائط\n" +
    "À propos|About|حول\n" +
    "À propos d’ACE|About ACE|حول ACE\n" +
    "Mode Gaming|Gaming mode|وضع الألعاب\n" +
    "Fond d’écran|Wallpaper|خلفية\n" +
    "Choisir mon fond d’écran|Choose wallpaper|اختيار خلفية\n" +
    "Personnaliser la barre d’outils|Customize toolbar|تخصيص شريط الأدوات\n" +
    "Extensions|Extensions|الإضافات\n" +
    "Épingler|Pin|تثبيت\n" +
    "Dupliquer|Duplicate|تكرار\n" +
    "Ajouter à Canvas|Add to Canvas|إضافة إلى اللوحة\n" +
    "Effacer l’historique|Clear history|مسح السجل"
  )
    .split("\n")
    .map((x) => {
      const [fr, en, ar] = x.split("|");
      return [fr, { fr, en, ar }];
    }),
);
function localize(label) {
  const lang = s?.language || "fr";
  if (lang === "fr") return label;
  if (label.startsWith("Rechercher avec "))
    return (
      (lang === "ar" ? "البحث عبر " : "Search with ") +
      label
        .slice(16)
        .replace(
          " ou saisir une adresse",
          lang === "ar" ? " أو إدخال عنوان" : " or enter an address",
        )
    );
  const [key, ...rest] = label.split(" · ");
  return [messages.get(key)?.[lang] || key, ...rest].join(" · ");
}
const originals = new WeakMap();
function translateUI(root) {
  if (!root?.isConnected) return;
  const apply = (node, key, text) => {
    if (!text) return;
    const attrs = originals.get(node) || {},
      last = attrs[key],
      source = last?.result === text ? last.source : text;
    const result = source.replace(source.trim(), localize(source.trim()));
    if (result !== text) {
      if (key === "#") node.nodeValue = result;
      else node.setAttribute(key, result);
    }
    attrs[key] = { source, result };
    originals.set(node, attrs);
  };
  const visit = (n) => {
    if (n.nodeType === 3) {
      if (
        !n.parentElement?.closest(
          "script,style,textarea,code,.reading,.note,.turn,.tab span,.sitecard,#address,.board textarea",
        )
      )
        apply(n, "#", n.nodeValue);
    } else if (n.nodeType === 1)
      for (const k of ["title", "aria-label", "placeholder"])
        apply(n, k, n.getAttribute(k));
  };
  visit(root);
  const walk = document.createTreeWalker(
    root,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
  );
  let n;
  while ((n = walk.nextNode())) visit(n);
}
const translator = new MutationObserver((changes) => {
  if (!s || s.language === "fr") return;
  for (const m of changes) {
    if (m.type === "childList") m.addedNodes.forEach(translateUI);
    else translateUI(m.target);
  }
});
function changeLanguage() {
  translator.disconnect();
  document.documentElement.lang = s.language;
  translateUI(document.body);
  if (s.language !== "fr")
    translator.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["title", "placeholder", "aria-label"],
    });
}
