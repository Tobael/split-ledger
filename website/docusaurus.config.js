// @ts-check

const appUrl = `https://${process.env.FAIR_MONEY_DOMAIN || "money.betz.coffee"}`;

/** @type {import('@docusaurus/types').Config} */
const config = {
  title: 'Fair Money',
  tagline: 'Share expenses offline with end-to-end encryption and no account',
  url: appUrl,
  baseUrl: '/docs/',
  organizationName: 'Tobael',
  projectName: 'fair-money',
  favicon: 'img/euro-lock.svg',
  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  markdown: {
    format: 'detect',
    mermaid: true,
    hooks: { onBrokenMarkdownLinks: 'throw' },
  },
  i18n: { defaultLocale: 'en', locales: ['en', 'de'] },
  presets: [
    ['classic', {
      docs: {
        path: '../docs',
        routeBasePath: '/',
        numberPrefixParser: false,
        sidebarPath: './sidebars.js',
        editUrl: ({ locale, docPath }) => {
          const source = locale === 'en' ? 'docs' : `website/i18n/${locale}/docusaurus-plugin-content-docs/current`;
          return `https://github.com/Tobael/fair-money/edit/main/${source}/${docPath}`;
        },
      },
      blog: false,
      theme: { customCss: './src/css/custom.css' },
    }],
  ],
  themes: [
    '@docusaurus/theme-mermaid',
    ['@easyops-cn/docusaurus-search-local', {
      hashed: true,
      indexBlog: false,
      language: ['en', 'de'],
      docsDir: '../docs',
      docsRouteBasePath: '/',
      highlightSearchTermsOnTargetPage: true,
    }],
  ],
  themeConfig: {
    docs: { sidebar: { autoCollapseCategories: true, hideable: true } },
    navbar: {
      title: 'Fair Money',
      logo: { alt: 'Fair Money', src: 'img/euro-lock.svg' },
      items: [
        { to: '/guide/', label: 'Guide', position: 'left', exact: true },
        { to: '/design/00-overview', label: 'Architecture', position: 'left' },
        { to: '/relay-self-hosting', label: 'Self-host', position: 'left' },
        { to: '/changelog', label: 'Changelog', position: 'left' },
        { type: 'localeDropdown', position: 'right' },
        { href: appUrl, label: 'Open app', position: 'right' },
        { href: 'https://github.com/Tobael/fair-money', label: 'GitHub', position: 'right' },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Documentation',
          items: [
            { label: 'Getting started', to: '/guide/' },
            { label: 'Protocol specification', to: '/protocol/v3/' },
            { label: 'Changelog', to: '/changelog/' },
          ],
        },
        {
          title: 'Project',
          items: [
            { label: 'Source repository', href: 'https://github.com/Tobael/fair-money' },
            { label: 'Web application', href: appUrl },
          ],
        },
      ],
      copyright: 'Fair Money documentation',
    },
    colorMode: { respectPrefersColorScheme: true },
  },
};

module.exports = config;
