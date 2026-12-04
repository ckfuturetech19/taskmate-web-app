export interface FAQItem {
  question: string;
  answer: string;
}

/** Single source of truth: rendered on the landing page and emitted as FAQPage structured data. */
export const faqs: FAQItem[] = [
  {
    question: 'Can a team or company use TaskMate?',
    answer:
      'Yes. Sign in and create an organization, then invite people by email or with a join code. Projects, tasks, comments and time records are on the Free plan, which has room for 5 people including the owner. Org Pro, bought on the web, removes that limit and adds employee records, leave, attendance, chat rooms and company email domains. Owners and admins decide which roles may record overtime.',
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
    question: 'Can I manage an organization in the Android app?',
    answer:
      'No. The Android app is for personal task management: your own tasks, reminders, notes, milestones and personal teams. Organizations, with their people, departments, projects, leave, attendance, chat and Org Pro billing, are on the web app only.',
  },
  {
    question: 'How does TaskMate turn what I type into a task?',
    answer:
      'The preview on this page reads dates, times, repeats, reminders and priority from everyday sentences, right in your browser. In the Android app you can also speak a task. AI features, such as the AI Coach and task suggestions, send the text you ask about to Google Gemini. Free accounts have a limited number of AI Coach chats.',
  },
  {
    question: 'How do reminders work?',
    answer:
      'Choose a date, a reminder time and, if you like, a repeat. TaskMate sends a push notification at that time and brings repeating tasks back on schedule, so rent, bills and medicines do not slip.',
  },
  {
    question: 'Can I share tasks with family or a team?',
    answer:
      'Yes. Create a team, invite people with an invite code and share team tasks. You can also share notes with the people who need them.',
  },
  {
    question: 'How much does Pro cost?',
    answer:
      'Personal Pro is available as a monthly plan, a yearly plan or a one-time lifetime purchase, billed through Google Play. The price in your currency is shown in the app at checkout before you pay.',
  },
  {
    question: 'How much does Org Pro cost?',
    answer:
      'Org Pro is billed on the web through Razorpay, every month, every six months or every year. The prices are shown in the pricing section and again before you pay. Org Pro renews automatically until it is cancelled, and cancelling keeps it on until the paid period ends.',
  },
  {
    question: 'How do I delete my account and my data?',
    answer:
      'Open Settings, choose Delete Account and type DELETE to confirm. Your personal data is removed and your sign-in is deleted with it. If you own an organization, delete it first. A Personal Pro subscription bought on Google Play must be cancelled in Google Play, because deleting your account does not cancel it. The Privacy Policy explains what we keep and why.',
  },
  {
    question: 'Can I get a refund?',
    answer:
      'Personal Pro bought through Google Play is refunded by Google under its refund policy. For Org Pro, the Refund Policy explains that a first payment can be refunded in full if you ask within 7 days, and that charges made in error are refunded.',
  },
];
