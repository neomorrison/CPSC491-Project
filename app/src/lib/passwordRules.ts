// Password rules for new passwords. The server only asks for 6 characters
// (Supabase default), so the minimum here is never looser than what it accepts.
// Logging in never uses them, so older accounts with short passwords still work.

export type PasswordRule = { id: 'length' | 'letter' | 'number'; label: string; met: boolean };

export const MIN_PASSWORD_LENGTH = 8;

export function passwordRules(password: string): PasswordRule[] {
  return [
    { id: 'length', label: `At least ${MIN_PASSWORD_LENGTH} characters`, met: password.length >= MIN_PASSWORD_LENGTH },
    { id: 'letter', label: 'At least one letter', met: /\p{L}/u.test(password) },
    { id: 'number', label: 'At least one number', met: /\d/.test(password) },
  ];
}

export function passwordIsValid(password: string): boolean {
  return passwordRules(password).every((rule) => rule.met);
}

// Only complain once they have typed something in the confirm field.
export function passwordsMismatch(password: string, confirmation: string): boolean {
  return confirmation.length > 0 && password !== confirmation;
}

export function emailError(email: string): string {
  const value = email.trim();
  if (!value) return 'Enter your email.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Enter a valid email address.';
  return '';
}

export function nameError(name: string): string {
  return name.trim() ? '' : 'Enter your name.';
}

export function signUpIsValid(form: { name: string; email: string; password: string; confirmation: string }): boolean {
  return (
    !nameError(form.name) &&
    !emailError(form.email) &&
    passwordIsValid(form.password) &&
    form.password === form.confirmation
  );
}

function rawMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const { message } = error as { message: unknown };
    if (typeof message === 'string') return message;
  }
  return '';
}

// Turns common Supabase auth errors into plain text. Anything else keeps the server message.
export function friendlyAuthError(error: unknown, mode: 'signup' | 'login'): string {
  const message = rawMessage(error);
  const text = message.toLowerCase();

  if (/invalid login credentials/.test(text)) return 'Incorrect email or password.';
  if (/already registered|already been registered|user already exists/.test(text)) {
    return 'That email already has an account. Try logging in instead.';
  }
  if (/rate limit|too many requests|security purposes/.test(text)) {
    return 'Too many tries. Wait a minute and try again.';
  }
  if (/network|failed to fetch|fetch failed|load failed|timed out/.test(text)) {
    return 'Could not connect. Check your internet and try again.';
  }
  if (/email not confirmed/.test(text)) return 'Confirm your email first, then log in.';
  if (mode === 'signup' && /password.*(longer than|too long)/.test(text)) {
    return 'That password is too long. Use 72 characters or fewer.';
  }
  if (mode === 'signup' && /password.*(weak|short|at least|characters)/.test(text)) {
    return 'Pick a stronger password.';
  }
  return message || 'Something went wrong. Please try again.';
}

export function isBadLogin(error: unknown): boolean {
  return /invalid login credentials/i.test(rawMessage(error));
}
