import React from 'react';
import SEO from '@/components/SEO';
import LandingNav from '@/components/landing/LandingNav';
import Footer from '@/components/landing/Footer';
import { Eyebrow } from '@/components/landing/primitives';

const Privacy = () => {
  return (
    <div className="mk min-h-screen overflow-x-hidden bg-white font-body text-slate-700 dark:bg-[#0a0a0f] dark:text-slate-300">
      <SEO 
        title="Privacy Policy - TaskMate AI"
        description="TaskMate AI Privacy Policy. Learn how we handle your account data, tasks, notes and calendar sync, and how to delete your account."
      />
      
      <LandingNav />

      <main className="mx-auto max-w-3xl px-5 pb-24 pt-28 sm:px-6 sm:pt-32">
        <header className="mb-12">
          <Eyebrow>Legal</Eyebrow>
          <h1 className="font-display text-balance text-4xl font-semibold leading-[1.1] tracking-tight text-slate-900 dark:text-white sm:text-5xl">Privacy Policy</h1>
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Last updated: June 24, 2026</p>
        </header>

        <div className="space-y-10 border-t border-slate-200 pt-10 dark:border-white/10">
            
            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#8B65C8]/15 flex items-center justify-center text-[#6d48b8] dark:text-[#C4B8E8] text-sm font-mono">01</span>
                Information We Collect
              </h2>
              <div className="pl-11 text-slate-600 dark:text-slate-400 text-sm leading-relaxed space-y-3">
                <p>
                  At TaskMate AI, we are committed to keeping your personal data secure. We collect information you provide directly, such as when creating an account, syncing your calendar, or communicating with us.
                </p>
                <p>
                  This includes your display name, email address, password, custom tasks, note documents, and circular workspace structures.
                </p>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#4ABFB8]/20 flex items-center justify-center text-[#4ABFB8] text-sm font-mono">02</span>
                How We Process AI Data
              </h2>
              <div className="pl-11 text-slate-600 dark:text-slate-400 text-sm leading-relaxed space-y-3">
                <p>
                  TaskMate AI prioritizes local-first data processing. When you record a voice note, transcriptions are optimized to run on device-level intelligence.
                </p>
                <p>
                  Metadata and historical patterns used to surface smart task suggestions are processed locally to maintain data confidentiality.
                </p>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#F0607A]/20 flex items-center justify-center text-[#F0607A] text-sm font-mono">03</span>
                Calendar Integration
              </h2>
              <div className="pl-11 text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                <p>
                  When using our Google Calendar Task Manager synchronization, we request permissions solely to read and write your calendar tasks. Your synchronized calendar tokens are encrypted at rest and never shared with third-party advertising platforms.
                </p>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#F5A87B]/20 flex items-center justify-center text-[#F5A87B] text-sm font-mono">04</span>
                Cookies & Web Analytics
              </h2>
              <div className="pl-11 text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                <p>
                  We use functional cookies to retain your workspace session context, interface theme, and default task settings. Aggregate usage data is tracked anonymously via Google Analytics and Microsoft Clarity to optimize our Core Web Vitals.
                </p>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#8B65C8]/15 flex items-center justify-center text-[#6d48b8] dark:text-[#C4B8E8] text-sm font-mono">05</span>
                Data Retention & Control
              </h2>
              <div className="pl-11 text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                <p>
                  We store your data for as long as your account remains active. You may delete your account and associated task lists at any time by navigating to your Account Settings interface.
                </p>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#4ABFB8]/20 flex items-center justify-center text-[#4ABFB8] text-sm font-mono">06</span>
                Contact Information
              </h2>
              <div className="pl-11 text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                <p>
                  For privacy-related inquiries or data requests, please contact us at:{' '}
                  <a href="mailto:ck.futuretech@gmail.com" className="text-[#23857f] dark:text-[#4ABFB8] hover:underline font-bold">
                    ck.futuretech@gmail.com
                  </a>.
                </p>
              </div>
            </section>

          </div>
      </main>

      <Footer />
    </div>
  );
};

export default Privacy;
