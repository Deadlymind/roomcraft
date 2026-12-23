![The RoomCraft editor: a sunlit lounge in 3D, its floor plan beside it, and the time of day along the window sill](.github/screenshot.jpg)

# RoomCraft

Arrange a room and see the sun move through it. RoomCraft is a room planner that runs entirely in the browser: a floor plan to scale, the same room in 3D, and daylight that falls where it would really fall at that hour, in that city, on that day.

**[Open RoomCraft](https://roomcraft.deadlymind.com)**, or see the [other free tools](https://deadlymind.com/en/loadout) it belongs to.

## What it can do

- **Room and plan together.** One large, one small, swapped with a key. Drag furniture in either of them, with a mouse, a finger or the arrow keys. A third view lets you walk through the room at eye level.
- **Real sunlight.** Choose the nearest city, a date and which way is north, then pull the sun along the window sill. The light comes through your windows, past their glazing bars, and stops at the furniture. For every piece you see at which hours the sun reaches it, and in which weeks of the year.
- **Doors and windows** in all four walls, with hinges and opening direction. Whatever stands in the way of a door is named.
- **Walkways.** Every way between the furniture has a width, and one below 60 cm (24 inches) is marked on the floor.
- **Centimetres, or feet and inches.** Sizes can be typed the way they are at hand: `6' 2"`, `74 in`, `188 cm`, `1.88 m`.
- **A measuring tape**, dimension lines that follow every move, and names and numbers on the plan.
- **28 kinds of furniture** drawn to scale, plus your own pieces with a name, a size and a colour. Wall blocks turn a rectangle into an L-shaped room.
- **Two layouts of one room**, side by side, each with its free floor, its narrowest way and what is wrong with it.
- **Ways out:** a PDF on A4 or US Letter at a true scale such as 1:50 or ¼ inch to the foot, a picture, a 3D model (GLB), a shopping list (CSV), a room file, and a link that carries the whole room in its address.
- 20 languages, light and dark, works without a connection once it has been opened.

## Privacy

There is no account, no server that receives a room and no analytics. Rooms are kept in the storage of your browser, and the privacy page lists and clears them. A link holds its room behind the `#` of the address, a part that browsers never send. The one cookie there is remembers the design if you change it.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. The branch `new-design` holds the finished state of the new design, [`main`](https://github.com/Deadlymind/roomcraft/tree/main) the classic one. `.github/workflows/publish.yml` on `main` builds both and publishes them together, and `src/design/` explains how the change works. A room that was begun in the classic design turns up in the new one too, and is only read there.

## How it is built

A static export of Next.js with React and strict TypeScript. The engines are plain functions without React, each with its own tests.

- **One description per piece.** `src/scene/furniture.ts` says from which parts a sofa is made. The 3D view, the symbol on the plan, the silhouette in the catalogue, the drawing in the PDF and the exported model are all derived from it, so they can't disagree.
- **Its own 3D engine** instead of a library. `src/scene/painter.ts` draws with WebGL 2. The fragment shader follows a ray from every point towards the sun and asks whether it leaves through a window, past the glazing bars and through the thickness of the wall. Furniture throws its shadow through a depth map. The soft dark under a table comes from a height map of the room, measured at eight heights in eight directions. One context serves every picture on a page and copies the result into plain canvases.
- **Walls that get out of the way.** Those between you and the room sink to a stub, and tall pieces in front of the camera turn to glass. The outlines that you grab are calculated in the same projection, so every piece in the 3D view is also a button for keyboards and screen readers.
- **The sun** (`src/room/sun.ts`) uses Spencer's series for declination and the equation of time, plus the time zone data of the browser. Whether the sun reaches a piece is decided by rays from its surface out through the glass. The tests check sunrise and sunset against known times in several cities.
- **Lengths** are centimetres inside, with decimals where somebody typed inches. `src/room/measure.ts` holds the two grids on which dragged things land, `src/drawing/units.ts` writes lengths and reads what people type.
- **Walkways** (`src/room/walk.ts`) combine exact distances between edges, round tables included, with a grid of 5 cm that only answers whether a gap leads anywhere. That is why the 30 cm behind a sofa in a corner is not reported.
- **The PDF** (`src/export/pdf.ts`) is a vector drawing. It tries the scales of a metric ruler, or those of an architect's scale, from the largest down until the drawing with its measures fits the sheet. If the list of pieces has no room there, it takes the next scale when that helps. Scripts that the built-in fonts of a PDF can't write are placed as pictures that carry the original text, so it can still be copied.
- **The link** is the room as JSON without anything that equals the catalogue, deflated and written in base64url. Reading it is guarded against damaged and exploding data.

| Folder | What is in it |
| --- | --- |
| `src/room` | The engines: plan, sun, walkways, checks, openings, files, links |
| `src/scene` | The 3D engine and the outlines one can grab |
| `src/drawing` | The floor plan, its symbols, measures and labels |
| `src/export` | PDF, picture and 3D model |
| `src/editor` | The editor |
| `src/home`, `src/guide`, `src/app` | The pages |
| `src/kit` | Parts that all Loadout apps share: shortcuts, drafts, languages, sending files to one another |
| `e2e` | Tests in a real browser, with pictures of every page |

## Development

Needs Node.js 26.

```sh
npm ci
npm run dev        # http://localhost:3000
npm run check      # lint, types, unit tests and the static build
npm run e2e        # the built site in a real browser, after `npm run build`
```

The site is the content of `out/`. A push to `main` checks the project and publishes it.
