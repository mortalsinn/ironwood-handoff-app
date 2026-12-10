# Handoff UI audit and redesign plan (v15.81 -> v15.82)

Job used for every screenshot (`ui_shots.js`): renovation, site protection, rails demolition and disposal,
2 sub-projects (1: finished stair + wood railing, install Jan 22; 2: wood railing, Jan 11 to Feb 5),
a typed production note, tags. Sizes 1000x650 (pop-up), 1440x900, 1920x1080, 390x844; dark and light.
Numbers from `ui_measure.js` (a wood railing job, every question answered).

| | 1000x650 | 1440x900 | 1920x1080 |
|---|---|---|---|
| Plan area height (px) | 200 | 491 | 728 |
| Task rows visible | 5 | 9 | 12 |
| Bordered boxes on screen | 58 | 80 | 93 |
| Controls on screen | 57 | 85 | 102 |
| Font sizes in use | 6 (10 to 14px) | 6 | 6 |
| Uppercase letter-spaced labels | 21 | 21 | 22 |

## Clutter list (v15.81)

**Header and footer**
1. Eight controls on the header: brand, Mark Closed Won, a SAVED pill, Light, Help, Reset, Save Draft. Each is a bordered pill, so the bar reads as a toolbar, not a title. The job being handed off is not named anywhere on screen.
2. Footer: a pulsing "System Linked" dot, a monospace version pill, maximise, a size readout and a bug icon sit beside Cancel and Generate. None of them is part of the handoff task.
3. Generate has a gradient and a glow; Timeline also has a glow and a solid fill. Two "primary" buttons compete.

**Questions (left)**
4. Uppercase letter-spaced labels everywhere (DATES: SUB-PROJECT 2, SUB-PROJECTS, 1. RAILING ASSEMBLY, STEP 3. GUARD FILL, PROJECT NOTE, 2. JOB TAGS) in three colours (blue, slate, green/amber eyebrows). Nothing says which one matters.
5. Every answered row is a filled, bordered box with a blue Change link: 6 identical boxes in a column.
6. Collapsed sections that hold answers carry a glow and a gradient bar plus a blue pill badge.
7. No sense of progress: an "11 answered" bar and a stack of sections, but nothing says what is left or where the flow is.
8. Sub-projects appear twice: name and owner rows in the form, and cards with the plan beside it.
9. Choice buttons have gradients, shadows and a lift on hover; date buttons glow blue once set.
10. Hints under every question explain the app ("A renovation asks about site protection, demolition and disposal").

**Plan (right)**
11. Panel title "STAGE-BASED BLUEPRINT PREVIEW" plus Compact, a glowing Timeline button, a scope pill and a 5-colour phase legend: 9 elements before the first task.
12. Every section always shows every task, a duration box (number + unit select, bordered), a due date in blue, an owner chip and an "Add a line" input with a blue Add button. 16 tasks = 16 bordered boxes + 8 inputs + 8 Add buttons.
13. Colour on colour: trade border (green/blue), trade label with underline, phase bar per section, phase dot per task, blue total pill, blue due dates.
14. The plan footer (dashed "YOUR OWN SECTION" box + summary card + "Hide summary") takes 220 px; on the pop-up it leaves 200 px for the plan itself (5 task rows).
15. Sub-project cards: bordered, glowing when active, with three lines of stats each.

**Cut off and crowded**
16. Pop-up: sub-project names cut to "Sub-project 1, e.g." beside the owner select; plan task names wrap to three lines ("Railing / Site / Measure"); the phase legend wraps to two lines.
17. 390 wide: Mark Closed Won wraps to two lines; the header takes two rows; the footer squeezes Generate.
18. Six font sizes (10, 11, 12, 12.5, 13, 14 px) on one screen.

## Pop-up or full screen

