/**
 * Checks for the seeded GoHighLevel sync logs and for the workspace a company
 * gets the moment the platform admin creates it.
 *
 *   node scripts/run-ts.mjs scripts/checks/workspace.check.ts
 *
 * 1. Sync logs (src/data/gen/timeline.ts). The workspace header counts failed
 *    events and open conflicts as "N need review", so each seeded company's log
 *    is held to its story: a live connection failed exactly `ghl.errors24h`
 *    times, all within the last 24 hours, has one open conflict (a degraded one
 *    three) and one change retrying; a disconnected one queues every change
 *    since the cut; one that never connected has no log. Every conflict is a
 *    real clash over a record that exists in the workspace, and no entry names a
 *    customer or an estimate before it existed. Checked at the real now, and
 *    everything that does not depend on the hour at other moments too.
 * 2. Empty workspaces (src/data/empty-workspace.ts) for made-up companies: the
 *    owner alone, the company's own scoped catalog, workflows switched off,
 *    zeroed analytics, one welcome. Then a made-up company is registered in the
 *    store and the real actions run against its empty workspace.
 *
 * Prints a summary, then throws (exit 1) if any check fails.
 */
import { addDays, endOfMonth, format, set, startOfDay, startOfMonth, subDays, subMonths } from "date-fns";
import { GHL_SCOPES, SEED_COMPANIES } from "@/data/companies";
import { createEmptyWorkspace } from "@/data/empty-workspace";
import { buildTrades } from "@/data/gen/catalog";
import { metroFor } from "@/data/gen/geo";
import { generateWorkspace, generateWorkspaceAt } from "@/data/generate";
import { MODULE_BY_ID } from "@/data/modules";
import { DEFAULT_ROLE_PERMISSIONS } from "@/data/permissions";
import { PIPELINE_STAGES, STAGE_BY_ID } from "@/data/pipeline";
import { catalogFor, calcServiceInScope, priceBookItemInScope, templateInScope } from "@/lib/catalog";
import { estimateTotals } from "@/lib/estimate";
import { initials, money } from "@/lib/format";
import type { AutomationTriggerType, Company, GhlConnection, SyncEvent, TeamRole, WorkspaceData } from "@/types";

/* ── Tiny harness ──────────────────────────────────────────────────────── */

/** message → how many times it failed. Repeated failures of the same kind are counted, not listed. */
const failures = new Map<string, number>();
let checks = 0;

function expect(ok: boolean, message: string): void {
  checks += 1;
  if (!ok) failures.set(message, (failures.get(message) ?? 0) + 1);
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const ms = (iso: string): number => Date.parse(iso);
const isUnique = (values: readonly string[]): boolean => new Set(values).size === values.length;
const sameSet = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && isUnique(a) && b.every((value) => a.includes(value));
/** "$12,480" → 12480 */
const dollars = (text: string): number => Number(text.replace(/[^0-9]/g, ""));
/** How the log writes a start time: "Mon, Dec 7 · 8:00 AM". */
const stamp = (time: number): string => `${format(time, "EEE, MMM d")} · ${format(time, "h:mm a")}`;
const STAMP = /^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2} · \d{1,2}:\d{2} [AP]M$/;

function table(rows: string[][]): string {
  const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => row[column].length)));
  return rows.map((row) => `  ${row.map((cell, column) => cell.padEnd(widths[column])).join("  ").trimEnd()}`).join("\n");
}

const TRIGGERS: AutomationTriggerType[] = [
  "lead_created",
  "lead_stage_changed",
  "appointment_booked",
  "appointment_reminder",
  "site_visit_completed",
  "estimate_sent",
  "estimate_not_viewed",
  "estimate_accepted",
  "job_scheduled",
  "job_status_changed",
  "job_completed",
  "invoice_overdue",
];
const CONFLICT_FIELDS = ["Phone", "Start time", "Opportunity value", "Pipeline stage"];
/** Summaries of the filler the log writes itself between recorded happenings (`background` in timeline.ts). */
const FILLER = [
  /'s email updated in GoHighLevel$/,
  /'s details updated$/,
  /^Tag “[^”]+” added to /,
  /'s opportunity updated in GoHighLevel$/,
  / confirmed an upcoming appointment$/,
  /^Delivery receipt for the last text to /,
  /^Call note added to .+ in GoHighLevel$/,
  / synced to the opportunity$/,
];
/** Recorded happenings the log mirrors that are dated before the record they name: reported, for their generator to fix. */
const mirroredAnachronisms: string[] = [];

interface Moment {
  label: string;
  now: Date;
  /** The real current moment: connection timestamps and error counts on the seeded companies line up with it. */
  live: boolean;
}

/* ── 1. Sync logs ──────────────────────────────────────────────────────── */

