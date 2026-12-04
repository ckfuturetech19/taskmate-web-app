import LegalPage, { type LegalSection } from '@/components/legal/LegalPage';

const CONTACT = 'ck.futuretech@gmail.com';

const SECTIONS: LegalSection[] = [
  {
    title: 'Scope',
    paragraphs: [
      'This addendum applies when an organization uses TaskMate to store personal data about its members, employees and invitees (Organization Data). It forms part of the Terms of Service for organizations. It sets out how TaskMate processes Organization Data for the organization.',
      'It is written to meet the duties of a data fiduciary and its processor under India\'s Digital Personal Data Protection Act, 2023, and it covers the terms that organizations usually ask for from a processor.',
    ],
  },
  {
    title: 'Roles',
    paragraphs: [
      'The organization decides what Organization Data to collect, why, and for how long. It is the data fiduciary (controller) for that data, and it is responsible for giving notice to its people and for having a lawful basis to collect the data.',
      'TaskMate is the organization\'s processor (service provider). It processes Organization Data only to provide TaskMate to the organization, under this addendum, the Terms and the organization\'s own settings.',
    ],
  },
  {
    title: 'What we process',
    paragraphs: [
      {
        table: {
          head: ['Item', 'Detail'],
          rows: [
            ['Subject of the processing', 'The organization features of TaskMate'],
            ['Duration', 'While the organization uses TaskMate, and until the records are deleted as described under Return and deletion'],
            ['Nature and purpose', 'Storing, organizing, showing, syncing, notifying and backing up the organization\'s work records: projects, tasks, time entries, leave, attendance, timesheets, chat, invitations, and the organization\'s Org Pro billing'],
            ['Types of personal data', 'Names, email addresses, phone numbers and employee codes if entered; job and reporting details; leave and attendance times; timesheets; uploaded employee documents; chat messages and files; and technical data such as device and log data'],
            ['People the data is about', 'The organization\'s owners, admins, members and employees, and people it has invited'],
          ],
        },
      },
    ],
  },
  {
    title: 'Instructions',
    paragraphs: [
      'TaskMate processes Organization Data only on the organization\'s documented instructions: its use of the features and settings, and this addendum. If we believe an instruction breaks the law, we will tell the organization without delay.',
    ],
  },
  {
    title: 'Confidentiality and access',
    paragraphs: [
      'Access to Organization Data inside TaskMate is limited to the people and systems that need it to run and secure the service. Those people are bound by confidentiality duties.',
    ],
  },
  {
    title: 'Security',
    paragraphs: [
      'We use the measures described on our Security page: encrypted connections, encryption of stored data, access rules that check each request, role-based permissions, an audit log of changes, and backups. We review these measures from time to time, and we will not reduce them in a way that weakens protection for Organization Data.',
    ],
  },
  {
    title: 'Sub-processors',
    paragraphs: [
      'The organization authorises the sub-processors listed on our Sub-processors page, which shows what each one does and where. Before we add or replace a sub-processor for Organization Data, we will tell the organization\'s owner by email and in the app. The owner may object on reasonable data protection grounds. If we cannot meet the objection, the organization may end Org Pro and delete the organization.',
    ],
  },
  {
    title: 'Helping the organization',
    paragraphs: [
      'We help the organization meet requests from its people about their data. The owner and admins can view, correct and export records, and delete some of them, and we answer reasonable written questions about how we process Organization Data. We will help with a reasonable security review, on request.',
    ],
  },
  {
    title: 'Personal data breaches',
    paragraphs: [
      'If we become aware of a personal data breach that affects Organization Data, we will tell the organization without undue delay, with the information we have, so that it can meet its own duties to its people and to the authorities.',
    ],
  },
  {
    title: 'Where the data is processed',
    paragraphs: [
      'Our backend functions run in Google Cloud\'s us-central1 region, in the United States. Sub-processors may process Organization Data in other countries, as shown on the Sub-processors page. Transfers are made under each provider\'s data protection commitments, and only as the law allows.',
    ],
  },
  {
    title: 'Return and deletion',
    paragraphs: [
      'The owner can download the organization\'s data before deleting the organization, from its settings. When the organization is deleted, we delete its records from our live systems, as described in the Privacy Policy. The billing records that tax law requires us to keep are the only exception. Copies in backups are removed when the backups rotate.',
    ],
  },
  {
    title: 'Records and audits',
    paragraphs: [
      'We keep the records that the law requires about our processing. The organization may ask, in writing, for information that shows our compliance with this addendum, and we will answer reasonable requests. We will not give access to systems that hold other customers\' data.',
    ],
  },
  {
    title: 'Liability and precedence',
    paragraphs: [
      'This addendum is subject to the limitations of liability in the Terms of Service. If it conflicts with the Terms on how Organization Data is handled, this addendum applies.',
    ],
  },
  {
    title: 'Contact',
    paragraphs: [
      'Questions about this addendum, or a request for a signed copy for your organization, can be sent to ' + CONTACT + '.',
    ],
  },
];

const DataProcessing = () => (
  <LegalPage
    title="Data Processing Addendum"
    description="How TaskMate processes personal data that an organization stores in it: roles, what is processed, sub-processors, security, breach notice, transfers, and deletion."
    sections={SECTIONS}
  />
);

export default DataProcessing;
