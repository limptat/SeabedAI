# SeabedAI prototype

This is a clickable prototype of **SeabedAI**, ASH's seabed survey interpretation platform. It is built with HTML and Tailwind CSS v4, the same way as the AIROV and Smart GeoRisk platforms, and is set up so the pages can be moved to Angular later.

SeabedAI is the *Interpret* product in the ASH portfolio, between AIROV (*Acquire*) and Smart GeoRisk (*Decide*): **seabed intelligence from every survey line**. It ingests raw survey data (side-scan sonar as XTF or GeoTIFF, boomer and sub-bottom profiles as SEG-Y, multibeam bathymetry, GNSS positioning and ROV video), runs model-assisted interpretation, and releases only what specialists approve. AI proposes, specialists approve: preprocessing, model inference, evidence and confidence on every candidate, expert review in a browser workspace, then a versioned, traceable release to GIS. It has six modules: Geophysics (sub-bottom and side-scan interpretation), Hydrography (bathymetry and seabed mapping), Positioning (GNSS / INS QC and asset positioning), Live (onboard processing, gated release), DataHub (survey data, metadata and provenance) and ROC (remote operations integration, with AIROV).

**The prototype has the login page and the dashboard**, which is the whole workspace: one screen, with no navigation.

## Open it

Double-click `index.html` (or `login.html`). Everything works offline from the folder. You don't need a server, internet access or a build step.

## Pages

| Page | What it covers |
| --- | --- |
| `login.html` | **Sign in** with a username and password from your administrator, or **Explore the demo**, which goes straight in with no role to pick, as on ARAH. The brand panel is **the seabed floor**: rippled sand at the bottom of the sea, fading into deep water, with light from the surface drifting slowly across it and the sand now and then lifting over something hidden beneath it. Both open the dashboard. |
| `home.html` | **The dashboard**: nine cards on one board. **Vessel position**, **Side-scan mosaic** (XTF, with AI's contacts), **Sub-bottom profiler** (Coda, as a profile or on the map), **Magnetometer** (Maggy), **Positioning quality**, **Processing progress**, **Processes**, **AI QC log** and **Layers** (hidden at first). The bar above has the project with what is running under its name, the *View* menu (the mosaic's layers, the cards) with fit, reset and lock beside it, light or dark, and the account. |

**Things to try**
- Switch between light and dark with the sun and moon buttons. The login page always opens in dark, also when you come from the ASH website in light mode. A switch made there holds in that tab. The seabed floor recolours where it is.
- Watch the brand panel. Light from the surface drifts slowly over the sand ripples, and where it crosses a crest the crest glints; a few flakes of marine snow sink through the water. Now and then the sand lifts over something hidden beneath it: the ripples rise and drape over its shape, finer lines appear on it, softly lit, and it settles back flat while another rises somewhere else. It is the headline, *Know what lies below*, as a picture. Nothing hurries: like the AIROV and Smart GeoRisk panels, it sits quietly behind the headline.
- Sign in with any username and the password `wrong` to see the error, then use **Forgot password?**.
- Choose **Explore the demo** to go straight in: the sample project is open and a process is running. **Sign in** instead opens the dashboard as on a first visit, with no project; **Open the sample project** fills it.
- Pick **Empty State** in the project list to see every card in its empty state, with the status *Idle*. It is a project with no survey files (`blank` in `home.js`).
- On the dashboard, create a project and run its four processes. Each writes to the AI QC log on the way, and its layer lands on its card when it is done.
- Drag a card by its header onto another: they swap. Drag its corner: the cards beside it give way. Hide one (point at its header) and its neighbours take the room. **View** brings it back; **Select all** there shows every card, and pressed again it clears the board. The three icon buttons beside it are **Fit to screen**, **Reset layout** and **Lock layout**, which keeps everything where it is and stays lit while it does.
- Point at the sub-bottom profile, or at any map: the same spot is marked on the others.
- Slide **Contacts from** on the mosaic to keep only what AI is surer of. Zoom in, or click a contact, and the dots become boxes with their type and confidence.
- **Map**, on an entry in the log, takes you to the place.
- On a phone, swipe up or down over a map to scroll the page; swipe sideways or use two fingers to move the map. Expand a card and its map takes every touch.
- Make the window narrow: the brand panel becomes a slim banner over the form, and the floor keeps drifting in it.

