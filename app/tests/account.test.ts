import { describe, expect, it, vi } from 'vitest';

// the real files need React Native and Supabase, which don't exist in a test
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('../src/lib/supabase', () => ({ supabase: {} }));

import { readResetLink } from '../src/lib/account';

describe('readResetLink', () => {
  it('reads the login out of a reset email link', () => {
    expect(readResetLink('#access_token=abc&expires_in=3600&refresh_token=def&token_type=bearer&type=recovery')).toEqual({
      kind: 'reset',
      accessToken: 'abc',
      refreshToken: 'def',
    });
  });

  it('ignores normal page loads and other kinds of links', () => {
    expect(readResetLink('')).toBeNull();
    expect(readResetLink('#access_token=abc&refresh_token=def&type=signup')).toBeNull();
    expect(readResetLink('#type=recovery&access_token=abc')).toBeNull();
  });

  it('says when the link expired', () => {
    const link = readResetLink('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
    expect(link).toEqual({ kind: 'error', message: 'That reset link expired. Ask for a new one.' });
  });

  it('passes on any other error from Supabase', () => {
    expect(readResetLink('#error=server_error&error_description=Something+broke')).toEqual({
      kind: 'error',
      message: 'Something broke',
    });
  });
});
