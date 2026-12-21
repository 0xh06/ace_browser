export interface NavDropdownItem {
  label: string;
  description: string;
  href: string;
  external?: boolean;
}

export interface FeatureTab {
  id: string;
  title: string;
  description: string;
  accent: string;
  badge: string;
}

export interface ModItem {
  id: string;
  title: string;
  author: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  palette: [string, string, string];
  variant: 'window' | 'sidebar' | 'bar' | 'cursor' | 'grid' | 'panel';
}

export interface ReleaseChange {
  type: 'Security' | 'Fixed' | 'Added' | 'Change';
  text: string;
  linkLabel?: string;
  linkHref?: string;
}

export interface ReleaseEntry {
  version: string;
  date: string;
  baseVersion?: string;
  summary?: string;
  changes: ReleaseChange[];
}

export interface TeamMember {
  name: string;
  role: string;
  href?: string;
}

/**
 * Central content & branding configuration.
 * Replace `brand`, `logo`, `hero`, and page descriptions with your own assets and copy.
 */
export const siteConfig = {
  brand: {
    name: 'ACE',
    shortName: 'ACE',
    tagline:
      'Beautifully designed, privacy-focused, and packed with features. We care about your experience, not your data.',
    madeByPrefix: 'Made with ❤️ by the',
    teamLabel: 'ACE Team',
  },

  nav: {
    gettingStarted: [
      {
        label: 'Explore Mods',
        description: 'Customize your browsing experience with community mods.',
        href: '/mods',
      },
      {
        label: 'Release Notes',
        description: 'Stay up to date with the latest features and improvements.',
        href: '/release-notes',
      },
      {
        label: 'Community',
        description: 'Join our community channel to chat with other users!',
        href: '#community',
      },
    ] as NavDropdownItem[],
    usefulLinks: [
      {
        label: 'About Us 🌟',
        description: 'Learn more about the team behind the project.',
        href: '/about',
      },
      {
        label: 'Documentation',
        description: 'Learn how to configure and customize with our guides.',
        href: '#docs',
      },
      {
        label: 'GitHub',
        description: 'Contribute to development and explore the open repository.',
        href: 'https://github.com/0xh06/ace_browser',
      },
    ] as NavDropdownItem[],
  },

  home: {
    hero: {
      line1: 'welcome to',
      line2Prefix: 'a ',
      line2Accent: 'calmer',
      line2Suffix: ' internet',
      description:
        'Beautifully designed, privacy-focused, and packed with features. We care about your experience, not your data.',
      primaryCta: { label: 'Download ACE for Windows', href: '/download' },
      secondaryCta: { label: 'Support Us ❤️', href: '/donate' },
    },
    productivity: {
      heading: 'Productivity at its best',
      description:
        'ACE is packed with features that help you stay productive and focused. Browsers should be tools that help you get things done, not distractions that keep you from your work.',
      tabs: [
        {
          id: 'workspaces',
          title: 'Workspaces',
          description:
            'Organize your tabs into Workspaces to keep your projects separate and organized, and switch between them with ease.',
          accent: '#f76f53',
          badge: 'Project Spaces',
        },
        {
          id: 'compact-mode',
          title: 'Compact Mode',
          description:
            "ACE's Compact Mode gives you more screen real estate by hiding the tab bar when you don't need it, and showing it when you do.",
          accent: '#6b8e78',
          badge: 'Full Canvas',
        },
        {
          id: 'glance',
          title: 'Glance',
          description:
            'Glance allows you to quickly switch between your most used tabs, without having to scroll through your history.',
          accent: '#6c7ba8',
          badge: 'Quick Preview',
        },
        {
          id: 'split-view',
          title: 'Split View',
          description:
            'Split View allows you to view two tabs side by side, making it easier to compare and switch between them.',
          accent: '#b87d52',
          badge: 'Side by Side',
        },
      ] as FeatureTab[],
    },
    sponsors: {
      heading: 'Our Sponsors',
      descriptionPrefix:
        'We are grateful to our sponsors for their support. They help us to keep the project alive. You can also be part of this journey by ',
      descriptionLink: 'donating to us directly',
      descriptionSuffix: '!',
      items: [
        { name: 'NORTHWIND', subtitle: 'Cloud Infrastructure', href: '/donate' },
        { name: 'lumina', subtitle: 'Localization Platform', href: '/donate' },
        { name: 'veridian', subtitle: 'Private Mail & Tools', href: '/donate' },
      ],
    },
    values: {
      heading: 'Our Core Values',
      description:
        'We make it not only a priority, but a necessity to ensure that ACE always strikes the right balance between beauty, performance, and privacy.',
      pills: [
        { label: 'Free and open-source', href: '/about', highlight: true, icon: 'code' },
        { label: 'Simple yet powerful', highlight: false, icon: 'check' },
        { label: 'Private and always up-to-date', highlight: false, icon: 'check' },
      ],
    },
  },

  modsPage: {
    heading: 'Explore Mods',
    description:
      'Browse our diverse collection of community-made plugins and themes. Discover a theme to match every mood, and a plugin to fulfill every requirement. Start customizing your browsing experience today!',
  },

  aboutPage: {
    heading: 'About ACE',
    description:
      'We are simply a group of developers and designers who care about your experience on the web. We believe that the internet should be a place where you can explore, learn, and connect without worrying about your data being collected.',
    ctaLabel: 'A little help?',
    teamHeading: 'Main Team',
    teamDescription:
      'This list shows the main team members who are working hard to bring you the best browsing experience.',
    browserTeam: [
      { name: 'Alex M.', role: 'Creator, Lead Architect', href: '#team-alex' },
      { name: 'Camille D.', role: 'Core contributor and macOS build maintainer', href: '#team-camille' },
      { name: 'Mateo R.', role: 'Theme engine & gradient workspace contributor', href: '#team-mateo' },
      { name: 'Nora K.', role: 'Release engineering and code signing' },
      { name: 'Lucas T.', role: 'Linux packaging & Wayland performance', href: '#team-lucas' },
      { name: 'Elena S.', role: 'Split view & workspace interactions', href: '#team-elena' },
    ] as TeamMember[],
    websiteTeam: [
      { name: 'Sora H.', role: 'Web Architect, Refactoring & Technical Enhancements', href: '#team-sora' },
      { name: 'Julian P.', role: 'Brand identity, typography & visual direction', href: '#team-julian' },
      { name: 'Mina L.', role: 'Community triage & documentation maintainer', href: '#team-mina' },
      { name: 'Theo V.', role: 'Release notes & user guides writer', href: '#team-theo' },
    ] as TeamMember[],
    contributorsHeading: 'Contributors',
    contributorsDescription:
      'This list shows the contributors who have helped us to make the project the best it can be.',
  },

  donatePage: {
    heading: 'Donate',
    description:
      'We are a small team of developers working hard to bring you the best browsing experience. If you like what we do, please consider supporting us.',
    tiers: [
      {
        name: 'Patreon',
        description:
          'Patreon allows you to support us with a monthly donation. You can choose the level of support that works best for you.',
        cta: 'Go to Patreon',
        href: '#patreon',
      },
      {
        name: 'Ko-fi',
        description:
          'Ko-fi allows you to support us with a one-time donation. You can choose the amount that works best for you. Monthly donations are also available.',
        cta: 'Go to Ko-fi',
        href: '#kofi',
      },
    ],
  },

  footer: {
    followHeading: 'Follow Us',
    aboutHeading: 'About Us',
    aboutLinks: [
      { label: 'Team & Contributors', href: '/about' },
      { label: 'Privacy Policy', href: '/privacy-policy' },
    ],
    getStartedHeading: 'Get Started',
    getStartedLinks: [
      { label: 'Documentation', href: '/about' },
      { label: 'Explore Mods', href: '/mods' },
      { label: 'Release Notes', href: '/release-notes' },
      { label: 'Preview Build', href: '/download' },
    ],
    getHelpHeading: 'Get Help',
    getHelpLinks: [
      { label: 'Community', href: '/about' },
      { label: 'Uptime Status', href: '/release-notes' },
      { label: 'Report an Issue', href: '/about' },
      { label: 'Security', href: '/privacy-policy' },
    ],
  },
};

