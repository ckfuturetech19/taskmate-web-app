import LegalPage, { type LegalSection } from '@/components/legal/LegalPage';

const CONTACT = 'ck.futuretech@gmail.com';

const SECTIONS: LegalSection[] = [
  {
    title: 'Agreement to these terms',
    paragraphs: [
      'These Terms of Service apply to TaskMate: the web app, the Android app, the Windows app and the public website, run by Chirag Mali in Ahmedabad, India. By creating an account or using TaskMate, you agree to these terms and to the Privacy Policy. If you do not agree, do not use TaskMate.',
      'If you accept these terms for an organization, you confirm that you have the authority to bind it, and "you" then includes the organization. Its members must also follow these terms.',
      'When these terms change in a way that matters, you will be asked to accept the current version when you next sign in. We keep a record of the version you accepted, the time, and your confirmation of age.',
    ],
  },
  {
    title: 'Accounts and eligibility',
    paragraphs: [
      'You must give accurate information when you sign up and keep it up to date. Each person needs their own account. You are responsible for keeping your sign-in details safe and for what happens under your account. Tell us at ' + CONTACT + ' straight away if you think someone else has used your account.',
      'If you are under 18, you may use TaskMate only with the permission of a parent or guardian, who accepts these terms for you.',
    ],
  },
  {
    title: 'What TaskMate provides',
    paragraphs: [
      'TaskMate helps you plan and track your day: tasks, subtasks, reminders, repeating tasks, notes, milestones, a focus timer, calendar sync, and personal teams for sharing tasks.',
      'Organizations let a company or group run projects, tasks and time records, leave and attendance, employee records, teams and chat rooms, and invite people by email or join code. AI features (the AI Coach and task suggestions) are available on the plans described below.',
      'We keep improving TaskMate, so features can change or be removed. We will tell you in the app when a change affects what you pay for or what you can do with your data.',
    ],
  },
  {
    title: 'Plans and payments',
    paragraphs: [
      'Personal Free includes tasks, reminders, the focus timer and calendar sync, with limits on life milestones (1) and notes (2), a limited number of AI Coach chats, and advertising in the Android app. Personal Pro removes these limits and the ads. It is bought in the Android app through Google Play, which sets the price shown at checkout, renews the subscription and handles refunds under its own policies. Pro is available as monthly, yearly or lifetime.',
      'An organization on the Free plan has room for up to 5 people, including the owner, files up to 5 MB, and 20 invitation emails a month. Org Pro is bought on the web through Razorpay for monthly, six-monthly or yearly periods. It removes the people and invitation limits, raises files to 10 MB, and adds employee records, leave, attendance, chat rooms and company email domains.',
      'Prices are shown before you pay. GST or other taxes are added where the law requires them. Add a GSTIN at checkout if your organization has one.',
      'Org Pro renews automatically at the end of each period until it is cancelled. The organization\'s owner can cancel in the organization\'s billing settings. Cancelling stops the next renewal; Org Pro stays on until the period you have paid for ends. When Org Pro ends, the organization returns to the Free limits. Its existing records stay visible, but new employee records, leave, attendance, chat rooms and company domains need Org Pro again. Personal Pro is renewed and cancelled through Google Play.',
      'We may change prices for future periods. We will tell you before a change applies to you, and it will not apply to a period you have already paid for. If a renewal payment fails and is not put right, we may limit the paid features until it is.',
      'Org Pro payments are covered by our Refund Policy, published on this website. It explains the refund of a first payment requested within 7 days, refunds for charges made in error, and the payments that are not refunded. Personal Pro refunds are handled by Google Play under its refund policy. Where the law requires a refund, we give it. Contact ' + CONTACT + ' with any question about a payment.',
    ],
  },
  {
    title: 'Organizations',
    paragraphs: [
      'The person who creates an organization is its owner. The owner is responsible for the organization\'s account, its billing and its members. Owners and admins decide who is invited and what role each person has, and they are responsible for the people they add and for the information the organization records about them.',
      'Your organization must have the right to collect and use the employee and member information it enters in TaskMate, and must follow the employment, privacy and data protection laws that apply to it. TaskMate is a tool for running work. It does not give legal, payroll, tax or HR advice, and its attendance, leave and timesheet records are not official records unless your organization decides so.',
      'The Data Processing Addendum, linked in the site footer, applies to the personal data an organization stores in TaskMate.',
    ],
  },
  {
    title: 'Your content',
    paragraphs: [
      'You own the content you put into TaskMate. You confirm that you have the rights to it, and that it does not break the law or someone else\'s rights. You give us permission to store, process, back up and show it to you and to the people you share it with, only as far as needed to run TaskMate.',
      'We may remove content that breaks these terms or the law, or restrict the account that posted it.',
    ],
  },
  {
    title: 'AI features',
    paragraphs: [
      'AI features are optional. AI answers and suggestions are generated automatically and can be wrong or incomplete. You are responsible for checking them and for what you do with them. Do not rely on them alone for money, health, legal or employment decisions.',
    ],
  },
  {
    title: 'Acceptable use',
    paragraphs: [
      'Do not use TaskMate to break the law, to harass or harm other people, to send spam or unwanted invitations, or to store content you have no right to store. Do not upload malicious software. Do not try to get around a plan limit, a security rule or a payment check, do not probe or attack the service, do not copy, scrape or reverse engineer it except where the law allows, and do not resell access to it.',
    ],
  },
  {
    title: 'Reporting content and complaints',
    paragraphs: [
      'If you believe content on TaskMate is unlawful or breaches these terms, report it to ' + CONTACT + ', with enough detail to find it. Our grievance officer, Chirag Mali, acknowledges each complaint within 24 hours and aims to resolve it within 15 days. We may remove content, restrict an account, or cooperate with a lawful request from an authority.',
    ],
  },
  {
    title: 'Third-party services',
    paragraphs: [
      'TaskMate uses third-party services, including Google (sign-in, storage, messaging, Gemini, Google Calendar, advertising and Google Play), Razorpay, Brevo, OneSignal and RevenueCat. Their own terms apply to the parts they provide. Connecting Google Calendar is optional and needs your permission.',
    ],
  },
  {
    title: 'Feedback',
    paragraphs: [
      'If you send us ideas or suggestions, you allow us to use them without payment or any obligation to you. We do not have to act on them.',
    ],
  },
  {
    title: 'Availability and support',
    paragraphs: [
      'We work to keep TaskMate available and to fix problems quickly, but we do not promise any particular uptime unless a separate written agreement says so. We may carry out maintenance or pause parts of the service, and we will tell you in advance where we can. Support is available by email at ' + CONTACT + ', and we aim to reply within a reasonable time.',
    ],
  },
  {
    title: 'Intellectual property',
    paragraphs: [
      'TaskMate, including its software, design and brand, is owned by Chirag Mali and protected by intellectual property law. These terms do not give you any right to its code or brand. You may not copy, distribute or modify the software except as the law allows.',
    ],
  },
  {
    title: 'Ending your use',
    paragraphs: [
      'You can stop using TaskMate at any time and ask us to delete your account. We can suspend or end access if you break these terms, if you do not pay, or if we must do so to comply with the law or to protect the service or other users. Before your access ends, you can download your data, as described in the Privacy Policy.',
    ],
  },
  {
    title: 'Deleting your account and organizations',
    paragraphs: [
      'You can delete your account in Settings. You must first delete any organization you own. An organization can be deleted only after its Org Pro period has ended and its subscription is cancelled, and the owner types the organization name to confirm. Download any data you want to keep first: owners can download an organization\'s data from its settings.',
      'Deleting does not cancel a subscription bought through Google Play, so cancel it in Google Play first. Deleting an organization removes its records for everyone in it. The Privacy Policy describes what is removed, what is kept for tax purposes, and how long backups take to clear.',
    ],
  },
  {
    title: 'Disclaimers',
    paragraphs: [
      'TaskMate is provided "as is" and "as available". We do not promise that it will always be available, fast or free of errors, or that reminders and synced data will never be delayed or lost. Keep your own copies of anything important.',
    ],
  },
  {
    title: 'Limitation of liability',
    paragraphs: [
      'To the extent the law allows, TaskMate is not liable for indirect or consequential losses, and our total liability for any claim is limited to the amount you paid us for TaskMate in the 12 months before the claim. Nothing in these terms limits liability that the law does not allow us to limit, or a right you have as a consumer that the law does not allow us to take away.',
    ],
  },
  {
    title: 'Indemnity',
    paragraphs: [
      'To the extent the law allows, you will compensate TaskMate for the losses and reasonable costs that arise from your breach of these terms, or from content you post that breaks the law or someone else\'s rights.',
    ],
  },
  {
    title: 'Changes to these terms',
    paragraphs: [
      'We may change these terms. When a change matters to you, we will change the date at the top, tell you in the app, and ask you to accept the new version when you next sign in. If you do not accept it, stop using TaskMate; you can sign out at any time.',
    ],
  },
  {
    title: 'Notices',
    paragraphs: [
      'We may give you notices in the app, by email to the address on your account, or by posting on this website. A notice takes effect when we give it.',
    ],
  },
  {
    title: 'General',
    paragraphs: [
      'These terms, the Privacy Policy, the Refund Policy and any Data Processing Addendum that applies to your organization are the whole agreement between you and us about TaskMate. If a part of these terms cannot be enforced, the rest still applies. A delay in enforcing a right is not a waiver of it. You may not transfer your account to someone else. We may transfer these terms to a successor to the TaskMate business.',
    ],
  },
  {
    title: 'Governing law and disputes',
    paragraphs: [
      'These terms are governed by the laws of India. Please contact us first, so that we can try to resolve a dispute. If we cannot, the courts in Ahmedabad, Gujarat, have jurisdiction, unless the law gives you the right to bring a claim somewhere else. Nothing here takes away your rights as a consumer under Indian law.',
    ],
  },
  {
    title: 'Contact',
    paragraphs: [
      'For questions about these terms, write to ' + CONTACT + '.',
    ],
  },
];

const Terms = () => (
  <LegalPage
    title="Terms of Service"
    description="The terms for TaskMate: accounts, plans, Google Play and Razorpay payments, Org Pro renewal and cancellation, organization responsibilities, AI features, complaints, and deleting your account or an organization."
    sections={SECTIONS}
  />
);

export default Terms;
