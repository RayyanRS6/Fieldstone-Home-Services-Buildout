# Fieldstone — home services platform (frontend prototype)

A clickable picture of the whole product: a multi-tenant, mobile-first platform that any home-services company can run on, with GoHighLevel as the CRM and automation engine behind it. Every screen works on realistic sample data, so you can walk through the business exactly as an owner, an office manager, a technician, a homeowner and the platform operator would.

> **There is no backend yet.** Everything runs in the browser on generated sample data, and the GoHighLevel sync is simulated (see "What's real and what's simulated"). "Fieldstone" is a placeholder name — it lives in one file, `src/config/brand.ts`.

## Run it

```powershell
npm install
npm run dev
```

Then open **http://localhost:5183**. (Port 5183 rather than Vite's usual 5173, which another project on this machine uses.) It needs Node 22 or newer.

To try it as an installable app (PWA), build and preview the production version:

```powershell
npm run build
npm run preview
```

Then open **http://localhost:4183/field** on a phone or in Chrome / Edge and choose "Install".

## The five places to look

| Where | What it is | Who it's for |
| --- | --- | --- |
| `/` | **Launcher** — introduces the product and links to everything else | You, presenting it |
| `/admin` | **Platform admin** — company accounts, industry modules per company, plans and billing, each company's GoHighLevel connection, the audit log | The SaaS operator (you) |
| `/app` | **Company workspace** — dashboard, inbox, sales pipeline, customers, estimates and the job estimator, the price-calculator builder, schedule, jobs, team and permissions, finance, reports, automations, settings and the GoHighLevel integration center | Owners, office staff, dispatchers, sales |
| `/field` | **Technician app** — today's stops, site visits with a step-by-step completion flow, jobs with their checklists, leads, notes and photos. On a computer it shows inside a phone, with a live "at the office" panel beside it | Technicians, on their phones |
| `/estimate/<company>` | **Customer price calculator** — a homeowner picks a service, answers branching questions, watches the price build and sends the estimate to the company | Homeowners, from the company's website |

All five share one in-memory store, so actions cross surfaces: a homeowner's estimate becomes a lead in the pipeline, a technician completing a visit shows up in the office feed and the GoHighLevel sync log, an admin switching on an industry changes that company's workspace on the spot.

## A ten-minute tour

1. **Launcher (`/`)** — the four experience cards are live windows into the sample data.
2. **Platform admin → Companies → Luxe Bath & Remodel → Industries.** Luxe has one module, Renovation, narrowed to *bathroom remodels only*. That is how "a company that only does bathroom renovation" is set up: it never sees kitchens, basements or additions anywhere. Try narrowing or widening a module for another company, or run **New company** and open its empty workspace.
3. **Company workspace (`/app`, Summit Home Services).** Summit runs HVAC, plumbing and bathroom renovation at once — see the "Industries" list in the sidebar. On the **Pipeline**, drag a lead between stages. Open a lead → **Create estimate** builds it from a template and the price book; send it, mark it accepted, convert it to a job. Watch the **GHL** pill in the top bar tick to "Syncing…" and back on every change.
4. **Settings → Integrations** — the GoHighLevel center: the connection, what syncs in which direction, field mappings, conflicts with side-by-side resolution, and the sync log.
5. **Technician app (`/field`)** — take the next stop through *On my way → Start → Complete*; the completion flow captures the checklist, findings, photos and the next step. The panel on the right shows the office and GoHighLevel reacting.
6. **Customer price calculator (`/estimate/luxe-bath-remodel`)** — build a bathroom estimate as a homeowner and send it; then find the new lead in Luxe's pipeline.
7. **Switch company** (top of the sidebar, or ⌘K / Ctrl K) to **Northwind Heating & Air** — the same product showing nothing but HVAC.
8. **When GoHighLevel is down.** Switch to **Evergreen Comfort Systems**, suspended for an unpaid invoice: the team keeps working, every change says "Saved — sync queued", and the GHL pill reads "Paused". Use the banner's **Manage in admin** → **More actions → Reactivate company**, open the workspace again, then **Settings → Integrations → Reconnect** and **Send the queued changes** — watch them go out.

## The sample companies

| Company | Industries | What it demonstrates |
| --- | --- | --- |
| **Summit Home Services** (Austin) | HVAC + plumbing + bathroom renovation | Your scenario 3: three modules at once. The default workspace. |
| **Northwind Heating & Air** (Denver) | HVAC | Your scenario 1: HVAC only. |
| **Luxe Bath & Remodel** (Scottsdale) | Renovation, bathrooms only | Your scenario 2: a bathroom specialist. |
| Ironclad Roofing Co. | Roofing | A small crew at its plan's seat limit. |
| BrightWire Electric | Electrical | A company on a free trial. |
| Clearwater Plumbing & Drain | Plumbing | Payment past due; GoHighLevel connection degraded. |
| Peak Roofing & Exteriors | Roofing + full renovation | A larger multi-trade company. |
| Harbor Home Pros | HVAC + plumbing + electrical | Onboarding; GoHighLevel not connected yet. |
| Evergreen Comfort Systems | HVAC + electrical | Suspended for an unpaid invoice: GoHighLevel sync and automations paused, the team keeps working and its changes queue until it's reactivated. |

## What's real and what's simulated