**Prototype-only behaviour** (remove or replace for production)
- Any username and password sign in, except the password `wrong`.
- The session (`sessionStorage`, `seabedai.session`; `window.name` where storage is blocked) holds the username, or that it is the demo. The login page goes straight to the dashboard while it lasts, and the dashboard goes to the login page without it.
- Everything on the dashboard is made up, from fixed seeds (`data.js`): positions, sonar, contacts, traces and logs. New projects get sample files too, and are gone after a reload. Only the layout of the cards is kept, on the device (`localStorage`, `seabedai.dashboard`); the demo keeps it for the tab.
- Processes take seconds, one at a time; the vessel sails at five times its speed, so the movement shows.

**Assumptions to confirm**
- The product description comes from the **ASH Product Portfolio** deck (December 2026: brand architecture, *How it fits together*, and the two SeabedAI slides). The deck names no users for SeabedAI, so the prototype has no roles: everyone sees the same dashboard. Roles, if SeabedAI needs them, come from its BRD, PRD and role guides when those are ready.
- The headline, *Know what lies below*, comes from the deck's *Who we are* slide (“see what lies on and below the seabed”); the lede is the SeabedAI slide's own line, *Seabed intelligence from every survey line*.
- The dashboard follows the *Seabed* page on AIROV staging (screen recording of 23 December 2026): the same nine cards, the same flow (project, process, layer) and the same first layer (*Subsea survey*, 7 lines, 2.58 m/px, 15.4% coverage, 1,202 contacts). Changed on the way: no navigation, one bar in place of two, cards that swap instead of pushing each other down, facts under the maps instead of over them, and AI confidence in one blue scale, because yellow to red reads as a warning.
- What the staging page doesn't show yet is an assumption: how the profile, the magnetometer, the log and the running processes look with data in them, and creating a project.
- SeabedAI is an ASH product and shares its component classes and token roles with AIROV and Smart GeoRisk.

## Folder structure

```
platform/
├─ index.html            → redirects to login.html
├─ login.html
├─ home.html             the dashboard
├─ src/styles.css        ← the single source of styles (design tokens + shared components)
├─ assets/
│  ├─ css/seabedai.css   ← compiled from src/styles.css (don't edit by hand)
│  ├─ fonts/             Archivo (UI), JetBrains Mono (IDs, references, measurements, detection labels)
│  ├─ img/               seabedai-logo.svg (light), seabedai-logo-reversed.svg (dark), seabedai-symbol.svg (light),
│  │                     seabedai-symbol-reversed.svg (dark), favicon.svg
│  └─ js/
│     ├─ theme.js        colour mode (light / dark): loaded in <head>, remembers the choice and takes it along
│     ├─ app.js          session, icons, menus, tooltips, toasts, copy
│     ├─ login.js        the seabed floor, sign in, the demo
│     ├─ geo.js          coastlines and borders for the maps
│     ├─ map.js          the map: pan, zoom, depths, names, and the pointer the maps share
│     ├─ data.js         the sample survey, the four processes and what they log
│     ├─ board.js        the board: swap, resize, hide, fit, lock
│     └─ home.js         the dashboard's cards and the flow between them
└─ package.json          Tailwind build scripts
```

## Changing styles

The pages use the compiled `assets/css/seabedai.css`. If you add or change Tailwind classes in the HTML or JS, rebuild it:

```bash
npm install
npm run dev     # rebuilds on every save
npm run build   # one-off, minified
```

## Design tokens (`src/styles.css`)

SeabedAI uses the same token roles and component classes as AIROV and Smart GeoRisk, so the ASH products feel like one family. Signature Blue, Sea Blue, Electric Cyan and Aqua Teal are shared ASH colours; they are also the colours of the SeabedAI logo. SeabedAI has its own deep-ocean surfaces: one blue, from the brand panel down almost to black.

