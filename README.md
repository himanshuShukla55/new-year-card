# New Year Card

An interactive New Year card. The card is an open book on a walnut table. The spread shows a park with five memories from the year, each one a 3D object. Tap an object or its label to open that memory's letter.

Built with React, Vite and three.js.

## Requirements

- **Node.js** 22 (LTS), or any recent version that Vite 8 supports
- **npm** (installed with Node)
- An internet connection on first load, for the Google Fonts (Dancing Script and Caveat)

## Setup

```bash
# 1. Install the dependencies (run once, and again after pulling changes to package.json)
npm install

# 2. Start the development server
npm run dev
```

Then open the address Vite prints, usually <http://localhost:5173>.

To use a fixed port, for example 5174:

```bash
npm run dev -- --port 5174 --strictPort
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the Vite dev server with hot reload |
| `npm run build` | Builds the production bundle into `dist/` |
| `npm run preview` | Serves the production build locally, to check it before deploying |
| `npm run lint` | Runs oxlint. It should finish with no warnings or errors |

Before you finish a change, run `npm run lint` and `npm run build`.

## Editing the card's content

Most of the text and dates live in one file, [`src/data/card.js`](src/data/card.js):

- `YEAR`, `GREETING`, `SENDER`: the year, greeting and sender name. `SENDER` is currently the placeholder `[Your name]`.
- `MEMORIES`: the five memories. Each entry has:
  - `id`: a unique key. Don't change it casually, since the 3D object for each memory is keyed to it.
  - `title`: the letter's heading.
  - `label`: the heading printed on the page.
  - `labelAt`, `at`: positions on the page, as `[x, y]` in a 297 × 420 page space.
  - `page`: `'left'` or `'right'`.
  - `date`: a `YYYY-MM-DD` date.
  - `dateText` (optional): a date line shown instead of the full date, for example `'April 2026'`.
  - `img`: the photo shown in the letter. The current images are placeholders from picsum.photos.
  - `letter`: an array of paragraphs.
  - `highlight` (optional): one phrase from the letter to highlight.

Letters are displayed by the `Letter` component, in [`src/components/Letter.jsx`](src/components/Letter.jsx).

## Project layout

```
index.html                  page shell; loads the Google Fonts without blocking the first paint
public/favicon.svg          browser tab icon
src/main.jsx                entry point
src/App.jsx                 top-level layout, the status line and the front/inside/back navigation
src/App.css                 page and letter styles
src/index.css               base styles
src/data/card.js            the card's text, dates, memories and letters
src/hooks/usePortrait.js    detects a portrait (phone) screen
src/components/
  CardTable.jsx             builds the three.js scene: table, book, pages and memory objects
  PortraitCard.jsx          the phone layout, with one page shown at a time
  Letter.jsx                the letter that opens for each memory
  meadow.js                 the park on the spread: grass, trees, ponds, fish, flowers, benches, treeline
  scene3d.js                the mountains, the "Core Memories of 2026" sign and its lettering
  objects3d.js              the memory objects (Yuki, the college, the phone, the laptop, the heart) and shared helpers
```

## Notes for developers

- The 3D scene is built once, in a `useEffect` in `CardTable.jsx`. It waits for the Dancing Script font before drawing its labels, so they don't render in a fallback font.
- The park is placed at random with a seeded generator, so the layout is the same on every load. Changing any count or placement rule reshuffles the whole park, because every later placement shifts.
- Meshes and materials are collected in a `track` list while the scene is built, and `CardTable.jsx` disposes of them when it unmounts.
- Flower clumps and flower beds use instanced meshes to keep the draw-call count low. Keep that in mind when adding many small objects.
- Portrait (phone) assets must stay clickable. Check them in a narrow viewport after moving any object.

## Troubleshooting

- **`npm: command not found`**: Node isn't installed or isn't on your `PATH`. Install Node 22 LTS, or use a version manager such as `fnm` or `nvm`, then open a new terminal.
- **The fonts look wrong or the page is blank**: the handwriting fonts load from Google Fonts, so check your internet connection. The page renders after a short wait even if they're slow.
- **Port already in use**: pick another port, for example `npm run dev -- --port 5175`.
