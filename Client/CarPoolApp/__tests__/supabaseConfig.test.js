/* global jest, describe, it, expect, afterEach */
jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({ auth: {} })),
}));

const originalEnv = { ...process.env };

describe('Supabase client configuration', () => {
  afterEach(() => {
    process.env = { ...originalEnv };
    jest.resetModules();
    jest.clearAllMocks();
  });

  it('accepts EXPO_PUBLIC_SUPABASE_KEY when the anon-key variable is absent', () => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_KEY = 'test-anon-key';
    delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

    jest.requireActual('../lib/supabase');

    expect(require('@supabase/supabase-js').createClient).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'test-anon-key',
      expect.any(Object)
    );
  });
});
