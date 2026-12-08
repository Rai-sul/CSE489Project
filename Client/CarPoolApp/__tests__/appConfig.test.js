/* global describe, it, expect */
const makeConfig = require('../app.config.js');

describe('Expo config', () => {
  it('keeps OpenStreetMap configuration independent of provider credentials', () => {
    const config = { name: 'CarPoolApp', plugins: ['@maplibre/maplibre-react-native'] };

    expect(makeConfig({ config })).toMatchObject({
      name: 'CarPoolApp',
      plugins: ['@maplibre/maplibre-react-native', '@react-native-community/datetimepicker'],
    });
  });
});
