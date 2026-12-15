import AsyncStorage from '@react-native-async-storage/async-storage';

import { errorMessage } from './challenges';
import type { ProfileChanges } from './profile';

// The short setup after sign up: name, experience level, planned workout days.
// The planned days are what a streak is measured against, so it helps to pick them early.

export const ONBOARDING_STEPS = ['name', 'experience', 'days'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

// The same three levels Edit Profile offers
export const EXPERIENCE_OPTIONS = [
  { value: 'Beginner', hint: 'New to working out, or getting back into it' },
  { value: 'Intermediate', hint: 'You already work out most weeks' },
  { value: 'Advanced', hint: 'Training has been a habit for years' },
];

// Monday first, like the weeks everywhere else in the app
export const DAY_OPTIONS = [
  { value: 'mon', label: 'Mon', name: 'Monday' },
  { value: 'tue', label: 'Tue', name: 'Tuesday' },
  { value: 'wed', label: 'Wed', name: 'Wednesday' },
  { value: 'thu', label: 'Thu', name: 'Thursday' },
  { value: 'fri', label: 'Fri', name: 'Friday' },
  { value: 'sat', label: 'Sat', name: 'Saturday' },
  { value: 'sun', label: 'Sun', name: 'Sunday' },
];

// Someone who already picked days in Edit Profile doesn't need the setup
export function shouldShowOnboarding(
  profile: { onboarded: boolean; plannedDays: string[] },
  skipped: boolean
): boolean {
  return !profile.onboarded && profile.plannedDays.length === 0 && !skipped;
}

// Adds or removes a day and keeps the week in order
export function toggleDay(days: string[], day: string): string[] {
  return DAY_OPTIONS
    .map(option => option.value)
    .filter(value => (value === day ? !days.includes(day) : days.includes(value)));
}

export function daysSummary(count: number): string {
  if (count === 0) return 'Pick at least one day';
  return `${count} ${count === 1 ? 'day' : 'days'} a week`;
}

// What still has to be filled in before leaving a step, or '' when it is fine
export function stepProblem(step: OnboardingStep, draft: ProfileChanges): string {
  if (step === 'name') {
    const name = draft.displayName.trim();
    if (!name) return 'Enter the name you want to go by.';
    if (name.length > 60) return 'Keep your name to 60 characters or fewer.';
    return '';
  }

  if (step === 'experience') {
    return EXPERIENCE_OPTIONS.some(option => option.value === draft.experience)
      ? ''
      : 'Pick the level that fits you best.';
  }

  return draft.plannedDays.length > 0 ? '' : 'Pick at least one workout day.';
}

// A lost connection comes back as "TypeError: Failed to fetch", which helps nobody
export function saveProblem(error: unknown): string {
  const message = errorMessage(error);

  return /fetch|network|load failed/i.test(message)
    ? 'We could not save that. Check your connection and try again. Your answers are still here.'
    : message;
}

const skippedKey = (userId: string) => `ascend:onboarding-skipped:v1:${userId}`;

// Storage problems never block the app: the worst case is seeing the setup one more time
export async function loadOnboardingSkipped(userId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(skippedKey(userId))) === 'true';
  } catch (error) {
    console.warn('could not read if setup was skipped: ' + errorMessage(error));
    return false;
  }
}

export async function saveOnboardingSkipped(userId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(skippedKey(userId), 'true');
  } catch (error) {
    console.warn('could not save that setup was skipped: ' + errorMessage(error));
  }
}