const MOD_SEED: Omit<ModItem, 'id'>[] = [
  {
    title: 'Sleek Border',
    author: '@studio_m',
    description: 'Clean browser borders with subtle opacity for a refined, modern look.',
    createdAt: '2026-12-01',
    updatedAt: '2026-12-10',
    palette: ['#222226', '#3a3a42', '#f76f53'],
    variant: 'window',
  },
  {
    title: 'Floating Find Bar',
    author: '@r_dev',
    description: 'Improves the find bar, making it floating with theme match and customization.',
    createdAt: '2026-11-28',
    updatedAt: '2026-12-09',
    palette: ['#f5f3ea', '#e4dfd1', '#2e2e2e'],
    variant: 'bar',
  },
  {
    title: 'Minimal Menu Button',
    author: '@l_design',
    description: 'Compact toolbar menu button with custom spacing and icon alignment.',
    createdAt: '2026-11-24',
    updatedAt: '2026-12-05',
    palette: ['#e9d8f4', '#caa6e8', '#4f46e5'],
    variant: 'grid',
  },
  {
    title: 'Custom Cursor Pack',
    author: '@g_craft',
    description: 'Choose your custom pointer style for tabs, links, and canvas surfaces.',
    createdAt: '2026-11-20',
    updatedAt: '2026-12-03',
    palette: ['#23262b', '#e7e2c8', '#f76f53'],
    variant: 'cursor',
  },
  {
    title: 'Clean Pinned Tabs',
    author: '@s_ui',
    description: 'Hides the reset button that appears when hovering over pinned tabs.',
    createdAt: '2026-11-18',
    updatedAt: '2026-12-02',
    palette: ['#4e3b31', '#2f2723', '#f76f53'],
    variant: 'sidebar',
  },
  {
    title: 'Soft Unloaded Tabs',
    author: '@f_theme',
    description: 'Makes unloaded tabs easier to notice by making them grayscale and translucent.',
    createdAt: '2026-11-15',
    updatedAt: '2026-11-30',
    palette: ['#1e2028', '#333744', '#f76f53'],
    variant: 'grid',
  },
  {
    title: 'Hover Reset Controls',
    author: '@c_labs',
    description: 'Show pinned tab reset control only on hover, even on the active tab.',
    createdAt: '2026-11-12',
    updatedAt: '2026-11-29',
    palette: ['#262626', '#4a4a4a', '#ef4444'],
    variant: 'bar',
  },
  {
    title: 'Clear Audio Indicator',
    author: '@j_audio',
    description: 'Enlarges mute control, hides extra labels, and keeps compact sidebar readable.',
    createdAt: '2026-11-08',
    updatedAt: '2026-11-27',
    palette: ['#1b1e29', '#2c3245', '#60a5fa'],
    variant: 'sidebar',
  },
  {
    title: 'Clickable Scroll Track',
    author: '@t_motion',
    description: 'Makes the sidebar scroll track directly clickable for faster navigation.',
    createdAt: '2026-11-04',
    updatedAt: '2026-11-25',
    palette: ['#1f2127', '#323640', '#a3a8b8'],
    variant: 'sidebar',
  },
  {
    title: 'Refined Switcher Panel',
    author: '@p_panel',
    description: 'Re-style and add customization options for the keyboard tab switcher panel.',
    createdAt: '2026-11-01',
    updatedAt: '2026-11-21',
    palette: ['#2b2a33', '#49475a', '#f2f0e3'],
    variant: 'panel',
  },
  {
    title: 'Tab Typography Scale',
    author: '@a_type',
    description: 'Adjust tab, folder, and workspace label sizes for comfortable reading.',
    createdAt: '2026-10-28',
    updatedAt: '2026-11-19',
    palette: ['#434549', '#61646a', '#f2f0e3'],
    variant: 'bar',
  },
  {
    title: 'Compact Audio Badge',
    author: '@d_icon',
    description: 'Enhance audio and mute badges across compact and expanded sidebar modes.',
    createdAt: '2026-10-22',
    updatedAt: '2026-11-14',
    palette: ['#24262d', '#3a3e4c', '#8b5cf6'],
    variant: 'panel',
  },
];

