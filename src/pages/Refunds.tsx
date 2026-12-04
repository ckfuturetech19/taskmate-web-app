import LegalPage, { type LegalSection } from '@/components/legal/LegalPage';

const CONTACT = 'ck.futuretech@gmail.com';

const SECTIONS: LegalSection[] = [
  {
    title: 'What this policy covers',
    paragraphs: [
      'This policy covers payments for TaskMate Org Pro made on the web through Razorpay. It also explains how Personal Pro bought in the Android app is refunded. TaskMate is operated by Chirag Mali in Ahmedabad, India.',
    ],
  },
  {
    title: 'How Org Pro is billed',
    paragraphs: [
      'Org Pro is a subscription for an organization, billed every month, every six months or every year. It renews automatically at the end of each period until it is cancelled. Cancelling stops the next renewal. Org Pro stays on until the paid period ends.',
    ],
  },
  {
    title: 'A refund of your first payment',
    paragraphs: [
      'If you ask for a refund within 7 days of your first Org Pro payment, we refund that payment in full. Please cancel the subscription at the same time so that it does not renew.',
    ],
  },
  {
    title: 'Charges made in error',
    paragraphs: [
      'If you were charged twice, charged after you cancelled, or charged for a period your organization did not receive, we refund the incorrect charge in full.',
      'If a payment succeeded but Org Pro did not switch on because of a fault on our side, we refund that payment in full, or switch Org Pro on for the paid period, whichever you prefer.',
    ],
  },
  {
    title: 'Payments that are not refunded',
    paragraphs: [
      'Other payments are not refunded, including the part of a period that has already started. You keep Org Pro until the end of that paid period after you cancel. Where the law requires a refund, we give it. We may also agree to a refund in other cases, in writing.',
    ],
  },
  {
    title: 'Taxes',
    paragraphs: [
      'A refund includes any GST that was charged on the payment. Where a tax invoice was issued, a credit note is issued for the refund as the tax rules require.',
    ],
  },
  {
    title: 'How to ask for a refund',
    paragraphs: [
      'Email ' + CONTACT + ' from the address you use for the organization. Include the organization name and the date of the payment. We reply within a reasonable time. Approved refunds go back to the original payment method through Razorpay. Your bank may take several business days to show them.',
    ],
  },
  {
    title: 'Personal Pro (Google Play)',
    paragraphs: [
      'Personal Pro bought in the Android app is billed by Google Play, so refund requests go to Google under the Google Play refund policy. TaskMate cannot issue Google Play refunds itself.',
    ],
  },
  {
    title: 'Cancelling and deleting',
    paragraphs: [
      'To cancel Org Pro, open the organization, then Settings, then Org Pro, and choose Cancel. To cancel Personal Pro, open Google Play, then Subscriptions. Deleting your account or an organization does not refund a payment, so cancel first.',
    ],
  },
  {
    title: 'Contact',
    paragraphs: ['For questions about a payment or a refund, write to ' + CONTACT + '.'],
  },
];

const Refunds = () => (
  <LegalPage
    title="Refund Policy"
    description="How refunds work for TaskMate Org Pro (web, through Razorpay) and for Personal Pro bought through Google Play, and how to cancel."
    sections={SECTIONS}
  />
);

export default Refunds;
