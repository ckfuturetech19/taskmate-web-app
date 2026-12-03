/**
 * A code-built product demo for the sign-in page: one 7-second loop made of plain elements and CSS.
 * Rows get ticked in turn, then a sentence is captured and turned into a task with its date, time and priority.
 * Decorative only (aria-hidden). With reduced motion the finished state is shown and nothing moves.
 */
const STYLE = `
@keyframes tm-check { 0%,10%{background-color:transparent} 14%,86%{background-color:#4ABFB8} 94%,100%{background-color:transparent} }
@keyframes tm-strike { 0%,10%{text-decoration:none;opacity:1} 14%,86%{text-decoration:line-through;opacity:.55} 94%,100%{text-decoration:none;opacity:1} }
@keyframes tm-capture { 0%,38%{opacity:0;transform:translateY(6px)} 46%,88%{opacity:1;transform:none} 96%,100%{opacity:0;transform:none} }
@keyframes tm-chip { 0%,52%{opacity:0;transform:scale(.9)} 58%,88%{opacity:1;transform:none} 96%,100%{opacity:0} }
.tm-demo .tm-check{animation:tm-check 7s ease-in-out infinite}
.tm-demo .tm-text{animation:tm-strike 7s ease-in-out infinite}
.tm-demo .tm-row-2 .tm-check,.tm-demo .tm-row-2 .tm-text{animation-delay:.9s}
.tm-demo .tm-row-3 .tm-check,.tm-demo .tm-row-3 .tm-text{animation-delay:1.8s}
.tm-demo .tm-capture{animation:tm-capture 7s ease-in-out infinite}
.tm-demo .tm-chip{animation:tm-chip 7s ease-out infinite}
.tm-demo .tm-chip-2{animation-delay:.25s}
.tm-demo .tm-chip-3{animation-delay:.5s}
@media (prefers-reduced-motion: reduce) {
  .tm-demo .tm-check{animation:none;background-color:#4ABFB8}
  .tm-demo .tm-text{animation:none;text-decoration:line-through;opacity:.55}
  .tm-demo .tm-capture,.tm-demo .tm-chip{animation:none;opacity:1;transform:none}
}
`;

const ROWS = ['Renew the car insurance', 'Send the Q3 budget draft', 'Book a dentist check-up'];

const AuthDemo = () => (
  <div className="tm-demo flex h-full flex-col gap-3 p-5" aria-hidden="true">
    <style>{STYLE}</style>
    <div className="flex items-center justify-between">
      <span className="font-display text-base font-semibold text-slate-900 dark:text-white">Today</span>
      <span className="rounded-full bg-[#4ABFB8]/15 px-2.5 py-0.5 text-xs font-semibold text-[#23857f] dark:text-[#4ABFB8]">2 of 4 done</span>
    </div>
    <ul className="space-y-2">
      {ROWS.map((label, i) => (
        <li key={label} className={`tm-row-${i + 1} flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-white/10 dark:bg-white/[0.04]`}>
          <span className="tm-check flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-[#4ABFB8]" />
          <span className="tm-text text-[14px] text-slate-800 dark:text-slate-200">{label}</span>
        </li>
      ))}
    </ul>
    <div className="tm-capture mt-auto rounded-xl border border-[#8B65C8]/40 bg-white p-3 shadow-sm dark:bg-white/[0.04]">
      <p className="text-[14px] text-slate-900 dark:text-white">Pay rent tomorrow at 9am p1</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <span className="tm-chip rounded-full bg-[#8B65C8]/15 px-2 py-0.5 text-xs font-medium text-[#6d48b8] dark:text-[#b79cff]">Tomorrow</span>
        <span className="tm-chip tm-chip-2 rounded-full bg-[#8B65C8]/15 px-2 py-0.5 text-xs font-medium text-[#6d48b8] dark:text-[#b79cff]">9:00 AM</span>
        <span className="tm-chip tm-chip-3 rounded-full bg-[#d33323]/10 px-2 py-0.5 text-xs font-medium text-[#b42318] dark:text-[#ff8a7a]">Priority 1</span>
      </div>
    </div>
  </div>
);

export default AuthDemo;