/** One conflict: a field changed to two values, both sides dated, about a record in the workspace. */
function checkConflict(event: SyncEvent, ws: WorkspaceData, now: number, at: (message: string) => string): void {
  const c = event.conflict;
  const id = event.id;
  if (!c) {
    expect(false, at(`${id}: a conflict carries its payload`));
    return;
  }
  expect(CONFLICT_FIELDS.includes(c.field) && c.appValue !== c.ghlValue && c.resolved === undefined, at(`${id}: one field, two different values, unresolved`));
  expect(ms(c.ghlUpdatedAt) < ms(c.appUpdatedAt) && ms(c.appUpdatedAt) <= ms(event.at), at(`${id}: GoHighLevel changed first and the app's push ran into it`));
  expect(new Date(c.ghlUpdatedAt).getHours() >= 7 && new Date(c.appUpdatedAt).getHours() >= 7, at(`${id}: both edits were made during waking hours`));
  expect(event.direction === "push" && event.action === "Conflict detected" && /^PUT \/\S+ · 409$/.test(event.detail), at(`${id}: detected on push, as a 409 from the record's endpoint`));
  const customer = ws.customers.find((cu) => event.summary.includes(cu.name));
  expect(customer !== undefined && event.summary.includes("GoHighLevel"), at(`${id}: the summary names the customer and both systems`));
  if (!customer) return;
  // The record the push went to, when the endpoint carries its GoHighLevel id.
  const endpoint = (path: string): boolean => event.detail.includes(`${path} `);

  switch (c.field) {
    case "Phone": {
      const owner = ws.customers.find((cu) => endpoint(`/contacts/${cu.ghlContactId}`));
      expect(event.entity === "contact" && owner === customer && owner.phone === c.appValue, at(`${id}: the app's side is the phone number on the customer's record`));
      expect(
        /^\(\d{3}\) 555-01\d{2}$/.test(c.ghlValue) && c.ghlValue.slice(0, 5) === c.appValue.slice(0, 5) && !ws.customers.some((cu) => cu.phone === c.ghlValue),
        at(`${id}: GoHighLevel's number is another fictional line in the same area code that nobody else has`),
      );
      break;
    }
    case "Start time": {
      const visit = ws.appointments.find((a) => endpoint(`/calendars/events/appointments/${a.ghlAppointmentId}`));
      expect(
        event.entity === "appointment" && visit !== undefined && visit.customerId === customer.id && visit.type !== "job" && ms(visit.start) > now && stamp(ms(visit.start)) === c.appValue,
        at(`${id}: the app's side is the start of an upcoming visit on the calendar`),
      );
      expect(STAMP.test(c.ghlValue) && event.summary.startsWith(visit?.title ?? "?"), at(`${id}: GoHighLevel's side is another start time, and the summary names the visit`));
      break;
    }
    case "Opportunity value": {
      const estimate = ws.estimates.find((e) => event.summary.includes(`estimate ${e.number} `));
      const lead = ws.leads.find((l) => l.id === estimate?.leadId);
      expect(
        estimate !== undefined &&
          estimate.customerId === customer.id &&
          (estimate.status === "sent" || estimate.status === "viewed") &&
          (lead?.stage === "estimate_sent" || lead?.stage === "negotiation"),
        at(`${id}: the summary names an open estimate of the customer's, on a lead still being decided`),
      );
      if (estimate && lead) {
        expect(money(Math.round(estimateTotals(estimate).total)) === c.appValue && money(lead.value) === c.appValue, at(`${id}: the app's side is the estimate total, which is the lead's value`));
        expect(event.entity === "opportunity" && endpoint(`/opportunities/${lead.ghlOpportunityId}`), at(`${id}: the push went to the lead's opportunity`));
        expect(
          !ws.syncEvents.some((e) => e.status === "success" && e.action === "Estimate sent" && e.summary === `Estimate ${estimate.number} sent to ${customer.name}`),
          at(`${id}: the send it stands for is not also logged as synced`),
        );
      }
      expect(dollars(c.ghlValue) < dollars(c.appValue) && dollars(c.ghlValue) >= dollars(c.appValue) * 0.9, at(`${id}: GoHighLevel's value is a little under the estimate`));
      break;
    }
    case "Pipeline stage": {
      const lead = ws.leads.find((l) => endpoint(`/opportunities/${l.ghlOpportunityId}`));
      expect(
        event.entity === "opportunity" && lead !== undefined && lead.customerId === customer.id && STAGE_BY_ID[lead.stage].name === c.appValue,
        at(`${id}: the app's side is the lead's stage`),
      );
      expect(PIPELINE_STAGES.some((stage) => stage.ghlStageName === c.ghlValue), at(`${id}: GoHighLevel's side is one of its pipeline stages`));
      expect(
        !ws.syncEvents.some((e) => e.status === "success" && e.action === "Stage updated" && e.detail === `PUT /opportunities/${lead?.ghlOpportunityId} · 200`),
        at(`${id}: the stage move it stands for is not also logged as synced`),
      );
      break;
    }
  }
}