- The pop-up is not small by choice. The code already asks Zoho for the whole screen (`bestFitSize`); Zoho grants about 1000x650 from the Deal button.
- At 1000x650 the old layout spent about 450 px on chrome (header 47, footer 75, plan header 110, own section 75, summary 130), leaving 200 px for the plan.
- Opening full screen from the pop-up is not possible from the widget alone. The Web Tab gets no record id, and its URL is org-specific, so the button would need a Zoho setting change. That is Jeff's call, outside dev.
- **Decision: one calm layout for both.** Full screen (the Web Tab with "Which job?") is the main place to work. The pop-up keeps every feature on the same layout, with chrome cut to about 150 px. Sub-project cards become a row of tabs over the plan, and sections fold to one line each.
- If Jeff later wants the Deal button to open the Web Tab instead, nothing on screen has to change.

## Design direction (v15.82)

**Layout**
- Header (44 px): IS mark, the job name, the save state as plain text, Help, and a More menu.
- Two panels: Questions (left) and Production plan (right).
- Footer (56 px): Cancel and Generate only.

**Progress rail**
- Top of the questions panel: Job, Scope, Tags and notes. Done steps show a tick, the current step is in the accent, later steps are muted.
- Each step scrolls to its questions. The sub-project being answered ("2 of 2: Sub-project 2") sits at the right end.
- Built from the form's own state; nothing new is stored.

**Hierarchy**
- One open question at a time, at body size, with answers folded into quiet rows (no box, a hairline divider, a muted Change link).
- Section headings are sentence case, 13 px semibold. Step headings are 12 px, muted.

**Plan**
- The header holds only: title, scope as muted text, Timeline (quiet button with its count), Expand all / Collapse all, and an ⓘ for the phase colours.
- Sections fold to one line: chevron, phase dot, number and name, total, task count, owner.
- Expanding a section shows its tasks. Durations read as plain text and turn into a box on hover or focus (one click to edit). Due dates are muted. The Add-a-line row shows only in an open section.
- No trade borders or underlines; trade groups get a quiet label.
- "Your own section" becomes one "+ Add a section" button that opens the input.
- The summary is one strip.

**Visual system**
- One accent: blue, #3b8eea dark / #1f6feb light. Green, amber and red only for schedule status text.
- Quiet borders: one hairline colour, cards with no shadows or glows, no gradients.
- Spacing on an 8 px grid (8, 16, 24).
- Type scale: 15 px (panel titles, job name), 13 px (questions, options, tasks), 12 px (hints, dates, meta). Weights 400, 500 and 600. No uppercase labels.

**Into the More menu (one click away)**
Mark Closed Won, Save draft, Light or Dark theme, What's new (with the version), Report a problem, Fill the screen, and Reset form (red, last).

**Nothing removed**
- Every control keeps its id and handler.
- The draft, payload and scheduling code are untouched.
- The plan's task rows still exist when folded (the old Compact view, now per section), so the payload is the same.

## Result (v15.82, same job, `ui_measure.js`)

| | 1000x650 | 1440x900 | 1920x1080 |
|---|---|---|---|
| Plan area height (px) | 200 -> 343 | 491 -> 593 | 728 -> 815 |
| Bordered boxes on screen | 58 -> 35 | 80 -> 38 | 93 -> 38 |
| Controls on screen | 57 -> 54 | 85 -> 59 | 102 -> 59 |
| Font sizes in use | 6 -> 3 (plus 11 px initials) | 6 -> 3 | 6 -> 3 |
| Uppercase letter-spaced labels | 21 -> 0 | 21 -> 0 | 22 -> 0 |

- Every section of the plan fits on screen as one line at every size; the old layout showed 2 to 4 sections with their tasks.
- Payload and Zoho calls are byte-identical before and after (3 jobs, full payload and every SDK call).
- `jobs.js` gives 0 payload vs screen mismatches on all 9 jobs.
- Every other scenario's output differs only in letter case or the hint text now behind the info buttons.
- Side by side: `ui-compare/`, made with `ui_shots.js` and `ui_compare.py`.
