import LegalPage, { type LegalSection } from '@/components/legal/LegalPage';

const CONTACT = 'ck.futuretech@gmail.com';

const SECTIONS: LegalSection[] = [
  {
    title: 'Who we are and what this covers',
    paragraphs: [
      'TaskMate is operated by Chirag Mali in Ahmedabad, India. This policy explains what personal data TaskMate handles when you use the TaskMate web app, the Android app, the Windows app and the public website, and why. It is written to give the notice required by India\'s Digital Personal Data Protection Act, 2023, and it also describes the rights people have under other laws where those apply.',
      'TaskMate has two areas. Personal use covers your own tasks, reminders, notes, milestones, focus time, calendar sync and personal teams. Organizations cover companies and groups that run projects, time, leave, attendance and chat together. Our role differs between the two, as explained next.',
    ],
  },
  {
    title: 'Our role for each kind of data',
    paragraphs: [
      'For your personal account, TaskMate decides how your data is used, and TaskMate is responsible for it.',
      'For an organization\'s records, the organization decides what it collects about its people and why. It is responsible for having the right to collect that information and for telling its people. TaskMate stores and processes that information on the organization\'s instructions, as its service provider. The Data Processing Addendum, linked in the site footer, sets out those terms for organizations.',
    ],
  },
  {
    title: 'Information we collect',
    paragraphs: [
      {
        list: [
          'Account: your name, email address, how you sign in (email and password, or Google), and the profile name and photo that Google provides when you sign in with Google.',
          'Your content: tasks, subtasks, due dates, reminders, repeat rules, priorities, labels, notes, milestones, focus sessions and time entries, and the calendar items you sync.',
          'Organizations: the organization name, description and logo; member names, roles and join records; invitation email addresses; projects, tasks and their comments and attachments; chat rooms, messages and files; and an audit log of changes made by members. An organization can also record employee details it chooses to enter, such as an employee code, job details, phone number, reporting line, leave requests and balances, attendance times, timesheets and uploaded employee documents.',
          'Billing: for Org Pro bought on the web, our payment provider Razorpay takes the payment. TaskMate receives and stores the plan, the billing interval, the subscription status, the billing period dates, a cancellation flag and, if you enter one, the GSTIN. TaskMate never sees or stores card, UPI or bank details. For Personal Pro bought in the Android app, Google Play handles the purchase and TaskMate receives the subscription status through RevenueCat.',
          'Devices and notifications: push notification tokens for the web and Android apps, so that reminders and chat messages reach your devices.',
          'Google Calendar: if you connect it, the access that Google grants us (an OAuth refresh token) and the calendar events we create or update for your tasks.',
          'Legal acceptance: the versions of the Terms of Service and this Privacy Policy that you accepted, when you accepted them, and your confirmation that you are 18 or older or that a parent or guardian agrees.',
          'Choices: your cookie choice, which is kept on your device, and on Android, your consent choice for personalised advertising, as recorded by Google\'s consent tool.',
          'Usage, diagnostics and support: usage events from Firebase Analytics (in the Android app, and on the web only if you accept analytics), crash reports from Firebase Crashlytics in the Android app with the app version and device type that come with them, and the emails you send us.',
        ],
      },
    ],
  },
  {
    title: 'How we use your information',
    paragraphs: [
      'We use your information to:',
      {
        list: [
          'sign you in, store and sync your data across your devices, and keep the service working;',
          'send the reminders, notifications and invitations you have asked for;',
          'run organization features and process Org Pro payments;',
          'measure which features are used, so we can improve them, where you have agreed to analytics;',
          'show advertising in the free Android app, where the law allows it and within the choices you have made;',
          'keep the service secure, prevent abuse and fix faults;',
          'answer support requests, handle complaints, and meet legal and tax obligations.',
        ],
      },
      'We do not sell your personal data, and we do not use your tasks, notes or organization records for advertising.',
    ],
  },
  {
    title: 'Legal basis and your consent',
    paragraphs: [
      'We process personal data because you asked us to provide TaskMate; because you agreed to a specific use, such as analytics on the web, or personalised advertising where Google\'s consent tool asks; because the law requires it; or for our legitimate interest in keeping TaskMate secure and preventing misuse.',
      'You can withdraw a consent at any time, for example by changing your cookie choice in the site footer or your ad settings on Android. Withdrawing does not affect what we did while the consent was in place.',
    ],
  },
  {
    title: 'AI features',
    paragraphs: [
      'The AI Coach and the AI task suggestions are optional. When you use them, they send the text you ask about to Google Gemini, which writes the reply or the task details. We send only the text needed for that request. Do not put passwords, bank or card numbers, government identity numbers or health records into an AI request.',
      'AI answers can be wrong or incomplete. Check them before you rely on them, especially for money, health, legal or work decisions. We do not use your content to train AI models ourselves. Google processes the requests under the terms of its Gemini API.',
    ],
  },
  {
    title: 'Advertising on Android',
    paragraphs: [
      'The free Android app shows ads from Google\'s advertising network (Google AdMob). Before ads are requested, Google\'s consent tool asks people in the regions where the law requires it, such as the European Economic Area and the United Kingdom, how ads may be personalised. Your choice applies to the ads you see, and you can change ad personalisation in your Android settings at any time.',
      'Advertising providers process device identifiers and ad interaction data under their own policies. Personal Pro removes these ads.',
    ],
  },
  {
    title: 'Organizations and employee information',
    paragraphs: [
      'When an organization uses TaskMate to manage its people, the organization decides what it records and why, and it is responsible for having the right to collect that information, including telling its employees. TaskMate stores and shows that information on the organization\'s behalf, as its service provider, and does not use it for its own purposes.',
      'Owners and admins control the organization\'s settings and records. Members see what their role allows. Attendance, leave and timesheet records are work tools. They are not payroll or legal records unless the organization treats them that way.',
      'If you are a member of an organization and want to see, correct or delete records about you, ask the organization\'s owner or admin first. You can also contact us, and we will pass your request to the organization, which decides how to respond. An owner can download the organization\'s data from its settings.',
    ],
  },
  {
    title: 'Who we share information with',
    paragraphs: [
      'We share information only with the service providers that help us run TaskMate, and only so that they can do their part. Each one, with its location and purpose, is listed on the Sub-processors page, linked in the site footer. In short: Google (sign-in, database, file storage, functions, hosting, messaging, analytics, crash reports, the Gemini API for AI features, Google Calendar when you connect it, Google Play, and advertising on Android); Razorpay, for Org Pro payments; Brevo, which sends invitation emails with the invitee\'s email address and the organization and inviter names; OneSignal, which delivers web push notifications; and RevenueCat, which tracks Android subscription status.',
      'These providers process information under their own terms of service and data processing agreements, which limit their use of it to the service they provide to us.',
      'We may disclose information if the law requires it, to respond to a lawful request, or to protect the rights and safety of people using TaskMate. If TaskMate is sold, merged or reorganised, information may pass to the new owner on the same commitments, and we will tell you.',
    ],
  },
  {
    title: 'Where your information is stored',
    paragraphs: [
      'TaskMate runs on Google Cloud. Our backend functions run in Google Cloud\'s us-central1 region, in the United States. Our providers may process information in other countries where they operate. Those transfers are covered by each provider\'s terms and data protection commitments.',
    ],
  },
  {
    title: 'Cookies and similar technologies',
    paragraphs: [
      'The web app and the public site use cookies and similar browser storage. Essential storage (signing in, your theme, the workspace you picked and your cookie choice) does not need your consent. Analytics storage is set only if you accept analytics. The Cookie Policy, linked in the site footer, lists each one, and you can change your choice at any time from Cookie settings in the footer.',
    ],
  },
  {
    title: 'How long we keep information',
    paragraphs: [
      'We keep your information while your account or organization is active, and for as long as needed for the purposes in this policy. You can delete your account in Settings at any time. When you confirm, we delete your personal data and content from our live systems, and we delete your sign-in. An owner can delete an organization in its settings, which removes its records for everyone in it. Removing someone from an organization ends their access straight away.',
      'Some records must be kept for longer. Billing and tax records, such as invoices and payment records, are kept for as long as tax law requires, and are then deleted. We keep the record of the terms you accepted for as long as needed to show when you accepted them.',
      'Copies in our backups are removed when those backups rotate, in the normal backup cycle.',
    ],
  },
  {
    title: 'Your rights and choices',
    paragraphs: [
      'You can see, correct and update most of your information in the app. You can turn off notifications, disconnect Google Calendar, stop using an organization, withdraw consent to analytics or personalised ads, and delete your account at any time.',
      'You can download a copy of your personal data from Settings (Export my data). Owners can download their organization\'s data from its settings. The download is in JSON format. It leaves out sign-in sessions, one-time codes and linked-account secrets, and it lists the names of attached files rather than the files themselves.',
      'You can also ask us, from the email address you signed up with, to tell you what we hold about you, to correct it, or to delete it. You may nominate another person to exercise these rights for you if you die or cannot act for yourself. We will respond within the time the law requires. If you are not satisfied with our response, you can complain to the Data Protection Board of India, as the Digital Personal Data Protection Act, 2023 provides. If you are in the European Economic Area or the United Kingdom, you may also have rights under your local data protection law, and you can ask us about them.',
    ],
  },
  {
    title: 'Security',
    paragraphs: [
      'Data travels between your device and TaskMate over encrypted connections (HTTPS). Data stored with Google Cloud is encrypted at rest. Access is limited by sign-in, and by rules that check each request against the person\'s role. The audit log of an organization records changes made by its members. Payment details are handled by Razorpay and Google Play, not by TaskMate, and subscription updates are accepted only when they are verified as coming from the provider.',
      'No service is completely secure. Our security practices are described on the Security page, linked in the site footer. If we learn of a breach that affects your personal data, we will tell you and the authorities as the law requires.',
    ],
  },
  {
    title: 'Children and age',
    paragraphs: [
      'TaskMate is not designed for children. We ask you to confirm that you are 18 or older, or that a parent or guardian agrees to your use of TaskMate, and we record that confirmation. We do not yet verify age or parental consent. If we learn that a child has given us personal data without the consent the law requires, we will delete it. A parent or guardian who wants to review or delete a child\'s information can contact us.',
    ],
  },
  {
    title: 'Changes to this policy',
    paragraphs: [
      'We may change this policy. When a change matters to you, we will change the date at the top, ask you to accept the new version when you next sign in, and tell you in the app. Each accepted version is kept in your legal record.',
    ],
  },
  {
    title: 'Contact and grievances',
    paragraphs: [
      'For privacy questions, requests or complaints, contact ' + CONTACT + '. Our grievance officer is Chirag Mali, at the same address. We acknowledge a complaint within 24 hours and aim to resolve it within 15 days.',
    ],
  },
];

const Privacy = () => (
  <LegalPage
    title="Privacy Policy"
    description="How TaskMate handles your account, tasks, notes, reminders, calendar sync, organization records, AI requests, advertising and payments, and how to get a copy of your data or delete it."
    sections={SECTIONS}
  />
);

export default Privacy;
