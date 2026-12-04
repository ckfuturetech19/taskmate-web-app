import LegalPage, { type LegalSection } from '@/components/legal/LegalPage';

const SECTIONS: LegalSection[] = [
  {
    title: 'Who helps us run TaskMate',
    paragraphs: [
      'These are the service providers (sub-processors) that process personal data for TaskMate, what each one does, where it operates, and the data it handles. Each one is bound by its own terms and data processing agreements. We only use a provider to do the part of TaskMate it is listed for.',
      'Locations are where each provider operates its main services. A provider may process data in other countries where it runs its infrastructure.',
    ],
  },
  {
    title: 'Sub-processors',
    paragraphs: [
      {
        table: {
          head: ['Provider', 'What it does for TaskMate', 'Where', 'Data involved'],
          rows: [
            ['Google (Google Cloud and Firebase)', 'Sign-in, database, file storage, cloud functions, hosting, push messaging, analytics and crash reports', 'United States (functions in us-central1)', 'Account details, your content, organization records, usage and diagnostics'],
            ['Google (Gemini API)', 'Writes the replies and task suggestions of the AI features, when you use them', 'United States and other locations', 'The text of the AI request you make'],
            ['Google (Google Calendar)', 'Syncs the calendar items you connect', 'United States and other locations', 'Your calendar items and the Google access you grant, when connected'],
            ['Google (Google Play)', 'Sells Personal Pro in the Android app and reports subscription status', 'United States and other locations', 'Purchase and subscription details'],
            ['Google (AdMob)', 'Shows advertising in the free Android app', 'United States and other locations', 'Device identifiers and ad interaction data, with the consent choices recorded by Google\'s consent tool'],
            ['Razorpay Software Private Limited', 'Takes payments for Org Pro bought on the web', 'India', 'Payment, plan and billing details. Card, UPI and bank details go to Razorpay only'],
            ['Brevo', 'Sends invitation emails', 'France (European Union)', 'The invitee\'s email address, and the organization and inviter names shown in the email'],
            ['OneSignal, Inc.', 'Delivers web push notifications', 'United States', 'Push subscription identifiers and the notification content'],
            ['RevenueCat, Inc.', 'Tracks the subscription status of Personal Pro on Android', 'United States', 'Subscription status and purchase identifiers'],
          ],
        },
      },
    ],
  },
  {
    title: 'Changes to this list',
    paragraphs: [
      'We update this page when a provider changes or a new one is added. For Organization Data, we tell the organization\'s owner before a new sub-processor starts, as set out in the Data Processing Addendum. The date at the top shows the last change.',
    ],
  },
];

const Subprocessors = () => (
  <LegalPage
    title="Sub-processors"
    description="The service providers that process personal data for TaskMate, what each one does, where it operates and what data it handles."
    sections={SECTIONS}
  />
);

export default Subprocessors;
