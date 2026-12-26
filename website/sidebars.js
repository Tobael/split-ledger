/** @type {import('@docusaurus/plugin-content-docs').SidebarsConfig} */
const sidebars = {
  documentation: [
    'index',
    {
      type: 'category', label: 'Use Fair Money', collapsed: true,
      items: [
        { type: 'doc', id: 'flows/01-group-creation', label: 'Create a group' },
        { type: 'doc', id: 'flows/02-invitation-join', label: 'Invite and join' },
        { type: 'doc', id: 'flows/03-adding-expense', label: 'Expenses and settlements' },
        { type: 'doc', id: 'flows/04-synchronization', label: 'Work offline and sync' },
        { type: 'doc', id: 'design/11-multi-device-sync', label: 'Use multiple devices' },
      ],
    },
    {
      type: 'category', label: 'How it works', collapsed: true,
      link: { type: 'doc', id: 'design/00-overview' },
      items: [
        'security',
        { type: 'doc', id: 'design/01-architecture', label: 'System architecture' },
        { type: 'doc', id: 'design/02-data-models', label: 'Participants and operations' },
        { type: 'doc', id: 'design/03-crypto-flows', label: 'Keys and encryption' },
        { type: 'doc', id: 'design/04-ledger-validation', label: 'Validate and project history' },
        { type: 'doc', id: 'design/05-sync-protocol', label: 'Synchronization protocol' },
        { type: 'doc', id: 'design/06-relay-server', label: 'The relay' },
        { type: 'doc', id: 'design/07-threat-model', label: 'Threat model' },
        { type: 'doc', id: 'design/15-cryptographic-agility', label: 'Cryptographic agility' },
      ],
    },
    {
      type: 'category', label: 'Self-host', collapsed: true,
      items: [
        { type: 'doc', id: 'relay-self-hosting', label: 'Run a relay' },
        { type: 'doc', id: 'traefik-security', label: 'Secure ingress' },
        { type: 'doc', id: 'design/12-scalability', label: 'Capacity and retention' },
      ],
    },
    {
      type: 'category', label: 'Develop and contribute', collapsed: true,
      items: [
        { type: 'doc', id: 'development', label: 'Local development' },
      ],
    },
    {
      type: 'category', label: 'Reference', collapsed: true,
      items: [
        { type: 'doc', id: 'protocol/v3/README', label: 'Protocol v3 specification' },
        { type: 'doc', id: 'design/10-key-management-ux', label: 'Identity UX design' },
        { type: 'doc', id: 'identity-backup', label: 'Identity backup and restore' },
        { type: 'doc', id: 'design/09-libraries', label: 'Library decisions' },
        {
          type: 'category', label: 'Testing', collapsed: true,
          items: [
            'design/13-testing-strategy',
            'manual-web-test-plan',
            'manual-web-test-results',
          ],
        },
      ],
    },
    'changelog',
  ],
};

module.exports = sidebars;
