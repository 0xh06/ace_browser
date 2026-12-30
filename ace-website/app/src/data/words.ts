export const locales = ['fr', 'en', 'es', 'de', 'pt', 'ar'] as const;
export type Language = (typeof locales)[number];
export const languages = ['Français', 'English', 'Español', 'Deutsch', 'Português', 'العربية'];
export const regions = ['fr_FR', 'en_US', 'es_ES', 'de_DE', 'pt_PT', 'ar_MA'];
export const texts = {
  home: 'Accueil|Home|Inicio|Startseite|Início|الرئيسية',
  download: 'Télécharger|Download|Descargar|Herunterladen|Transferir|تنزيل',
  about: 'À propos|About|Acerca de ACE|Über ACE|Sobre o ACE|عن ACE',
  'release-notes': 'Versions|Releases|Versiones|Versionen|Versões|الإصدارات',
  'privacy-policy': 'Confidentialité|Privacy|Privacidad|Datenschutz|Privacidade|الخصوصية',
  guide: 'Guide de démarrage|Getting started|Primeros pasos|Einstieg|Primeiros passos|دليل البدء',
  support: 'Assistance|Support|Ayuda|Hilfe|Ajuda|المساعدة',
  roadmap: 'Feuille de route|Roadmap|Hoja de ruta|Roadmap|Plano de desenvolvimento|خارطة الطريق',
  cloud: 'ACE Cloud',
  mods: 'Personnalisation|Customization|Personalización|Anpassung|Personalização|التخصيص',
  donate: 'Contribuer|Contribute|Contribuir|Mitmachen|Contribuir|المساهمة',
  news: 'Journal|Journal|Noticias|Neuigkeiten|Notícias|الأخبار',
  themes: 'Thèmes|Themes|Temas|Designs|Temas|السمات',
  extensions: 'Extensions|Extensions|Extensiones|Erweiterungen|Extensões|الإضافات',
  developers: 'Développeurs|Developers|Desarrolladores|Entwickler|Programadores|المطورون',
  brand:
    'Identité visuelle|Brand assets|Identidad visual|Markenmaterial|Identidade visual|الهوية البصرية',
  compare: 'Comparatif|Comparison|Comparativa|Vergleich|Comparação|المقارنة',
  status:
    'État des services|Service status|Estado de los servicios|Dienststatus|Estado dos serviços|حالة الخدمات',
  security:
    'Centre de sécurité|Security center|Centro de seguridad|Sicherheitscenter|Centro de segurança|مركز الأمان',
  account: 'Mon espace|My account|Mi cuenta|Mein Konto|A minha conta|حسابي',
  explore: 'Découvrir|Explore|Explorar|Entdecken|Explorar|استكشف',
  features: 'Fonctionnalités|Features|Funciones|Funktionen|Funcionalidades|المزايا',
  resources: 'Ressources|Resources|Recursos|Ressourcen|Recursos|الموارد',
  lang: 'Langue|Language|Idioma|Sprache|Idioma|اللغة',
  appearance: 'Apparence|Appearance|Apariencia|Darstellung|Aspeto|المظهر',
  system: 'Système|System|Sistema|System|Sistema|النظام',
  dark: 'Sombre|Dark|Oscuro|Dunkel|Escuro|داكن',
  light: 'Clair|Light|Claro|Hell|Claro|فاتح',
  skip: 'Aller au contenu|Skip to content|Ir al contenido|Zum Inhalt|Saltar para o conteúdo|انتقل إلى المحتوى',
  headline: 'Votre web,|Your web,|Tu web,|Dein Web,|A tua web,|تصفّح الويب',
  accent: 'partout.|everywhere.|en todas partes.|überall.|em todo o lado.|أينما كنت.',
  tagline:
    'Un navigateur pour organiser vos onglets, lire hors ligne et reprendre votre lecture sur un autre appareil.|One browser to organize your tabs, read offline and pick up where you left off on another device.|Un navegador para organizar tus pestañas, leer sin conexión y continuar en otro dispositivo.|Organisiere deine Tabs, lies offline und mach auf einem anderen Gerät weiter.|Organiza os teus separadores, lê offline e continua noutro dispositivo.|متصفح لتنظيم علامات التبويب والقراءة دون اتصال ومتابعة القراءة على جهاز آخر.',
  demo: 'Essayer la démo|Try the demo|Probar la demo|Demo starten|Experimentar|جرّب العرض',
  other:
    'Tous les appareils|All devices|Todos los dispositivos|Alle Geräte|Todos os dispositivos|كل الأجهزة',
  newtab: 'Nouvel onglet|New tab|Nueva pestaña|Neuer Tab|Novo separador|علامة تبويب جديدة',
  search:
    'Rechercher sur le web|Search the web|Buscar en la web|Im Web suchen|Pesquisar na web|البحث في الويب',
  read: 'Au cœur des Alpes|Into the Alps|En los Alpes|Mitten in den Alpen|No coração dos Alpes|في قلب جبال الألب',
  story:
    'Depuis le col, un sentier longe la crête. Au premier virage, le lac apparaît entre deux pins.|From the pass, a path follows the ridge. At the first bend, the lake comes into view between two pines.|Desde el puerto, un sendero sigue la cresta. En la primera curva aparece el lago entre dos pinos.|Vom Pass führt ein Weg am Grat entlang. Hinter der ersten Kurve taucht der See zwischen zwei Kiefern auf.|Do alto, um trilho segue a crista. Na primeira curva, o lago surge entre dois pinheiros.|يمتد مسار على طول القمة. وعند المنعطف الأول تظهر البحيرة بين شجرتي صنوبر.',
  send: 'Lire sur le PC|Read on PC|Leer en el PC|Am PC lesen|Ler no PC|القراءة على الحاسوب',
  return:
    'Retour au mobile|Back to mobile|Volver al móvil|Zurück zum Handy|Voltar ao telemóvel|العودة للهاتف',
  local:
    'Démo locale · aucun envoi|Local demo · nothing sent|Demo local · sin envío|Lokale Demo · kein Versand|Demonstração local · sem envio|عرض محلي دون إرسال',
  try: 'Testez le passage du mobile au PC|Try switching from phone to PC|Pasa del móvil al PC|Vom Handy zum PC wechseln|Passa do telemóvel para o PC|انتقل من الهاتف إلى الحاسوب',
  tryText:
    'Envoyez la lecture de la démo, puis revenez sur le téléphone. Pour vos propres pages, associez vos appareils à votre relais ACE Cloud.|Send the sample article, then return to your phone. To share your own pages, pair devices with your ACE Cloud relay.|Envía el artículo de prueba y vuelve al móvil. Para compartir tus páginas, conecta los dispositivos a tu servidor ACE Cloud.|Sende den Beispielartikel und wechsle zurück zum Handy. Für eigene Seiten verbinde die Geräte mit deinem ACE Cloud-Server.|Envia o artigo de exemplo e volta ao telemóvel. Para partilhares páginas, liga os dispositivos ao teu servidor ACE Cloud.|أرسل المقال التجريبي ثم عد إلى الهاتف. لمشاركة صفحاتك اربط الأجهزة بخادم ACE Cloud الخاص بك.',
  stable:
    'Version principale|Main release|Versión principal|Hauptversion|Versão principal|الإصدار الرئيسي',
  trial: 'Version de test|Test build|Versión de prueba|Testversion|Versão de teste|إصدار تجريبي',
  previous:
    'Versions précédentes|Previous releases|Versiones anteriores|Frühere Versionen|Versões anteriores|الإصدارات السابقة',
  checked:
    'Empreintes SHA-256|SHA-256 checksums|Sumas SHA-256|SHA-256-Prüfsummen|Somas SHA-256|بصمات SHA-256',
  match:
    'Pour cet appareil|For this device|Para este dispositivo|Für dieses Gerät|Para este dispositivo|لهذا الجهاز',
  windows:
    'Télécharger pour Windows|Download for Windows|Descargar para Windows|Für Windows herunterladen|Transferir para Windows|تنزيل لنظام Windows',
  open: 'Ouvrir|Open|Abrir|Öffnen|Abrir|فتح',
  source: 'Source|Source|Fuente|Quelle|Fonte|المصدر',
  all: 'Tout|All|Todo|Alle|Tudo|الكل',
  filter: 'Filtrer|Filter|Filtrar|Filtern|Filtrar|تصفية',
  clear: 'Effacer|Clear|Borrar|Löschen|Limpar|مسح',
  ready: 'Disponible|Available|Disponible|Verfügbar|Disponível|متاح',
  next: 'À l’étude|Under consideration|En estudio|In Prüfung|Em estudo|قيد الدراسة',
  retry: 'Revérifier|Check again|Comprobar|Erneut prüfen|Verificar|تحقق مجددًا',
  unknown: 'Non vérifié|Not verified|Sin verificar|Ungeprüft|Não verificado|لم يتم التحقق',
  empty: 'Aucun résultat|No results|Sin resultados|Keine Treffer|Sem resultados|لا نتائج',
  guideTheme:
    'Dans ACE, ouvrez Studio avec Ctrl+K puis choisissez le thème du même nom.|In ACE, open Studio with Ctrl+K and choose the matching theme.|En ACE, abre Studio con Ctrl+K y elige el tema del mismo nombre.|Öffne Studio mit Strg+K und wähle das gleichnamige Design.|Abre o Studio com Ctrl+K e escolhe o tema com o mesmo nome.|افتح Studio عبر Ctrl+K واختر السمة التي تحمل الاسم نفسه.',
  saved: 'Enregistré|Saved|Guardado|Gespeichert|Guardado|تم الحفظ',
  save: 'Enregistrer|Save|Guardar|Speichern|Guardar|حفظ',
  connect: 'Se connecter|Sign in|Conectar|Anmelden|Iniciar sessão|تسجيل الدخول',
  logout: 'Se déconnecter|Sign out|Salir|Abmelden|Sair|تسجيل الخروج',
  devices: 'Appareils|Devices|Dispositivos|Geräte|Dispositivos|الأجهزة',
  copies: 'Sauvegardes|Backups|Copias|Sicherungen|Cópias|النسخ الاحتياطية',
  alerts: 'Notifications|Notifications|Notificaciones|Benachrichtigungen|Notificações|الإشعارات',
  invite: 'Inviter|Invite|Invitar|Einladen|Convidar|دعوة',
  revoke: 'Révoquer|Revoke|Revocar|Entfernen|Revogar|إلغاء الوصول',
  cancel: 'Annuler|Cancel|Cancelar|Abbrechen|Cancelar|إلغاء',
  link: 'Lien d’invitation ou de récupération|Invitation or recovery link|Enlace de invitación o recuperación|Einladungs- oder Wiederherstellungslink|Ligação de convite ou recuperação|رابط الدعوة أو الاسترداد',
  name: 'Nom de cet appareil|Device name|Nombre del dispositivo|Gerätename|Nome do dispositivo|اسم الجهاز',
  notice:
    'Le propriétaire peut retirer un appareil. Les fichiers déjà reçus restent sur celui-ci.|Owners can revoke a device. Previously received files stay on it.|El propietario puede revocar un dispositivo. Los archivos recibidos permanecen en él.|Der Eigentümer kann Geräte entfernen. Empfangene Dateien bleiben dort erhalten.|O proprietário pode remover dispositivos. Os ficheiros recebidos permanecem no dispositivo.|يمكن للمالك إلغاء الوصول. تبقى الملفات المستلمة على الجهاز.',
};
export const translate = (lang: Language, row: string) =>
  row.split('|')[locales.indexOf(lang)] ?? row.split('|')[0];
export const words = (lang: Language) =>
  Object.fromEntries(Object.entries(texts).map(([k, v]) => [k, translate(lang, v)])) as Record<
    keyof typeof texts,
    string
  >;