function checkSyncLog(company: Company, ws: WorkspaceData, moment: Moment): void {
  const at = (message: string): string => `${company.id} @ ${moment.label}: ${message}`;
  const now = moment.now.getTime();
  const status = company.ghl.status;
  const events = ws.syncEvents;
  const of = (s: SyncEvent["status"]): SyncEvent[] => events.filter((e) => e.status === s);
  const failed = of("failed");
  const open = of("conflict").filter((e) => !e.conflict?.resolved);

  expect(isUnique(events.map((e) => e.id)) && events.every((e) => e.companyId === company.id), at("sync event ids are unique and the company's"));
  expect(events.every((e, i) => i === 0 || e.at <= events[i - 1].at), at("sync events are newest first"));
  expect(events.every((e) => ms(e.at) <= now && e.summary.length > 8 && / · \w+$/.test(e.detail)), at("sync events are past, summarised and endpoint-like"));
  expect(events.every((e) => (e.status === "failed" || e.status === "retrying") === (e.error !== undefined)), at("failed and retrying events, and only they, explain themselves"));

  // Every entry is about something that already existed at its minute: a customer who signed up later, or an
  // estimate written later, is the first thing an operations manager clicking through would catch. What the log
  // writes itself must hold to that; a recorded happening it only mirrors is reported, for its own generator to fix.
  const anachronisms = events.flatMap((e) => {
    const who = ws.customers.filter((cu) => e.summary.includes(cu.name)).sort((a, b) => b.name.length - a.name.length)[0];
    const number = /\bEST-\d+\b/.exec(e.summary)?.[0];
    const estimate = number ? ws.estimates.find((x) => x.number === number) : undefined;
    const entry = `${e.id} “${e.action} — ${e.summary}”`;
    const own = (e.status !== "success" && !e.detail.endsWith("· queued")) || FILLER.some((pattern) => pattern.test(e.summary));
    return [
      ...(who && ms(e.at) < ms(who.createdAt) - MINUTE ? [{ own, text: `${entry} comes before ${who.name} was a customer` }] : []),
      ...(number && (!estimate || ms(e.at) < ms(estimate.createdAt) - MINUTE) ? [{ own, text: `${entry} comes before ${number} was written` }] : []),
    ];
  });
  const written = anachronisms.filter((a) => a.own);
  expect(written.length === 0, at(`entries the log writes itself only name customers and estimates that existed by then (${written.length}; first: ${written[0]?.text ?? "—"})`));
  for (const mirrored of anachronisms.filter((a) => !a.own)) mirroredAnachronisms.push(at(mirrored.text));
  // Natural bursts (a new lead: contact, opportunity and its workflow) share a minute; nothing piles up beyond that.
  const perMinute = new Map<string, number>();
  for (const e of events) perMinute.set(e.at.slice(0, 16), (perMinute.get(e.at.slice(0, 16)) ?? 0) + 1);
  const busiest = Math.max(0, ...perMinute.values());
  expect(busiest <= 4, at(`no more than four entries share a minute (${busiest})`));

  if (status === "pending") {
    expect(events.length === 0, at("a company that never connected has no sync log"));
    return;
  }
  if (status === "disconnected") {
    const cut = ms(company.ghl.lastSyncAt ?? "");
    const synced = of("success");
    const queued = failed.filter((e) => e.detail.endsWith("· queued"));
    const officeMinute = (iso: string): boolean => {
      const minute = new Date(iso).getHours() * 60 + new Date(iso).getMinutes();
      return minute >= 7 * 60 + 10 && minute <= 18 * 60 + 20;
    };
    expect(synced.length > 0 && synced.every((e) => ms(e.at) <= cut), at("successes stop at the disconnect"));
    expect(synced.every((e) => officeMinute(e.at)), at("the traffic before the cut ran in office hours"));
    expect(queued.length > 0 && queued.every((e) => ms(e.at) > cut && e.direction === "push"), at("changes since the disconnect are queued"));
    // Every day since the cut has its queued changes, not only the last two.
    if (now - cut > 7 * DAY) expect(queued.length > 0 && now - ms(queued[queued.length - 1].at) > 5 * DAY, at("the queue reaches back over the days since the cut"));
    expect(events[0]?.status === "failed", at("the newest event of a disconnected company is a failure"));
    expect(ws.notifications.some((n) => n.kind === "sync" && n.title === "GoHighLevel is disconnected"), at("the bell says GoHighLevel is disconnected"));
    return;
  }

  const degraded = status === "degraded";
  expect(events.every((e) => now - ms(e.at) <= 48 * HOUR + MINUTE), at("the log covers the last 48 hours"));
  expect(failed.every((e) => now - ms(e.at) <= DAY), at("no failed event is older than 24 hours"));
  if (moment.live) {
    const lastDay = failed.filter((e) => now - ms(e.at) <= DAY).length;
    expect(lastDay === company.ghl.errors24h, at(`failures in the last 24 h equal the connection's error count (${lastDay} vs ${company.ghl.errors24h})`));
    const newest = of("success")[0];
    if (company.ghl.lastSyncAt) expect(newest !== undefined && Math.abs(ms(newest.at) - ms(company.ghl.lastSyncAt)) <= MINUTE, at("the newest success is the connection's last sync"));
  }
  if (ws.customers.length > 0) expect(open.length === (degraded ? 3 : 1), at(`${degraded ? "three open conflicts" : "one open conflict"} (${open.length})`));
  expect(of("retrying").length === 1, at("exactly one change is retrying"));
  expect(of("success").length > events.length * 0.6, at("most of the traffic went through"));

  /* conflicts */
  const about = open.map((e) => ws.customers.find((cu) => e.summary.includes(cu.name))?.id ?? e.id);
  expect(isUnique(about), at("each conflict is about a different customer"));
  for (const event of open) checkConflict(event, ws, now, at);

  /* failures and the retry */
  for (const event of [...failed, ...of("retrying")]) {
    const who = ws.customers.find((cu) => event.summary.includes(cu.name));
    expect(who !== undefined || event.action === "Scheduled sync failed", at(`${event.id}: names the customer it is about`));
    expect(/ · (\d{3}|timeout)$/.test(event.detail), at(`${event.id}: says what GoHighLevel answered`));
    if (!who || event.direction !== "push") continue;
    // A rejected push went to that customer's own record.
    if (event.entity === "contact") expect(event.detail.includes(`/contacts/${who.ghlContactId} `), at(`${event.id}: the push went to the customer's contact`));
    if (event.entity === "opportunity") expect(ws.leads.some((l) => l.customerId === who.id && event.detail.includes(`/opportunities/${l.ghlOpportunityId} `)), at(`${event.id}: the push went to one of the customer's opportunities`));
    if (event.entity === "appointment") {
      const visit = ws.appointments.find((a) => event.detail.includes(`/appointments/${a.ghlAppointmentId} `));
      expect(
        visit !== undefined && visit.type !== "job" && visit.customerId === who.id && event.summary.startsWith(visit.title),
        at(`${event.id}: the push went to the customer's visit on the GoHighLevel calendar (not a crew's job day)`),
      );
    }
    if (event.entity === "conversation") expect(who.type === "residential", at(`${event.id}: texts go to people, not business accounts`));
  }
  if (degraded) {
    expect(ws.notifications.some((n) => n.kind === "sync" && n.title === "GoHighLevel sync is degraded"), at("the bell says the sync is degraded"));
  }
}

