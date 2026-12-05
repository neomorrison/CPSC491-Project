import { Platform } from 'react-native';

import { supabase } from './supabase';

// Log out and Delete account for the Settings screen.
// AuthGate notices either one and goes back to the log in screen by itself.

export async function logOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

// Deletes the account and everything in it (workouts, XP, goals, medals...). Can't be undone,
// so the screen should ask "are you sure?" first.
export async function deleteAccount(): Promise<void> {
  const { error } = await supabase.functions.invoke('delete-account');
  if (error) throw new Error('Could not delete your account. Try again.');

  // the login doesn't exist anymore, so clear it from the device too
  await supabase.auth.signOut({ scope: 'local' });
}

// ---- Forgot password ----
// 1. the login screen calls sendPasswordReset(email) and Supabase emails a link
// 2. the link opens the app again with a temporary login in the address
// 3. openPasswordResetLink() reads it and says "this is a reset", so the app shows a
//    "set a new password" form instead of Home
// 4. that form calls setNewPassword(password)
// Only works on the web build for now (the phone app would need a deep link).
// The site address has to be on the Redirect URLs list in Supabase (Auth > URL Configuration).

export async function sendPasswordReset(email: string): Promise<void> {
  const trimmed = email.trim();
  if (!trimmed) throw new Error('Enter your email first.');

  const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
    redirectTo: currentPageAddress(),
  });
  if (error) throw error;
}

export type ResetLink =
  | { kind: 'reset'; accessToken: string; refreshToken: string }
  | { kind: 'error'; message: string };

// Reads the part after # in the link from the email. null = not a reset link.
export function readResetLink(hash: string): ResetLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));

  if (params.get('error_code') === 'otp_expired') {
    return { kind: 'error', message: 'That reset link expired. Ask for a new one.' };
  }
  if (params.get('error')) {
    return { kind: 'error', message: params.get('error_description') || 'That reset link did not work. Ask for a new one.' };
  }

  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (params.get('type') !== 'recovery' || !accessToken || !refreshToken) return null;

  return { kind: 'reset', accessToken, refreshToken };
}

// Call once when the app opens. true = the user came from a reset email and is now
// signed in just to pick a new password. Throws if the link was bad or expired.
export async function openPasswordResetLink(): Promise<boolean> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;

  const link = readResetLink(window.location.hash);
  if (!link) return false;

  // take the tokens out of the address bar so a refresh or a shared link doesn't reuse them
  window.history.replaceState(null, '', window.location.pathname + window.location.search);

  if (link.kind === 'error') throw new Error(link.message);

  const { error } = await supabase.auth.setSession({
    access_token: link.accessToken,
    refresh_token: link.refreshToken,
  });
  if (error) throw error;
  return true;
}

export async function setNewPassword(password: string): Promise<void> {
  if (!password) throw new Error('Enter a new password.');

  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

function currentPageAddress(): string | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
  return window.location.origin + window.location.pathname;
}
