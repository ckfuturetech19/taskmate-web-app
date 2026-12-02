import React from 'react';
import SEO from '@/components/SEO';
import LandingNav from '@/components/landing/LandingNav';
import Footer from '@/components/landing/Footer';
import { Eyebrow } from '@/components/landing/primitives';

const Terms = () => {
  return (
    <div className="mk min-h-screen overflow-x-hidden bg-white font-body text-slate-700 dark:bg-[#0a0a0f] dark:text-slate-300">
      <SEO 
        title="Terms of Service - TaskMate AI"
        description="TaskMate AI Terms of Service. Review the conditions, software licenses, calendar integration usage, and operational policies."
      />
      
      <LandingNav />

      <main className="mx-auto max-w-3xl px-5 pb-24 pt-28 sm:px-6 sm:pt-32">
        <header className="mb-12">
          <Eyebrow>Legal</Eyebrow>
          <h1 className="font-display text-balance text-4xl font-semibold leading-[1.1] tracking-tight text-slate-900 dark:text-white sm:text-5xl">Terms of Service</h1>
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Last updated: June 24, 2026</p>
        </header>

        <div className="space-y-10 border-t border-slate-200 pt-10 dark:border-white/10">
            
            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#8B65C8]/15 flex items-center justify-center text-[#6d48b8] dark:text-[#C4B8E8] text-sm font-mono">01</span>
                Agreement to Terms
              </h2>
              <div className="pl-11 text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                <p>
                  By accessing or using the TaskMate AI applications, web portal, or local services, you agree to comply with and be bound by these Terms of Service. If you do not agree to these terms, please do not use the application.
                </p>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#4ABFB8]/20 flex items-center justify-center text-[#4ABFB8] text-sm font-mono">02</span>
                Description of Service
              </h2>
              <div className="pl-11 text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                <p>
                  TaskMate AI is a smart to-do application, daily planner, and calendar synchronization software. We offer standard productivity tools free of charge, with premium upgrades available for advanced AI agent processing and high-frequency group sync capacities.
                </p>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#F0607A]/20 flex items-center justify-center text-[#F0607A] text-sm font-mono">03</span>
                Account Integrity
              </h2>
              <div className="pl-11 text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                <p>
                  You are responsible for safeguarding your access credentials and for all operations performed under your session. If you detect unauthorized access to your account, you must alert support immediately.
                </p>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#F5A87B]/20 flex items-center justify-center text-[#F5A87B] text-sm font-mono">04</span>
                Intellectual Property
              </h2>
              <div className="pl-11 text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                <p>
                  TaskMate AI, its original features, and brand designs are owned by Chirag Mali and are protected by applicable intellectual property regulations. You may not distribute or copy our software code without permission.
                </p>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#8B65C8]/15 flex items-center justify-center text-[#6d48b8] dark:text-[#C4B8E8] text-sm font-mono">05</span>
                Disclaimer of Warranties
              </h2>
              <div className="pl-11 text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                <p>
                  The service is provided on an "AS IS" and "AS AVAILABLE" basis. TaskMate AI makes no guarantees regarding the uninterrupted availability, response speed, or zero-loss integrity of synced data.
                </p>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#4ABFB8]/20 flex items-center justify-center text-[#4ABFB8] text-sm font-mono">06</span>
                Governing Law
              </h2>
              <div className="pl-11 text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                <p>
                  These Terms of Service shall be governed by and interpreted in accordance with state and national regulations, excluding its conflicts of law parameters.
                </p>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#F0607A]/20 flex items-center justify-center text-[#F0607A] text-sm font-mono">07</span>
                Support Inquiries
              </h2>
              <div className="pl-11 text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                <p>
                  Please address all service queries or compliance notices to:{' '}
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

export default Terms;
