# TaskMate AI marketing design system

Applies to the landing page and public pages (`/`, `/about`, `/contact`, `/privacy`, `/terms`). The signed-in app keeps its own UI.

## Direction: "quiet ink"

A calm, editorial, product-first look. Dark by default (the site's existing default) with a polished light theme. **One accent colour**, solid not gradient. Sentence-case headlines, generous whitespace, thin borders instead of heavy cards, real product imagery. Teal means "done / included" and nothing else.

Rejected on purpose: gradient headlines/buttons, glass blur, floating decoration, uppercase mega-headlines, emoji icons, repeated identical feature cards, invented stats.

## Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| Page | `#ffffff` | `#0a0a0f` | background |
| Tint (alternate sections) | `slate-50` | `white/2.5%` | chapter separation |
| Surface | `#ffffff` | `#12121a` | cards, demos |
| Border | `slate-200` | `white/10%` | all dividers |
| Text strong | `slate-900` | `#ffffff` | headings |
| Text body | `slate-600` | `slate-400` | paragraphs |
| **Accent** | `#8B65C8` fill / `#6d48b8` text | `#8B65C8` fill / `#b79cff` text | buttons, eyebrow, selected states |
| Success | `#23857f` text / `#4ABFB8` icon | `#4ABFB8` | checks, "Available" only |
| Danger | `#F0607A` | `#F0607A` | priority flag, recording mic |

Contrast (accent text on page): light `#6d48b8` on white ≈ 6.6:1; dark `#b79cff` on `#0a0a0f` ≈ 9:1. Body text meets WCAG AA in both themes.

## Typography

| Role | Font | Notes |
|---|---|---|
| Display / headings | **Outfit** 500–700 | `font-display`, `text-balance`, tight tracking |
| Body / UI | **Inter** 400–600 | `font-body` |
| Labels (eyebrow, examples) | Space Mono 400/700 | small caps-style, used sparingly |

No new fonts were added (all three were already loaded; Plus Jakarta Sans was dropped as unused).

Scale: h1 `2.6rem → 3.75rem → 4.25rem` (mobile → sm → lg), h2 `1.875 → 2.25 → 2.75rem`, h3 `1.25–1.5rem`, body `1rem` (lede `1.125rem` on ≥sm), small `0.8125–0.875rem`. Line height 1.04–1.12 for headings, 1.5–1.65 for body.

## Layout

- Container `max-w-6xl` (1152px), `px-5` (mobile) / `px-6`; reading width `max-w-3xl`.
- Section rhythm `py-16` mobile / `py-24` desktop; alternate sections are tinted (`Section alt`).
- Hero: two columns ≥ lg (`1.02fr / 1fr`), stacked below.
- Grid gaps 16–32px; no more than four columns anywhere.

## Shape, borders, shadow

- Radius: `rounded-xl` (12px) cards and inputs, `rounded-2xl` for the product frame and demo card, `rounded-full` for buttons and pills **only**.
- 1px borders everywhere. Shadow only on the hero demo card (light theme); none in dark.

## Components (`src/components/landing/primitives.tsx`)

`Container`, `Section` (with `alt`), `SectionHead` (eyebrow + h2 + lede), `Eyebrow`, `Reveal`, `btnPrimary`, `btnOutline`, `card`, `LINKS` (verified outbound URLs in one place).

- **Primary button:** solid `#8B65C8`, white text, pill, `py-3 px-6`, 14px/600.
- **Outline button:** transparent, 1px border.
- **Press feedback:** `.mk-press` → `transform: scale(.97)` in 140ms ease-out.
- **Focus:** 2px `#9b7bff` outline, 3px offset, on every interactive element inside `.mk`.
- **Navigation:** fixed, 64px, transparent at top, blurred + hairline once scrolled; mobile disclosure menu with `aria-expanded`, Escape to close.
- **Tabs / accordion:** WAI-ARIA tablist (arrow/Home/End keys) and accordion (button + region).

## Iconography

`lucide-react` only, 16–24px, 1.5–2px stroke, `aria-hidden` when decorative. No emoji.

## Motion (Emil-style rules)

- Purpose only: reveal on scroll, state change, press feedback.
- One reveal: `opacity 0→1`, `y 12→0`, **450 ms**, ease `cubic-bezier(.23, 1, .32, 1)`, once, `-60px` margin.
- UI transitions 140–220 ms (menu, tab panel, accordion, hover colour).
- No looping decoration. The only continuous motion is user-started (focus timer ring).
- `prefers-reduced-motion`: `Reveal` renders statically, framer transitions skip, and a global CSS rule collapses transitions/animations to ~0ms.

## Imagery

- **Only real product UI.** Hero: web app + Android screenshot (crop of the existing real "tasks" screenshot with the baked-in marketing headline and pills removed). Tour: real web dashboard screenshot. Phones (<640px): Android-only crop so it is legible.
- Everything else interactive is a **working demo of a real capability** (recurring dates, focus timer, goal countdown), not a mock dashboard.
- Delivered as WebP (≈50 KB each) with `width`/`height` for zero layout shift, `loading="lazy"`, `decoding="async"`, dark/light variants via Tailwind `dark:` (no JS).

## Voice

Plain, specific, benefit-led. No "AI-powered", "cognitive extension", "neural". AI is mentioned only where it exists and with its limits (credits, cloud processing).

## Accessibility rules baked in

One `h1` per page; real landmarks (`header`, `nav` with labels, `main`, `footer`); skip nothing visually hidden except honeypot; labelled form fields with `autocomplete`; tab/accordion semantics; visible focus; contrast ≥ AA; targets ≥ 24px; reduced motion honoured.


---

# Phase 2 additions

## Authentication layout (`components/auth/AuthShell.tsx`, `fields.tsx`)

Auth pages do **not** use the marketing nav and footer. They show a single centred card on the same background, a small logo link back to the site, and a short privacy/terms note under the form. One shared set of fields: labelled inputs, a show/hide password toggle (`aria-pressed`), inline field errors (`aria-describedby`, `aria-invalid`), an alert region for form-level errors (`role="alert"`), a full-width primary button with spinner and disabled state while pending, and "Continue with Google" as the secondary button.

States designed: sign in, sign up, forgot password, link sent (30 s resend cooldown), session-check skeleton ("Checking your session..." / "Signing you in..."), and actionable errors (wrong credentials, no account, email in use, weak password, too many attempts, network, popup blocked or closed).

## Colour change

Primary button: `#7a54b8` (hover `#6a47a6`) with white text, about 5.6:1 contrast. The earlier `#8B65C8` was 4.38:1 and failed AA. Footer link grey was darkened for AA.

## Motion (CSS only on public pages)

`mk-rise` (translate + fade), `mk-fade`, `mk-pop`, `mk-reveal` (an IntersectionObserver adds `.in`), and a grid-rows transition for the mobile menu. All are disabled under `prefers-reduced-motion`. **The hero headline and subtitle are never animated** (they are the LCP element). framer-motion now lives only in the signed-in app.

## Typography

Eyebrows no longer use the mono webfont. `font-code` (a system monospace stack) is used for code-like labels.