| Token | Dark | Light | Use |
| --- | --- | --- | --- |
| `signature` | `#00338F` | `#00338F` | ASH Signature Blue: large brand moments; the ripple lines on the login's seabed floor by day |
| `sea` | `#026BE3` | `#026BE3` | *AI* in the wordmark; primary buttons; the active side of a `segmented` control |
| `electric` | `#00CCFF` | `#0079A8` | *Seabed* in the wordmark; focus, selection, signal; the light glinting on the login's seabed floor |
| `aqua` | `#45D6C5` | `#00857A` | Aqua Teal, an ASH brand colour. Not for status (use `ok`) |
| `ice` | `#E8F2F6` | `#0A1A25` | Text; hairlines and tints at low opacity (`border-ice/10`, `bg-ice/[0.06]`) |
| `foam` | `#B4C8D4` | `#33495A` | Second ink: names, controls and running text, a step under `ice` |
| `abyss` | `#030F18` | `#EEF4F7` | Page background |
| `trench` | `#071A27` | `#FFFFFF` | Panels |
| `hull` | `#0F2838` | `#FFFFFF` | Raised controls, menus |
| `deep` | `#03253F` | `#03253F` | Deep ocean, the same in both modes: the login brand panel in dark mode, large brand grounds |
| `ok` | `#4ADE80` | `#15803D` | System green: done, valid, approved, live |
| `warn` | `#FBBF24` | `#B45309` | System amber: needs attention, waiting |
| `alert` | `#F87171` | `#C8323F` | System red: blocked, missing, errors, destructive actions |
| `info` | `#A5B4FC` | `#4F46E5` | System indigo: information, in review |
| `ok-mark`, `warn-mark`, `alert-mark` | as above | `#16A34A`, `#F59E0B`, `#DC2626` | The fill of the solid state marks (brighter by day); the icon on them is `on-mark` (ink at night, white by day; always ink on amber) |
| `mist` | `#8CA3B3` | `#566A7A` | Neutral metadata |
| `shade` | `#000` | navy at 40% | Drop shadows (`shadow-shade/50`) |

The token names describe a role, so in light mode `ice` is the dark text colour and `abyss` is the light page.

**System colours are not brand colours**, as on Smart GeoRisk. A status is shown only in the system colours (`ok`, `warn`, `alert`, `info`, plus neutral grey and the hatched *unknown*); the brand colours are for identity, primary actions, selection, focus, links and AI. The dashboard adds one scale of its own, **AI confidence** (`--map-conf-lo`, `-mid`, `-hi`): one blue, faint to bright by night and light to deep by day, always with the number beside it.

## Light and dark mode

- `assets/js/theme.js` sets `data-color-mode="dark"` or `"light"` on `<html>` before the page paints. Dark is the default. The platform keeps a mode of its own, apart from the ASH website: every page has `data-own-mode` on `<html>`. The login page (and `index.html`, which leads to it) has `data-own-mode="dark"`: it always opens in dark, whatever mode the website is in, and a switch made there holds in that tab (`sessionStorage`). On the pages after it, the choice is saved on the device (`localStorage`: `seabedai.colorMode.platform`), and every link takes it along (`home.html#dark`), so it also stays where storage is blocked. A script that opens a page does the same with `SeabedAI.colorMode.carry(url)`.
- The tokens above are swapped under that attribute, so existing `bg-*`, `text-*` and `border-*` classes follow the mode on their own.
- `data-color-mode="dark"` on any element keeps it dark in light mode.
- For a one-off light-mode tweak, use the `light:` variant, e.g. `light:bg-sea/[0.07]`.
- Secondary text gets a little more opacity so even small text keeps at least 4.5:1 contrast (WCAG AA). The rules are near the end of `src/styles.css`, as on AIROV and Smart GeoRisk.
- Logos swap with `logo-for-dark` (`seabedai-logo-reversed.svg`) and `logo-for-light` (`seabedai-logo.svg`).

## Login page