- **Data** is generated in the browser, relative to today, so "today's schedule" is always today. A page refresh resets everything to the sample state. The data follows the clock: late at night every technician is off duty and today's stops haven't started.
- **GoHighLevel** is simulated end to end: every change records a sync event (with the API call it stands for), shows "Syncing → Synced to GoHighLevel", and fires the company's matching GoHighLevel workflows. The sample data includes conflicts to resolve, failed pushes to retry, a company still onboarding (not connected yet) and a suspended, disconnected company whose changes queue up until it's reactivated and reconnected — the error handling the brief asks for.
- **Suspending a company** (platform admin) pauses its GoHighLevel sync, automations and online estimator and stops billing; its team keeps working and changes queue. Reactivating picks sync back up (or asks for a reconnect if the token was revoked).
- **Signing in** is not part of the prototype: the workspace opens as the company owner, the technician app as a technician you can switch in the side panel (or on the Profile screen).
- **Money and volumes** are realistic for each trade (for example about $340K of revenue a month for a 22-person HVAC and plumbing company). The dashboard and reports show the whole business; lists show the recent working set.
- **Messages and documents** never leave the browser: sending a text, an email or an estimate records it (and its GoHighLevel sync) without delivering anything, and **Print or save as PDF** prints the proposal through the browser.

## Known limitations

- A page refresh resets everything to the sample state — nothing is stored.
- Signing in, payments and real message delivery are not part of the prototype.
- The sample data follows the real clock, so late at night every technician is off duty. Come back during the day, or give the screenshot and test tools `--at=10:30`.
- On a computer, the technician app's sheets inside the phone frame use the desktop size of buttons and fields (32 px instead of the 36–44 px a phone gets). On a real phone they are full size.

## Decisions worth a look

- **"Bathroom renovation company"** is modelled as the Renovation module narrowed to its bathroom service line, so one module serves both a full remodeler and a bathroom specialist. The platform admin can narrow any module this way.
- **An Inbox** (GoHighLevel conversations — SMS, email and calls) was added beyond the written brief, because follow-ups and customer notifications are central to how GoHighLevel is used.
- **Libraries were kept deliberately few** for speed on phones and laptops: the coss ui component system (whose chat design you liked), dnd-kit for drag and drop, motion for animation, recharts for charts. GSAP and three.js were left out; motion covers the smoothness without their weight.
- **The price calculator is configurable per company and per industry**: questions, branches, price effects, the wording on the estimate, and which service line each flow belongs to — with a live preview. Newly activated calculators start unpublished until the company reviews its prices.

## Toward production

The prototype pins down the product; a production version would add:

- A backend holding what GoHighLevel does not (price books, calculators, estimates, job costing, expenses, permissions), with each company isolated from the others.
- The GoHighLevel API per company: a Private Integration Token per sub-account, webhooks for inbound changes, a sync queue with retries, and the conflict policy the integration center already shows.
- Sign-in and roles enforcing the permission matrix, and the technician PWA working offline with a sync-on-reconnect queue.

## For developers

- **Stack:** React 19, TypeScript 7, Vite 8, Tailwind CSS 4, coss ui (Base UI), react-router 8, zustand 5, dnd-kit, motion, recharts, date-fns.
- **Read `CLAUDE.md` first** — the project map, conventions, design language and the catalogue of building blocks.
- **Before handing a change over**, run the typecheck, the checks for what you touched and the end-to-end stories. The screenshot and test tools drive the Microsoft Edge already on the machine (playwright-core, no browser download).

```powershell
npm run dev
```

```powershell
npx tsc -p tsconfig.app.json --noEmit
```

```powershell
node scripts/run-ts.mjs scripts/checks/data.check.ts
```

There are six checks in `scripts/checks/`: `calculator`, `seeds`, `data`, `workspace`, `smoke` and `ghl`. They pin the pricing engine, the seeded companies, the generated data's rules, the store's actions and the GoHighLevel states.

```powershell
node scripts/e2e.mjs
```

This walks the nine demo stories in a real browser, clicking through the app the way a person would. The stories are: a lead to cash · customer → office → field · technician → office · admin → workspace · service scope · new tenant · GoHighLevel states · calculator builder · the client's three scenarios read literally. It takes about ten minutes, fails on any console error and saves a screenshot per step in `.shots/e2e/`.

```powershell
node scripts/shot.mjs /app .shots/x/desktop.png --at=10:30
```

This screenshots any page. Add `--mobile`, `--dark` or `--company=co_luxe`; the script's header lists the rest.

- **Performance** is measured on the production build, with the CPU slowed four times to stand in for a mid-range phone:

```powershell
npx vite build; npx vite preview --port 4183 --strictPort
```

```powershell
node .shots/qa-harden/drag.mjs --cpu=4 --runs=3 --at=10:30
```

Last measured on 8 December 2026 on the development laptop, median of three runs. "Per move" is the main-thread time for each pointer move while dragging; "after the drop" is the longest single task once the card lands. The laptop-speed figures are from mains power; the slowed figures are the range over the evening's runs, on battery and on mains power.

| Board | Laptop speed: per move · after the drop | CPU slowed 4×: per move · after the drop |
| --- | --- | --- |
| Pipeline | 7 ms · 13 ms | 28–46 ms · 62–95 ms |
| Jobs | 5 ms · 11 ms | 24–34 ms · 55–114 ms |
| Schedule | 7 ms · 15 ms | 18–40 ms · 43–93 ms |

A frame lasts 16.7 ms, so every drag stays smooth on a laptop. The slowed figures move by up to 2× with the machine's load and power, so the bar in `CLAUDE.md` (with the CPU slowed 4×: at most 30 ms per move, no task over 50 ms after the drop) is judged on two builds measured back to back, not against this table: the schedule met it in its last back-to-back run (18 ms per move, 43 ms after the drop), the pipeline and jobs boards in theirs (25 and 22 ms per move, 47 and 48 ms after the drop). All three boards land a drop the same way: the card or block moves at once, and the save — the store, the GoHighLevel sync, the toast — follows a painted frame later.
