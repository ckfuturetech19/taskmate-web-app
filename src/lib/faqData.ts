export interface FAQItem {
  question: string;
  answer: string;
}

/** Single source of truth: rendered on the landing page and emitted as FAQPage structured data. */
export const faqs: FAQItem[] = [
  {
    question: 'Can a team or company use TaskMate?',
    answer:
      'Yes. Sign in and create an organization. You can add people with a join code, group work into projects with an hour budget, and record time by the day. Chat rooms cover each project, the whole organization and leadership. Owners and admins decide which roles may record overtime.',
  },
  {
    question: 'Is TaskMate free?',
    answer:
      'Yes. You can use TaskMate for free on Android, on the web and on Windows. Free accounts have limits (for example 1 life milestone and 2 notes) and see ads in the Android app. TaskMate Pro removes the limits.',
  },
  {
    question: 'Which platforms is TaskMate available on?',
    answer:
      'TaskMate is available as an Android app on Google Play, as a web app you can open in any modern browser, and as a Windows desktop app. There is no iOS app yet, but the web app works on iPhone and iPad.',
  },
  {
    question: 'How does TaskMate turn what I type into a task?',
    answer:
      'The preview on this page reads dates, times, repeats, reminders and priority from everyday sentences, right in your browser. In the Android app you can also speak a task, and AI features can suggest details. Free accounts get a small number of AI credits and Pro is unlimited. When you use an AI feature, the text you submit is sent to the AI provider to produce the result.',
  },
  {
    question: 'How do reminders work?',
    answer:
      'Choose a date, a reminder time and, if you like, a repeat. TaskMate sends a push notification at that time and brings repeating tasks back on schedule, so rent, bills and medicines do not slip.',
  },
  {
    question: 'Can I share tasks with family or a team?',
    answer:
      'Yes. Create a group, invite people with an invite code and share group tasks. You can also share notes with the people who need them.',
  },
  {
    question: 'How much does Pro cost?',
    answer:
      'Pro is available as a monthly plan, a yearly plan or a one-time lifetime purchase, billed through Google Play. The price in your currency is shown in the app at checkout before you pay.',
  },
  {
    question: 'How do I delete my account and my data?',
    answer:
      'You can delete your account from the Settings screen in the app or on the web. See the Privacy Policy for how your data is handled.',
  },
];
