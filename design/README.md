# Design assets and mockups

Source files, mockups and reference screenshots for the YATI INC website.
This folder is for the team only. It is **not published** to the website (see `.vercelignore` in the repository root).

## What is here

| Path | What it is | Status |
|---|---|---|
| `og-image/og-image.html` | Source of the link preview image (1200×630) | **Current**. Edit this to change the image |
| `og-image/render.js` | Script that renders the source to `../../og-image.png` | Current |
| `mockups/font-options.png` | Side-by-side comparison of three typeface options, using real site text | Decision record |
| `mockups/font-options.html` | Source of that comparison | Decision record |
| `mockups/share-image-v1-serif.png` | First version of the share image (serif headings) | **Superseded** by the Inter version |
| `mockups/bee-options.html`, `bee-options.png`, `bee-a-worker.svg`, `bee-b-round.svg`, `bee-c-line.svg` | Three candidate bee avatars for the chat assistant (worker bee, round bee, line bee) shown next to the current hive avatar. Original drawings in the logo's colors. Option A (worker bee, `bee.svg` at the site root) is now used beside each assistant reply on the branch; B and C are kept for reference | Reference |
| `screenshots/home-desktop.png`, `home-mobile.png` | The top of the home page, retaken 2026-12-31 (current figures and colors) | Reference |
| `screenshots/privacy-desktop.png`, `privacy-mobile.png` | The top of the privacy page, retaken 2026-12-31 | Reference |
| `screenshots/faq-desktop.png`, `faq-mobile.png` | The top of the FAQ page (`/faq`), 2026-12-31 | Reference |
| `screenshots/solutions-desktop.png`, `solutions-mobile.png` | The Solutions page as built on 2026-12-07 (draft until merged) | Reference |
| `screenshots/solutions-ai-desktop.png`, `solutions-ai-mobile.png` | The AI detail page (`/solutions/ai`) as built on 2026-12-07 (draft until merged) | Reference |
| `screenshots/solutions-ai-small-business-desktop.png`, `solutions-ai-small-business-mobile.png` | The AI for small business page (`/solutions/ai-for-small-business`) as built on 2026-12-07 (draft until merged) | Reference |
| `screenshots/solutions-<service>-desktop.png` (5 files), `solutions-project-program-management-mobile.png` | The five other service pages as built on 2026-12-07 (draft until merged): project-program-management, organizational-change-management, professional-development, system-implementation, software-development | Reference |
| `screenshots/home-about-logo-desktop.png`, `home-about-logo-mobile.png`, `home-why-beehive-desktop.png`, `home-why-beehive-mobile.png` | The annotated logo in "Who we are" and the "Why a beehive?" section, as built on 2026-12-07 (draft until merged) | Reference |
| `chatbot/fact-sheet.md`, `chatbot/assistant-instructions.md` | The review drafts the website assistant was built from. The live copies are `api/_lib/knowledge.md` and `api/_lib/instructions.md` (see RUNBOOK). If you change one, change the other | Reference |
| `screenshots/chatbot-widget-*.png` | The chat window with the YATI logo: closed button on desktop and mobile, open on desktop, a conversation, the lead card, and mobile. Taken against a fake AI, so the wording of replies is only an example | Reference |

The screenshots are a snapshot. They are not updated automatically, so when the design changes in a visible way, replace them.

## Design decisions

**Typeface: Inter, one font for everything (decided 2026-12-07).**
Three options were compared in `mockups/font-options.png`: (1) a serif for headings with Inter for body, as the site first launched; (2) the same serif with a steadier cut; (3) Inter only. Inter only was chosen because it looks more modern and tech-forward, matches the clean lettering of the logo better, and is simpler, with one font and nothing to mismatch. The font file is hosted on our own site (`fonts/inter-latin.woff2`), so no visitor data goes to Google.

**Colors** (defined in `styles.css`): honey `#F5B922` and dark honey `#D4960A` for accents, olive `#3D4A1E` for headings and buttons, cream `#FFFBF0` for the page background, bark `#2B2416` for text, warm gray `#716757` for secondary text, plus two darker golds that pass contrast: `#8A6100` for small text and `#B27800` for the large hero word.

**Solutions page:** a banner-style hero, a short intro beside a decorative collage (drawn in CSS, not real product screens), and the six services grouped as "Deliver and change" and "Technology". The offering text is the same as the Services section on the home page.

**Service detail pages:** `solutions/ai.html` is the template: breadcrumb, title and tagline, a wide banner, an Overview, "How we can help", related services and a closing call to action. The banner is an original hexagon-and-circuit drawing in the brand colors (inline SVG, a nod to the hive logo). **No third-party photos or text are used on any page**; all copy and graphics are original. If you add imagery, use only photos or illustrations the company owns or has licensed.

**Statistics and "How we work" tabs** (on `/solutions/ai-for-small-business`): three stats with a honey rule above each number, a source link and an "as of" date under each; and a four-stage tabbed section (Assess and plan, Design and build, Insights and analytics, Deliver and adopt). Tabs work by click and keyboard, and all four stages are listed in order when JavaScript is off. Only third-party statistics from a named public source are used, and each is cited. The stage text only describes things the site already says YATI INC does.

**Service pages** (`solutions/<service>.html`, one per service): same layout as the AI page, with a banner that is the same hexagon-and-circuit drawing flipped, mirrored or color-swapped so the pages do not look identical. Each page's wording comes from that service's text on the home page, and the "How we can help" cards only restate what that text already says.

**Logo:** the hive artwork is in `logo.png` (icon only) and `logo-full.png` (icon with its own "YATI INC" lettering). The lettering inside `logo-full.png` is part of the artwork and is not Inter.

## Changing the share image

The link preview image must stay **1200×630** and should be under 300 KB.

1. Edit `og-image/og-image.html`. It uses the real logo and font files from the repository, so keep those paths.
2. Render it, from the repository root:
   ```bash
   npm i -D playwright && npx playwright install chromium   # first time only
   node design/og-image/render.js
   ```
3. Shrink the file (the raw render is about 340 KB; this brings it to about 60 KB with no visible change):
   ```bash
   python3 - <<'PY'
   from PIL import Image
   im = Image.open('og-image.png').convert('RGB')
   im.quantize(colors=128, method=Image.Quantize.MEDIANCUT,
               dither=Image.Dither.FLOYDSTEINBERG).save('og-image.png', optimize=True)
   PY
   ```
4. Publish through `staging` as usual, then refresh the preview cache (Facebook Sharing Debugger, LinkedIn Post Inspector). See `RUNBOOK.md`.

## Adding new mockups

Put new mockups in `mockups/` with a clear name and, if one decision replaces another, mark the older file as superseded in the table above rather than deleting it.

**Logo story (2026-12-07).** The meaning of the logo is told in two ways on the home page: the large logo with a "Read the story of our symbol" link (the numbered circles and the four short notes were removed on request to keep it simple), and a "Why a beehive?" band of four cards (Work together, Grow naturally, Warmth and optimism, Clear and modern). The wording follows the brand's own symbolism notes. The icons are original drawings, and the assistant has the same story in its knowledge file.
