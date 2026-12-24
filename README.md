# Planlight

**One plan as a list, a board and a Gantt chart. Change the view, keep your place.**

![The Gantt view of a lamp launch, with one item lit](docs/gantt.png)

> **Status: early prototype.** It runs on made-up data and refreshing the page resets everything. It exists to answer one question before the real build starts: does the switch between views help you keep your place?

Many tools can show the same work as a list, a board and a Gantt chart. The usual trouble is the moment in between: you change the view and have to find your item again. Planlight is about that moment.

## Two ideas

- **Light is your place.** One warm glow marks the item you're on and travels with it through every view. Nothing else uses that colour.
- **Every item carries its time.** A small strip in each row and on each card shows when it happens. In the Gantt, that strip becomes the bar.

| List | Board |
|---|---|
| ![List view](docs/list.png) | ![Board view](docs/board.png) |

## What works today

- **One set of data, three views.** Selection, filter, open item, collapsed groups and undo survive every switch.
- **See a delay before you cause it.** Drag a bar and everything waiting for it shows its new dates before you let go. It's one undo.
- **What decides launch day.** The Gantt can show the chain of work that sets the end date.
- **Filter in words:** `diffuser`, `owner:kofi`, `is:late`.
- **Everything by keyboard.** `1` `2` `3` change the view, arrows move between items, `Alt` + arrows move the item itself, `Z` undoes, `?` lists the rest.
- **Phone to 4K.** On a folding screen the views take one half and the open item the other, with nothing across the hinge. On touch, hold and drag.
- **Light and dark,** and a short fade for people who prefer less motion.

## Known limits

- 300 items. Tens of thousands is a goal for the real build and is untested.
- A switch takes roughly 50 to 60 ms of work on my computer, and about 300 ms the first time after loading. The goal is under 50.
- Folding, touch and phone sizes are tested in simulated Chrome, not on real devices. It hasn't been tried with a screen reader yet, only scanned with axe.
- You can't draw new connections between bars yet.

## Run it

```sh
npm install
npm run dev
```

## Test it

```sh
npm test                            # dates, scheduling and filters
npm run build
npm run preview -- --port 4322      # leave this running
npm run test:browser                # in another terminal, uses your installed Chrome
node tests/frames.mjs               # speed of the switch; run it alone
```

## How it's put together

| Part | Where |
|---|---|
| Working days, rescheduling, filter language, demo plan | `src/dates.ts` `schedule.ts` `query.ts` `data.ts` |
| One store for every view, and undo | `src/store.ts` |
| Movement between and within views | `src/motion.ts` |
| Screen sizes and folds | `src/screen.ts` |
| The views | `src/List.tsx` `Board.tsx` `Gantt.tsx` |
| Keyboard | `src/keys.ts` |

React, TypeScript and Vite. [React Aria](https://react-spectrum.adobe.com/react-aria/) for the controls, [Phosphor](https://phosphoricons.com/) for the icons, [Mona Sans](https://github.com/github/mona-sans) for the type.

MIT licensed. All names, companies and dates in the demo are invented.