/* ── 2. Empty workspaces ───────────────────────────────────────────────── */

const PENDING: GhlConnection = {
  status: "pending",
  locationId: "",
  locationName: "",
  tokenLast4: "",
  scopes: [],
  pipelineName: "Sales Pipeline",
  calendarName: "Service Calendar",
  contactsSynced: 0,
  opportunitiesSynced: 0,
  appointmentsSynced: 0,
  errors24h: 0,
  avgLatencyMs: 0,
  webhooks: "not_configured",
};

/** A company as the admin console would create it: one seat, onboarding, connected to GoHighLevel or not. */
function madeUp(seed: Pick<Company, "id" | "name" | "city" | "state" | "phone" | "ownerName" | "modules"> & Partial<Company>, createdAt: Date): Company {
  const slug = seed.name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const domain = `${slug.replace(/-/g, "")}.com`;
  return {
    slug,
    initials: initials(seed.name),
    brandColor: "oklch(0.56 0.12 210)",
    tagline: "",
    email: `hello@${domain}`,
    website: `https://${domain}`,
    timezone: "America/Chicago",
    ownerEmail: `${seed.ownerName.split(" ")[0].toLowerCase()}@${domain}`,
    plan: "starter",
    status: "onboarding",
    seatsUsed: 1,
    seatLimit: 5,
    createdAt: createdAt.toISOString(),
    mrr: 0,
    health: 60,
    ghl: PENDING,
    ...seed,
  };
}

/** The same GoHighLevel connection a company would have once its token is in. */
function connected(company: Pick<Company, "name">): GhlConnection {
  return {
    ...PENDING,
    status: "connected",
    locationId: "Lq3VtN8cRw5ZpK2xHd7M",
    locationName: company.name,
    tokenLast4: "4e7b",
    scopes: [...GHL_SCOPES],
    connectedAt: new Date().toISOString(),
    lastSyncAt: new Date().toISOString(),
    pipelineName: "Sales Pipeline",
    calendarName: "Consultations",
    avgLatencyMs: 260,
    webhooks: "healthy",
  };
}

/** Everything in a workspace that is plain data (calculators hold icon components). */
function plain(ws: WorkspaceData): string {
  return JSON.stringify({ ...ws, calculators: Object.entries(ws.calculators).map(([id, config]) => [id, config?.published, config?.services.map((s) => s.id)]) });
}

