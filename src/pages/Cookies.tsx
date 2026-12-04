import LegalPage, { type LegalSection } from '@/components/legal/LegalPage';

const SECTIONS: LegalSection[] = [
  {
    title: 'What this covers',
    paragraphs: [
      'Cookies are small files, and browsers offer similar storage (localStorage, sessionStorage and IndexedDB), that a website uses to remember things. This page lists what the TaskMate website and web app store on your device, why, and how long it lasts. The Android and Windows apps are covered by the Privacy Policy, not this page.',
    ],
  },
  {
    title: 'Storage TaskMate needs to work',
    paragraphs: [
      'This storage keeps TaskMate working. It is set without asking, because the service cannot run without it. Blocking it stops sign-in and other features from working properly.',
      {
        table: {
          head: ['Name or key', 'Where', 'What it does', 'How long it lasts'],
          rows: [
            ['Sign-in session (Firebase Authentication)', 'IndexedDB', 'Keeps you signed in', 'Until you sign out'],
            ['taskmate_theme', 'localStorage', 'Remembers light or dark theme', 'Until you change it or clear site data'],
            ['taskmate_sidebar_collapsed', 'localStorage', 'Remembers whether the sidebar is collapsed', 'Until you change it or clear site data'],
            ['taskmate_current_workspace, taskmate_last_org', 'localStorage', 'Remembers the workspace or organization you last opened', 'Until you change it or clear site data'],
            ['taskmate_last_provider, taskmate_session_hint', 'localStorage', 'Remembers how you last signed in, so the sign-in page can offer it', 'Until you sign out or clear site data'],
            ['taskmate_signed_out, taskmate_welcome', 'sessionStorage', 'Short-lived flags for the current browser tab', 'Until the tab is closed'],
            ['taskmate_pending_capture', 'localStorage', 'Keeps a task you started writing before signing in', 'Up to 3 days'],
            ['taskmate_focus_today, focus timer mode', 'localStorage', 'Today\'s focus statistics and the timer mode you chose', 'Statistics reset each day; until you clear site data'],
            ['taskmate_consent', 'localStorage', 'Records your cookie choice', 'Until you change it or clear site data'],
            ['Push notification registration (OneSignal and Firebase Messaging)', 'Browser storage and a service worker', 'Delivers the web notifications you turn on', 'Until you turn notifications off or clear site data'],
          ],
        },
      },
    ],
  },
  {
    title: 'Analytics, only if you accept it',
    paragraphs: [
      'We use Firebase Analytics to see, in total, which pages and features people use, so that we can improve them. It sets an anonymous identifier in your browser. Nothing in this group is set until you choose "Accept analytics" in the cookie banner. If you choose "Reject non-essential", no analytics identifier is set, and any already in place stops being used when you make that choice.',
      {
        table: {
          head: ['Name or key', 'Where', 'What it does', 'How long it lasts'],
          rows: [
            ['Firebase Analytics identifier', 'Browser storage', 'Counts visits and feature use, anonymously', 'Until you change your choice or clear site data'],
          ],
        },
      },
    ],
  },
  {
    title: 'Third-party cookies',
    paragraphs: [
      'When you sign in with Google, Google may set its own cookies, under its own privacy policy. TaskMate does not use advertising cookies on the website. The advertising in the free Android app is covered in the Privacy Policy.',
    ],
  },
  {
    title: 'Choosing what is stored',
    paragraphs: [
      'Use the Cookie settings link in the site footer to change your analytics choice at any time. You can also clear the site data in your browser settings. That signs you out and resets your choices in the browser.',
    ],
  },
  {
    title: 'Changes to this page',
    paragraphs: [
      'We update this page when we add or remove storage. The date at the top shows the last change. When a change means that analytics is set in a new way, we will ask you again.',
    ],
  },
];

const Cookies = () => (
  <LegalPage
    title="Cookie Policy"
    description="The cookies and browser storage the TaskMate website and web app use: what is needed to run it, what is used for analytics only if you accept, and how to change your choice."
    sections={SECTIONS}
  />
);

export default Cookies;
