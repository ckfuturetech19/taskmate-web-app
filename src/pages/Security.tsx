import LegalPage, { type LegalSection } from '@/components/legal/LegalPage';

const CONTACT = 'ck.futuretech@gmail.com';

const SECTIONS: LegalSection[] = [
  {
    title: 'Our approach',
    paragraphs: [
      'TaskMate holds personal data, so security is part of how we build it. This page describes what we do today. It is not a promise that nothing can go wrong, because no online service can make that promise.',
    ],
  },
  {
    title: 'Connections and storage',
    paragraphs: [
      {
        list: [
          'Every connection between your device and TaskMate uses HTTPS (encrypted transport).',
          'Data stored with Google Cloud is encrypted at rest.',
          'Payments are handled by Razorpay and Google Play. TaskMate never stores card, UPI or bank details.',
          'Payment and subscription updates from our providers are accepted only after they are verified as coming from the provider.',
        ],
      },
    ],
  },
  {
    title: 'Access control',
    paragraphs: [
      {
        list: [
          'Every request to read or change data is checked on the server against the signed-in person and their role, not only in the app.',
          'Owners and admins control an organization\'s settings. Members see what their role allows.',
          'Deleting an organization or an account needs a typed confirmation. An organization cannot be deleted while Org Pro is active or while its subscription can still charge.',
          'When you delete your account, we ask Google to revoke any Google Calendar access you connected.',
        ],
      },
    ],
  },
  {
    title: 'Monitoring and response',
    paragraphs: [
      {
        list: [
          'We keep operational logs and error reports so that we can find and fix faults.',
          'Organizations keep an audit log of the changes their members make.',
          'If we learn of a breach that affects personal data, we will tell the people affected and the authorities, as the law requires.',
        ],
      },
    ],
  },
  {
    title: 'Backups',
    paragraphs: [
      'Backups are kept in the normal Google Cloud backup cycle. Copies are removed when the backups rotate.',
    ],
  },
  {
    title: 'What you can do',
    paragraphs: [
      {
        list: [
          'Use a strong, unique password, or sign in with Google, and lock your device.',
          'Sign out on a device you share.',
          'Keep your sign-in details to yourself.',
          'If you run an organization, review its members regularly and remove anyone who no longer needs access.',
        ],
      },
    ],
  },
  {
    title: 'Report a security problem',
    paragraphs: [
      'If you find a security problem, please email ' + CONTACT + ' with the details and the steps to reproduce it. Do not test on other people\'s accounts or data, and do not access, change or delete data that is not yours. Give us a reasonable time to fix the problem before you make it public. We acknowledge reports and keep you informed. We do not run a paid bug bounty programme.',
      'Our security contact details are also published in a security.txt file on the website.',
    ],
  },
];

const Security = () => (
  <LegalPage
    title="Security"
    description="How TaskMate protects your data: encrypted connections and storage, access rules checked on the server, payment handling, backups, and how to report a security problem."
    sections={SECTIONS}
  />
);

export default Security;
