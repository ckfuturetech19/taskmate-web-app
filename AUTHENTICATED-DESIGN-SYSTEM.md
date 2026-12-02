# Authenticated app design system

Continues the marketing system (DESIGN-SYSTEM.md): same purple accent, same restraint, tuned for a dense tool.

**Skills.** The repo has `skills-lock.json` and `.agents/skills/` with `frontend-design`, `design-taste-frontend`, `emil-design-eng`, `animate`, `design-grill`, `impeccable`, `landing`, `tokens`. `ui-ux-pro-max`, `a11y`, `polish`, `critique` and `ui-skills` are not installed in this environment, so they were not used. The skills were applied as method (audit, then system, then build, then screenshot review), not loaded wholesale.

## Principles

- Quiet surfaces, one accent, information first. No decorative orbs, dot patterns, glass, glow or gradients in the app.
- One container style (`Panel`): 1px border, 12px radius, white / `#12121a`, no shadow.
- Lists beat card grids: dashboards and task lists are rows inside one panel.
- Numbers use tabular figures; sizes come from a small scale.
- Motion is functional only (sidebar width 200ms, sheet/dialog enter, hover colour). `prefers-reduced-motion` was **not** audited for the Radix/shadcn enter animations in the app shell; the public site has explicit support.

## Tokens

| Token | Light | Dark |
|---|---|---|
| Page | `slate-50` | `#0c0c11` |
| Surface | `white` | `#12121a` (sidebar `#101016`) |
| Border | `slate-200` | `white/10` |
| Text | `slate-900` / `slate-600` / `slate-500` | `white` / `slate-300` / `slate-400` |
| Accent | `#7a54b8` (hover `#6a47a6`) | `#b79cff` for text and indicators; buttons stay `#7a54b8` |
| Success | `#2f9e97` | `#4ABFB8` |
| Danger text | `red-600` | `red-400` |
| Focus ring | 2px `#7a54b8` | 2px `#b79cff` (global `:focus-visible`; was pink) |

Priority pills: high red, medium amber, low sky (tinted background + readable text in both themes).

## Layout

- App shell (`components/app/AppLayout.tsx`): fixed sidebar 248px, collapsible to 72px (preference in `localStorage`), top bar 56px, content `max-width 1120px`, gutters 16px (mobile) / 24px. Below 1024px the sidebar becomes a left drawer opened from the top bar.
- Top bar: page title (**the page's only `h1`**), page actions, plan badge, theme toggle, account menu. The plan badge shows a skeleton while loading, "Pro", "Free" (opens the Pro explanation) or "Plan unverified".
- Navigation shows only working routes: Dashboard, Tasks, Notes, Milestones, Focus, Insights, Settings. No search or notification control is shown because neither has a working backend; Tasks and Notes have their own search fields.
- Skip link, `aria-current` on the active nav item, icon-only buttons all have labels.
- Notes workspace is full-bleed: list 320px + editor, single pane with a back arrow below 1024px.

## Components (`components/app/kit.tsx`)

`Panel`, `PanelHeader`, `EmptyState`, `SkeletonRows`, `OfflineNotice`, `ErrorNotice`, `btnPrimary` (36px high), `btnSecondary`, `inputCls` (40px high), `PRIORITY_STYLE`, `formatDue`. Plus `UpgradeGate` (modal / bottom sheet on phones).

## States

Every data page has loading (skeleton), empty (specific copy, one action), offline (banner when serving from cache), error (alert with the message) and permission/unverified states. Task rows are 60px minimum; buttons 36-40px; icon buttons 36px.

## Not done

Tasks create/edit still uses the old `TaskDialog` (1,300 lines, shadcn sheet). Settings, Focus and the legacy workspace pages kept their internal layouts inside the new shell.
