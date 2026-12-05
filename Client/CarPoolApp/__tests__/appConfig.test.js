/* global describe, it, expect */
const makeConfig = require('../app.config.js');

describe('Expo config', () => {
  it('preserves the config without requiring Google Maps build credentials', () => {
    const config = { name: 'CarPoolApp', plugins: ['@maplibre/maplibre-react-native'] };

    expect(makeConfig({ config })).toBe(config);
  });
});
