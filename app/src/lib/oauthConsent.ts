import { supabase } from './supabase';

// The consent step for connecting an AI assistant (Claude, ChatGPT...) to the user's account.
//
// When an assistant asks to connect, Supabase sends the user's browser to
//   <our site>/oauth/consent?authorization_id=...
// The app shows who is asking and the user allows or refuses. Either way Supabase gives
// back an address to send the browser to, which returns the user to their assistant.

const CONSENT_PATH = '/oauth/consent';

// The id of the request to decide on, or null when the app wasn't opened for a consent request.
// Kept separate from window so it can be tested.
export function consentIdFromLocation(pathname: string, search: string): string | null {
  const path = pathname.replace(/\/+$/, '');
  if (!path.endsWith(CONSENT_PATH)) return null;

  const id = new URLSearchParams(search).get('authorization_id');
  return id && id.trim() ? id.trim() : null;
}

// Only the web version can be opened at an address, so phones never see a consent request here
export function pendingConsentId(): string | null {
  if (typeof window === 'undefined' || !window.location) return null;
  return consentIdFromLocation(window.location.pathname, window.location.search);
}

export type ConsentRequest =
  // the user has to decide
  | { kind: 'ask'; clientName: string; returnsTo: string; scopes: string[] }
  // the user already allowed this assistant before: go straight back to it
  | { kind: 'redirect'; url: string };

// "https://claude.ai/api/mcp/auth_callback" -> "claude.ai", so the user can see where they'll be sent
export function hostOf(address: string): string {
  try {
    return new URL(address).host || address;
  } catch {
    return address;
  }
}

export async function fetchConsentRequest(authorizationId: string): Promise<ConsentRequest> {
  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);

  if (error) throw error;
  if (!data) throw new Error('This connection request was not found. Start again from your assistant.');

  if (!('authorization_id' in data)) return { kind: 'redirect', url: data.redirect_url };

  return {
    kind: 'ask',
    clientName: data.client.name || 'An assistant',
    returnsTo: hostOf(data.redirect_uri),
    scopes: data.scope ? data.scope.split(' ').filter(Boolean) : [],
  };
}

// Allows or refuses the request and gives back the address to send the browser to
export async function decideConsent(authorizationId: string, allow: boolean): Promise<string> {
  const options = { skipBrowserRedirect: true };
  const { data, error } = allow
    ? await supabase.auth.oauth.approveAuthorization(authorizationId, options)
    : await supabase.auth.oauth.denyAuthorization(authorizationId, options);

  if (error) throw error;
  if (!data?.redirect_url) throw new Error('Something went wrong finishing the connection. Start again from your assistant.');

  return data.redirect_url;
}

// The address a user gives their assistant app to connect it. Empty if the app isn't set up.
export function mcpServerUrl(): string {
  const base = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
  return base ? base + '/functions/v1/mcp' : '';
}
