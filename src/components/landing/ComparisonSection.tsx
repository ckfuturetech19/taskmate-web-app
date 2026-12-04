import { Container, Section, SectionHead, Reveal, card, btnOutline } from './primitives';

/**
 * Each cell describes what the app's own public pages say, as checked on 4 December 2026. "Not found" means the
 * feature was not on the pages checked. It does not mean the app lacks it. Plans and features change, so the page says so.
 */
const ROWS: Array<{ feature: string; taskmate: string; todoist: string; ticktick: string }> = [
  {
    feature: 'Notes',
    taskmate: 'A notes page, and a description on each task',
    todoist: 'Task descriptions on all plans',
    ticktick: 'Notes, images and Markdown in task details',
  },
  {
    feature: 'Focus timer',
    taskmate: 'Clock and Stopwatch are free. Pomodoro linked to tasks is on Pro',
    todoist: 'Not found',
    ticktick: 'Pomodoro',
  },
  {
    feature: 'Sharing and teams',
    taskmate: 'Teams share tasks with family, friends or a team',
    todoist: 'Comments and assigned tasks on all plans. Team workspace on Business',
    ticktick: 'Share lists with colleagues and assign tasks',
  },
  {
    feature: 'Team and organization management',
    taskmate: 'People, projects, leave, attendance, timesheets and chat. Free for up to 5 people',
    todoist: 'Team roles, permissions, billing and reports on the Business plan',
    ticktick: 'Not found',
  },
  {
    feature: 'Milestones and countdowns',
    taskmate: 'Life milestones: 1 free, unlimited on Pro',
    todoist: 'Not found',
    ticktick: 'Countdowns for dates. Milestones not found',
  },
];

const ComparisonSection = () => (
  <Section id="compare" alt>
    <Container>
      <SectionHead
        eyebrow="Compare"
        title="How TaskMate compares with two other task apps"
        lede="Here is what each app includes, based on each provider's public pages checked on 4 December 2026. Plans change, so check each site before you decide."
      />

      <Reveal>
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full min-w-[640px] text-left">
            <caption className="sr-only">What TaskMate, Todoist and TickTick include</caption>
            <thead>
              <tr className="border-b border-slate-200 text-sm dark:border-white/10">
                <th scope="col" className="w-[22%] p-4 font-medium text-slate-500 dark:text-slate-400 sm:p-5">Feature</th>
                <th scope="col" className="bg-[#8B65C8]/[0.07] p-4 font-semibold text-[#6d48b8] dark:text-[#b79cff] sm:p-5">TaskMate</th>
                <th scope="col" className="p-4 font-semibold text-slate-900 dark:text-white sm:p-5">Todoist</th>
                <th scope="col" className="p-4 font-semibold text-slate-900 dark:text-white sm:p-5">TickTick</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.feature} className="border-b border-slate-100 align-top last:border-0 dark:border-white/5">
                  <th scope="row" className="p-4 text-sm font-semibold text-slate-900 dark:text-white sm:p-5">{r.feature}</th>
                  <td className="bg-[#8B65C8]/[0.07] p-4 text-sm text-slate-800 dark:text-slate-200 sm:p-5">{r.taskmate}</td>
                  <td className="p-4 text-sm text-slate-700 dark:text-slate-300 sm:p-5">{r.todoist}</td>
                  <td className="p-4 text-sm text-slate-700 dark:text-slate-300 sm:p-5">{r.ticktick}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Reveal>

      <Reveal delay={0.05}>
        <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-2xl space-y-3 text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">
            <p>
              "Not found" means we did not find that feature on the pages checked. It does not mean the app lacks it. Pricing is not
              compared here, because plans change often. Compare current plans on each site.
            </p>
            <p>
              Sources:{' '}
              <a href="https://ticktick.com/features" target="_blank" rel="noopener noreferrer" className="underline">TickTick features</a>
              {' and '}
              <a href="https://www.todoist.com/pricing" target="_blank" rel="noopener noreferrer" className="underline">Todoist pricing</a>.
              Todoist and TickTick are trademarks of their owners. TaskMate is not affiliated with or endorsed by either company.
            </p>
          </div>
          <a href="/#pricing" className={`${btnOutline} shrink-0`}>
            See TaskMate plans
          </a>
        </div>
      </Reveal>
    </Container>
  </Section>
);

export default ComparisonSection;