- The layout is the same as AIROV's and Smart GeoRisk's: the brand panel on the left, the entry panel on the right from 1024px wide, and stacked below that.
- **The seabed floor** is SeabedAI's brand moment: the solid ground at the bottom of the sea, seen from just above it, drawn on two canvases by `login.js`. It is subtle on purpose, like the AIROV and Smart GeoRisk panels: it sits behind the headline and never asks for attention.
  - **The ground.** Sand ripples run across the floor as fine lines, in perspective, closer together the further away they lie, from the bottom of the panel up to just below the logo. They follow the gentle rise and fall of the ground, meander a little as real ripples do, and fade into deep water in the distance. The floor is drawn from a fixed seed, so it is the same on every visit: it is the brand, not a survey.
  - **The light.** Caustics from the surface, far above, drift slowly over the floor: two webs of light moving across each other, laid on the ground in perspective. Where the light crosses a ripple crest, the crest glints in Electric Cyan (Sea Blue by day); between the crests there is only a faint wash.
  - **Marine snow.** A few flakes sink slowly through the water, nearer ones a little larger and quicker.
  - **What lies below.** Every 2.6 s, somewhere on the floor, the sand starts to lift over something hidden beneath it. The floor's own ripples rise for 2.3 s and drape over its shape, hiding what is behind it, with finer lines about 6 px apart between them, lit in the glint colour only where they stand out from the floor; a light passes slowly over; it holds for 1.4 s, then settles back flat over 2.6 s. Two or three are always rising or settling, in different places (fewer in a phone's slim banner). Five shapes take turns: a knoll, a ridge (a buried pipeline), a pair of mounds, a hull and a pockmark.
  - Nothing is laid on top of the floor: no labels, boxes or markers. The shapes keep clear of the logo and the words and never overlap. There are 20 places from a fixed seed, then round again, so every visit plays the same.
  - **Pace.** One number, `SPEED` in `login.js`, sets the pace of the light, the shapes and the snow together: 1.3, which is 30% faster than the original pace (1). The times above are at 1.3.
  - **Cost.** The ripples are drawn once for each size and colour mode (`canvas.floor-lines`), then only in the places where they lift; the light, the lit lines and the snow are drawn each frame (`canvas.floor-light`), from a small web of light made once. The light is worked out every other frame, to keep it smooth.
  - **Colours** come from `--floor-*` in `src/styles.css`: the ripple lines and their strength, the glint and its strength, the wash, the snow, and the strength of the light on what rises (in the glint colour). Changing the mode redraws the floor in its new colours.
  - With **reduced motion** the floor is drawn once, with one shape fully risen and others on their way, and nothing moves.
  - In dark mode the brand panel is deep ocean blue (`.floor-panel`, `.floor-sky`): `#0B4F79` under the light from the surface, down to `color-deep` at the near floor. The sign-in side is a darker shade of the same blue (`color-trench`). In light mode the panel stays on the pale page colour. A scrim at the bottom keeps the headline legible.
- **The entry panel** is one view: sign in, with *Explore the demo* under it. Both open the dashboard.
- The entry panel fits the window, as on AIROV and Smart GeoRisk. One CSS variable, `--fit`, shrinks the spacing smoothly as the window gets shorter. Side by side (from 1024px wide), the page is never shorter than 720px; in a shorter window the whole page scrolls. Stacked, the page simply scrolls.

## Dashboard

