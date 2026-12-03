/**
 * Onboarding: the steps, their order on each path, progress, and the answer rules.
 * Pure functions only, so the rules can be unit tested. Screens and saving live elsewhere.
 */

/** Onboarding routes: one route per step, so the browser's Back and Forward buttons move between steps. */
export const ONBOARDING_ROOT = '/onboard';

export type OnboardingPath = 'personal' | 'team';

export type StepId =
  | 'welcome'
  | 'profile'
  | 'use-case'
  | 'current-tool'
  | 'team-name'
  | 'team-size'
  | 'work-style'
  | 'invite'
  | 'referral'
  | 'pro-trial'
  | 'business-trial'
  | 'all-set'
  | 'tutorial-type'
  | 'tutorial-voice';

export const SHARED_STEPS: StepId[] = ['welcome', 'profile', 'use-case'];
const PERSONAL_STEPS: StepId[] = ['current-tool', 'referral', 'pro-trial', 'all-set', 'tutorial-type', 'tutorial-voice'];
const TEAM_STEPS: StepId[] = ['team-name', 'team-size', 'work-style', 'invite', 'referral', 'business-trial', 'all-set', 'tutorial-type', 'tutorial-voice'];

export const ALL_STEPS: StepId[] = Array.from(new Set<StepId>([...SHARED_STEPS, ...PERSONAL_STEPS, ...TEAM_STEPS]));

/** The steps a user goes through, in order. Before the use-case answer only the shared steps are known. */
export const stepsFor = (path: OnboardingPath | null): StepId[] => [
  ...SHARED_STEPS,
  ...(path === 'team' ? TEAM_STEPS : path === 'personal' ? PERSONAL_STEPS : []),
];

export const isStepId = (value: unknown): value is StepId => typeof value === 'string' && (ALL_STEPS as string[]).includes(value);

export const routeForStep = (step?: string | null): string => `${ONBOARDING_ROOT}/${step || 'welcome'}`;

/** The step after `step` on this path, or null after the last one. */
export const nextStep = (step: StepId, path: OnboardingPath | null): StepId | null => {
  const steps = stepsFor(path);
  const i = steps.indexOf(step);
  return i >= 0 && i < steps.length - 1 ? steps[i + 1] : null;
};

/** The step before `step` on this path, or null on the first step. */
export const prevStep = (step: StepId, path: OnboardingPath | null): StepId | null => {
  const steps = stepsFor(path);
  const i = steps.indexOf(step);
  return i > 0 ? steps[i - 1] : null;
};

/** Progress bar value (0-100) for a step. Referral sits at a different point on each path. */
const PROGRESS: Record<StepId, number> = {
  welcome: 18,
  profile: 25,
  'use-case': 33,
  'current-tool': 70,
  'team-name': 41,
  'team-size': 50,
  'work-style': 57,
  invite: 65,
  referral: 80,
  'pro-trial': 90,
  'business-trial': 85,
  'all-set': 100,
  'tutorial-type': 100,
  'tutorial-voice': 100,
};

export const progressFor = (step: StepId, path: OnboardingPath | null): number =>
  step === 'referral' && path === 'team' ? 75 : PROGRESS[step];

export const TEAM_NAME_MAX = 60;

/** A team needs a name of at least one visible character. */
export const teamNameValid = (name: string): boolean => {
  const trimmed = name.trim();
  return trimmed.length >= 1 && trimmed.length <= TEAM_NAME_MAX;
};

/** Free email providers cannot be used for domain auto-join: there is no company domain to match. */
const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'yahoo.com',
  'icloud.com',
  'me.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'gmx.com',
  'zoho.com',
]);

export const isFreeEmailDomain = (email: string): boolean => {
  const domain = email.split('@')[1]?.trim().toLowerCase() ?? '';
  return domain === '' || FREE_EMAIL_DOMAINS.has(domain);
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Splits a pasted list (commas, semicolons, spaces or new lines) into valid and invalid addresses, without repeats. */
export const parseInviteEmails = (raw: string): { valid: string[]; invalid: string[] } => {
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const part of raw.split(/[,;\s]+/)) {
    const address = part.trim().toLowerCase();
    if (!address || seen.has(address)) continue;
    seen.add(address);
    (EMAIL_RE.test(address) ? valid : invalid).push(address);
  }
  return { valid, invalid };
};

export interface Choice {
  id: string;
  label: string;
  hint?: string;
}

export const USE_CASES: Array<Choice & { path: OnboardingPath }> = [
  { id: 'personal', path: 'personal', label: 'Just me', hint: 'Your own tasks, reminders and plans.' },
  { id: 'team', path: 'team', label: 'Me and my team', hint: 'Shared tasks and a place for the people you work with.' },
];

export const CURRENT_TOOLS: Choice[] = [
  { id: 'paper', label: 'Paper or notes' },
  { id: 'task-app', label: 'Another task app' },
  { id: 'calendar', label: 'A digital calendar' },
  { id: 'memory', label: 'I keep it in my head' },
];

export const REFERRAL_SOURCES: Choice[] = [
  { id: 'app-store', label: 'An app store search' },
  { id: 'ai-chat', label: 'An AI assistant' },
  { id: 'search', label: 'A web search' },
  { id: 'friend', label: 'A friend or colleague' },
  { id: 'media', label: 'A video, podcast or social post' },
  { id: 'other', label: 'Somewhere else' },
];

export const TEAM_SIZES: Choice[] = [
  { id: 'solo', label: 'Only me' },
  { id: '2-7', label: '2 to 7 people' },
  { id: '8-15', label: '8 to 15 people' },
  { id: '16-24', label: '16 to 24 people' },
  { id: '25+', label: '25 people or more' },
];

export const WORK_STYLES: Choice[] = [
  { id: 'projects', label: 'Mostly projects', hint: 'Work with a clear end: a launch, an event, a deliverable.' },
  { id: 'processes', label: 'Mostly repeatable processes', hint: 'Routines you run again and again: reviews, onboarding, support.' },
  { id: 'both', label: 'Both', hint: 'A mix of one-off projects and routines.' },
];

/** Sample tasks seeded into a new team, matched to how it works. Plain wording, written for TaskMate. */
export const STARTER_TEAM_TASKS: Record<string, string[]> = {
  projects: ['Write the project brief', 'Set the first milestone', 'Agree who owns each part'],
  processes: ['Write the weekly check-in routine', 'Make a checklist for a repeated job', 'Name who runs each routine'],
  both: ['Write the project brief', 'Write the weekly check-in routine', 'Agree who owns each part'],
};

/** Letter shown beside a single-choice row: 0 = A, 1 = B, ... */
export const letterFor = (index: number): string => String.fromCharCode(65 + index);