function checkEmptyWorkspace(company: Company, ws: WorkspaceData, now: Date): string[] {
  const at = (message: string): string => `${company.id} (empty): ${message}`;
  const live = company.modules.filter((id) => MODULE_BY_ID[id].status === "live");

  /* ── only the owner ── */
  const [owner] = ws.team;
  expect(ws.companyId === company.id && ws.team.length === 1, at("the team is the owner alone"));
  expect(
    owner !== undefined &&
      owner.role === "owner" &&
      owner.name === company.ownerName &&
      owner.email === company.ownerEmail &&
      owner.phone === company.phone &&
      owner.initials === initials(company.ownerName) &&
      Number.isInteger(owner.hue) &&
      owner.hue >= 0 &&
      owner.hue < 360,
    at("the owner is the company's, with initials and a tint from the name"),
  );
  expect(owner !== undefined && owner.title.startsWith("Owner") && owner.status === "available" && owner.joinedAt === company.createdAt && owner.hourlyRate > 0, at("the owner has a title, is available and joined with the company"));
  expect(owner !== undefined && owner.skills.join() === live.join(), at("the owner's skills are the company's live modules"));
  expect(owner !== undefined && Object.values(owner.stats).every((value) => value === 0), at("the owner has no stats yet"));

  /* ── no history ── */
  for (const [name, items] of [
    ["customers", ws.customers],
    ["leads", ws.leads],
    ["appointments", ws.appointments],
    ["estimates", ws.estimates],
    ["jobs", ws.jobs],
    ["expenses", ws.expenses],
    ["conversations", ws.conversations],
  ] as const) {
    expect(items.length === 0, at(`no ${name}`));
  }

  /* ── its own catalog, nothing outside its scope ── */
  const trades = buildTrades(company, metroFor(company), 0);
  const catalog = catalogFor(company, ws);
  const ids = <T extends { id: string }>(items: readonly T[]): string[] => items.map((item) => item.id);
  expect(JSON.stringify(ws.priceBook) === JSON.stringify(trades.flatMap((t) => t.priceBook)), at("the price book is the company's copy at local prices"));
  expect(sameSet(ids(ws.priceBook), ids(catalog.priceBook)), at("the price book is exactly the company's catalog"));
  expect(sameSet(ids(ws.estimateTemplates), ids(catalog.templates)) && sameSet(ids(ws.estimateTemplates), ids(trades.flatMap((t) => t.templates))), at("the templates are exactly the company's catalog"));
  expect(ws.estimateTemplates.every((t) => t.usageCount === 0 && t.lineItems.length > 0), at("no template has been used yet"));
  expect(
    ws.priceBook.every((p) => p.id.startsWith(`${company.id}_`) && live.includes(p.moduleId) && priceBookItemInScope(company, p)) &&
      ws.estimateTemplates.every((t) => t.id.startsWith(`${company.id}_`) && live.includes(t.moduleId) && templateInScope(company, t)),
    at("price book and templates are company copies inside the service scope"),
  );
  const calculators = Object.entries(ws.calculators);
  expect(
    sameSet(calculators.map(([id]) => id), catalog.calculators.map((config) => config.moduleId)) &&
      catalog.calculators.every((config) => sameSet(ids(config.services), ids(ws.calculators[config.moduleId]?.services ?? []))),
    at("the calculators are exactly the company's catalog"),
  );
  expect(
    calculators.every(([id, config]) => config !== undefined && config.published === false && config.moduleId === id && config.services.length > 0 && config.services.every((s) => calcServiceInScope(company, config.moduleId, s))),
    at("every calculator waits unpublished, with only the flows the company sells"),
  );
  expect(live.every((id) => ws.priceBook.some((p) => p.moduleId === id) && ws.calculators[id] !== undefined), at("every live module brought its price book and calculator"));

  /* ── workflows installed, switched off ── */
  expect(ws.automations.length >= 12 && TRIGGERS.every((trigger) => ws.automations.some((a) => a.trigger.type === trigger)), at("the default workflows cover every trigger"));
  expect(isUnique(ids(ws.automations)) && isUnique(ws.automations.map((a) => a.ghlWorkflowId)) && ws.automations.every((a) => a.companyId === company.id), at("workflow ids are unique and the company's"));
  expect(ws.automations.every((a) => !a.enabled && a.runs30d === 0 && a.lastRunAt === undefined), at("every workflow is off and has never run"));

  /* ── settings ── */
  const s = ws.settings;
  expect(s.taxRate === metroFor(company).taxRate && s.estimateValidDays === 30 && s.estimatePrefix === "EST" && s.jobPrefix === "JOB", at("settings: local tax, 30-day estimates, EST / JOB numbers"));
  expect(s.businessHours.start === 7 && s.businessHours.end === 18 && s.disabledServiceCategoryIds.length === 0, at("settings: business hours 7–18, nothing switched off"));
  const roles = Object.keys(DEFAULT_ROLE_PERMISSIONS) as TeamRole[];
  expect(
    roles.every((role) => s.rolePermissions[role].join() === DEFAULT_ROLE_PERMISSIONS[role].join() && s.rolePermissions[role] !== DEFAULT_ROLE_PERMISSIONS[role]),
    at("settings: the company's own copy of the default permissions"),
  );

  /* ── analytics: every chart has its axis and nothing on it ── */
  const months = Array.from({ length: 12 }, (_, i) => subMonths(startOfMonth(now), 11 - i));
  const days = Array.from({ length: 30 }, (_, i) => subDays(startOfDay(now), 29 - i));
  const { monthly, daily, leadsBySource } = ws.analytics;
  expect(monthly.length === 12 && monthly.every((m, i) => m.month === format(months[i], "yyyy-MM") && m.label === format(months[i], "MMM")), at("12 months, oldest first, ending this month"));
  expect(monthly.every((m) => [m.leads, m.siteVisits, m.estimatesSent, m.estimatesAccepted, m.jobsCompleted, m.revenue, m.expenses].every((v) => v === 0) && Object.keys(m.revenueByModule).length === 0), at("every month is zero"));
  expect(daily.length === 30 && daily.every((d, i) => d.date === format(days[i], "yyyy-MM-dd") && d.label === format(days[i], "MMM d") && d.leads === 0 && d.revenue === 0 && d.jobsCompleted === 0), at("30 zero days ending today"));
  expect(leadsBySource.length === 0, at("no lead sources yet"));

  /* ── one line in the feed, one welcome, the first sync if connected ── */
  const [created] = ws.activity;
  expect(ws.activity.length === 1 && created.actorId === owner?.id && created.text === "created the workspace" && ms(created.at) === now.getTime() && (created.href ?? "").startsWith("/app"), at("the feed says the owner created the workspace"));
  const [welcome] = ws.notifications;
  const isConnected = company.ghl.status === "connected";
  expect(ws.notifications.length === 1 && !welcome.read && welcome.title.includes("Welcome") && (welcome.href ?? "").startsWith("/app/"), at("one unread welcome that links into the workspace"));
  expect(
    welcome !== undefined &&
      welcome.body.includes("invite your team") &&
      welcome.body.includes("GoHighLevel") !== isConnected &&
      welcome.body.includes("price calculator") === calculators.length > 0 &&
      welcome.href === (isConnected ? "/app/calculator" : "/app/settings/integrations"),
    at("the welcome points at the first steps left to do"),
  );
  if (isConnected) {
    const [first] = ws.syncEvents;
    expect(ws.syncEvents.length === 1 && first.status === "success" && first.direction === "pull" && first.action === "Full sync" && / · 200$/.test(first.detail) && ms(first.at) === now.getTime(), at("a connected company starts with its first full sync"));
  } else expect(ws.syncEvents.length === 0, at("no sync events before GoHighLevel is connected"));

  const collections: (readonly { id: string }[])[] = [ws.team, ws.automations, ws.syncEvents, ws.activity, ws.notifications, ws.priceBook, ws.estimateTemplates];
  expect(isUnique(collections.flatMap((items) => ids(items))), at("ids are unique"));
  expect(plain(createEmptyWorkspace(company, now)) === plain(ws), at("the same company at the same moment gets the same workspace"));

  return [
    company.id,
    company.modules.map((id) => (company.serviceScope?.[id] ? `${id} (${company.serviceScope[id]?.join(", ")})` : id)).join(" + "),
    company.ghl.status,
    String(ws.priceBook.length),
    String(ws.estimateTemplates.length),
    calculators.map(([id, config]) => `${id}:${config?.services.length ?? 0}`).join(" "),
    `${ws.automations.length} off`,
    String(ws.syncEvents.length),
  ];
}

