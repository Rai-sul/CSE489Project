/* global jest */
require('@testing-library/jest-native/extend-expect');

// h3-js builds a utf-16le TextDecoder when it loads; the TextDecoder that
// jest-expo installs only knows utf-8. Node's handles both.
global.TextDecoder = require('util').TextDecoder;

// Mock Supabase
jest.mock('./lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithOAuth: jest.fn(),
      signOut: jest.fn(),
      getUser: jest.fn(),
      getSession: jest.fn(),
    },
  },
  signInWithOAuth: jest.fn(),
  signOut: jest.fn(),
  getCurrentUser: jest.fn(),
  getSession: jest.fn(),
  oAuthProviders: ['google', 'facebook'],
}));

// Mock AsyncStorage
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

// Mock expo modules
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  }),
  useLocalSearchParams: () => ({}),
}));

// Mock MapLibre's native views for Jest; Android rendering is tested in a development build.
jest.mock('@maplibre/maplibre-react-native', () => {
  return {
    __esModule: true,
    Map: jest.fn((props) => props.children),
    Camera: jest.fn(() => null),
    Marker: jest.fn(() => null),
  };
});

// Suppress console warnings in tests
global.console = {
  ...console,
  warn: jest.fn(),
  error: jest.fn(),
};