- **One bar, one board.** The project is the title. There is no navigation, because there is nowhere else to go. Its name opens the list of projects. Point at the selected one and its tick turns into **×** (*Close project*): every card goes back to its empty state. Nothing is deleted, and its processes keep running.
- **The bar is the one AIROV and Smart GeoRisk have**: 64px, the same padding, surface, light and dark switch (Sea Blue by day) and account button. The project stands where they have their navigation. It leads by weight, not by size or an outline: pointed at or open it is a 42px box with 10px corners, and its icon tile is 32px with 8px corners. Its menu opens when a mouse points at it, in line with the left edge of that box, and closes when the mouse leaves; a click keeps it open, and touch and keyboard open it as they open the others. Its name is 15px and the line under it 12px. The same thin line stands after the logo and between the layout buttons and the light and dark switch. That line is what is running and how far it is (*Processing sub-bottom*, *9 of 12 lines*), and the outline of the icon tile fills with the same process. Both change colour with how far it is, in the system colours: `alert` red from 0 to 33%, `warn` amber from 34 to 66%, `ok` green from 67 to 100%; with nothing running the line says *Survey live* or *Idle* and how much is done. Below 1024 px the project takes a row of its own. What is chosen now and then is one click away: which mosaics show (**This project** or **All released**) and the cards in **View**; who is signed in and signing out in the account (*Demo* in the demo). Fit, reset and lock stand beside **View** as icon buttons with a tip, in the same 34px pill as the light and dark switch. The lock is offered on wide boards only (from 1130 px), where cards can be moved; under 640 px fit and reset are rows in **View**.
- **Every card is built the same way**: its header, what it shows, and a strip with the facts about it. Nothing covers the data that can sit beside it. Expand and Hide appear when a card is pointed at (always, on touch screens, except on the very narrowest cards, where the title needs the room: hide those from **View**). An expanded card fills the board, and nothing scrolls behind it.
- **The board has no gaps** (`board.js`): 24 columns by 12 rows that fill the window. Cards swap when dropped on each other, share the edge between them when resized, and close up when one is hidden. With the keyboard, Tab to a card's **Move** button: the arrows swap it, Shift and the arrows resize it. When a button goes away with what it started (*Run*, *Connect vessel feed*), the focus moves to the next sensible place in the same card. A board you cleared stays clear after a reload. From 680 to 1130 px of board the cards sit two and three abreast and the board scrolls; on a phone they are one column. Cards are moved on wide boards only.
- **Hierarchy.** The top row is what is happening on the seabed, with the mosaic the widest; the row under it is how the survey is going; the log runs down the side.
- **Three inks, three weights.** `ice`, semibold: the project, card titles, figures, and what needs you (alerts, the running process). `foam`, medium: names, controls, results. `mist`, regular: labels, units, times and tags. Not shades of one grey made with opacity.
- **Colour is kept for meaning.** Blue is the brand (the card icons), selected or clickable, indigo is running (on the cards; in the bar the running process goes red, amber, green with its percentage), amber is *check this*, green is a small *done*. Finished work steps back so that the one still running leads.
- **Empty cards** say what will be there and give the one thing to do about it, over a faint sketch of what is coming. Before there is a project, **New project** is the only primary button, and its card (`is-lead`) is the only one with a coloured icon and a large title.
- **The maps** (`map.js`) are charts drawn on a canvas from `geo.js`, so they work offline: shoal water is tinted, land is flat and quiet, and only the survey is bright. Land is Natural Earth (public domain); the shore of Sandakan Harbour is traced by hand and the depths are illustrative. Not for navigation. Colours come from `--map-*` in `src/styles.css`.
- **AI's part is marked.** Contacts under 75% are dashed and say *Possible*; horizons carry their confidence; what AI found has the spark in the log, and what it doubts has the amber triangle.
- **The vessel glides**: its map is drawn thirty times a second, only while it can be seen. Everything else is drawn when it changes.
- **The log holds still while you read.** New entries come in at the top without moving what you are reading, and an open filter stays open.
- With **reduced motion** the maps jump instead of flying, layers appear at once, and cards move without gliding.

Dashboard classes: `app-bar`, `project-chip` (`project-ring`, `project-name`, `project-status`), `view-button`, `view-menu`, `board-tools`, `segmented` (`is-floating` over a map, `is-quiet` in a menu), `tick`, `board`, `card` (`card-head`, `card-body`, `card-foot`, `card-empty`), `map-tools`, `scale-bar`, `readings`, `conf-range`, `gauge`, `tiles`, `bars`, `proc`, `entry`, `layer`.

Shared component classes (the same set as AIROV and Smart GeoRisk): `btn` (`btn-primary`, `btn-secondary`, `btn-ghost`, `btn-danger`, `btn-sm`, `btn-lg`, `btn-icon`),
`panel`, `field`, `field-label`, `value-box`, `pill` (`pill-live`, `pill-idle`, `pill-warn`, `pill-alert`, `pill-info`, `pill-unknown`, `pill-sm`), `live-dot`, `nav-link`, `tab`, `toggle`, `switch`, `group-label`, `progress`, `range`, `dialog`,
`mode-switch` (`mode-switch-compact`), `logo-for-dark`, `logo-for-light`, `user-chip`, `menu`, `menu-item`.
Workspace classes, ready for the next pages: `page-eyebrow`, `page-title`, `page-lede`, `state-mark` (`state-done`, `state-attention`, `state-blocked`, `state-todo`), `panel-head`, `tbl`, `callout` (`callout-info`, `callout-warn`, `callout-alert`, `callout-ok`), `chip`, `count`, `kv`, `stat-strip` (`stat`, `stat-value`, `stat-note`), `note`, `person`, `link`, `badge-dot`, `empty`, `drawer`, and tooltips on any element with `data-tip` (`data-tip-left`, `data-tip-up`, `data-tip-right`, `data-tip-center`, `data-tip-start`).

