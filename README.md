# SeabedAI prototype

This is a clickable prototype of **SeabedAI**, ASH's seabed survey interpretation platform. It is built with HTML and Tailwind CSS v4, the same way as the AIROV and Smart GeoRisk platforms, and is set up so the pages can be moved to Angular later.

SeabedAI is the *Interpret* product in the ASH portfolio, between AIROV (*Acquire*) and Smart GeoRisk (*Decide*): **seabed intelligence from every survey line**. It ingests raw survey data (side-scan sonar as XTF or GeoTIFF, boomer and sub-bottom profiles as SEG-Y, multibeam bathymetry, GNSS positioning and ROV video), runs model-assisted interpretation, and releases only what specialists approve. AI proposes, specialists approve: preprocessing, model inference, evidence and confidence on every candidate, expert review in a browser workspace, then a versioned, traceable release to GIS. It has six modules: Geophysics (sub-bottom and side-scan interpretation), Hydrography (bathymetry and seabed mapping), Positioning (GNSS / INS QC and asset positioning), Live (onboard processing, gated release), DataHub (survey data, metadata and provenance) and ROC (remote operations integration, with AIROV).

**So far the prototype has the login page only.** The workspace comes next, once the product documents are confirmed.

## Open it

Double-click `index.html` (or `login.html`). Everything works offline from the folder. You don't need a server, internet access or a build step.

## Pages

| Page | What it covers |
| --- | --- |
| `login.html` | **Sign in** with a username and password from your administrator, or **Explore the demo** as a Geophysicist, Hydrographic surveyor, Positioning surveyor or Data manager. The brand panel is **the seabed floor**: rippled sand at the bottom of the sea, fading into deep water, with light from the surface drifting slowly across it and the sand now and then lifting over something hidden beneath it. With no workspace yet, signing in shows a *You're signed in* view with **Sign out**. |

**Things to try**
- Switch between light and dark with the sun and moon buttons. The login page always opens in dark, also when you come from the ASH website in light mode. A switch made there holds in that tab. The seabed floor recolours where it is.
- Watch the brand panel. Light from the surface drifts slowly over the sand ripples, and where it crosses a crest the crest glints; a few flakes of marine snow sink through the water. Now and then the sand lifts over something hidden beneath it: the ripples rise and drape over its shape, finer lines appear on it, softly lit, and it settles back flat while another rises somewhere else. It is the headline, *Know what lies below*, as a picture. Nothing hurries: like the AIROV and Smart GeoRisk panels, it sits quietly behind the headline.
- Sign in with any username and the password `wrong` to see the error, then use **Forgot password?**.
- Choose **Explore the demo**, pick a seat and enter. **Sign out** brings you back.
- Make the window narrow: the brand panel becomes a slim banner over the form, and the floor keeps drifting in it.

**Prototype-only behaviour** (remove or replace for production)
- Any username and password sign in, except the password `wrong`.
- The session (`sessionStorage`, `seabedai.session`) holds the username, or the demo seat. Returning in the same tab shows *You're signed in* again.

**Assumptions to confirm**
- The product description comes from the **ASH Product Portfolio** deck (December 2026: brand architecture, *How it fits together*, and the two SeabedAI slides). The deck names no users for SeabedAI, so the four demo seats are one for each working module: Geophysicist (Geophysics), Hydrographic surveyor (Hydrography), Positioning surveyor (Positioning) and Data manager (DataHub). Confirm them against SeabedAI's BRD, PRD and role guides when those are ready.
- The headline, *Know what lies below*, comes from the deck's *Who we are* slide (“see what lies on and below the seabed”); the lede is the SeabedAI slide's own line, *Seabed intelligence from every survey line*.
- SeabedAI is an ASH product and shares its component classes and token roles with AIROV and Smart GeoRisk.

## Folder structure

```
platform/
├─ index.html            → redirects to login.html
├─ login.html
├─ src/styles.css        ← the single source of styles (design tokens + shared components)
├─ assets/
│  ├─ css/seabedai.css   ← compiled from src/styles.css (don't edit by hand)
│  ├─ fonts/             Archivo (UI), JetBrains Mono (IDs, references, measurements, detection labels)
│  ├─ img/               seabedai-logo.svg (light), seabedai-logo-reversed.svg (dark), seabedai-symbol.svg (light),
│  │                     seabedai-symbol-reversed.svg (dark), favicon.svg
│  └─ js/
│     ├─ theme.js        colour mode (light / dark): loaded in <head>, remembers the choice and takes it along
│     ├─ app.js          session, the four demo seats, tooltips, toasts, copy
│     └─ login.js        the seabed floor, sign in, the demo seats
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
| `sea` | `#026BE3` | `#026BE3` | *AI* in the wordmark; primary buttons |
| `electric` | `#00CCFF` | `#0079A8` | *Seabed* in the wordmark; focus, selection, signal; the light glinting on the login's seabed floor |
| `aqua` | `#45D6C5` | `#00857A` | Aqua Teal, an ASH brand colour. Not for status (use `ok`) |
| `ice` | `#E8F2F6` | `#0A1A25` | Text; hairlines and tints at low opacity (`border-ice/10`, `bg-ice/[0.06]`) |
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

