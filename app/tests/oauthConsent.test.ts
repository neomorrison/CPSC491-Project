import { describe, expect, it, vi } from 'vitest';

// the real file talks to Supabase through React Native storage, which doesn't exist in a test
vi.mock('../src/lib/supabase', () => ({ supabase: {} }));

import { consentIdFromLocation, hostOf } from '../src/lib/oauthConsent';

describe('consentIdFromLocation', () => {
  it('finds the request id on the consent address', () => {
    expect(consentIdFromLocation('/CPSC491-Project/oauth/consent', '?authorization_id=abc123')).toBe('abc123');
    expect(consentIdFromLocation('/oauth/consent/', '?authorization_id=abc123&x=1')).toBe('abc123');
  });

  it('is null anywhere else in the app', () => {
    expect(consentIdFromLocation('/CPSC491-Project/', '')).toBeNull();
    expect(consentIdFromLocation('/CPSC491-Project/', '?authorization_id=abc123')).toBeNull();
    expect(consentIdFromLocation('/oauth/consent/extra', '?authorization_id=abc123')).toBeNull();
  });

  it('is null when the id is missing or empty', () => {
    expect(consentIdFromLocation('/oauth/consent', '')).toBeNull();
    expect(consentIdFromLocation('/oauth/consent', '?authorization_id=')).toBeNull();
    expect(consentIdFromLocation('/oauth/consent', '?authorization_id=%20')).toBeNull();
  });
});

describe('hostOf', () => {
  it('shows just the site a user will be sent back to', () => {
    expect(hostOf('https://claude.ai/api/mcp/auth_callback')).toBe('claude.ai');
    expect(hostOf('http://localhost:6274/oauth/callback')).toBe('localhost:6274');
  });

  it('falls back to the text when it is not an address', () => {
    expect(hostOf('not an address')).toBe('not an address');
  });
});