const EXTRA_TITLES = [
  'Quiet Scrollbars',
  'Warm Cream Theme',
  'Glass Toolbar',
  'Focus Dimmer',
  'Tab Counter Pill',
  'Minimal Status Bar',
  'Rounded Media Frame',
  'Compact URL Bar',
  'Workspace Color Badges',
  'Subtle Tab Dividers',
  'Adaptive Accent Tint',
  'Reader Margin Comfort',
  'Smooth Reveal Sidebar',
  'Keyboard Hint Overlay',
  'High Contrast Focus',
];

export const MODS_CATALOG: ModItem[] = Array.from({ length: 77 }, (_, index) => {
  const base = MOD_SEED[index % MOD_SEED.length];
  if (index < MOD_SEED.length) {
    return { id: `mod-${index + 1}`, ...base };
  }
  const cycle = Math.floor(index / MOD_SEED.length);
  const titleBase = EXTRA_TITLES[(index - MOD_SEED.length) % EXTRA_TITLES.length];
  const day = String(Math.max(1, 28 - (index % 27))).padStart(2, '0');
  const month = index % 2 === 0 ? '10' : '09';
  return {
    id: `mod-${index + 1}`,
    title: cycle > 1 ? `${titleBase} v${cycle}` : titleBase,
    author: base.author,
    description: base.description,
    createdAt: `2026-${month}-${day}`,
    updatedAt: `2026-11-${day}`,
    palette: base.palette,
    variant: base.variant,
  };
});