**System colours are not brand colours**, as on Smart GeoRisk. A status is shown only in the system colours (`ok`, `warn`, `alert`, `info`, plus neutral grey and the hatched *unknown*); the brand colours are for identity, primary actions, selection, focus, links and AI. SeabedAI has no domain scale yet (Smart GeoRisk has its risk scale); one, such as target classes or a depth ramp, comes with the workspace.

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
- **The entry panel** has three views: sign in, the demo seats, and signed in (standing in for the workspace). `login.js` swaps them and moves focus to each view's heading.
- The entry panel fits the window, as on AIROV and Smart GeoRisk. One CSS variable, `--fit`, shrinks the spacing smoothly as the window gets shorter. Side by side (from 1024px wide), the page is never shorter than 720px; in a shorter window the whole page scrolls. Stacked, the page simply scrolls.

Shared component classes (the same set as AIROV and Smart GeoRisk): `btn` (`btn-primary`, `btn-secondary`, `btn-ghost`, `btn-danger`, `btn-sm`, `btn-lg`, `btn-icon`),
`panel`, `field`, `field-label`, `value-box`, `pill` (`pill-live`, `pill-idle`, `pill-warn`, `pill-alert`, `pill-info`, `pill-unknown`, `pill-sm`), `live-dot`, `nav-link`, `tab`, `toggle`, `switch`, `group-label`, `progress`, `range`, `dialog`,
`mode-switch` (`mode-switch-compact`), `logo-for-dark`, `logo-for-light`, `user-chip`, `menu`, `menu-item`.
Workspace classes, ready for the next pages: `page-eyebrow`, `page-title`, `page-lede`, `state-mark` (`state-done`, `state-attention`, `state-blocked`, `state-todo`), `panel-head`, `tbl`, `callout` (`callout-info`, `callout-warn`, `callout-alert`, `callout-ok`), `chip`, `count`, `kv`, `stat-strip` (`stat`, `stat-value`, `stat-note`), `note`, `person`, `link`, `badge-dot`, `empty`, `drawer`, and tooltips on any element with `data-tip` (`data-tip-left`, `data-tip-up`, `data-tip-right`, `data-tip-center`, `data-tip-start`).

## Browsers and devices

Checked in the three browser engines, Chromium (Chrome, Edge, Samsung Internet), WebKit (Safari, and every browser on iPhone) and Gecko (Firefox), from a 320 px phone to a 2560 px screen, upright and on its side. The oldest versions that work are the ones Tailwind CSS v4 supports: Chrome and Edge 111, Safari 16.4 (iPhone and iPad on iOS 16.4) and Firefox 128.

- **Touch screens** (`@media (pointer: coarse)`, at the end of `src/styles.css`): text fields are 16 px, so Safari doesn't zoom the page in when one is tapped, and small text links, switches and anything with the class `tap` take a finger-sized tap without looking any bigger.
- Each page's `format-detection` meta tag stops phones turning IDs and coordinates into phone links.

## Moving to Angular

1. Create the app (`ng new`). Add Tailwind v4 (`npm i tailwindcss @tailwindcss/postcss`), then copy `src/styles.css` into the app's `src/styles.css`. Point `@source` at your templates and update the font URLs.
2. Copy `assets/fonts` and `assets/img` into `public/`.
3. Comments in the HTML mark the component boundaries: `<!-- ▼ app-brand-panel -->`, `<!-- ▼ app-role-picker -->` and so on. Each JS file starts with its Angular mapping.

| Prototype | Angular |
| --- | --- |
| `login.html` + `login.js` | `LoginPage` with two Reactive Forms (sign in, demo seat) and a view signal; `AuthService` |
| `login.html` → brand panel | `<app-brand-panel>` with `<app-seabed-floor>` (two canvases and the floor code from `login.js` in a directive, started in `afterNextRender`) |
| `login.html` → demo seats | `<app-role-picker [(role)]>` |
| `app.js` → `session`, `ROLES` | `SessionService` (auth guard + current user), the `Role` type and its labels |
| `app.js` → tooltips, `toast`, `copy` | MatTooltip / CDK overlay, `ToastService`, CDK `Clipboard` |
| `theme.js` | `ThemeService` (a mode signal; an effect sets `data-color-mode` and saves the choice) + `<app-mode-switch>`; keep the first-paint part as a short script in `index.html` |

## Keeping everything in step

Every change to the platform reaches the same places as AIROV and Smart GeoRisk:

1. **Local folder:** `SeabedAI/platform/` and `SeabedAI/designDocs/`, side by side.
2. **Design Docs:** rebuilt from this folder with `python3 designDocs/build/build.py`.
3. **Artifacts on claude.ai** (in the `seabedai` folder): `platform` and `designDocs`, republished.
4. **Git:** a `SeabedAI` repo and a `SeabedAI-DesignDocs` repo, pushed (not set up yet).
