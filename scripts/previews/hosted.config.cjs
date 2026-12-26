const config = require('./docusaurus.config.js');
module.exports = {
  ...config,
  url: `https://${process.env.FAIR_MONEY_DOMAIN}`,
  baseUrl: '/docs/',
};
