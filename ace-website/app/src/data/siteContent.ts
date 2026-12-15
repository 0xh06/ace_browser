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
    name: 'Ace Browser',
    shortName: 'Ace',
    tagline:
      'Beautifully designed, privacy-focused, and packed with features. We care about your experience, not your data.',
    madeByPrefix: 'Made with ❤️ by the',
    teamLabel: 'Ace Team',
  },

  nav: {
    gettingStarted: [
      {
        label: 'Explore Mods',
        description: 'Customize your browsing experience with community mods.',
        href: '/mods',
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
        href: '#github',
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
      primaryCta: { label: 'Beta is now available!', href: '/download' },
      secondaryCta: { label: 'Support Us ❤️', href: '/donate' },
    },
    productivity: {
      heading: 'Productivity at its best',
      description:
        'Ace is packed with features that help you stay productive and focused. Browsers should be tools that help you get things done, not distractions that keep you from your work.',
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
            "Ace's Compact Mode gives you more screen real estate by hiding the tab bar when you don't need it, and showing it when you do.",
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
        'We make it not only a priority, but a necessity to ensure that Ace always strikes the right balance between beauty, performance, and privacy.',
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
    heading: 'About Ace',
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
      { label: 'Preview Build', href: '/download' },
    ],
    getHelpHeading: 'Get Help',
    getHelpLinks: [
      { label: 'Community', href: '/about' },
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

// Release notes are hidden while the app is in beta.
export const RELEASE_NOTES: ReleaseEntry[] = [
  {
    version: 'v0.1.0 beta',
    date: 'Beta',
    changes: [],
  },
];