## Browsers and devices

Checked on 24 December 2026 in Chromium (Chrome, Edge, Samsung Internet) and WebKit (Safari, and every browser on iPhone), from a 320 px phone to a 2560 px screen, upright and on its side. The dashboard has not been opened in Firefox yet; it uses nothing Firefox 128 lacks. The oldest versions that work are the ones Tailwind CSS v4 supports: Chrome and Edge 111, Safari 16.4 (iPhone and iPad on iOS 16.4) and Firefox 128.

- **Touch screens** (`@media (pointer: coarse)`, at the end of `src/styles.css`): text fields are 16 px, so Safari doesn't zoom the page in when one is tapped, and small text links, switches and anything with the class `tap` take a finger-sized tap without looking any bigger. Sliders take the finger over 28 px. Tips show on hover and keyboard focus only, so a tap never leaves one hanging.
- **Accessibility** is checked with axe-core on every page and menu, in both modes: no known issues. Small text keeps 4.5:1 contrast.
- **High contrast** (Windows): ticks, switches, bars and the gauge keep their own colours, and buttons get an outline.
- Each page's `format-detection` meta tag stops phones turning IDs and coordinates into phone links.

## Moving to Angular

1. Create the app (`ng new`). Add Tailwind v4 (`npm i tailwindcss @tailwindcss/postcss`), then copy `src/styles.css` into the app's `src/styles.css`. Point `@source` at your templates and update the font URLs.
2. Copy `assets/fonts` and `assets/img` into `public/`.
3. Comments in the HTML mark the component boundaries: `<!-- ▼ app-brand-panel -->`, `<!-- ▼ app-logo -->` and so on. Each JS file starts with its Angular mapping.

| Prototype | Angular |
| --- | --- |
| `login.html` + `login.js` | `LoginPage` with a Reactive Form (sign in); `AuthService` |
| `login.html` → brand panel | `<app-brand-panel>` with `<app-seabed-floor>` (two canvases and the floor code from `login.js` in a directive, started in `afterNextRender`) |
| `home.html` + `home.js` | `DashboardPage` with a store of signals; one component for each card (`<app-mosaic-card>` …), and `ProjectService`, `ProcessService`, `TelemetryService`, `LayoutService` |
| `home.html` → the bar | `<app-project-switcher>` (its second line and ring are a computed signal of the running process), `<app-view-menu>` and `<app-user-menu>`, on CDK Menu, and `<app-board-tools>` |
| `board.js` | `<app-board>` with cdkDrag; its layout rules are plain functions |
| `map.js`, `geo.js` | `<app-chart>` on MapLibre with a vector tile source |
| `app.js` → `session` | `SessionService` (auth guard + current user) |
| `app.js` → tooltips, `toast`, `copy` | MatTooltip / CDK overlay, `ToastService`, CDK `Clipboard` |
| `theme.js` | `ThemeService` (a mode signal; an effect sets `data-color-mode` and saves the choice) + `<app-mode-switch>`; keep the first-paint part as a short script in `index.html` |

## Keeping everything in step

Every change to the platform reaches the same places as AIROV and Smart GeoRisk:

1. **Local folder:** `SeabedAI/platform/` and `SeabedAI/designDocs/`, side by side.
2. **Design Docs:** rebuilt from this folder with `python3 designDocs/build/build.py`.
3. **Artifacts on claude.ai** (in the `seabedai` folder): `platform` and `designDocs`, republished.
4. **Git:** a `SeabedAI` repo and a `SeabedAI-DesignDocs` repo (`limptat` on GitHub), pushed.