export const RELEASE_NOTES: ReleaseEntry[] = [
  {
    version: 'v1.26',
    date: 'December 8, 2026',
    baseVersion: 'Core 162.0',
    changes: [
      { type: 'Security', text: 'Various stability and sandbox security updates.' },
      { type: 'Fixed', text: 'Fixed workspace menus appearing empty on desktop full screen.' },
      { type: 'Fixed', text: 'Improved floating search bar responsiveness under heavy tab loads.' },
      { type: 'Fixed', text: 'Muted tabs now show a clear slashed audio indicator in compact mode.' },
      { type: 'Fixed', text: 'Fixed loading indicator reacting to background tab updates.' },
      { type: 'Fixed', text: 'Windows now restore reliably to saved coordinates across displays.' },
      { type: 'Fixed', text: 'Fixed page jumping while typing in rich text editors.' },
      { type: 'Fixed', text: 'More bug fixes and improvements.' },
      { type: 'Added', text: 'Split views reworked with per-pane toolbars and quick layout switching.' },
      { type: 'Added', text: 'Workspaces can now be locked with system biometrics or PIN.' },
      { type: 'Added', text: 'Developer mode badge for local development servers with quick inspector access.' },
    ],
  },
  {
    version: 'v1.25.1',
    date: 'December 4, 2026',
    baseVersion: 'Core 161.0.1',
    changes: [
      { type: 'Fixed', text: 'Fixed helper window placement across desktop spaces.' },
      { type: 'Fixed', text: 'Fixed compact address bar clipping on high-DPI displays.' },
      { type: 'Fixed', text: 'Inactive spaces are no longer announced unnecessarily to screen readers.' },
      { type: 'Fixed', text: 'Fixed insecure subresources not upgrading to HTTPS on select sites.' },
      { type: 'Fixed', text: 'More bug fixes and rendering performance improvements.' },
      { type: 'Added', text: 'Added customizable shortcut to open Preferences across desktop platforms.' },
      { type: 'Added', text: 'System dialogs now match your configured interface language.' },
    ],
  },
  {
    version: 'v1.25',
    date: 'November 27, 2026',
    baseVersion: 'Core 161.0',
    changes: [
      { type: 'Security', text: 'Various security and privacy isolation fixes.' },
      { type: 'Fixed', text: 'Improved recovery from session backups so pinned tabs stay intact.' },
      { type: 'Fixed', text: 'Keyboard tab shortcuts now skip temporary preview overlays.' },
      { type: 'Fixed', text: 'Switching spaces and moving tabs now uses significantly less CPU.' },
      { type: 'Fixed', text: 'Fixed memory leaks when closing windows or theme editors.' },
      { type: 'Added', text: 'Introducing Quick Window for lightweight link previews and instant lookups.' },
      { type: 'Added', text: 'Dedicated redesigned settings window with instant search.' },
      { type: 'Added', text: 'Links can now open directly into split view with Alt+click.' },
      { type: 'Change', text: 'Quick preview now opens with Shift+click by default on fresh profiles.' },
      { type: 'Change', text: 'Imported history preserves visit frequency for smarter address bar ranking.' },
    ],
  },
  {
    version: 'v1.24.3',
    date: 'November 17, 2026',
    baseVersion: 'Core 160.0.1',
    changes: [
      { type: 'Security', text: 'Various security fixes and dependency updates.' },
      { type: 'Fixed', text: 'Fixed closed windows remaining referenced in background memory.' },
      { type: 'Fixed', text: 'Smooth gradient transitions when switching between themed spaces.' },
      { type: 'Fixed', text: 'Improved startup latency when opening new windows with mods enabled.' },
      { type: 'Added', text: 'Copy link shortcut now supports copying all selected tabs at once.' },
      { type: 'Change', text: 'Zoom level indicator now shows as a subtle toast when zooming.' },
    ],
  },
  {
    version: 'v1.24.2',
    date: 'November 11, 2026',
    baseVersion: 'Core 160.0',
    changes: [
      { type: 'Security', text: 'Various security fixes.' },
      { type: 'Fixed', text: 'Fixed first typed character occasionally dropped in floating search bar.' },
      { type: 'Fixed', text: 'Restored meaningful filenames when saving exported PDF documents.' },
      { type: 'Added', text: 'Picture-in-Picture player now includes 0.25x to 2.0x playback speed controls.' },
      { type: 'Added', text: 'Hardware-accelerated canvas rendering enabled for supported desktop GPUs.' },
      { type: 'Change', text: 'Address bar context menu distinguishes search terms from web addresses.' },
    ],
  },
  {
    version: 'v1.24.1',
    date: 'November 5, 2026',
    baseVersion: 'Core 159.0.1',
    changes: [
      { type: 'Security', text: 'Various security fixes.' },
      { type: 'Fixed', text: 'Fixed passkey sign-in across related domains.' },
      { type: 'Fixed', text: 'Fixed color channel swap on select WebGL video call effects.' },
      { type: 'Added', text: 'New texture grain options added to the workspace theme picker.' },
      { type: 'Change', text: 'Redesigned About dialog with cleaner version diagnostics.' },
    ],
  },
  {
    version: 'v1.24',
    date: 'October 28, 2026',
    baseVersion: 'Core 159.0',
    changes: [
      { type: 'Security', text: 'Various security fixes.' },
      { type: 'Fixed', text: 'Fixed expanded preview tabs appearing in the wrong workspace.' },
      { type: 'Fixed', text: 'Reduced memory growth for long-running web conference tabs.' },
      { type: 'Added', text: 'Import spaces and profiles seamlessly from other workspace browsers.' },
      { type: 'Change', text: 'Keyboard shortcuts editor improved with conflict detection.' },
    ],
  },
  {
    version: 'v1.23.4',
    date: 'October 20, 2026',
    baseVersion: 'Core 158.0.1',
    changes: [
      { type: 'Security', text: 'Updated certificate revocation blocklists.' },
      { type: 'Fixed', text: 'Fixed sidebar hiding unexpectedly while pointer hovers inside.' },
      { type: 'Fixed', text: 'Fixed multi-monitor window placement restoring on secondary displays.' },
      { type: 'Added', text: 'Added focus highlight mode to isolate key page sections.' },
    ],
  },
  {
    version: 'v1.23.3',
    date: 'October 15, 2026',
    baseVersion: 'Core 158.0',
    changes: [
      { type: 'Security', text: 'Various security fixes.' },
      { type: 'Fixed', text: 'Improved animation smoothness across URL bar and sidebar transitions.' },
      { type: 'Added', text: 'Command-line flag added to launch directly into a named workspace.' },
      { type: 'Change', text: 'Sub-pixel scroll positioning enabled for smoother high-DPI scrolling.' },
    ],
  },
  {
    version: 'v1.23.2',
    date: 'October 9, 2026',
    changes: [
      { type: 'Fixed', text: 'Session backup filenames now use local calendar dates.' },
      { type: 'Fixed', text: 'Fixed minimum sidebar width when pinned to the right edge.' },
      { type: 'Added', text: 'Added Open Library command to the quick command palette.' },
    ],
  },
  {
    version: 'v1.23.1',
    date: 'October 6, 2026',
    baseVersion: 'Core 157.0.1',
    changes: [
      { type: 'Security', text: 'Various security fixes.' },
      { type: 'Fixed', text: 'Fixed translucent sidebar contrast on light wallpapers.' },
      { type: 'Added', text: 'Added keyboard shortcut (Alt+Shift+L) to toggle Library view.' },
    ],
  },
  {
    version: 'v1.23',
    date: 'October 1, 2026',
    baseVersion: 'Core 157.0',
    summary:
      'Introducing Library! A calmer place to organize and access your history, media, downloads, and spaces.',
    changes: [
      { type: 'Security', text: 'Various security fixes.' },
      { type: 'Fixed', text: 'Significant startup speedups with large tab collections.' },
      { type: 'Added', text: 'Introducing Library for unified history, media, and download browsing.' },
      { type: 'Added', text: 'Resize the sidebar smoothly even while auto-hide mode is enabled.' },
      { type: 'Change', text: 'Subtle frosted glass blur applied to command bar and floating overlays.' },
    ],
  },
  {
    version: 'v1.22.3',
    date: 'September 23, 2026',
    baseVersion: 'Core 156.0.1',
    changes: [
      { type: 'Fixed', text: 'Fixed context menu actions on the floating address bar.' },
      { type: 'Fixed', text: 'Fixed overflow extension ordering in single toolbar mode.' },
      { type: 'Added', text: 'Command bar searches across open tabs and folders faster.' },
    ],
  },
  {
    version: 'v1.22.2',
    date: 'September 16, 2026',
    baseVersion: 'Core 156.0',
    changes: [
      { type: 'Security', text: 'Various security fixes.' },
      { type: 'Fixed', text: 'Fixed subtitles positioning in Picture-in-Picture windows.' },
      { type: 'Added', text: 'New quick actions added to the command bar for tab duplication.' },
      { type: 'Change', text: 'Built-in PDF viewer starts up to 45% faster on large documents.' },
    ],
  },
  {
    version: 'v1.22.1',
    date: 'September 12, 2026',
    changes: [
      { type: 'Fixed', text: 'Improved scroll energy efficiency and battery life during video playback.' },
      { type: 'Added', text: 'Option to sync open tabs alongside Spaces and Folders across devices.' },
    ],
  },
  {
    version: 'v1.22',
    date: 'September 3, 2026',
    baseVersion: 'Core 155.0',
    summary:
      'Sync your Spaces across devices and enjoy a refreshed workspace chrome with smoother animations.',
    changes: [
      { type: 'Security', text: 'Various security fixes.' },
      { type: 'Fixed', text: 'Fixed arrow-key scrolling on pages with nested embedded frames.' },
      { type: 'Added', text: 'Cross-device sync for Spaces, Folders, and pinned tabs.' },
      { type: 'Change', text: 'Increased sidebar label legibility across compact and expanded widths.' },
    ],
  },
];