/* ── The store, on an empty workspace ──────────────────────────────────── */

/** Register a made-up company in the store and run the real actions against its empty workspace. */
async function checkStore(company: Company): Promise<string> {
  // Actions schedule their "synced" follow-ups with window.setTimeout; in Node the global timers do the same job.
  if (!("window" in globalThis)) Reflect.set(globalThis, "window", globalThis);
  const { usePlatformStore } = await import("@/store/platform");
  const { useWorkspaceStore } = await import("@/store/workspace");
  const { createWorkspaceActions } = await import("@/store/actions");
  const label = `store (${company.id}, ${company.ghl.status})`;

  const boot = useWorkspaceStore.getState().byCompany;
  expect(SEED_COMPANIES.every((c) => boot[c.id]?.team.length === c.seatsUsed && boot[c.id].customers.length > 0), `${label}: the seeded companies still boot with their generated workspaces`);

  usePlatformStore.getState().addCompany(company);
  const registered = usePlatformStore.getState().companies.find((c) => c.id === company.id);
  const read = (): WorkspaceData => useWorkspaceStore.getState().byCompany[company.id];
  const fresh = read();
  expect(registered !== undefined && fresh !== undefined, `${label}: addCompany registers the company and creates its workspace`);
  if (!registered || !fresh) return `${label}: not registered`;
  expect(fresh.team.length === 1 && fresh.customers.length === 0 && fresh.leads.length === 0 && fresh.jobs.length === 0 && fresh.expenses.length === 0, `${label}: the workspace starts empty`);
  expect(sameSet(fresh.priceBook.map((p) => p.id), catalogFor(registered, fresh).priceBook.map((p) => p.id)), `${label}: its catalog is the company's catalog`);

  const actions = createWorkspaceActions(company.id);
  const owner = fresh.team[0];
  const catalog = catalogFor(registered, fresh);
  const category = catalog.categories[0];
  const template = catalog.templates.find((t) => t.categoryId === category?.id) ?? catalog.templates[0];
  if (!category || !template) {
    expect(false, `${label}: the catalog offers a service and a template to quote it with`);
    return `${label}: nothing to sell`;
  }
  let ran = 0;
  const step = (name: string, run: () => void, verify: () => boolean): void => {
    try {
      run();
      ran += 1;
      expect(verify(), `${label}: action ${name} leaves a consistent workspace`);
    } catch (error) {
      expect(false, `${label}: action ${name} threw: ${String(error)}`);
    }
  };
  const syncedBefore = fresh.syncEvents.length;
  const lineItems = template.lineItems.map((line, index) => ({ ...line, id: `li_${index + 1}` }));
  const value = Math.round(estimateTotals({ lineItems, discount: 0, taxRate: fresh.settings.taxRate }).total);
  const start = set(addDays(new Date(), 2), { hours: 10, minutes: 0, seconds: 0, milliseconds: 0 });
  let customerId = "";
  let leadId = "";
  let estimateId = "";

  step(
    "addCustomer",
    () => {
      customerId = actions.addCustomer({
        name: "Dana Whitfield",
        email: "dana.whitfield@gmail.com",
        phone: company.phone.replace(/\d{2}$/, "77"),
        address: { line1: "418 Cedar Ln", city: company.city, state: company.state, zip: metroFor(company).places[0]?.zips[0] ?? "00000" },
        source: "phone",
      }).id;
    },
    () => read().customers.length === 1 && read().customers[0].id === customerId,
  );
  step(
    "addLead",
    () => {
      leadId = actions.addLead({ customerId, title: template.name, moduleId: category.moduleId, serviceCategory: category.name, value, source: "phone" }).id;
    },
    () => {
      const lead = read().leads.find((l) => l.id === leadId);
      return read().leads.length === 1 && lead?.stage === "new" && lead.ownerId === owner.id && lead.serviceCategory === category.name && lead.nextAction !== undefined;
    },
  );
  step(
    "addEstimate",
    () => {
      estimateId = actions.addEstimate({ title: template.name, customerId, moduleId: template.moduleId, leadId, templateId: template.id, lineItems, scope: template.scope }).id;
    },
    () => {
      const estimate = read().estimates.find((e) => e.id === estimateId);
      return (
        estimate?.number === "EST-1001" &&
        estimate.taxRate === fresh.settings.taxRate &&
        estimate.createdById === owner.id &&
        read().leads.find((l) => l.id === leadId)?.estimateId === estimateId &&
        read().estimateTemplates.find((t) => t.id === template.id)?.usageCount === 1
      );
    },
  );
  step(
    "addAppointment",
    () => {
      actions.addAppointment({ type: "site_visit", title: `Design consultation — ${template.name}`, customerId, moduleId: category.moduleId, assigneeIds: [owner.id], start: start.toISOString(), end: new Date(start.getTime() + HOUR).toISOString(), leadId });
    },
    () => read().appointments.length === 1 && read().appointments[0].status === "scheduled" && read().leads.find((l) => l.id === leadId)?.stage === "visit_scheduled",
  );
  step(
    "moveLead",
    () => actions.moveLead(leadId, "estimate_sent", 0),
    () => {
      const lead = read().leads.find((l) => l.id === leadId);
      return lead?.stage === "estimate_sent" && lead.order === 0 && read().leads.length === 1;
    },
  );
  step(
    "addExpense",
    () => void actions.addExpense({ date: new Date().toISOString(), category: "office", vendor: "Staples", description: "Business cards and estimate folders", amount: 86.4 }),
    () => read().expenses.length === 1 && read().expenses[0].memberId === owner.id && read().expenses[0].jobId === undefined,
  );

  const after = read();
  const isConnected = registered.ghl.status === "connected";
  const pushed = after.syncEvents.slice(0, after.syncEvents.length - syncedBefore);
  expect(pushed.length >= 4 && after.activity.length > fresh.activity.length, `${label}: the sync log and the feed grew`);
  expect(
    isConnected ? pushed.every((e) => e.status === "syncing" || e.status === "success") : pushed.every((e) => e.status === "failed" && e.detail.endsWith("· queued")),
    `${label}: ${isConnected ? "changes go out to GoHighLevel" : "changes wait for GoHighLevel to be connected"}`,
  );
  if (isConnected) {
    // The follow-ups that mark each push as synced fire within a second.
    await new Promise((resolve) => setTimeout(resolve, 1_100));
    expect(read().syncEvents.every((e) => e.status !== "syncing"), `${label}: every push settles as synced`);
  }
  // Asking for the workspace again (another render, a second registration) never wipes what was done in it.
  const worked = read();
  useWorkspaceStore.getState().ensure(registered);
  expect(read() === worked && worked.customers.length === 1, `${label}: ensure() leaves an existing workspace alone`);

  // Activating another module hands out its catalog on top of the empty workspace's, without duplicates.
  const extra = (["electrical", "plumbing", "hvac"] as const).find((id) => !registered.modules.includes(id));
  if (extra) {
    usePlatformStore.getState().toggleModule(company.id, extra);
    const grown = read();
    expect(
      isUnique(grown.priceBook.map((p) => p.id)) && grown.priceBook.some((p) => p.moduleId === extra) && grown.calculators[extra]?.published === false,
      `${label}: activating ${extra} adds its catalog, unpublished`,
    );
  }
  return `${label}: ${ran} real actions ran against the empty workspace`;
}

