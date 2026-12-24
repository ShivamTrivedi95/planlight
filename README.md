<a href="https://shivamtrivedi95.github.io/steadline/"><img src="docs/banner.png" alt="Steadline, one plan as a list, a board and a Gantt chart" width="100%"></a>

# <img src="public/favicon.svg" alt="" width="28" height="28"> Steadline

**One plan as a list, a board and a Gantt chart. Change the view, keep your place.**

Many tools can show the same work in different ways. The usual trouble is the moment in between: you change the view and have to find your item again. In Steadline the item you're on comes with you, at the same height on screen where there's room, with your filter, selection and undo.

> Phase 1 of 5 is done: the engine and the full list. The board and the Gantt work, but are still early versions.

**[Try it live](https://shivamtrivedi95.github.io/steadline/)**

![The list, with the sidebar and one item selected](docs/list.png)

It opens on a made-up company launching a lamp, where one late supplier delays everything behind it. There is no account, no server and no tracking. You can also **open your own CSV**: it's read inside your browser tab, and nothing is uploaded.

## What it does

- **One set of data, three views.** Your place, filter, open item, collapsed groups and undo survive every change of view.
- **See a delay before you cause it.** Drag a bar in the Gantt and everything waiting for it shows its new dates before you let go. It's one undo.
- **Every item carries its time.** A small strip in each row and on each card shows when it happens. In the Gantt, that strip becomes the bar.
- **A sidebar of places.** Late, due within a week, every team and every person. Each one is a filter with a name, so its number is exactly what you'll see. A small ring shows how much of a team's work is done.
- **A real table.** Sort by several columns, and move, resize or hide them. Each group shows what's late, its working days and when it ends.
- **Edit in place.** Double-click or `F2` renames, `N` adds, `Delete` removes, and one undo brings it all back, links included.
- **Filter in words, with suggestions:** `diffuser`, `owner:kofi`, `due<7d`, `is:late`. If it can't read something, it says why.
- **`Ctrl` + `K`** finds any item or command.
- **Spreadsheets in and out.** Open a CSV and match its columns, paste rows, copy rows, save as CSV. Anything it couldn't read is listed by row.
- **Colour that always means something.** Each status and priority has its own, with an icon and a word or label. Red is kept for what is late.
- **Everything by keyboard.** `1` `2` `3` change the view, arrows move between items, `Alt` + arrows move the item itself, `Z` undoes, `[` hides the sidebar, `?` lists the rest.
- **Phone to 4K.** Hold and drag on touch. On a folding screen the views take one half and the open item the other, with nothing across the hinge.
- **Version history in the app.** Press "What's new" in the sidebar to see what changed in each version.

![The same plan in the Gantt view, with one item's dependencies drawn](docs/gantt.png)

## Measured

Headless Chrome, 1440 × 860, production build, Intel Core i7-1355U, 50,000 items. "Open 50,000 items" in the command menu opens the same plan.

| | Middle | Worst |
|---|---|---|
| Scroll, per frame | 16.6 ms | 24 ms |
| Filter | 32 ms | 53 ms |
| Sort | 68 ms | 131 ms |
| Group | 48 ms | 51 ms |
| Change one status | 54 ms | 60 ms |
| Change 1,000 owners | 55 ms | 59 ms |
| Undo | 60 ms | 77 ms |

These are from a run with the laptop at full speed. When it slows itself down, they can take about twice as long, and scrolling drops frames.

- **JavaScript:** 237 KB gzipped on a first visit. The goal is 200 KB. The Gantt, item panel, command menu, import and version history load after the first screen.
- **Accessibility:** axe finds no problems in the states it scans, in light and dark. While filter suggestions are open, only the field and its list are scanned, because the rest is hidden from screen readers on purpose.
- **Tests:** 15 unit tests and 160 browser checks: mouse, keyboard, touch, folding screens, 21 screen sizes and accessibility.

## How it works

- **The engine knows nothing about the screen.** Dates, dependencies, filtering, sorting and CSV are plain TypeScript in `src/engine/`, tested without a browser.
- **Views never talk to each other.** They read from one store and send it changes, so an edit in one view is already true in the others.
- **Every change goes through one function,** which keeps the rows from before and after. That's why undo works from any view, whatever the change was.
- **Only the item you're on moves between views,** with any you've selected. Moving everything at once is harder to follow.
- **Only the rows near the screen are drawn.** TanStack Table never hears about the other 49,950.
- **An edit can't make an item vanish.** If it no longer matches the filter, it stays, dimmed, until the filter changes.
- **No Web Worker.** It was planned, but measuring first showed that nothing here takes long enough to need one.
- **The sidebar pushes the work along.** Its edge and the page share one spring curve without a bounce. Turn back halfway and it starts from where it is.

## Limits

- Your plan isn't saved. Refreshing the page brings back the demo, so save it as CSV first. Your theme, columns and sidebar are remembered.
- No sub-items or custom fields yet. Dates and duration are edited in the item panel, or by dragging in the Gantt.
- You can't draw new connections between bars yet.
- Folding, touch and phone sizes are tested in Chrome's emulator, not on real devices. It hasn't been tried with a real screen reader.
- One person at a time: no accounts, sharing or permissions.

## Plan

| Phase | What ships |
|---|---|
| 0. Prototype ✓ | Three rough views on one plan, to test whether the switch helps |
| 1. Engine and list ✓ | The full list, filter language, command menu, CSV, sidebar |
| 2. Board and the switch | The full board, two views side by side, saved views |
| 3. Gantt | Drawing dependencies, zoom, comparing with an earlier plan |
| 4. Time and people | Calendar and workload |
| 5. For other builders | Each view as an installable package |

## Built with

React 19, TypeScript, Vite and plain CSS. [React Aria](https://react-spectrum.adobe.com/react-aria/) for the controls, [TanStack Table](https://tanstack.com/table) for the list's columns, [TanStack Virtual](https://tanstack.com/virtual) for the rows in every view, [dnd-kit](https://dndkit.com/) for dragging cards and columns, [Phosphor](https://phosphoricons.com/) icons and [Inter](https://rsms.me/inter/). Dragging along the Gantt's time axis is our own code.

## Versions

| | | What changed |
|---|---|---|
| 0.5.0 | 24 Dec 2026 | The sidebar, a version history, and the name Steadline |
| 0.4.0 | 24 Dec 2026 | The full list: edit in place, several sorts, totals, filter suggestions, Ctrl K, CSV in and out, 50,000 items |
| 0.3.0 | 24 Dec 2026 | A calmer look, a colour for every status and priority, and only the item you’re on moves |
| 0.2.0 | 24 Dec 2026 | Everything by keyboard, touch, folding screens, phone to 4K |
| 0.1.0 | 24 Dec 2026 | One plan as a list, a board and a Gantt chart |

Press "What's new" in the sidebar to read the full list in the app.

## Built with AI

**AI writes fast. I think first, check everything, and own the result.**

I use AI extensively, and I'm responsible for everything here. I decide what to build, review the code, check the architecture and what the tests cover, then use it myself, because passing tests don't tell you how something feels.

To check it yourself: `npm test`, `npm run test:browser`, and `node tests/large.mjs` for the numbers above.

## Run it

```bash
npm install
npm run dev
npm test                            # the engine
npm run build
npm run preview -- --port 4322      # leave this running
npm run test:browser                # in another terminal, uses your installed Chrome
node tests/large.mjs                # speed with 50,000 items; run it alone
```

Pushing to `main` deploys to GitHub Pages.

## License

MIT. All names, companies and dates in the demo are invented.
