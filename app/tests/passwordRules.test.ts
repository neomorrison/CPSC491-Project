import { describe, expect, it } from 'vitest';
import {
  emailError,
  friendlyAuthError,
  isBadLogin,
  nameError,
  passwordIsValid,
  passwordRules,
  passwordsMismatch,
  signUpIsValid,
} from '../src/lib/passwordRules';

describe('passwordRules', () => {
  it('reports each rule separately', () => {
    expect(passwordRules('').map((r) => r.met)).toEqual([false, false, false]);
    expect(passwordRules('abcdefgh').map((r) => r.met)).toEqual([true, true, false]);
    expect(passwordRules('12345678').map((r) => r.met)).toEqual([true, false, true]);
    expect(passwordRules('a1').map((r) => r.met)).toEqual([false, true, true]);
  });

  it('accepts only passwords that meet every rule', () => {
    expect(passwordIsValid('abcdefg1')).toBe(true);
    expect(passwordIsValid('abcdefg')).toBe(false);
    expect(passwordIsValid('abcdefgh')).toBe(false);
    expect(passwordIsValid('1234567')).toBe(false);
  });

  it('is never looser than the server minimum of 6', () => {
    for (const short of ['a1', 'abcd1', 'abcde1']) expect(passwordIsValid(short)).toBe(false);
  });
});

describe('mismatch and field errors', () => {
  it('waits for the confirm field to have text', () => {
    expect(passwordsMismatch('abc12345', '')).toBe(false);
    expect(passwordsMismatch('abc12345', 'abc1')).toBe(true);
    expect(passwordsMismatch('abc12345', 'abc12345')).toBe(false);
  });

  it('checks name and email', () => {
    expect(nameError('  ')).toBe('Enter your name.');
    expect(nameError('Sam')).toBe('');
    expect(emailError('')).toBe('Enter your email.');
    expect(emailError('sam@')).toBe('Enter a valid email address.');
    expect(emailError(' sam@example.com ')).toBe('');
  });

  it('needs the whole sign up form to be valid', () => {
    const good = { name: 'Sam', email: 'sam@example.com', password: 'abcdefg1', confirmation: 'abcdefg1' };
    expect(signUpIsValid(good)).toBe(true);
    expect(signUpIsValid({ ...good, confirmation: 'abcdefg2' })).toBe(false);
    expect(signUpIsValid({ ...good, name: '' })).toBe(false);
    expect(signUpIsValid({ ...good, password: 'short1', confirmation: 'short1' })).toBe(false);
  });
});

describe('friendlyAuthError', () => {
  it('maps common errors', () => {
    expect(friendlyAuthError({ message: 'Invalid login credentials' }, 'login')).toBe('Incorrect email or password.');
    expect(friendlyAuthError({ message: 'User already registered' }, 'signup')).toMatch(/already has an account/);
    expect(friendlyAuthError({ message: 'email rate limit exceeded' }, 'signup')).toMatch(/Too many tries/);
    expect(friendlyAuthError(new TypeError('Failed to fetch'), 'login')).toMatch(/Could not connect/);
    expect(friendlyAuthError(new TypeError('Load failed'), 'login')).toMatch(/Could not connect/); // Safari
    expect(friendlyAuthError({ message: 'Password cannot be longer than 72 characters' }, 'signup')).toMatch(/too long/);
  });

  it('falls back to the server message, then a generic one', () => {
    expect(friendlyAuthError({ message: 'Something odd' }, 'login')).toBe('Something odd');
    expect(friendlyAuthError(null, 'login')).toBe('Something went wrong. Please try again.');
  });

  it('spots a bad login', () => {
    expect(isBadLogin({ message: 'Invalid login credentials' })).toBe(true);
    expect(isBadLogin({ message: 'other' })).toBe(false);
  });
});
