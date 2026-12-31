# YATI INC website runbook

How the website for YATI INC works, and how to change, check and fix it.
Last reviewed: 2026-12-07. If something here is out of date, fix it in the same change that made it so.

**Contents**
1. [At a glance](#1-at-a-glance)
2. [Who owns what](#2-who-owns-what)
3. [Publishing a change](#3-publishing-a-change)
4. [Common tasks](#4-common-tasks)
5. [Domains and DNS](#5-domains-and-dns)
6. [Email](#6-email)
7. [Health checks](#7-health-checks)
8. [Troubleshooting](#8-troubleshooting)
9. [Things not to do](#9-things-not-to-do)
10. [Renewals and reviews](#10-renewals-and-reviews)

---

## 1. At a glance

| Thing | Where / what |
|---|---|
| Live site | https://yatinc.us |
| Test site | https://staging.yatinc.us (behind Vercel login on purpose) |
| Code | GitHub: `YATIINC/yatinc-website` |
| Hosting | Vercel, team `YATI`, project `yatinc-website` |
| Domain registrar | GoDaddy (`yatinc.us`, `yatiinc.com`) |
| DNS for `yatinc.us` | Cloudflare, DNS only (no proxy), DNSSEC on |
| DNS for `yatiinc.com` | GoDaddy, points at Vercel, redirects to `yatinc.us` |
| Email | Microsoft 365 mailbox, filtered by Proofpoint. `info@yatinc.us` is an alias |
| Contact form | Web3Forms, sends an email for each message |
| AI website assistant | Chat window on every page. Runs on a Vercel function (`api/chat`) that calls Claude (Anthropic). Key in Vercel as `ANTHROPIC_API_KEY`. See "The AI website assistant" in section 4 |
| Search | Google Search Console, Domain property `yatinc.us` |

**How it works.** The site is plain HTML and CSS with no build step. Pushing to `main` publishes the live site. Pushing to `staging` publishes the test site. Vercel does both automatically in about a minute.

**Files**

| File | Purpose |
|---|---|
| `index.html` | The home page (all sections, the contact form script, search data) |
| `solutions.html` | Solutions catalog page, served at `/solutions`. Its offering cards repeat the Services text on the home page, so change both together |
| `solutions/ai.html` | Artificial Intelligence detail page, served at `/solutions/ai`. Use it as the template for other service pages |
| `solutions/<service>.html` (5 pages) | One page per other service: `project-program-management`, `organizational-change-management`, `professional-development`, `system-implementation`, `software-development`. Their wording repeats the Services text on the home page, so change them together |
| `solutions/ai-for-small-business.html` | AI for small business page, served at `/solutions/ai-for-small-business`. Same template as the AI page |
| `privacy.html` | Privacy policy, served at `/privacy` |
| `chat.js`, `chat.css` | The chat window shown on every page (button bottom right). Plain JavaScript, no libraries |
| `api/chat.js` | The server function behind the chat window: checks each message, calls Claude, enforces limits. Does not store or log conversations |
| `api/_lib/knowledge.md`, `api/_lib/instructions.md` | **What the assistant knows and how it behaves.** Edit these to change its answers. Text inside `<!-- -->` is ignored (used for facts waiting for approval) |
| `package.json`, `package-lock.json` | Lists the one library the function uses (Anthropic's SDK). Vercel installs it on every deploy |
| `test/` | Automated tests for the function (`npm test`), a local preview with a fake AI (`node test/dev-server.js`), and the monthly check of the live assistant (`npm run check:assistant`, costs a little). Not published |
| `styles.css` | Shared fonts, colors, top bar and footer, used by both pages |
| `fonts/inter-latin.woff2` | The Inter font, hosted on our own site |
| `logo.png`, `logo-full.png`, `favicon.png`, `apple-touch-icon.png` | Logo and icons |
| `og-image.png` | Link preview image, exactly 1200×630 |
| `robots.txt`, `sitemap.xml` | Search engine files |
| `vercel.json` | Clean URLs (`/privacy`, `/solutions`, not `.html`), font caching and security headers on every page (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`). There is deliberately no `Content-Security-Policy`: a strict one would block the contact form and chat unless written and tested with care |
| `404.html` | The "page not found" page. Vercel serves it with status 404 for any address that does not exist. It is not in the sitemap and is marked `noindex` |
| `.vercelignore` | Keeps internal files (`design/`, `test/`, `RUNBOOK.md`, `README.md`) off the public site |
| `design/` | Design source files, mockups and reference screenshots. Team only, not published. See [design/README.md](design/README.md) |

---

## 2. Who owns what

Fill in the blanks. Every account below should have at least two people who can get in.

| Account | Used for | Owner | Backup |
|---|---|---|---|
| GoDaddy | Domain registration, `yatiinc.com` DNS, DNSSEC key | | |
| Cloudflare | `yatinc.us` DNS | | |
| Vercel | Hosting and deployments | | |
| GitHub (`YATIINC`) | Code | | |
| Web3Forms | Contact form delivery | | |
| Anthropic Console | AI assistant: API key, billing, monthly spend limit | | |
| Google Search Console | Search reporting | | |
| Microsoft 365 | Email | | |

Keep logins in the company password manager, never in this repository.

---

## 3. Publishing a change

Always go through `staging` first. `main` should only ever receive changes that were already checked on staging.

1. Update the code and make your edits on the `staging` branch:
   ```bash
   git checkout staging && git pull
   # edit files, then:
   git add -A && git commit -m "Describe the change"
   git push origin staging
   ```
2. Wait about a minute for Vercel, then check https://staging.yatinc.us. You need to be signed in to Vercel. Look at the home page and `/privacy`, on desktop and on a phone. If you changed the form, send a test message.
3. If it looks right, publish by merging into `main`:
   ```bash
   git checkout main && git pull
   git merge --ff-only staging
   git push origin main
   ```
   `--ff-only` makes git refuse if `main` has anything that `staging` does not, which is what you want. If it refuses, stop and work out why.
4. Check https://yatinc.us after a minute. In the Vercel dashboard, the newest Production deployment should say **Ready**.

Keep `main` and `staging` identical after every publish.

### Rolling back
- **Fastest:** Vercel dashboard → project `yatinc-website` → **Deployments** → open the last good Production deployment → **Instant Rollback** (or **Promote to Production**). This takes effect in seconds and does not change the code.
- **Then fix the code:** on `main`, run `git revert <bad-commit>`, push, and bring `staging` back in line. Do not force-push `main`.

---

## 4. Common tasks

### Change text, numbers or services
Edit `index.html`. The homepage numbers (25+ years, 20+ clients, 98% satisfaction, 20+ industries) are typed in by hand. Keep them true, and review them each year.

The **logo story** appears in two places on the home page (the "Read the story of our symbol" link under the logo in "Who we are", which leads to the "Why a beehive?" cards) and in `api/_lib/knowledge.md` (so the assistant can explain it). Change both together.

### Change the phone number, address or email
No phone number is published at the moment (the old one was personal and was removed on 2026-12-07). To add a business number later, add it in **all** of these places and search for the old value of anything you change with `git grep -n "<old value>"`:
- `index.html`: a new line in the contact section, and `"telephone"` in the structured data near the top;
- `privacy.html` (Contact us);
- `api/_lib/knowledge.md` (Contact details) and `design/chatbot/fact-sheet.md`;
- `api/chat.js` (`CONTACT_FALLBACK`), and `chat.js` (`LINKS` and a `tel:` link) if you want it clickable in chat;
- `test/run-tests.js` and `test/assistant-check.js`, which currently check that no phone number is given.
The address and email live in the same files.

### Add a page
1. Create the page and link `/styles.css` and the font preload, as `privacy.html` does.
2. Add a link to it from the footer of every page (home, solutions, the pages in `solutions/`, FAQ, privacy and 404).
3. Add its address to `sitemap.xml`.
4. Give it its own title, description, canonical link and share tags.
5. Publish through staging as in section 3. Then, in Search Console, you can use **URL Inspection → Request indexing**.

### Update the FAQ page
`/faq` (`faq.html`) repeats facts that also live elsewhere: the services, the small-business AI steps, the response time, the booking link and the logo story. When one of those changes, change it here, on its own page and in `api/_lib/knowledge.md` together. Only publish answers the owner has approved: prices, timelines, location and client details are left out on purpose, and `npm test` fails if the page mentions a phone link, a dollar amount, "free" or a guarantee. When you approve one of those answers, update that test in the same change.

### Change colors or fonts
Edit `styles.css`. The whole site uses one typeface (Inter), and colors are the variables at the top of that file. Check the home page and `/privacy` afterwards.

### Change the share image
The image must stay **1200×630**, ideally under 300 KB, and keep the name `og-image.png`. Its source is `design/og-image/og-image.html`: edit that, render it and shrink it by following [design/README.md](design/README.md). Platforms cache previews, so after publishing, use the Facebook Sharing Debugger (`developers.facebook.com/tools/debug`, **Scrape Again**) and the LinkedIn Post Inspector (`linkedin.com/post-inspector`).

### Update the statistics on the small business page
The three figures on `/solutions/ai-for-small-business` are published by the U.S. Census Bureau (Business Trends and Outlook Survey), not by YATI INC. Each shows its source link and "as of" date. Review them at least twice a year: open the Census link, find the latest figures, and change the numbers, dates and the "Last reviewed" date together. Do not mix in figures from other surveys (they measure "using AI" differently), and do not quote anyone else's numbers without checking the original page.

### Design assets and mockups
Everything used to design the site lives in `design/`: the share image source, the font comparison mockup, the superseded first share image, and reference screenshots of the home and privacy pages. It also records the design decisions (why Inter, the color list). When the design changes visibly, update the screenshots and the notes in `design/README.md` in the same change. The folder is excluded from publishing by `.vercelignore`, so nothing in it appears on the website.

### Update the privacy policy
Edit `privacy.html` and change the "Last updated" date. If the site starts using cookies, analytics, ads or a new outside service (the AI assistant already uses Anthropic and is covered), the policy must be updated **before** that goes live. Have a lawyer look at significant changes.

### The AI website assistant
The chat window answers visitor questions from `api/_lib/knowledge.md` and behaves as written in `api/_lib/instructions.md`. It can only chat. It can **propose** a lead, but nothing is emailed until the visitor presses Send on the card, and then it goes out through Web3Forms like the contact form.

- **Change what it says it knows** (a new service, a confirmed number, a price policy): edit `api/_lib/knowledge.md`, and change the website text in the same change so both agree. Facts waiting for approval sit inside `<!-- -->` at the bottom of that file. Remove the markers to publish one. After any change, run `npm test`, then publish through staging and ask it the questions in `design/chatbot/assistant-instructions.md` section 9 (the test plan).
- **Monthly check:** `npm run check:assistant` sends about 30 real questions (price, timeline, client names, guarantees, prompt-injection, identity, emergencies, Spanish, lead handoff) to `https://yatinc.us` and prints pass or FAIL for each. Use `npm run check:assistant -- <preview URL>` to test a change before it goes live (a protected preview needs `CHECK_COOKIE`, see the top of `test/assistant-check.js`). It uses the real model, so run it once, not repeatedly (the server allows 30 messages per visitor per hour). A FAIL means read the reply: wording varies, so either fix the instructions or loosen the rule in the script.
- **Never let it state** prices, timelines, client names or guarantees unless you add the approved answer to the knowledge file first.
- **Switch it off at once:** in Vercel, Settings, Environment Variables, add `CHAT_ENABLED` = `false` (Production) and redeploy. The window then tells visitors to email. Remove it to switch back on.
- **Spending:** every message costs a small amount. Set and watch the **monthly spend limit** in the Anthropic Console. When the limit is reached the assistant shows the contact fallback until the next month or until you raise it. Check usage monthly.
- **Replace the key** (leak, staff change): create a new key in the Anthropic Console, update `ANTHROPIC_API_KEY` in Vercel (mark it Sensitive, Production and Preview), redeploy, then delete the old key in the Console. Never put the key in the code, in a chat or in an email.
- **Check it is alive:** open `https://yatinc.us/api/chat`. It should show `{"status":"ok","enabled":true,"configured":true}`. `configured:false` means the key is missing in Vercel.
- **Model:** set in `api/chat.js` (`MODEL`, or the `CHAT_MODEL` setting in Vercel). Models are retired over time, so review it twice a year and run the test plan after any change.
- **Privacy:** the policy section "Our AI website assistant" must stay true. If the function starts storing or logging conversations, update it first.
- **Per-visitor limits:** the function limits each visitor per server instance. For a firm limit also add a Vercel Firewall rate-limit rule on `/api/chat` (Vercel, Firewall).

### Book a call link
The "Book a 30-minute call" button in the contact section and the assistant both use one Calendly page, `https://calendly.com/yatinc-info/30min` (event type "30 Minute Meeting", Google Meet, booked under the Calendly account for info@yatinc.us). To change it, search for `calendly.com` and update it in `index.html`, `chat.js` (`LINKS`), `api/_lib/knowledge.md`, `test/run-tests.js`, `test/assistant-check.js`, `faq.html` and `design/chatbot/fact-sheet.md`. The privacy policy names Calendly as a service provider; keep that while the link exists. If you turn the Calendly event off, remove the button and the knowledge line first, or visitors will land on an error page.

### Contact form
- The "Prefer to chat? Ask Yati (AI)" button beside the form opens the chat window. Any element with the attribute `data-open-chat` does the same (`chat.js` shows it only when the chat works, so visitors without JavaScript never see a dead button).
- It posts to Web3Forms and emails each message to the address registered with the access key. The key is `ACCESS_KEY` in the script at the bottom of `index.html`. It is meant to be public.
- **Test it** after any change to the form: submit a message on staging and confirm it arrives.
- **Replace the key** (for example if messages stop arriving): get the new key from the Web3Forms dashboard, change `ACCESS_KEY`, publish through staging.
- Spam is limited by a hidden honeypot field. If spam grows, enable Web3Forms' extra protection in its dashboard.

### Footer year
It updates itself. Nothing to do.

---

## 5. Domains and DNS

### Domains

| Domain | Registrar | Expires | Behaviour |
|---|---|---|---|
| `yatinc.us` | GoDaddy | 2029-10-07 | The site |
| `www.yatinc.us` | | | Redirects (308) to `yatinc.us` |
| `staging.yatinc.us` | | | Test site, bound to the `staging` branch |
| `yatiinc.com` (two i's) | GoDaddy | 2029-02-06 | Redirects (308) to `yatinc.us` |
| `www.yatiinc.com` | | | Redirects (308) to `yatinc.us` |

All domains are attached to the Vercel project (**Settings → Domains**). The registry locks (transfer, update, delete) are on.

### Where DNS is managed
- **`yatinc.us`: Cloudflare.** The nameservers at GoDaddy are `pat.ns.cloudflare.com` and `ridge.ns.cloudflare.com`. Make every DNS change in Cloudflare. Changes in GoDaddy's DNS page do nothing for this domain.
- **`yatiinc.com`: GoDaddy.** Its nameservers are GoDaddy's own. It needs only two A records and a `www` CNAME pointing at Vercel.

### Records for `yatinc.us` (source of truth is Cloudflare; checked 2026-12-07)

| Name | Type | Value | Proxy |
|---|---|---|---|
| `@` | A | `216.198.79.1` and `64.29.17.1` | **DNS only** |
| `www` | CNAME | `9556fadd74d71d2b.vercel-dns-017.com` | **DNS only** |
| `staging` | CNAME | `9556fadd74d71d2b.vercel-dns-017.com` | **DNS only** |
| `@` | MX | `mx1-us1.ppe-hosted.com` (10), `mx2-us1.ppe-hosted.com` (20) | DNS only |
| `@` | TXT | SPF: `v=spf1 a:dispatch-us.ppe-hosted.com include:secureserver.net include:spf.protection.outlook.com -all` | DNS only |
| `_dmarc` | TXT | `v=DMARC1; p=none; rua=mailto:info@yatinc.us` | DNS only |
| `@` | TXT | `google-site-verification=2NJWDiky…` (Search Console, first record) | DNS only |
| `@` | TXT | `google-site-verification=cePGNP9g…` (Search Console, second record, seen in DNS on 2026-12-14) | DNS only |
| `@` | TXT | `NETORGFT…onmicrosoft.com` (Microsoft 365 verification) | DNS only |
| `autodiscover`, `lyncdiscover`, `msoid`, `sip`, `email` | CNAME | Microsoft / GoDaddy mail hosts | **DNS only** |
| `_sipfederationtls._tcp`, `_sip._tls` | SRV | Microsoft Teams / Skype hosts | DNS only |

Keep the verification TXT records. Removing them breaks Search Console and Microsoft 365.

If Vercel shows different recommended values under **Settings → Domains**, follow Vercel and update this table.

### DNSSEC
DNSSEC is on for `yatinc.us`. Cloudflare signs the zone, and a matching DS record is saved at GoDaddy (key tag 2371, algorithm 13, digest type 2).
- To **turn it off or move DNS elsewhere**: remove the DS record at GoDaddy first, wait for it to clear (an hour or more), and only then change Cloudflare or the nameservers. Doing it in the wrong order makes the domain fail to resolve for many people.
- If the Cloudflare key is ever reset, the DS record at GoDaddy must be replaced with the new one.

### Moving DNS
Before changing nameservers, export the whole zone (Cloudflare **DNS → Records → Export**, or screenshot GoDaddy) and copy every record, especially MX, SPF, DMARC and the Microsoft records. Moving nameservers without them stops email.

---

## 6. Email

- **Inbound.** Mail to the domain goes to Proofpoint (the MX records) and is delivered to the Microsoft 365 tenant. `info@yatinc.us` is an **alias** for a real mailbox, so it cannot send mail itself unless "Send As" is set up in Microsoft 365.
- **SPF** lists Proofpoint, GoDaddy and Microsoft. There must be **only one** SPF record. To add another sender, add an `include:` to the existing line.
- **DMARC** is set to `p=none` (monitor only, blocks nothing). Reports go to `info@yatinc.us`. After a few weeks of clean reports, tighten it: `p=quarantine`, then later `p=reject`.
- **DKIM.** Not set up yet. If you want signed mail from Microsoft 365, enable DKIM in the Microsoft 365 admin center and add the two CNAME records it gives you (`selector1._domainkey` and `selector2._domainkey`) in Cloudflare.
- **Test outbound mail:** send from the real mailbox to a Gmail address, open the message, choose ⋮ → **Show original**, and confirm `SPF: PASS` and `DMARC: PASS`.

---

## 7. Health checks

### Monthly (5 minutes)
- [ ] https://yatinc.us loads, and `/privacy` loads.
- [ ] Vercel: newest Production deployment is **Ready**, no failed builds.
- [ ] Send a test message through the contact form and confirm it arrives.
- [ ] Send an email to `info@yatinc.us` from an outside account and confirm it arrives.
- [ ] Cloudflare: `yatinc.us` shows **Active**, and DNSSEC shows **Active**.
- [ ] Search Console: no new errors under **Pages**.
- [ ] Run `npm run check:assistant` (about 30 real questions, a few cents). Read any FAIL reply. See the assistant section in section 4.
- [ ] Open a made-up address such as `https://yatinc.us/nope` and confirm the friendly 404 page shows.

### One-time setup: automatic alerts and a safety lock

**Uptime alert (free, about 5 minutes).** The monthly list above only catches a problem once a month. A free monitor such as UptimeRobot checks every 5 minutes and emails you.
1. Create a free account (use an inbox that is read daily, for example `info@yatinc.us`).
2. Add a monitor, type **HTTP(s)**, URL `https://yatinc.us`, interval 5 minutes. This catches the whole site being down.
3. Add a second monitor, type **Keyword**, URL `https://yatinc.us/api/chat`, keyword `"status":"ok"`, alert when the keyword does **not** exist. This catches the assistant function failing. It does not call the AI, so it costs nothing, and it does not prove the AI key still works: the monthly `npm run check:assistant` does that.
4. Set the alert contact to email, and test it once by pausing and resuming a monitor.
When an alert fires, follow section 8 (Troubleshooting).

**Protect `main` (one minute, GitHub).** This stops an accidental force-push or deletion of the live branch. Normal merges still work, so the staging-to-main steps in section 3 do not change. In GitHub open the repository, **Settings**, **Rules**, **Rulesets**, **New branch ruleset**: name `protect-main`, Enforcement **Active**, Target branches **Include default branch**, tick **Restrict deletions** and **Block force pushes**, then **Create**. If you ever need to rewrite history on purpose, set the ruleset to Disabled first, then back to Active. (Status on 2026-12-08: not yet set; it must be done in the GitHub web page because this session's access cannot change repository settings.)

### Before making the GitHub repository private
Do these in order. The Vercel team is on **Pro** (checked 2026-12-31), so a private repository is allowed, but **deployments can stop** if the first two steps are skipped.

Why: for a private repository Vercel only deploys a commit when its **author** is a member of the Vercel team ([Vercel docs](https://vercel.com/docs/git#deploying-private-git-repositories)). Commits made by Claude are authored as `Claude <noreply@anthropic.com>`, which is not a team member.

1. In Vercel, team **Settings → Members → Collaboration**, choose **Manual Approval**. With Auto Approval, a new commit author who has a Vercel account can be added as a paid seat without asking.
2. Decide whose name goes on commits: an email that is verified on the YATIINC GitHub account, with that GitHub account connected to the Vercel login. GitHub's private `...@users.noreply.github.com` address (GitHub **Settings → Emails**) keeps your real email out of the history. Tell Claude to use it for commits.
3. In GitHub: repository **Settings → General → Danger Zone → Change visibility → Private**.
4. Test at once: push a small change to a working branch and check that Vercel builds a preview. If it does not, set the repository back to public while you sort it out. The live site stays up either way, because it does not redeploy by itself.
5. The `protect-main` ruleset is only enforced on private repositories with a paid GitHub plan (Pro or higher). On the free plan, `main` loses that protection.

Going private hides the old commits from new visitors. It does not recall copies somebody has already made.

### Quarterly
- [ ] Check domain auto-renew and expiry dates in GoDaddy (section 10).
- [ ] Review who has access to each account (section 2).
- [ ] Re-read the privacy policy against what the site really does.
- [ ] Check the homepage numbers are still true.
- [ ] Read DMARC reports; if clean, move toward `p=quarantine`.

### Quick commands
These work on macOS and Linux (`dig` is built in on macOS).
```bash
# Site and redirects
curl -sI https://yatinc.us | head -3
curl -sI https://www.yatinc.us | grep -i location       # expect https://yatinc.us/
curl -sI https://yatiinc.com  | grep -i location        # expect https://yatinc.us/

# Nameservers and records
dig +short NS yatinc.us                  # expect pat / ridge .ns.cloudflare.com
dig +short MX yatinc.us
dig +short TXT yatinc.us                 # SPF, Google, Microsoft records
dig +short TXT _dmarc.yatinc.us

# DNSSEC: look for the "ad" flag in the header line
dig +dnssec yatinc.us @1.1.1.1 | grep flags
```

---

## 8. Troubleshooting

**The site is down or shows an error**
1. Vercel dashboard: is the latest Production deployment **Ready**? If it failed, roll back (section 3).
2. Run `dig +short A yatinc.us`. Expect `216.198.79.1` and `64.29.17.1`. If not, check Cloudflare for a deleted or changed record.
3. In Cloudflare, make sure the Vercel records are **DNS only** (grey cloud). A proxied (orange) record can cause redirect loops or certificate errors.
4. In Vercel **Settings → Domains**, check that `yatinc.us` shows a valid configuration.

**A domain does not resolve at all (yatinc.us)**
- Suspect DNSSEC. If the DS record at GoDaddy does not match Cloudflare's current key, validating resolvers fail the whole domain. Compare the DS values in Cloudflare (**DNS → Settings → DNSSEC**) with GoDaddy. In an emergency, remove the DS record at GoDaddy.

**`yatiinc.com` does not redirect**
- It must use GoDaddy's nameservers, with A records `216.198.79.1` and `64.29.17.1` and `www` CNAME `9556fadd74d71d2b.vercel-dns-017.com`. If its nameservers were changed to Cloudflare without a zone there, it stops resolving.

**Email to the domain bounces or does not arrive**
1. Check MX records (`dig +short MX yatinc.us`): expect the two `ppe-hosted.com` hosts.
2. Check Proofpoint quarantine and the Junk folder.
3. Check no second SPF record was added, and the one record is intact.
4. If a DNS change was made recently, undo it first and investigate after.

**Mail from the domain lands in spam**
- Test with ⋮ → **Show original** (section 6). If SPF fails, the sending service is missing from the SPF record. If it passes, consider setting up DKIM.

**The contact form says it did not send**
1. Try again, then email `info@yatinc.us` directly if urgent.
2. Check the Web3Forms dashboard for the key's status and limits.
3. Open the browser console on the page for errors, and check the key (`ACCESS_KEY` in `index.html`) is unchanged.

**Staging shows a Vercel login page**
- Expected. It is protected on purpose, so only team members see test changes.

**Share preview shows an old image or text**
- Platforms cache. Use the Facebook Sharing Debugger **Scrape Again** and the LinkedIn Post Inspector. Wait and retry for other apps.

**A page shows the wrong font or no styles**
- Check `/styles.css` and `/fonts/inter-latin.woff2` return 200 on the site. They must stay at those paths.

---

## 9. Things not to do

- **Do not turn on the Cloudflare proxy** (orange cloud) for the Vercel records without a plan. Set SSL/TLS mode to Full (strict) first, and test.
- **Do not turn DNSSEC off in Cloudflare** while the DS record is still at GoDaddy. Remove the DS first.
- **Do not add a second SPF record.** Two SPF records make SPF fail. Edit the existing one.
- **Do not change nameservers** without copying every record first, especially the mail records.
- **Do not delete the verification TXT records** (Google, Microsoft).
- **Do not push straight to `main`** and do not force-push either branch.
- **Do not put passwords or secret keys in this repository.** The Web3Forms access key is the one exception, because it is public by design.
- **Do not add analytics, cookies or ad scripts** without updating the privacy policy first.

---

## 10. Renewals and reviews

| Item | When | Notes |
|---|---|---|
| `yatinc.us` registration | Expires 2029-10-07 | GoDaddy; turn on auto-renew and keep the card current |
| `yatiinc.com` registration | Expires 2029-02-06 | GoDaddy; same |
| Vercel plan | Check billing yearly | A lapsed plan can pause deployments |
| Privacy policy | Review yearly, and on any change | Update the "Last updated" date |
| DMARC | Review every quarter | Move from `none` toward `quarantine` |
| Account access | Review every quarter | See section 2 |
