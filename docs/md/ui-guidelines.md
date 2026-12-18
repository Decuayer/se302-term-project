# Exam Scheduler UI Design Guidelines

This document defines the renderer design system introduced for Milestone 3. All pages and components under `src/renderer/` must use these tokens and shared primitives rather than one-off hex colors, ad-hoc spacing, or custom button/table markup.

## 1. Design Tokens (`src/renderer/styles/globals.css`)

### Color Palette (WCAG AA Compliant)

| Role | Token | Value | Usage |
| --- | --- | --- | --- |
| Primary Navy | `--color-primary-900` (`--exam-navy`) | `#003460` | Sidebar surface, headings, active highlights |
| Primary Hover / Interactive | `--color-primary-700`, `--color-primary-50` | `#0a467a`, `#f2f7fc` | Focus rings, subtle hover fills, table headers |
| Brand Accent Orange | `--color-accent-500` (`--exam-orange`) | `#ff6900` | Single primary action per view (paired with dark `#1a0d00` text for 7.2:1 contrast) |
| Accent Text on Light | `--color-accent-700` | `#a84300` | Highlighted text links and accents on white (5.9:1 contrast) |
| Surfaces | `--color-surface-canvas`, `--color-surface-card`, `--color-surface-subtle`, `--color-surface-muted` | `#f6f4f0`, `#ffffff`, `#f8fafc`, `#f1f5f9` | Page canvas, cards, stat tiles, disabled controls |
| Borders | `--color-border-subtle`, `--color-border-default` | `#e2e8f0`, `#cbd5e1` | Card borders, dividers, input outlines |
| Ink | `--color-ink-primary`, `--color-ink-secondary`, `--color-ink-muted` | `#0f172a`, `#334155`, `#475569` | Body text, descriptions, captions (all ≥ 7:1 on white) |
| Semantic Success | `--color-success-700` / `--color-success-50` | `#166534` / `#f0fdf4` | Accepted files, valid schedule, compliance |
| Semantic Warning | `--color-warning-800` / `--color-warning-50` | `#854d0e` / `#fffbeb` | Selected files, period adjustments, split rooms |
| Semantic Error | `--color-error-700` / `--color-error-50` | `#b91c1c` / `#fef2f2` | Rejected files, scheduling failure, destructive actions |
| Semantic Info | `--color-info-700` / `--color-info-50` | `#1d4ed8` / `#eff6ff` | Informational notices and progress states |

Do not introduce raw hex literals in components or page stylesheets. Always reference the CSS variables or Tailwind theme tokens.

### Typography

Single font family (`--font-sans`: `'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, sans-serif`) with a 6-step scale:

- `.type-page-title` — `28px` (`1.75rem`), weight `700`, line-height `1.2`
- `.type-section-title` — `20px` (`1.25rem`), weight `650`, line-height `1.3`
- `.type-card-title` — `17px` (`1.0625rem`), weight `650`, line-height `1.35`
- `.type-body` — `15px` (`0.9375rem`), weight `400`, line-height `1.55`
- `.type-small` — `14px` (`0.875rem`), weight `400`, line-height `1.5`
- `.type-caption` — `12px` (`0.75rem`), weight `500`, line-height `1.4`

### Spacing, Radii & Elevation

- **Spacing (4/8 px scale):** page padding `24px` (`32px` at `>= 1280px`), section gap `20px`, card padding `20px`, grid gap `16px`.
- **Radii:** `--radius-card: 16px` for cards, panels, and modals; `--radius-control: 8px` for buttons, inputs, selects, and tabs; `--radius-pill: 9999px` for badges.
- **Shadows:** `--shadow-card` for resting cards, `--shadow-elevated` for dialogs, drawers, and menus.

## 2. Layout & Responsive Grid

- Minimum desktop window size: **`1024×700`** (enforced in `src/main/main.ts`).
- `AppLayout` renders every top banner (`DemoBanner`, `SchedulerProgress`) and page inside `.exam-container` (`width: 100%; max-width: 1600px; margin-inline: auto`). Every page uses `PageLayout` and full-width `Card` components so top banners and lower cards align identically from `1024×700` to `1920×1080+`.
- The sidebar defaults to `260px` and includes a collapse toggle (`72px` icon-only mode with tooltips) for compact screens.

## 3. Shared Components (`src/renderer/components/ui/`)

| Component | Variants / Options | When to use |
| --- | --- | --- |
| `PageLayout` | `title`, `description`, `actions` | Top-level wrapper of every page. |
| `Card`, `CardHeader`, `CardBody`, `CardFooter` | `as`, `padding` | Every grouped section; always `w-full min-w-0`. |
| `Button`, `LinkButton` | `primary`, `secondary`, `ghost`, `danger`; sizes `sm`, `md`; `loading`, `icon` | Use **at most one `primary` button per view** for the main action. Use `secondary` for supporting actions, `ghost` for low-emphasis toggles, `danger` for destructive actions. |
| `Tabs` | `segmented` (default), `underline` | In-page section switching (e.g., Settings tabs, Data Editor tabs). Never use action buttons for navigation. |
| `DataTable` | `columns` (`align?: 'left' \| 'right'`), `searchPlaceholder`, `pageSize` | Every tabular dataset. Text columns align left; numeric columns align right with `tabular-nums`. Always scrolls horizontally inside its card rather than overflowing the page. |
| `Alert` | `info`, `success`, `warning`, `error`; `technicalDetails` | Every inline error, warning, Demo Mode banner, or status callout. Show localized plain text first and place raw backend details inside the collapsible technical details block. |
| `Modal` | `sm`, `md`, `lg`; focus trap, Esc & backdrop close | Confirmations (e.g., Reset to defaults) and first-run welcome dialog. Place the primary button on the right in the footer. |
| `Toast` | `success`, `warning`, `info`, `error` | Transient feedback in the bottom-right corner. Non-error toasts auto-dismiss after 5 s; error toasts remain until dismissed. |
| `FormField`, `Input`, `Select`, `Checkbox` | `label`, `unit`, `helperText`, `errorText` | Every form control across Import, Settings, Students, Courses, Classrooms, and Data Editor. |
| `Badge` | `neutral`, `success`, `warning`, `error`, `info`, `accent`, `status` | File statuses, daily `x / 2` badges, room split tags, and counts. |
| `EmptyState` | `title`, `message`, `action` | Shared empty-schedule card across all four result views. |

## 4. Accessibility & Content Rules

- Every interactive control must have a visible `:focus-visible` indicator and keyboard support.
- Icon-only buttons must include an `aria-label` (and tooltip `title`).
- Never display internal project reference codes (`D1-1`…`D6-6`, `T-0`, `D-01`…`D-10`, `FR-`, `NFR-`, `SR-`, issue numbers) in the user interface. Plain-language explanations belong in the UI; internal codes appear only as muted reference tags in the Help glossary.