/* ── Run ───────────────────────────────────────────────────────────────── */

export default async function run(): Promise<void> {
  const real = new Date();
  const at = (date: Date, hours: number, minutes: number): Date => set(date, { hours, minutes, seconds: 0, milliseconds: 0 });
  const nextWeekday = (weekday: number): Date => addDays(real, (weekday - real.getDay() + 7) % 7 || 7);
  const moments: Moment[] = [
    { label: "morning 9:40", now: at(real, 9, 40), live: false },
    { label: "midday 12:10", now: at(real, 12, 10), live: false },
    { label: "closing 17:45", now: at(real, 17, 45), live: false },
    { label: "evening 20:30", now: at(real, 20, 30), live: false },
    { label: "night 3:10", now: at(real, 3, 10), live: false },
    { label: "Saturday 10:30", now: at(nextWeekday(6), 10, 30), live: false },
    { label: "Sunday 13:00", now: at(nextWeekday(0), 13, 0), live: false },
    { label: "Monday 8:05", now: at(nextWeekday(1), 8, 5), live: false },
    { label: "1st of the month 8:15", now: at(addDays(endOfMonth(real), 1), 8, 15), live: false },
  ];

  /* 1. sync logs */
  const syncRows: string[][] = [["company", "GHL", "events", "failed", "errors24h", "open conflicts", "retrying", "need review", "conflicts about"]];
  for (const company of SEED_COMPANIES) {
    const ws = generateWorkspace(company);
    const now = new Date();
    checkSyncLog(company, ws, { label: "now", now, live: true });
    for (const moment of moments) checkSyncLog(company, generateWorkspaceAt(company, moment.now), moment);

    const failed = ws.syncEvents.filter((e) => e.status === "failed").length;
    const open = ws.syncEvents.filter((e) => e.status === "conflict" && !e.conflict?.resolved);
    syncRows.push([
      company.id,
      company.ghl.status,
      String(ws.syncEvents.length),
      String(failed),
      String(company.ghl.errors24h),
      String(open.length),
      String(ws.syncEvents.filter((e) => e.status === "retrying").length),
      company.ghl.status === "connected" || company.ghl.status === "degraded" ? String(failed + open.length) : "—",
      open.map((e) => e.conflict?.field ?? "?").join(", ") || "—",
    ]);
  }

  /* 2. empty workspaces */
  const created = new Date();
  const companies: Company[] = [
    // One trade, not connected yet, in a city the generator has no local data for.
    madeUp({ id: "co_copperline", name: "Copperline Plumbing", city: "Boise", state: "ID", phone: "(208) 555-0163", ownerName: "Hector Ibarra", modules: ["plumbing"] }, created),
    // A bathroom remodeler: the renovation module narrowed to bathrooms, connected at signup.
    {
      ...madeUp({ id: "co_tidewater", name: "Tidewater Bath Co.", city: "Charleston", state: "SC", phone: "(843) 555-0117", ownerName: "Renee Calloway", modules: ["renovation"], serviceScope: { renovation: ["renovation-bathroom"] } }, created),
      ghl: connected({ name: "Tidewater Bath Co." }),
    },
    // Three trades, bathroom remodels only on the renovation side, in a seeded metro.
    madeUp(
      { id: "co_prairie", name: "Prairie Home Comfort", city: "Denver", state: "CO", phone: "(303) 555-0148", ownerName: "Megan Lindqvist", modules: ["hvac", "plumbing", "renovation"], serviceScope: { renovation: ["renovation-bathroom"] }, plan: "growth" },
      created,
    ),
    // Two trades, connected, kitchens and bathrooms.
    {
      ...madeUp({ id: "co_keystone", name: "Keystone Electric & Remodel", city: "Columbus", state: "OH", phone: "(614) 555-0139", ownerName: "Andre Kowalczyk", modules: ["electrical", "renovation"], serviceScope: { renovation: ["renovation-bathroom", "renovation-kitchen"] } }, created),
      ghl: connected({ name: "Keystone Electric & Remodel" }),
    },
  ];
  const emptyRows: string[][] = [["company", "modules (scope)", "GHL", "price book", "templates", "calculator flows", "workflows", "sync"]];
  for (const company of companies) {
    try {
      emptyRows.push(checkEmptyWorkspace(company, createEmptyWorkspace(company, created), created));
    } catch (error) {
      expect(false, `${company.id}: createEmptyWorkspace threw: ${String(error)}`);
    }
  }
  // A narrowed scope really narrows: the bathroom remodeler sells nothing but bathrooms.
  const bath = createEmptyWorkspace(companies[1], created);
  const whole = createEmptyWorkspace({ ...companies[1], id: "co_wholehouse", serviceScope: undefined }, created);
  expect(bath.estimateTemplates.length < whole.estimateTemplates.length && bath.estimateTemplates.every((t) => t.categoryId === "renovation-bathroom"), "co_tidewater (empty): the bathroom scope keeps only bathroom templates");
  expect(
    (bath.calculators.renovation?.services.length ?? 0) < (whole.calculators.renovation?.services.length ?? 0) &&
      (bath.calculators.renovation?.services ?? []).every((s) => s.categoryId === "renovation-bathroom"),
    "co_tidewater (empty): the bathroom scope keeps only bathroom calculator flows",
  );

  /* 3. the store */
  const storeNotes: string[] = [];
  for (const company of [companies[3], madeUp({ id: "co_ridgeline", name: "Ridgeline Roofing", city: "Tulsa", state: "OK", phone: "(918) 555-0152", ownerName: "Cody Whitaker", modules: ["roofing"] }, created)]) {
    storeNotes.push(await checkStore(company));
  }

  console.log("\nseeded sync logs (at the real now; rules re-checked at", moments.length, "other moments)");
  console.log(table(syncRows));
  console.log("\nempty workspaces for made-up companies");
  console.log(table(emptyRows));
  console.log(`\n${storeNotes.join("\n")}`);
  if (mirroredAnachronisms.length > 0) {
    console.log(`\n⚠ ${mirroredAnachronisms.length} mirrored entries name a customer or estimate before it existed (the generator that recorded them dates them too early):`);
    for (const line of mirroredAnachronisms.slice(0, 5)) console.log(`  ${line}`);
  }

  if (failures.size > 0) {
    const list = [...failures].map(([message, times]) => `  ✗ ${message}${times > 1 ? ` (×${times})` : ""}`).join("\n");
    throw new Error(`${failures.size} of ${checks} workspace checks failed:\n${list}`);
  }
  console.log(`\n✓ ${checks} workspace checks passed`);
}
