import SEO from '@/components/SEO';
import LandingNav from '@/components/landing/LandingNav';
import Footer from '@/components/landing/Footer';
import { Eyebrow } from '@/components/landing/primitives';

/**
 * One block of a section: a paragraph (a string), a bulleted list, or a table. Lists and tables are for the places a
 * reader compares or scans things, such as sub-processors and cookies.
 */
export type LegalBlock = string | { list: string[] } | { table: { head: string[]; rows: string[][] } };

export interface LegalSection {
  title: string;
  /** The section's blocks, in order. A plain string is one paragraph. */
  paragraphs: LegalBlock[];
}

/** The date the legal pages were last changed. Update it whenever the text changes, and bump the versions in lib/legalVersions.ts when the change matters to people. */
export const LEGAL_UPDATED = 'December 4, 2026';

const NUMBER_TONES = [
  'bg-[#8B65C8]/15 text-[#6d48b8] dark:text-[#C4B8E8]',
  'bg-[#4ABFB8]/20 text-[#4ABFB8]',
  'bg-[#F0607A]/20 text-[#F0607A]',
  'bg-[#F5A87B]/20 text-[#F5A87B]',
];

function renderBlock(block: LegalBlock, index: number) {
  if (typeof block === 'string') return <p key={index}>{block}</p>;
  if ('list' in block) {
    return (
      <ul key={index} className="list-disc space-y-2 pl-5">
        {block.list.map((item, i) => <li key={i}>{item}</li>)}
      </ul>
    );
  }
  return (
    <div key={index} className="overflow-x-auto">
      <table className="w-full min-w-[30rem] border-collapse text-left text-xs leading-relaxed">
        <thead>
          <tr>
            {block.table.head.map((heading) => (
              <th key={heading} scope="col" className="border-b border-slate-200 py-2 pr-4 font-semibold text-slate-900 dark:border-white/10 dark:text-white">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.table.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (
                <td key={c} className="border-b border-slate-100 py-2 pr-4 align-top dark:border-white/5">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Shared layout for the legal pages: a title, the date, and numbered sections. */
export default function LegalPage({ title, description, intro, sections }: { title: string; description: string; intro?: string; sections: LegalSection[] }) {
  return (
    <div className="mk min-h-screen overflow-x-hidden bg-white font-body text-slate-700 dark:bg-[#0a0a0f] dark:text-slate-300">
      <SEO title={`${title} - TaskMate AI`} description={description} />
      <LandingNav />

      <main className="mx-auto max-w-3xl px-5 pb-24 pt-28 sm:px-6 sm:pt-32">
        <header className="mb-12">
          <Eyebrow>Legal</Eyebrow>
          <h1 className="font-display text-balance text-4xl font-semibold leading-[1.1] tracking-tight text-slate-900 dark:text-white sm:text-5xl">{title}</h1>
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Last updated: {LEGAL_UPDATED}</p>
          {intro && <p className="mt-6 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{intro}</p>}
        </header>

        <div className="space-y-10 border-t border-slate-200 pt-10 dark:border-white/10">
          {sections.map((section, index) => (
            <section key={section.title} id={slugify(section.title)} className="space-y-4 scroll-mt-28">
              <h2 className="flex items-center gap-3 font-display text-xl font-semibold text-slate-900 dark:text-white">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-sm ${NUMBER_TONES[index % NUMBER_TONES.length]}`}>
                  {String(index + 1).padStart(2, '0')}
                </span>
                {section.title}
              </h2>
              <div className="space-y-3 pl-11 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {section.paragraphs.map((block, i) => renderBlock(block, i))}
              </div>
            </section>
          ))}
        </div>
      </main>

      <Footer />
    </div>
  );
}

/** A stable anchor for each section, so a link can point at one part of a page (for example #data-processing). */
function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
