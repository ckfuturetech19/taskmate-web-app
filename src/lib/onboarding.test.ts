import { describe, expect, it } from 'vitest';
import {
  isFreeEmailDomain,
  isStepId,
  nextStep,
  parseInviteEmails,
  prevStep,
  progressFor,
  routeForStep,
  stepsFor,
  teamNameValid,
  TEAM_NAME_MAX,
  type OnboardingPath,
  type StepId,
} from './onboarding';

const PERSONAL: OnboardingPath = 'personal';
const TEAM: OnboardingPath = 'team';

describe('stepsFor', () => {
  it('offers only the shared steps until a path is chosen', () => {
    expect(stepsFor(null)).toEqual(['welcome', 'profile', 'use-case']);
  });

  it('runs the personal path to its tutorials', () => {
    expect(stepsFor(PERSONAL)).toEqual([
      'welcome',
      'profile',
      'use-case',
      'current-tool',
      'referral',
      'pro-trial',
      'all-set',
      'tutorial-type',
      'tutorial-voice',
    ]);
  });

  it('runs the team path through team setup, invites and the business trial', () => {
    expect(stepsFor(TEAM)).toEqual([
      'welcome',
      'profile',
      'use-case',
      'team-name',
      'team-size',
      'work-style',
      'invite',
      'referral',
      'business-trial',
      'all-set',
      'tutorial-type',
      'tutorial-voice',
    ]);
  });
});

describe('nextStep and prevStep', () => {
  it('forks after the use-case answer', () => {
    expect(nextStep('use-case', PERSONAL)).toBe('current-tool');
    expect(nextStep('use-case', TEAM)).toBe('team-name');
  });

  it('returns null after the last step, and null before the first', () => {
    expect(nextStep('tutorial-voice', PERSONAL)).toBeNull();
    expect(nextStep('tutorial-voice', TEAM)).toBeNull();
    expect(prevStep('welcome', PERSONAL)).toBeNull();
  });

  it('walks back to the previous step on the same path', () => {
    expect(prevStep('profile', PERSONAL)).toBe('welcome');
    expect(prevStep('referral', TEAM)).toBe('invite');
  });

  it('never steps into a step from the other path', () => {
    expect(nextStep('use-case', null)).toBeNull();
    expect(prevStep('current-tool', TEAM)).toBeNull();
  });
});

describe('progressFor', () => {
  const ALL: StepId[] = ['welcome', 'profile', 'use-case', 'current-tool', 'team-name', 'team-size', 'work-style', 'invite', 'referral', 'pro-trial', 'business-trial', 'all-set', 'tutorial-type', 'tutorial-voice'];

  it('never goes backwards along either path', () => {
    for (const path of [PERSONAL, TEAM] as OnboardingPath[]) {
      const values = stepsFor(path).map((s) => progressFor(s, path));
      for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThanOrEqual(values[i - 1]);
    }
  });

  it('places referral differently on each path', () => {
    expect(progressFor('referral', PERSONAL)).toBe(80);
    expect(progressFor('referral', TEAM)).toBe(75);
  });

  it('ends at 100 on the final steps', () => {
    expect(progressFor('tutorial-voice', PERSONAL)).toBe(100);
    expect(progressFor('tutorial-voice', TEAM)).toBe(100);
  });

  it('has a value for every step', () => {
    for (const s of ALL) expect(progressFor(s, null)).toBeGreaterThan(0);
  });
});

describe('teamNameValid', () => {
  it('needs at least one visible character', () => {
    expect(teamNameValid('')).toBe(false);
    expect(teamNameValid('   ')).toBe(false);
    expect(teamNameValid('Acme')).toBe(true);
  });

  it('caps the length', () => {
    expect(teamNameValid('x'.repeat(TEAM_NAME_MAX))).toBe(true);
    expect(teamNameValid('x'.repeat(TEAM_NAME_MAX + 1))).toBe(false);
  });
});

describe('isFreeEmailDomain', () => {
  it('treats common free providers as free', () => {
    expect(isFreeEmailDomain('person@gmail.com')).toBe(true);
    expect(isFreeEmailDomain('person@Outlook.com')).toBe(true);
  });

  it('accepts a company domain', () => {
    expect(isFreeEmailDomain('person@acme.io')).toBe(false);
  });

  it('treats an address without a domain as not usable for auto-join', () => {
    expect(isFreeEmailDomain('no-domain')).toBe(true);
  });
});

describe('parseInviteEmails', () => {
  it('splits on commas, semicolons, spaces and new lines, drops repeats, and sorts out invalid entries', () => {
    const { valid, invalid } = parseInviteEmails('A@x.io, b@x.io;a@x.io\nnot-an-email');
    expect(valid).toEqual(['a@x.io', 'b@x.io']);
    expect(invalid).toEqual(['not-an-email']);
  });

  it('is empty for an empty box, so the step can pass without invites', () => {
    expect(parseInviteEmails('   ')).toEqual({ valid: [], invalid: [] });
  });
});

describe('routes and step ids', () => {
  it('builds the route for a step, defaulting to welcome', () => {
    expect(routeForStep('invite')).toBe('/onboard/invite');
    expect(routeForStep(undefined)).toBe('/onboard/welcome');
    expect(routeForStep(null)).toBe('/onboard/welcome');
  });

  it('recognises step ids and rejects anything else', () => {
    expect(isStepId('invite')).toBe(true);
    expect(isStepId('done')).toBe(false);
    expect(isStepId(42)).toBe(false);
  });
});
