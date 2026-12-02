import { useState, FormEvent } from 'react';
import { Loader2, Send } from 'lucide-react';
import SEO from '@/components/SEO';
import LandingNav from '@/components/landing/LandingNav';
import Footer from '@/components/landing/Footer';
import { Eyebrow, btnPrimary } from '@/components/landing/primitives';

const field =
  'mt-2 block w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#8B65C8] focus:outline-none focus:ring-2 focus:ring-[#8B65C8]/25 dark:border-white/15 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500';

const Contact = () => {
  const [formError, setFormError] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // honeypot: real people never fill this
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim() || !email.trim() || !message.trim()) {
      setFormError('Please fill in all fields before sending.');
      return;
    }
    if (website) {
      setSent(true); // bots get a fake success, nothing is stored
      return;
    }
    try {
      setLoading(true);
      // Firebase is loaded only now, so the public page itself ships without it.
      const [{ addDoc, collection, serverTimestamp }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')]);
      await addDoc(collection(db, 'contact_messages'), {
        name: name.trim().slice(0, 80),
        email: email.trim().slice(0, 120),
        message: message.trim().slice(0, 2000),
        source: 'web',
        createdAt: serverTimestamp(),
      });
      setSent(true);
      setName('');
      setEmail('');
      setMessage('');
    } catch (error) {
      console.error('Error sending contact message:', error);
      setFormError('We could not send your message. Please email us directly at ck.futuretech@gmail.com.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mk min-h-screen overflow-x-hidden bg-white font-body text-slate-700 dark:bg-[#0a0a0f] dark:text-slate-300">
      <SEO
        title="Contact TaskMate AI | Questions, feedback and support"
        description="Send the TaskMate team a message about questions, feedback or support, or email ck.futuretech@gmail.com."
      />
      <LandingNav />

      <main className="mx-auto max-w-xl px-5 pb-24 pt-28 sm:px-6 sm:pt-32">
        <header className="mb-10">
          <Eyebrow>Contact</Eyebrow>
          <h1 className="font-display text-balance text-4xl font-semibold leading-[1.1] tracking-tight text-slate-900 dark:text-white sm:text-5xl">Get in touch</h1>
          <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-400">
            Questions, feedback, a feature you would like, or something not working? Send us a message and we will read it.
          </p>
        </header>

        {sent ? (
          <div role="status" className="rounded-xl border border-[#4ABFB8]/40 bg-[#4ABFB8]/10 p-6">
            <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">Message sent</p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Thank you for reaching out. We have received your message.</p>
            <button type="button" onClick={() => setSent(false)} className="mk-press mt-4 text-sm font-semibold text-[#6d48b8] hover:underline dark:text-[#b79cff]">
              Send another message
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5" noValidate={false}>
            <div>
              <label htmlFor="c-name" className="text-sm font-semibold text-slate-900 dark:text-white">Your name</label>
              <input id="c-name" name="name" type="text" autoComplete="name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={field} placeholder="Your name" />
            </div>
            <div>
              <label htmlFor="c-email" className="text-sm font-semibold text-slate-900 dark:text-white">Email address</label>
              <input id="c-email" name="email" type="email" autoComplete="email" required maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} className={field} placeholder="you@example.com" />
            </div>
            <div>
              <label htmlFor="c-message" className="text-sm font-semibold text-slate-900 dark:text-white">Message</label>
              <textarea id="c-message" name="message" required rows={6} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} className={`${field} resize-y`} placeholder="How can we help?" />
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{message.length}/2000</p>
            </div>
            {formError && (
              <p role="alert" className="rounded-lg border border-[#F0607A]/40 bg-[#F0607A]/10 px-4 py-3 text-sm text-slate-800 dark:text-slate-100">{formError}</p>
            )}
            {/* honeypot */}
            <div className="absolute left-[-9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
              <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
            </div>
            <button type="submit" disabled={loading} className={`${btnPrimary} w-full sm:w-auto`}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
              {loading ? 'Sending...' : 'Send message'}
            </button>
          </form>
        )}

        <p className="mt-10 border-t border-slate-200 pt-6 text-sm text-slate-600 dark:border-white/10 dark:text-slate-400">
          Prefer email?{' '}
          <a href="mailto:ck.futuretech@gmail.com" className="font-semibold text-[#6d48b8] hover:underline dark:text-[#b79cff]">ck.futuretech@gmail.com</a>
        </p>
      </main>

      <Footer />
    </div>
  );
};

export default Contact;
