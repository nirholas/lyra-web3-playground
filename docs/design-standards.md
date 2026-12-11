# Design standards

These rules apply to every page that renders inside the app shell (`src/studio/AppShell.tsx`): the home page, Contracts, Tutorials, guides, Settings, About and the workspace. New pages follow them; older tool pages (Markets, the sandbox, the innovation lab) move to them when they are next reworked.

The aim is a quiet, dense tool that gets out of the way of the code. One accent color, flat surfaces, thin lines, no gradients, no decoration that does not carry information.

## Tokens

All colors come from CSS variables in `src/studio/studio.css`, exposed as Tailwind colors with the `s-` prefix in `tailwind.config.js`. Light values live on `:root`, dark values on `html.dark`. Never write a raw color (`bg-blue-600`, `#8B5CF6`, `text-gray-500`) in a studio page: if a token is missing, add it to both themes in `studio.css` and to `tailwind.config.js`.

| Token | Use |
|---|---|
| `s-bg` | Page background |
| `s-panel` | Cards, inputs, popovers |
| `s-raised` | Hover fill, selected tab, segmented control track, `Kbd` |
| `s-sunken` | Pressed state, code blocks, the console |
| `s-line` | Every border and divider |
| `s-line-strong` | Border on hover and on focused-within containers |
| `s-text` | Headings and primary text |
| `s-muted` | Body copy and descriptions |
| `s-faint` | Metadata, placeholders, inactive icons |
| `s-accent` | The one brand color (warm amber): primary buttons, links on hover, focus ring, the active stage |
| `s-accent-soft` | Background behind an accent icon or badge |
| `s-accent-ink` | Text on `s-accent` |
| `s-ok`, `s-warn`, `s-err` | Status only: build passed, a warning, a failure. Never decorative |

Opacity modifiers work on every token (`bg-s-raised/60`, `text-s-err/80`). Use them for hover fills, not to invent new colors.

## Type

- Inter for interface text, JetBrains Mono for code, addresses, hashes, function signatures and file paths.
- Sizes are set in pixels so the dense surfaces stay predictable: page title 28px (`PageHeader`), the home and About heroes 32 to 40px, section heading 15 to 20px, body 13.5 to 15px, metadata 11.5 to 12.5px.
- `font-semibold` for headings, `font-medium` for card titles and buttons, regular for everything else. No `font-black`, no gradient text.
- `tracking-tight` on headings 20px and up. `tabular-nums` on any number that updates or sits in a column.

## Layout

- The shell owns navigation: the sidebar on desktop, a top bar and drawer on mobile. Pages render content only, never their own nav bar, footer or "Back to home" link.
- Content width: 760px for the home page, 920px for prose pages such as About, 1080 to 1180px for lists and grids. Horizontal padding `px-5 md:px-8`, top padding `pt-10` (lists) or `pt-14 md:pt-20` (landing surfaces).
- Landing surfaces may add `studio-grid` for the faint dot grid that fades out under the header. Nothing else gets a background pattern.
- Cards are `rounded-xl border border-s-line bg-s-panel`. Lists of rows are one card with `divide-y divide-s-line`. Gaps between cards are `gap-3`.
- Grids collapse to one column on phones. A card that is a tall column on desktop becomes a compact row (icon left, text right) under `sm`.

## Components

Use the primitives in `src/studio/ui.tsx` and `src/studio/buttonStyles.ts` before writing markup:

| Primitive | Use |
|---|---|
| `Button`, `ButtonLink` | Actions and navigations that look like buttons. Variants `primary` (one per view), `secondary`, `ghost`, `danger`; sizes `sm` and `md` |
| `buttonClass()` | An external `<a>` or a non-button element that must look like a button |
| `Card` | A plain surface; `interactive` adds the hover treatment |
| `Badge` | Short facts on a card: compiler version, file count, "Guide". Tones `neutral`, `accent`, `ok`, `warn`, `err` |
| `PageHeader` | The title, one-sentence description and optional actions at the top of a page |
| `SectionLabel` | A small muted heading above a group |
| `Segmented` | A filter or a choice between 2 to 6 options (a `radiogroup`) |
| `Toggle` | An on/off setting (a `switch`) |
| `TextInput`, `Kbd` | Inputs and keyboard hints |
| `Skeleton` | Loading placeholders shaped like the content they replace |
| `EmptyState` | Nothing to show: say why and offer the next step |

## States

Every interactive element has hover, active and focus-visible states. Focus is a 2px `s-accent` outline from `.studio-root :focus-visible`; do not remove it, and add `focus-visible:` classes when a custom control needs a tighter ring.

- **Loading** uses `Skeleton` blocks in the shape of the content, or the real progress of the operation (the console streams build and deploy steps). No spinners on a blank page, no timers that pretend to load.
- **Empty** states tell the reader what to do next and give the action as a button.
- **Errors** say what failed in plain words and how to recover, with a Retry button when retrying can help. Compiler and revert messages are shown verbatim in monospace.
- **Disabled** controls explain why nearby (the home prompt says when the assistant is off and links to Settings).

## Motion

Color transitions at 150ms on hover. No entrance animations, parallax or bouncing. The skeleton shimmer stops under `prefers-reduced-motion`.

## Copy

- Sentence case for titles, buttons and labels. Buttons start with a verb: Build, Deploy, Run it, Open, Retry.
- Say what happens and where it runs: "compiles with solc in a Web Worker", "deploys to an Ethereum VM in this tab".
- Numbers on the page are computed from the data the site ships (`catalog.projects.length`, `GUIDES.length`, `contractTemplates.length`), never typed by hand.
- No emojis in the interface, no exclamation marks, no em or en dashes.

## Checklist for a new page

1. Route added in `src/App.tsx` inside the shell, and in `worker/routes.ts` with the same title and description the page passes to `useSEO` (`tests/routes.test.ts` checks they match).
2. Only `s-` tokens and the primitives above.
3. Loading, empty and error states designed.
4. Checked at 390px and 1440px wide, in both themes, with the keyboard only.
