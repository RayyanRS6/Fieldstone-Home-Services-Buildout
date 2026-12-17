/**
 * Invariants for the demo-data generator (src/data/generate.ts).
 *
 *   node scripts/run-ts.mjs scripts/checks/data.check.ts
 *
 * Generates every seeded company twice and checks that the result is
 * deterministic, internally consistent (every id resolves, counts add up, no
 * one is double-booked) and lively (today is never empty). It then replays the
 * generation at other moments — mid-morning, closing time, night, a weekend,
 * the first of a month — because most of what can go wrong is about time.
 * Finally it boots the store on the data and runs a few real actions.
 *
 * Prints a table of volumes and timings, then throws (exit 1) if any check fails.
 */
import { addDays, addMonths, endOfMonth, format, set, startOfDay, startOfMonth, subDays, subMonths } from "date-fns";
import { resolveDateRange } from "@/components/shared/date-range";
import { SEED_COMPANIES } from "@/data/companies";
import { buildTrades, type TradeModule } from "@/data/gen/catalog";
import { WAKING_HOURS } from "@/data/gen/clock";
import { planVolumes } from "@/data/gen/context";
import { metroFor } from "@/data/gen/geo";
import { createNameBook, isFamousName } from "@/data/gen/names";
import { createRng } from "@/data/gen/rng";
import { takeoffFor } from "@/data/gen/takeoffs";
import { fitsVisit, HOME_LIFE, HOME_ONLY } from "@/data/gen/trades";
import { createEmptyWorkspace } from "@/data/empty-workspace";
import { generateWorkspace, generateWorkspaceAt } from "@/data/generate";
import { LIVE_MODULES, MODULE_BY_ID } from "@/data/modules";
import { buildPeriodSource, isCovered, monthlyTotals, totalsBetween } from "@/features/dashboard/period";
import { OPEN_STAGE_IDS, PIPELINE_STAGES, STAGE_BY_ID } from "@/data/pipeline";
import { isHolidayDate } from "@/lib/calendar";
import { catalogFor } from "@/lib/catalog";
import { estimateTotals } from "@/lib/estimate";
import type {
  AutomationTriggerType,
  CalcService,
  Company,
  EstimateStatus,
  Job,
  JobCosts,
  LeadStageId,
  ModuleId,
  SyncEntity,
  WorkspaceData,
} from "@/types";

/* ── Tiny harness ──────────────────────────────────────────────────────── */

/** message → how many times it failed. Repeated failures of the same kind are counted, not listed. */
const failures = new Map<string, number>();
let checks = 0;

function expect(ok: boolean, message: string): void {
  checks += 1;
  if (!ok) failures.set(message, (failures.get(message) ?? 0) + 1);
}

const DAY = 86_400_000;
const HOUR = 3_600_000;
const MINUTE = 60_000;

const isUnique = (values: readonly string[]): boolean => new Set(values).size === values.length;
const between = (value: number, low: number, high: number): boolean => value >= low && value <= high;
const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);
const ms = (iso: string): number => Date.parse(iso);
/** Monday to Friday and not a holiday the office closes for, in local time. */
const onWeekday = (iso: string): boolean => new Date(iso).getDay() % 6 !== 0 && !isHolidayDate(new Date(iso));

/** Minutes between two moments that fall inside the hours customers are awake and texting. */
function wakingMinutesBetween(from: number, to: number): number {
  let minutes = 0;
  for (let t = from; t < to; t += MINUTE) {
    const at = new Date(t);
    const ofDay = at.getHours() * 60 + at.getMinutes();
    if (ofDay >= WAKING_HOURS.start && ofDay < WAKING_HOURS.end) minutes += 1;
  }
  return minutes;
}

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
const SYNC_ENTITIES: SyncEntity[] = ["contact", "opportunity", "appointment", "conversation", "workflow", "note", "estimate"];

/**
 * Workflow steps that belong to some kinds of work only, and the job titles that do them — written apart from the
 * generator's own rules (gen/tasks.ts), as what a contractor would never accept: a diagnostic call that brazes a line
 * set, a gutter job that tears off the roof, a vanity swap that flood-tests a shower pan.
 */
const ONLY_FOR: Partial<Record<ModuleId, [step: RegExp, work: RegExp][]>> = {
  hvac: [
    [/Manual J|^Remove old equipment and prep the pad/, /replacement|mini-split/i],
    [/^Braze the line set|^Pull a vacuum|^Recover refrigerant/, /\bac\b|heat pump|full system|mini-split|compressor|coil replacement|refrigerant/i],
  ],
  plumbing: [
    [/^Run new supply, drain and vent piping/, /repipe|slab leak/i],
    [/^Pressure test supply lines/, /^(?!.*(drain|sewer|hydro-jetting|camera|toilet|disposal|gas line)).*/i],
  ],
  roofing: [[/^Tear off the old roofing|^Lay synthetic underlayment over the whole deck/, /roof replacement|flat roof/i]],
  renovation: [
    [/^Flood test any shower pan/, /tub-to-shower|basement bathroom/i],
    [/^Install the toilet, faucets, shower trim and glass/, /bath|powder|tub-to-shower|vanity/i],
    [/^Set the vanity/, /bath|powder|vanity/i],
    [/^Set the cabinets/, /kitchen|refacing|countertop|island|wet bar/i],
  ],
  electrical: [[/^Leave boxes open and wiring visible/, /knob-and-tube|recessed|landscape lighting|subpanel|service upgrade|panel upgrade|standby generator/i]],
};
/** The app's checklist for a one-visit job, used when a job has no on-site step of its own. */
const ONE_VISIT_STEPS = new Set([
  "Go over the work order with the customer",
  "Protect floors and the work area",
  "Complete the work on the order",
  "Test the work and photograph it",
  "Clean up and collect the sign-off",
]);
/** Suppliers that sell only part of a trade's range (a tile showroom sells no toilets), and what they do sell. */
const SPECIALIST_RANGE: Record<string, RegExp> = {
  "Floor & Decor": /tile|floor|plank|hardwood|baseboard|backer|thinset|grout|materials/i,
  "The Tile Shop": /tile|grout|thinset|backer|materials/i,
  Daltile: /tile|materials/i,
  "Sherwin-Williams": /paint|primer|stain|caulk|materials/i,
};
/** Steps a permit brings: no permit on the estimate, no inspector to meet. */
const PERMIT_STEP = /permit|inspector|inspection/i;
/** Tasks a job adds of its own when the workflow has no step for its work, or for where it starts and ends. */
const OWN_TASK = /^Complete the |^Go over the work order with the customer$|^Clean up and collect the sign-off$/;
/** Template wording that states a size the estimator resizes to fit the job ("160 feet", "eight recessed lights"); a spacing ("every two feet") is not one. */
const STATED_SIZE = /(?<!every )\b(\d[\d,]*|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(feet|foot|linear feet|square feet|sq ft|squares|downspouts|grab bars|lights|slim led|sheets)\b/i;
const ESTIMATE_STATUSES: EstimateStatus[] = ["draft", "sent", "viewed", "accepted", "declined", "expired"];
const QUOTED_STAGES: LeadStageId[] = ["estimate_sent", "negotiation", "won"];

/* ── What is checked ───────────────────────────────────────────────────── */

/** Ids and counts of everything — two generations of the same company must agree on all of it. */
function fingerprint(ws: WorkspaceData): string {
  const ids = (items: { id: string }[]): string => items.map((item) => item.id).join(",");
  return [
    ids(ws.team),
    ids(ws.customers),
    ids(ws.leads),
    ids(ws.appointments),
    ids(ws.estimates),
    ids(ws.jobs),
    ids(ws.expenses),
    ids(ws.conversations),
    ids(ws.automations),
    ids(ws.syncEvents),
    ids(ws.activity),
    ids(ws.notifications),
    ws.conversations.map((c) => c.messages.length).join(","),
    ws.jobs.map((j) => `${j.tasks.length}/${j.notes.length}/${j.photos.length}`).join(","),
    ws.estimates.map((e) => `${e.number}:${e.lineItems.length}`).join(","),
    ws.priceBook.length,
    ws.estimateTemplates.length,
  ].join("|");
}

/** Everything in a workspace that is plain data (calculators hold icon components). */
function plain(ws: WorkspaceData): string {
  return JSON.stringify({ ...ws, calculators: Object.keys(ws.calculators) });
}

/**
 * What must not change between a morning and an evening reload of the same day:
 * who and what every record is. Statuses, outcomes and "x minutes ago" follow
 * the clock; identities, wording, amounts and the calendar itself do not.
 */
function settled(ws: WorkspaceData): Record<string, string> {
  const json = (value: unknown): string => JSON.stringify(value);
  return {
    team: json(ws.team.map((m) => [m.id, m.name, m.title, m.role, m.email, m.phone, m.skills, m.hourlyRate, m.joinedAt, m.stats.rating, m.stats.jobsCompleted])),
    customers: json([...ws.customers].sort((a, b) => a.id.localeCompare(b.id)).map((c) => [c.id, c.name, c.email, c.phone, c.address, c.type, c.source, c.property, c.jobsCount, c.lifetimeValue, c.tags, c.ghlContactId])),
    leads: json([...ws.leads].sort((a, b) => a.id.localeCompare(b.id)).map((l) => [l.id, l.customerId, l.title, l.moduleId, l.serviceCategory, l.stage, l.order, l.value, l.source, l.priority, l.ownerId, l.tags, l.notes, l.lostReason, l.estimateId])),
    estimates: json(ws.estimates.map((e) => [e.id, e.number, e.title, e.customerId, e.leadId, e.templateId, e.status, e.origin, e.lineItems, e.discount, e.createdById])),
    jobs: json(ws.jobs.map((j) => [j.id, j.number, j.title, j.customerId, j.estimateId, j.leadId, j.status, j.priority, j.stageIndex, j.progress, j.leadTechId, j.crewIds, j.scheduledStart, j.scheduledEnd, j.completedAt, j.revenue, j.invoiced, j.paid, j.budget, j.costs, j.tasks, j.notes.map((n) => [n.kind, n.body, n.authorId]), j.photos.map((p) => [p.kind, p.caption, p.hue])])),
    appointments: json(ws.appointments.map((a) => [a.id, a.type, a.title, a.customerId, a.leadId, a.jobId, a.assigneeIds, a.start, a.end, a.notes, a.checklist.map((c) => c.label), a.ghlAppointmentId])),
    expenses: json(ws.expenses.map((e) => [e.id, e.category, e.vendor, e.description, e.amount, e.jobId, e.memberId, e.status, e.hasReceipt, e.paymentMethod])),
    automations: json(ws.automations.map((a) => [a.id, a.name, a.enabled, a.successRate, a.ghlWorkflowId])),
  };
}

/** Threads present at both moments must be the same thread: the shorter one is the start of the longer one. */
function sameThreads(a: WorkspaceData, b: WorkspaceData): boolean {
  return a.conversations.every((thread) => {
    const other = b.conversations.find((c) => c.id === thread.id);
    if (!other) return true;
    const shared = Math.min(thread.messages.length, other.messages.length);
    return thread.customerId === other.customerId && thread.messages.slice(0, shared).every((m, i) => m.body === other.messages[i].body);
  });
}

interface Moment {
  label: string;
  now: Date;
  /** The real current moment: connection timestamps on the seeded companies line up with it. */
  live: boolean;
  /** One of several moments on today's date, compared with each other for stability. */
  sameDay?: boolean;
}

function checkWorkspace(company: Company, ws: WorkspaceData, moment: Moment): void {
  const at = (message: string): string => `${company.id} @ ${moment.label}: ${message}`;
  const now = moment.now.getTime();
  const volumes = planVolumes(company);
  const trades: TradeModule[] = buildTrades(company, metroFor(company), volumes.scale);
  const tradeById = new Map(trades.map((t) => [t.id, t]));
  const domain = company.email.split("@")[1];
  const todayStart = startOfDay(moment.now).getTime();
  const dayOf = (iso: string): number => Math.round((startOfDay(new Date(iso)).getTime() - todayStart) / DAY);
  // A billing suspension paused the price calculator at the cut (ghl.check holds it to nothing since), so its share of
  // the leads and estimates falls as the board moves on: only the ceiling holds.
  const calculatorPaused = company.status === "suspended";

  const members = new Map(ws.team.map((m) => [m.id, m]));
  const customers = new Map(ws.customers.map((c) => [c.id, c]));
  const leads = new Map(ws.leads.map((l) => [l.id, l]));
  const estimates = new Map(ws.estimates.map((e) => [e.id, e]));
  const jobs = new Map(ws.jobs.map((j) => [j.id, j]));

  /* ── ids ── */
  const collections: [string, { id: string }[]][] = [
    ["team", ws.team], ["customers", ws.customers], ["leads", ws.leads], ["appointments", ws.appointments],
    ["estimates", ws.estimates], ["jobs", ws.jobs], ["expenses", ws.expenses], ["conversations", ws.conversations],
    ["automations", ws.automations], ["syncEvents", ws.syncEvents], ["activity", ws.activity],
    ["notifications", ws.notifications], ["priceBook", ws.priceBook], ["estimateTemplates", ws.estimateTemplates],
  ];
  for (const [name, items] of collections) expect(isUnique(items.map((item) => item.id)), at(`${name} ids are unique`));
  expect(ws.companyId === company.id, at("companyId"));

  /* ── team ── */
  expect(ws.team.length === company.seatsUsed, at(`team has ${company.seatsUsed} members (got ${ws.team.length})`));
  const owners = ws.team.filter((m) => m.role === "owner");
  expect(owners.length === 1 && owners[0].name === company.ownerName && owners[0].email === company.ownerEmail, at("exactly one owner, the company's"));
  expect(ws.team[0]?.role === "owner", at("the owner is listed first"));
  expect(isUnique(ws.team.map((m) => m.email)) && isUnique(ws.team.map((m) => m.name)), at("team names and emails are unique"));
  for (const person of [...ws.team, ...ws.customers.filter((c) => c.type === "residential")]) {
    expect(!isFamousName(person.name), at(`${person.id} "${person.name}" is not someone famous`));
  }
  for (const m of ws.team) {
    expect(m.email.endsWith(`@${domain}`), at(`${m.name}: email is on the company domain`));
    expect(m.skills.every((s) => company.modules.includes(s)), at(`${m.name}: skills are among the company's modules`));
    expect(between(m.stats.rating, 4.3, 5) && between(m.stats.onTimeRate, 0.82, 0.99) && between(m.stats.utilization, 0.55, 0.92), at(`${m.name}: rating, on-time and utilization are in range`));
    expect(between(m.stats.closeRate, 0, 0.6) && (m.role !== "sales" || m.stats.closeRate >= 0.28), at(`${m.name}: close rate fits the role`));
    expect(/^\(\d{3}\) 555-\d{4}$/.test(m.phone), at(`${m.name}: phone is a fictional 555 number`));
    expect(ms(m.joinedAt) <= now + MINUTE, at(`${m.name}: joined in the past`));
    expect(m.title.length > 0 && m.hourlyRate > 0, at(`${m.name}: has a title and a rate`));
  }
  if (company.seatsUsed >= 2) expect(ws.team.some((m) => m.role === "technician"), at("has at least one technician"));

  /* ── customers ── */
  if (company.seatsUsed >= 4 && company.modules.length > 0) {
    // The sizes a workspace is meant to have, smallest company to largest.
    expect(between(ws.customers.length, 35, 90), at(`customer count is in range (${ws.customers.length})`));
    expect(between(ws.leads.length, 25, 60), at(`lead count is in range (${ws.leads.length})`));
    expect(between(ws.estimates.length, 20, 50), at(`estimate count is in range (${ws.estimates.length})`));
    expect(between(ws.jobs.length, 15, 40), at(`job count is in range (${ws.jobs.length})`));
    expect(ws.customers.some((c) => c.type === "commercial") && ws.customers.filter((c) => c.type === "residential").length > ws.customers.length * 0.75, at("mostly residential, a few commercial"));
  }
  expect(isUnique(ws.customers.map((c) => c.name)), at("customer names are unique"));
  expect(isUnique(ws.customers.map((c) => c.phone)), at("customer phones are unique"));
  for (const c of ws.customers) {
    const theirs = ws.jobs.filter((j) => j.customerId === c.id);
    expect(c.jobsCount === theirs.length, at(`${c.name}: jobsCount matches their jobs`));
    expect(c.lifetimeValue === sum(theirs.filter((j) => j.status === "completed" || j.status === "invoiced").map((j) => j.revenue)), at(`${c.name}: lifetimeValue matches finished jobs`));
    expect(c.address.state === company.state && /^\d{5}$/.test(c.address.zip) && c.address.line1.length > 4, at(`${c.name}: address is in ${company.state}`));
    expect(ms(c.createdAt) <= ms(c.lastContactAt) + MINUTE && ms(c.lastContactAt) <= now + MINUTE, at(`${c.name}: created ≤ last contact ≤ now`));
    expect(c.ghlContactId.length === 20 && c.email.includes("@"), at(`${c.name}: has an email and a GHL contact id`));
  }
  const referenced = new Set([
    ...ws.leads.map((l) => l.customerId), ...ws.jobs.map((j) => j.customerId), ...ws.estimates.map((e) => e.customerId),
    ...ws.appointments.map((a) => a.customerId), ...ws.conversations.map((c) => c.customerId),
  ]);
  if (ws.customers.length > 0) expect([...referenced].length >= ws.customers.length * 0.8, at("nearly every customer has a lead, job, visit or thread"));

  /* ── leads ── */
  for (const stage of PIPELINE_STAGES) {
    const column = ws.leads.filter((l) => l.stage === stage.id).sort((a, b) => a.order - b.order);
    if (ws.leads.length >= 7) expect(column.length > 0, at(`stage ${stage.id} has leads`));
    expect(column.every((l, i) => l.order === i), at(`stage ${stage.id}: order is contiguous from 0`));
  }
  if (ws.leads.length >= 20) {
    const early = ws.leads.filter((l) => l.stage === "new" || l.stage === "contacted").length;
    expect(early > ws.leads.filter((l) => l.stage === "won" || l.stage === "lost").length, at("more leads in early stages than in closed ones"));
    const share = ws.leads.filter((l) => l.source === "calculator").length / ws.leads.length;
    expect(between(share, calculatorPaused ? 0 : 0.15, 0.35), at(`calculator share of leads is healthy (${share.toFixed(2)})`));
    const due = ws.leads.flatMap((l) => (l.nextAction ? [dayOf(l.nextAction.dueAt)] : []));
    expect(due.filter((d) => d < 0).length >= 2, at("a few next actions are overdue"));
    // An office's "tomorrow" is its next working day: after closing on a Friday or a Saturday, the next tasks are Monday's.
    const nextWorkday = [1, 2, 3].find((ahead) => addDays(startOfDay(moment.now), ahead).getDay() % 6 !== 0) ?? 1;
    expect(due.filter((d) => d >= 0 && d <= nextWorkday).length >= 4, at("several next actions are due today or on the next working day"));
    expect(ws.leads.some((l) => OPEN_STAGE_IDS.includes(l.stage) && now - ms(l.stageEnteredAt) > 10 * DAY), at("some open leads are stale"));
  }
  for (const l of ws.leads) {
    const trade = tradeById.get(l.moduleId);
    expect(customers.has(l.customerId), at(`lead ${l.id}: customer resolves`));
    const owner = members.get(l.ownerId);
    expect(owner !== undefined && (owner.role === "sales" || owner.role === "owner" || owner.role === "admin"), at(`lead ${l.id}: owner is sales, owner or admin`));
    expect(company.modules.includes(l.moduleId) && trade !== undefined, at(`lead ${l.id}: module is enabled`));
    const category = trade?.categories.find((c) => c.name === l.serviceCategory);
    expect(category !== undefined, at(`lead ${l.id}: service category "${l.serviceCategory}" belongs to the module`));
    expect(ms(l.createdAt) <= ms(l.stageEnteredAt) && ms(l.stageEnteredAt) <= ms(l.updatedAt) && ms(l.updatedAt) <= now, at(`lead ${l.id}: created ≤ stage entered ≤ updated ≤ now`));
    const open = OPEN_STAGE_IDS.includes(l.stage);
    expect(open === (l.nextAction !== undefined), at(`lead ${l.id}: open leads have a next action, closed ones do not`));
    if (l.nextAction) expect(ms(l.nextAction.dueAt) > ms(l.stageEnteredAt), at(`lead ${l.id}: the next action falls due after the lead reached its stage`));
    // The office keeps office days: cards are moved Monday to Friday. (The last day's activity follows the clock, whatever day it is.)
    if ((l.stage === "contacted" || l.stage === "visit_scheduled" || l.stage === "negotiation") && dayOf(l.stageEnteredAt) <= -2) {
      expect(onWeekday(l.stageEnteredAt), at(`lead ${l.id}: moved to ${l.stage} on a working day`));
    }
    expect((l.stage === "lost") === (l.lostReason !== undefined), at(`lead ${l.id}: only lost leads have a lost reason`));
    if (!open) expect(now - ms(l.stageEnteredAt) <= 91 * DAY, at(`lead ${l.id}: won / lost within the last 90 days`));
    expect(l.notes.length > 12 && l.title.length > 3 && l.ghlOpportunityId.length === 20, at(`lead ${l.id}: has a title, notes and an opportunity id`));
    if (QUOTED_STAGES.includes(l.stage)) expect(l.estimateId !== undefined, at(`lead ${l.id}: a ${l.stage} lead has an estimate`));
    if (l.estimateId) {
      const estimate = estimates.get(l.estimateId);
      expect(estimate !== undefined && estimate.leadId === l.id && estimate.customerId === l.customerId, at(`lead ${l.id}: estimate resolves and points back`));
      if (estimate) expect(l.value === Math.round(estimateTotals(estimate).total), at(`lead ${l.id}: value equals its estimate total`));
    }
    // A lead's value sits inside the price range of the work it is for.
    if (category && l.source !== "calculator") {
      const from = Math.min(...category.jobTypes.map((j) => j.priceFrom));
      const to = Math.max(...category.jobTypes.map((j) => j.priceTo));
      expect(between(l.value, from * 0.9, to * 1.02), at(`lead ${l.id}: value ${l.value} is inside the ${category.name} range ${from}–${to}`));
    } else expect(l.value > 0, at(`lead ${l.id}: value is positive`));
  }

  // Customer-built leads list what was answered, each answer after its question; a business gets business work and notes.
  for (const l of ws.leads) {
    if (l.notes.startsWith("Built their own estimate")) {
      expect(
        /^Built their own estimate in the price calculator\.( [A-Z0-9][^:·.]*: [^·]+?( · [A-Z0-9][^:·.]*: [^·]+?)*\.)?( |$)/.test(l.notes),
        at(`lead ${l.id}: the calculator answers are listed with their questions ("${l.notes.slice(0, 80)}")`),
      );
    }
    if (customers.get(l.customerId)?.type === "commercial") {
      expect(!HOME_ONLY.test(l.title) && !HOME_LIFE.test(l.notes), at(`lead ${l.id}: a business gets business work and business notes ("${l.title}": "${l.notes.slice(0, 60)}")`));
    }
  }

  /* ── appointments ── */
  const perAssignee = new Map<string, { start: number; end: number; id: string }[]>();
  for (const a of ws.appointments) {
    // The office and the crews take holidays off; and a dispatcher's note is about the visit it is on.
    if (dayOf(a.start) !== 0) expect(!isHolidayDate(new Date(a.start)), at(`appointment ${a.id}: nobody works on a holiday (${format(new Date(a.start), "MMM d")})`));
    expect(a.notes === "" || fitsVisit(a.notes, a.type), at(`appointment ${a.id}: the note fits a ${a.type} ("${a.notes}")`));
    if (a.type === "site_visit" && a.outcome && customers.get(a.customerId)?.type === "commercial") {
      expect(!HOME_LIFE.test(`${a.outcome.summary} ${a.outcome.findings.join(" ")} ${a.outcome.recommendedNextStep}`), at(`appointment ${a.id}: a visit to a business reads like one`));
    }
    const start = new Date(a.start);
    const end = new Date(a.end);
    expect(between(dayOf(a.start), -14, 14), at(`appointment ${a.id}: within two weeks of today`));
    expect(start.getHours() >= 7 && (end.getHours() < 18 || (end.getHours() === 18 && end.getMinutes() === 0)) && dayOf(a.start) === dayOf(a.end) && end > start, at(`appointment ${a.id}: inside business hours`));
    expect(customers.has(a.customerId), at(`appointment ${a.id}: customer resolves`));
    expect(a.bookedAt !== undefined && ms(a.bookedAt) <= Math.min(ms(a.start), now), at(`appointment ${a.id}: booked before it starts, and not in the future (${a.bookedAt ?? "never"})`));
    expect(a.assigneeIds.length > 0 && a.assigneeIds.every((id) => members.has(id)), at(`appointment ${a.id}: assignees resolve`));
    expect(company.modules.includes(a.moduleId), at(`appointment ${a.id}: module is enabled`));
    expect(a.checklist.length > 0 && a.title.length > 3, at(`appointment ${a.id}: has a title and a checklist`));
    if (a.leadId) expect(leads.get(a.leadId)?.customerId === a.customerId, at(`appointment ${a.id}: lead resolves to the same customer`));
    if (a.jobId) expect(jobs.get(a.jobId)?.customerId === a.customerId, at(`appointment ${a.id}: job resolves to the same customer`));
    if (a.type === "site_visit") expect(a.leadId !== undefined, at(`appointment ${a.id}: a site visit belongs to a lead`));
    if (a.type === "job") {
      const job = a.jobId ? jobs.get(a.jobId) : undefined;
      expect(job !== undefined && a.assigneeIds[0] === job.leadTechId && a.assigneeIds.every((id) => job.crewIds.includes(id)), at(`appointment ${a.id}: job visit is staffed by the job's lead tech and crew`));
    }
    // Statuses follow the clock.
    const upcoming = a.status === "scheduled" || a.status === "confirmed" || a.status === "en_route";
    if (ms(a.end) <= now) expect(!upcoming && a.status !== "in_progress", at(`appointment ${a.id}: a past visit is not still pending (${a.status})`));
    if (ms(a.start) > now) expect(upcoming || a.status === "cancelled", at(`appointment ${a.id}: a future visit has not happened yet (${a.status})`));
    if (ms(a.start) <= now && ms(a.end) > now) expect(a.status === "in_progress", at(`appointment ${a.id}: a visit under way is in progress (${a.status})`));
    expect((a.status === "completed") === (a.outcome !== undefined), at(`appointment ${a.id}: completed visits, and only they, have an outcome`));
    if (a.outcome) expect(a.outcome.findings.length > 0 && a.outcome.summary.length > 10 && ms(a.outcome.completedAt) <= now, at(`appointment ${a.id}: outcome is filled in`));
    if (a.status === "completed") expect(a.checklist.every((item) => item.done), at(`appointment ${a.id}: completed visit has its checklist done`));
    for (const id of a.assigneeIds) perAssignee.set(id, [...(perAssignee.get(id) ?? []), { start: ms(a.start), end: ms(a.end), id: a.id }]);
  }
  for (const [memberId, slots] of perAssignee) {
    slots.sort((a, b) => a.start - b.start);
    expect(slots.every((slot, i) => i === 0 || slot.start >= slots[i - 1].end), at(`${members.get(memberId)?.name}: no overlapping appointments`));
  }
  expect(ws.appointments.every((a, i) => i === 0 || a.start >= ws.appointments[i - 1].start), at("appointments are in time order"));
  const today = ws.appointments.filter((a) => dayOf(a.start) === 0);
  if (company.modules.length > 0) {
    expect(today.length >= Math.max(1, Math.round(volumes.today * 0.75)), at(`today has a full schedule (${today.length} of ~${volumes.today})`));
    if (company.seatsUsed >= 4) {
      expect(new Set(today.flatMap((a) => a.assigneeIds)).size >= 2, at("today's work is spread across people"));
      const minutes = moment.now.getHours() * 60 + moment.now.getMinutes();
      if (minutes >= 7 * 60 + 30 && minutes < 17 * 60 + 30) {
        expect(today.some((a) => a.status === "in_progress" || a.status === "en_route"), at("during the day someone is on site or on the way"));
      }
      if (minutes >= 11 * 60) expect(today.some((a) => a.status === "completed"), at("by late morning something has been completed today"));
      if (minutes < 16 * 60) expect(today.some((a) => ms(a.start) > now), at("before late afternoon something is still ahead today"));
    }
    for (const type of ["site_visit", "job"] as const) expect(ws.appointments.some((a) => a.type === type), at(`the calendar has ${type} appointments`));
    expect(ws.appointments.some((a) => a.type === "maintenance" || a.type === "follow_up"), at("the calendar has maintenance visits or follow-ups"));
    const visitLeads = ws.leads.filter((l) => l.stage === "visit_scheduled");
    const booked = visitLeads.filter((l) => ws.appointments.some((a) => a.type === "site_visit" && a.leadId === l.id));
    expect(booked.length >= visitLeads.length * 0.8, at(`leads in "Site visit" have their visit on the calendar (${booked.length}/${visitLeads.length})`));
  }
  // Team statuses agree with the schedule.
  for (const m of ws.team) {
    const mine = today.filter((a) => a.assigneeIds.includes(m.id));
    if (m.status === "on_job") expect(mine.some((a) => a.status === "in_progress"), at(`${m.name} is "on a job" and has a visit in progress`));
    if (m.status === "en_route") expect(mine.some((a) => a.status === "en_route"), at(`${m.name} is "en route" and has a visit to drive to`));
  }

  /* ── estimates ── */
  const byNumber = [...ws.estimates].sort((a, b) => a.number.localeCompare(b.number));
  expect(isUnique(ws.estimates.map((e) => e.number)), at("estimate numbers are unique"));
  expect(byNumber.every((e, i) => e.number === `EST-${1001 + i}`), at("estimate numbers run EST-1001… without gaps"));
  expect(byNumber.every((e, i) => i === 0 || ms(e.createdAt) >= ms(byNumber[i - 1].createdAt)), at("estimate numbers ascend with their dates"));
  if (ws.estimates.length >= 15) {
    // An estimate is opened from the link GoHighLevel sends: never connected, none was; disconnected, the last ones opened
    // may since have been decided or have expired (ghl.check holds both to their story).
    const linkless = company.ghl.status === "pending" || company.ghl.status === "disconnected";
    for (const status of ESTIMATE_STATUSES) if (status !== "viewed" || !linkless) expect(ws.estimates.some((e) => e.status === status), at(`an estimate is ${status}`));
    const share = ws.estimates.filter((e) => e.origin === "calculator").length / ws.estimates.length;
    expect(between(share, calculatorPaused ? 0 : 0.12, 0.42), at(`about a quarter of estimates come from the calculator (${share.toFixed(2)})`));
  }
  for (const e of ws.estimates) {
    const totals = estimateTotals(e);
    expect(customers.has(e.customerId) && members.has(e.createdById), at(`estimate ${e.number}: customer and author resolve`));
    expect(company.modules.includes(e.moduleId), at(`estimate ${e.number}: module is enabled`));
    expect(e.lineItems.length > 0 && isUnique(e.lineItems.map((li) => li.id)) && totals.total > 0, at(`estimate ${e.number}: has line items and a total`));
    // A calculator discount is a negative line with no cost; everything else sells above cost.
    expect(e.lineItems.every((li) => li.qty > 0 && li.name.length > 2 && (li.unitPrice < 0 ? li.unitCost === 0 : li.unitCost <= li.unitPrice)), at(`estimate ${e.number}: line items are priced above cost`));
    if (e.templateId) expect(ws.estimateTemplates.some((t) => t.id === e.templateId && t.moduleId === e.moduleId), at(`estimate ${e.number}: template resolves`));
    if (e.leadId) expect(leads.get(e.leadId)?.estimateId === e.id, at(`estimate ${e.number}: lead resolves and points back`));
    const stamps = [e.createdAt, e.sentAt, e.viewedAt, e.decidedAt].filter((t): t is string => t !== undefined).map(ms);
    expect(stamps.every((t, i) => t <= now && (i === 0 || t >= stamps[i - 1])), at(`estimate ${e.number}: created ≤ sent ≤ viewed ≤ decided ≤ now`));
    expect((e.status === "draft") === (e.sentAt === undefined), at(`estimate ${e.number}: only drafts are unsent`));
    if (e.sentAt && dayOf(e.sentAt) <= -2) expect(onWeekday(e.sentAt), at(`estimate ${e.number}: the office sent it on a working day`));
    if (e.status === "viewed") expect(e.viewedAt !== undefined && e.decidedAt === undefined, at(`estimate ${e.number}: viewed, not decided`));
    if (e.status === "sent") expect(e.viewedAt === undefined, at(`estimate ${e.number}: sent and not opened`));
    expect((e.status === "accepted" || e.status === "declined") === (e.decidedAt !== undefined), at(`estimate ${e.number}: decided estimates have a decision date`));
    expect((ms(e.validUntil) < now) === (e.status === "expired") || e.status === "accepted" || e.status === "declined", at(`estimate ${e.number}: expired exactly when past its validity`));
    if (e.status === "accepted") expect(ws.jobs.some((j) => j.estimateId === e.id), at(`estimate ${e.number}: an accepted estimate has a job`));
  }
  // Staff-built estimates read like a contractor's: a job with a template or a takeoff is itemized from the price book,
  // never crew hours plus one lump of materials, and what a line measures is the size of a job, not a stray few feet.
  for (const e of ws.estimates.filter((x) => x.origin === "manual")) {
    const trade = tradeById.get(e.moduleId);
    const ref = trade?.jobTypes.find((r) => r.title === e.title);
    if (trade && ref && (ref.template || takeoffFor(trade.id, ref.title))) {
      expect(e.lineItems.every((li) => li.name !== trade.profile.supplies), at(`estimate ${e.number}: "${e.title}" is itemized, not hours and one lot`));
    }
    expect(e.lineItems.every((li) => (li.unit !== "sq ft" || li.qty >= 10) && (li.unit !== "lf" || li.qty >= 5)), at(`estimate ${e.number}: measured lines are the size of a job`));
    const permits = e.lineItems.filter((li) => li.kind === "permit" && !li.optional).length;
    expect(permits <= 1, at(`estimate ${e.number}: one permit at most`));
    // The scope says what this job is — never the category's sales line — and never a size the lines contradict.
    if (ref) expect(!e.scope.includes(ref.category.description), at(`estimate ${e.number}: the scope describes the job, not the "${ref.category.name}" category`));
    expect(!STATED_SIZE.test(e.scope), at(`estimate ${e.number}: the scope states no size the lines may contradict ("${STATED_SIZE.exec(e.scope)?.[0]}")`));
    // A per-fixture line counts the fixtures on the estimate, never more.
    const fixtures = e.lineItems.filter((li) => li.unit === "ea" && li.kind === "equipment" && /toilet|vanity|tub|shower pan|sink|faucet/i.test(li.name)).reduce((n, li) => n + li.qty, 0);
    const roughIns = e.lineItems.filter((li) => /per fixture/i.test(li.name)).reduce((n, li) => n + li.qty, 0);
    if (roughIns > 0 && fixtures > 0) expect(roughIns <= fixtures + 1, at(`estimate ${e.number}: ${roughIns} fixture rough-ins for ${fixtures} fixtures`));
  }
  // Every kind of job a live module sells is quoted from a template or a takeoff, so none falls back to plain rows.
  for (const trade of trades.filter((t) => MODULE_BY_ID[t.id].status === "live")) {
    const bare = trade.jobTypes.filter((ref) => !ref.template && !takeoffFor(trade.id, ref.title)).map((ref) => ref.title);
    expect(bare.length === 0, at(`${trade.id}: every job type has a template or a takeoff (missing: ${bare.join(", ")})`));
  }

  /* ── jobs ── */
  const jobsByNumber = [...ws.jobs].sort((a, b) => a.number.localeCompare(b.number));
  expect(jobsByNumber.every((j, i) => j.number === `JOB-${2001 + i}`), at("job numbers run JOB-2001… without gaps"));
  expect(jobsByNumber.every((j, i) => i === 0 || dayOf(j.scheduledStart) >= dayOf(jobsByNumber[i - 1].scheduledStart)), at("job numbers ascend with their start dates"));
  if (ws.jobs.length >= 10) {
    for (const status of ["in_progress", "scheduled", "on_hold", "completed", "invoiced"] as const) expect(ws.jobs.some((j) => j.status === status), at(`a job is ${status}`));
    const finished = ws.jobs.filter((j) => j.completedAt !== undefined);
    expect(finished.filter((j) => now - ms(j.completedAt as string) <= 60 * DAY).length >= finished.length * 0.35, at("many jobs were completed in the last 60 days"));
    const margins = finished.map((j) => 1 - costOf(j) / j.revenue).sort((a, b) => a - b);
    const median = margins[Math.floor(margins.length / 2)] ?? 0;
    expect(between(median, 0.28, 0.56), at(`typical gross margin is believable (median ${median.toFixed(2)})`));
    expect(finished.filter((j) => costOf(j) > budgetOf(j)).length >= 1, at("a job or two ran over budget"));
    expect(finished.filter((j) => costOf(j) <= budgetOf(j)).length > finished.length * 0.6, at("most jobs came in on or under budget"));
  }
  for (const lead of ws.leads.filter((l) => l.stage === "won")) {
    const theirs = ws.jobs.filter((j) => j.leadId === lead.id);
    expect(theirs.length === 1 && theirs[0].estimateId === lead.estimateId && theirs[0].customerId === lead.customerId, at(`won lead ${lead.id} has exactly one job, from its estimate`));
  }
  for (const j of ws.jobs) {
    const trade = tradeById.get(j.moduleId);
    expect(customers.has(j.customerId) && company.modules.includes(j.moduleId), at(`job ${j.number}: customer resolves and module is enabled`));
    expect(members.has(j.leadTechId) && j.crewIds.includes(j.leadTechId) && j.crewIds.every((id) => members.has(id)) && isUnique(j.crewIds), at(`job ${j.number}: lead tech and crew resolve`));
    if (j.estimateId) expect(estimates.get(j.estimateId)?.status === "accepted", at(`job ${j.number}: comes from an accepted estimate`));
    if (j.leadId) expect(leads.get(j.leadId)?.stage === "won", at(`job ${j.number}: its lead is won`));
    expect(j.tasks.length > 0 && isUnique(j.tasks.map((t) => t.id)), at(`job ${j.number}: has tasks`));
    const done = j.tasks.filter((t) => t.done).length;
    expect(j.progress === Math.round((done / Math.max(1, j.tasks.length)) * 100), at(`job ${j.number}: progress ${j.progress} matches ${done}/${j.tasks.length} tasks`));
    expect(j.tasks.every((t) => t.done === (t.doneAt !== undefined) && (!t.done || members.has(t.doneById ?? ""))), at(`job ${j.number}: done tasks say when and by whom`));
    const stageIds = trade?.workflow.map((s) => s.id) ?? [];
    expect(j.tasks.every((t) => stageIds.includes(t.stageId)), at(`job ${j.number}: tasks belong to workflow stages`));
    const firstOpen = stageIds.findIndex((id) => j.tasks.some((t) => t.stageId === id && !t.done));
    expect(j.stageIndex === (firstOpen === -1 ? Math.max(0, stageIds.length - 1) : firstOpen), at(`job ${j.number}: stageIndex is the first stage with open tasks`));
    const finishedJob = j.status === "completed" || j.status === "invoiced";
    expect(finishedJob === (j.completedAt !== undefined) && (!finishedJob || j.progress === 100), at(`job ${j.number}: finished jobs are 100% and dated`));
    if (j.status === "scheduled") expect(j.progress === 0 && ms(j.scheduledStart) > now, at(`job ${j.number}: scheduled job has not started`));
    if (j.status === "in_progress" || j.status === "on_hold") expect(between(j.progress, 1, 99) && ms(j.scheduledStart) <= now, at(`job ${j.number}: active job is partly done`));
    expect(ms(j.scheduledStart) <= ms(j.scheduledEnd) && (j.completedAt === undefined || ms(j.completedAt) <= now), at(`job ${j.number}: dates are in order`));
    expect(j.revenue > 0 && between(j.paid, 0, j.invoiced) && j.invoiced <= j.revenue, at(`job ${j.number}: paid ≤ invoiced ≤ revenue`));
    if (j.status === "invoiced") expect(j.invoiced === j.revenue, at(`job ${j.number}: an invoiced job is invoiced in full`));
    expect(Object.values(j.costs).every((v) => v >= 0) && budgetOf(j) > 0 && budgetOf(j) < j.revenue, at(`job ${j.number}: budget is positive and below revenue`));
    expect(j.notes.every((n) => members.has(n.authorId) && ms(n.at) <= now) && j.photos.every((p) => members.has(p.authorId) && ms(p.at) <= now), at(`job ${j.number}: notes and photos have authors and past dates`));
    if (j.status === "in_progress") expect(j.notes.length > 0 && j.photos.length > 0 && costOf(j) > 0, at(`job ${j.number}: a job in progress has notes, photos and costs`));
  }
  const active = ws.jobs.filter((j) => j.status === "in_progress");
  const onSiteToday = active.filter((j) => today.some((a) => a.type === "job" && a.jobId === j.id));
  expect(onSiteToday.length >= active.length * 0.6, at(`jobs in progress have a crew on site today (${onSiteToday.length}/${active.length})`));

  // The right people on the right work.
  const technicians = ws.team.filter((m) => m.role === "technician");
  const canDo = (memberId: string, moduleId: string): boolean => (members.get(memberId)?.skills as string[] | undefined)?.includes(moduleId) ?? false;
  const staffable = ws.jobs.filter((j) => technicians.some((t) => canDo(t.id, j.moduleId)));
  const wellLed = staffable.filter((j) => canDo(j.leadTechId, j.moduleId));
  expect(wellLed.length >= staffable.length * 0.9, at(`jobs are led by someone of the trade (${wellLed.length}/${staffable.length})`));
  for (const j of staffable) {
    expect(j.crewIds.filter((id) => id !== j.leadTechId).every((id) => canDo(id, j.moduleId)), at(`job ${j.number}: helpers on the crew have the trade`));
  }
  // Nobody leads two one-visit jobs at the same time, calendar window or not — and inside the window each is on the calendar.
  const oneVisit = ws.jobs.filter((j) => dayOf(j.scheduledStart) === dayOf(j.scheduledEnd));
  for (const j of oneVisit) {
    const clash = oneVisit.find((o) => o.id !== j.id && o.leadTechId === j.leadTechId && ms(o.scheduledStart) < ms(j.scheduledEnd) && ms(j.scheduledStart) < ms(o.scheduledEnd));
    expect(clash === undefined, at(`job ${j.number}: its lead is not on ${clash?.number} at the same time`));
    if (between(dayOf(j.scheduledStart), -14, 14)) {
      const visit = ws.appointments.find((a) => a.type === "job" && a.jobId === j.id);
      expect(visit !== undefined && visit.start === j.scheduledStart && visit.end === j.scheduledEnd, at(`job ${j.number}: is on the calendar at the time the job says`));
    }
  }
  for (const j of ws.jobs) {
    // Work that is running or paused across days is work that takes days.
    if (j.status === "in_progress" || j.status === "on_hold") expect(dayOf(j.scheduledEnd) > dayOf(j.scheduledStart), at(`job ${j.number}: a ${j.status} job spans more than one day`));
    expect(isUnique(j.notes.map((n) => n.body)), at(`job ${j.number}: no note is repeated`));
    // The office writes its note when the job is booked, the crew writes theirs once they are on site.
    expect(j.notes.every((n) => (n.kind === "note") === (ms(n.at) < ms(j.scheduledStart))), at(`job ${j.number}: office notes come before the work, crew notes after it starts`));
    if (j.completedAt !== undefined && dayOf(j.scheduledStart) === dayOf(j.scheduledEnd)) {
      expect(j.notes.every((n) => !/tomorrow|overnight|in the morning/i.test(n.body)), at(`job ${j.number}: a one-day job leaves nothing for tomorrow`));
    }
    // A business does not get its kitchen or basement done.
    if (/kitchen|basement|sunroom|bump-out|garage conversion/i.test(j.title)) expect(customers.get(j.customerId)?.type === "residential", at(`job ${j.number}: "${j.title}" is for a home`));
  }
  expect(isUnique(active.map((j) => j.title)), at("the jobs in progress are different kinds of work"));
  // What a job works through is its own part of the workflow: no Manual J on a diagnostic call, no inspector on a job
  // with no permit. The crew's day checklists are the job's own tasks, and what the crew finished is ticked off on it.
  for (const j of ws.jobs) {
    const trade = tradeById.get(j.moduleId);
    if (!trade || MODULE_BY_ID[j.moduleId].status !== "live") continue;
    const steps = new Set(trade.workflow.flatMap((stage) => stage.checklist));
    const upkeep = new Set(trade.profile.maintenance?.checklist.map((line) => line.value) ?? []);
    expect(j.tasks.every((t) => steps.has(t.label) || upkeep.has(t.label) || OWN_TASK.test(t.label)), at(`job ${j.number}: tasks are workflow steps or the job's own work`));
    expect(isUnique(j.tasks.map((t) => t.label)), at(`job ${j.number}: no task is listed twice`));
    for (const [step, work] of ONLY_FOR[j.moduleId] ?? []) {
      const odd = j.tasks.find((t) => step.test(t.label));
      expect(odd === undefined || work.test(j.title), at(`job ${j.number}: "${j.title}" does not "${odd?.label}"`));
    }
    const estimate = j.estimateId ? estimates.get(j.estimateId) : undefined;
    if (estimate?.origin === "manual" && !estimate.lineItems.some((li) => li.kind === "permit" && !li.optional)) {
      expect(j.tasks.every((t) => !PERMIT_STEP.test(t.label)), at(`job ${j.number}: no permit on the estimate, no permit or inspection steps`));
    }
    const visits = ws.appointments.filter((a) => a.type === "job" && a.jobId === j.id);
    const tasks = new Map(j.tasks.map((t) => [t.label, t]));
    expect(visits.every((a) => a.checklist.every((c) => tasks.has(c.label) || ONE_VISIT_STEPS.has(c.label))), at(`job ${j.number}: the crew's day checklists are the job's own tasks`));
    if (j.status === "in_progress") {
      // A step last on a day that is behind us is done on the job; one first on today or later is not.
      for (const [label, task] of tasks) {
        const days = visits.filter((a) => a.checklist.some((c) => c.label === label)).map((a) => dayOf(a.start));
        if (days.length === 0) continue;
        if (Math.max(...days) < 0) expect(task.done, at(`job ${j.number}: "${label}" was the crew's work on a day that is over, so it is done`));
        if (Math.min(...days) >= 0) expect(!task.done, at(`job ${j.number}: "${label}" is still ahead of the crew, so it is open`));
      }
    }
  }
  // Each crew day of a longer job says which day it is, and never works through the paperwork stages on site.
  for (const a of ws.appointments.filter((x) => x.type === "job")) {
    const job = jobs.get(a.jobId ?? "");
    if (!job) continue;
    const count = /— Day (\d+) of (\d+)$/.exec(a.title);
    if (dayOf(job.scheduledEnd) > dayOf(job.scheduledStart)) expect(count !== null && Number(count[1]) >= 1 && Number(count[1]) <= Number(count[2]), at(`appointment ${a.id}: a crew day is numbered ("${a.title}")`));
    else expect(a.title === job.title, at(`appointment ${a.id}: a one-visit job is on the calendar under its own name`));
    const paperwork = tradeById.get(job.moduleId)?.workflow.filter((s) => /assessment|consult|measure|permit|order|selection|load calculation|design/i.test(s.name)).flatMap((s) => s.checklist) ?? [];
    expect(a.checklist.every((item) => !paperwork.includes(item.label)), at(`appointment ${a.id}: the crew's checklist is on-site work`));
  }

  /* ── expenses ── */
  if (company.seatsUsed >= 4) expect(between(ws.expenses.length, 70, 400), at(`expense count is in range (${ws.expenses.length})`));
  expect(ws.expenses.every((e, i) => i === 0 || e.date <= ws.expenses[i - 1].date), at("expenses are newest first"));
  /** Job costs of the work beyond the jobs on record: payroll runs, supplier invoices, subcontractor invoices. */
  const payable = (description: string): boolean => /^(Field payroll|Materials on account|.+ subcontracts), /.test(description);
  for (const e of ws.expenses) {
    expect(members.has(e.memberId) && e.amount > 0 && e.vendor.length > 1 && e.description.length > 3, at(`expense ${e.id}: has an owner, vendor, description and amount`));
    expect(ms(e.date) <= now && now - ms(e.date) <= 121 * DAY, at(`expense ${e.id}: within the last 120 days`));
    if (e.jobId) expect(jobs.has(e.jobId), at(`expense ${e.id}: job resolves`));
    // Overhead never carries a job; a job cost carries its job, unless it pays for the business's work as a whole.
    const jobCost = ["materials", "labor", "subcontractor"].includes(e.category);
    expect(jobCost ? e.jobId !== undefined || payable(e.description) : e.jobId === undefined || e.category === "other", at(`expense ${e.id}: job costs carry a job or pay for the whole business's work, overhead carries none`));
    // Crews are paid through payroll, never per job.
    expect(e.category !== "labor" || (e.jobId === undefined && e.vendor === "Gusto Payroll"), at(`expense ${e.id}: labor is a payroll run`));
  }
  if (ws.expenses.length >= 40) {
    const shares = (status: string): number => ws.expenses.filter((e) => e.status === status).length;
    expect(shares("approved") > ws.expenses.length * 0.85 && shares("pending") >= 2 && between(shares("rejected"), 1, 2), at("expenses are mostly approved, a handful pending, one or two rejected"));
    expect(ws.expenses.filter((e) => e.hasReceipt).length > ws.expenses.length * 0.7, at("most expenses have a receipt"));
    expect(ws.expenses.some((e) => e.vendor === "GoHighLevel") && ws.expenses.some((e) => e.vendor === "Google Ads"), at("overhead includes GoHighLevel and Google Ads"));
    if (company.status === "active") expect(ws.expenses.some((e) => e.category === "software" && e.amount === company.mrr), at("overhead includes the platform subscription at the company's MRR"));
    // Field payroll needs technicians: an owner working alone pays no one.
    const crewed = ws.jobs.length > 0 && ws.team.some((m) => m.role === "technician");
    const expected = crewed ? (["fuel", "marketing", "insurance", "software", "office", "materials", "labor"] as const) : ws.jobs.length > 0 ? (["fuel", "marketing", "insurance", "software", "office", "materials"] as const) : (["fuel", "marketing", "insurance", "software", "office"] as const);
    for (const category of expected) expect(ws.expenses.some((e) => e.category === category), at(`there are ${category} expenses`));
  }
  // Job-cost expenses add up to each job's actual costs, bucket by bucket (its crew's hours are in the payroll runs).
  const bucketOf = (category: string): keyof JobCosts => (category === "materials" ? "materials" : category === "labor" ? "labor" : category === "subcontractor" ? "subcontractors" : "other");
  for (const j of ws.jobs) {
    const theirs = ws.expenses.filter((e) => e.jobId === j.id);
    if (theirs.length === 0) continue;
    for (const bucket of ["materials", "subcontractors", "other"] as const) {
      const logged = sum(theirs.filter((e) => bucketOf(e.category) === bucket).map((e) => e.amount));
      expect(Math.abs(logged - j.costs[bucket]) < 0.02, at(`job ${j.number}: ${bucket} expenses (${logged.toFixed(2)}) add up to its costs (${j.costs[bucket]})`));
    }
  }
  const boughtFor = (j: Job): number => j.costs.materials + j.costs.subcontractors + j.costs.other;
  expect(ws.jobs.filter((j) => boughtFor(j) > 0).every((j) => ws.expenses.some((e) => e.jobId === j.id)), at("every job with materials, subcontractors or permits has expenses behind them"));
  checkExpenseMonths(company, ws, moment);
  // A receipt comes from a supplier that sells what is on it, and only a project calls in a subcontractor.
  for (const e of ws.expenses.filter((x) => x.jobId !== undefined)) {
    const range = SPECIALIST_RANGE[e.vendor];
    const items = e.description.split(" · ")[0].split("; ");
    if (e.category === "materials" && range) expect(items.every((item) => range.test(item)), at(`expense ${e.id}: ${e.vendor} sells "${items.join("; ")}"`));
    const job = jobs.get(e.jobId ?? "");
    const kind = job ? tradeById.get(job.moduleId)?.jobTypes.find((r) => r.title === job.title)?.kind : undefined;
    if (e.category === "subcontractor" && kind) expect(kind === "project", at(`expense ${e.id}: a ${kind} job ("${job?.title}") calls in no subcontractor`));
  }

  /* ── conversations ── */
  // GoHighLevel carries every message: a company that never connected it has none (ghl.check holds that story).
  if (company.seatsUsed >= 4 && company.modules.length > 0 && company.ghl.status !== "pending") expect(between(ws.conversations.length, 6, 22), at(`conversation count is in range (${ws.conversations.length})`));
  expect(isUnique(ws.conversations.map((c) => c.customerId)), at("one thread per customer"));
  expect(ws.conversations.every((c, i) => i === 0 || c.lastMessageAt <= ws.conversations[i - 1].lastMessageAt), at("conversations are newest first"));
  const workflowNames = new Set(ws.automations.map((a) => a.ghlWorkflowName));
  for (const c of ws.conversations) {
    const last = c.messages[c.messages.length - 1];
    expect(customers.has(c.customerId) && (c.assigneeId === undefined || members.has(c.assigneeId)), at(`conversation ${c.id}: customer and assignee resolve`));
    // Threads greet people by first name, so they are with people: "Hi Pinnacle," to a realty group would not do.
    expect(customers.get(c.customerId)?.type === "residential", at(`conversation ${c.id}: is with a person, not a business account`));
    // A sentence never lower-cases an acronym or stumbles over a title ("your aC tune-up", "the replace my roof").
    expect(c.messages.every((m) => !/\b[a-z][A-Z]{1,3}\b|\b(your|the) (replace|remodel|repair|finish|install|add|fix|upgrade) (my|a|an|or)\b/.test(m.body)), at(`conversation ${c.id}: titles read naturally inside sentences`));
    expect(c.messages.length > 0 && c.lastMessageAt === last?.at && ms(c.lastMessageAt) <= now, at(`conversation ${c.id}: lastMessageAt is its last message`));
    expect(c.messages.every((m, i) => i === 0 || m.at > c.messages[i - 1].at) && isUnique(c.messages.map((m) => m.id)), at(`conversation ${c.id}: messages are in order`));
    let trailing = 0;
    for (let i = c.messages.length - 1; i >= 0 && c.messages[i].direction === "inbound"; i -= 1) trailing += 1;
    expect(c.unreadCount <= trailing, at(`conversation ${c.id}: unread count is covered by trailing inbound messages`));
    for (const m of c.messages) {
      expect(m.body.trim().length > 0 && !/\{\{/.test(m.body) && !/undefined|NaN/.test(m.body), at(`conversation ${c.id}: message text is complete`));
      if (m.automated) expect(m.direction === "outbound" && m.authorId === undefined && workflowNames.has(m.workflowName ?? ""), at(`conversation ${c.id}: automated message names a real workflow`));
      else if (m.direction === "outbound") expect(members.has(m.authorId ?? ""), at(`conversation ${c.id}: outbound message has an author`));
      else expect(m.authorId === undefined && m.status === undefined, at(`conversation ${c.id}: inbound message has no author`));
      const hour = new Date(m.at).getHours();
      if (!m.automated) expect(between(hour, 7, 22), at(`conversation ${c.id}: nobody writes in the middle of the night`));
      // A call-back that names who is coming and when offers a window the calendar can take.
      const offer = /I can have (\S+) out (\w+) (morning|afternoon)\. Does between \d+ and \d+ work\?/.exec(m.body);
      if (offer) {
        const [, who, weekdayName, part] = offer;
        const date = [1, 2, 3, 4, 5, 6, 7].map((ahead) => addDays(startOfDay(moment.now), ahead)).find((candidate) => format(candidate, "EEEE") === weekdayName);
        const from = date ? set(date, { hours: part === "morning" ? 8 : 15 }).getTime() : 0;
        const free = ws.team.filter((p) => p.name.split(" ")[0] === who).some((p) => !ws.appointments.some((a) => a.assigneeIds.includes(p.id) && ms(a.start) < from + 2 * HOUR && ms(a.end) > from));
        expect(date !== undefined && free, at(`conversation ${c.id}: ${who} is free on the ${weekdayName} ${part} the text offers`));
      }
    }
  }
  // Two crews never send word for word the same update, and two customers never answer it the same way.
  const personal = ws.conversations.flatMap((c) => c.messages.filter((m) => /here with today's update|^Looks great! One question/.test(m.body)).map((m) => m.body.replace(/^Hi \w+, \w+ here/, "")));
  expect(isUnique(personal), at("crew updates and the replies to them are not repeated across threads"));
  for (const c of ws.conversations) {
    for (const m of c.messages) {
      // Moving an appointment off a day that has already come, or calling next week's Saturday "Saturday", does not happen.
      const moved = /Something came up on (\w+)(?:, (\w+ \d+))?\./.exec(m.body);
      if (!moved) continue;
      const ahead = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((n) => addDays(startOfDay(new Date(m.at)), n));
      const day = ahead.find((d) => format(d, "EEEE") === moved[1] && (moved[2] === undefined || format(d, "MMM d") === moved[2]));
      expect(day !== undefined && (moved[2] !== undefined || day.getTime() - startOfDay(new Date(m.at)).getTime() <= 7 * DAY), at(`conversation ${c.id}: "${moved[0]}" names a day still ahead`));
    }
  }
  if (ws.conversations.length >= 6) {
    expect(ws.conversations.some((c) => c.unreadCount > 0), at("some threads have unread messages"));
    expect(ws.conversations.some((c) => c.messages.some((m) => m.automated)), at("some messages were sent by workflows"));
    // "Recent" is counted in waking hours: nobody texts between 10 pm and 7 am, so a night does not age the inbox.
    // (Measured on the clock instead, this failed every morning between about 5:20 and 7:30.)
    // A disconnected inbox stopped at its last sync (ghl.check).
    if (company.ghl.status !== "disconnected") expect(wakingMinutesBetween(ms(ws.conversations[0].lastMessageAt), now) <= 5 * 60, at("the newest thread is from the last waking hours"));
  }

  /* ── automations ── */
  expect(between(ws.automations.length, 12, 14), at(`12–14 automations (${ws.automations.length})`));
  for (const trigger of TRIGGERS) expect(ws.automations.some((a) => a.trigger.type === trigger), at(`an automation listens for ${trigger}`));
  expect(ws.automations.filter((a) => !a.enabled).length === 2, at("two automations are switched off"));
  expect(isUnique(ws.automations.map((a) => a.ghlWorkflowId)) && isUnique(ws.automations.map((a) => a.name)), at("automation names and workflow ids are unique"));
  for (const a of ws.automations) {
    expect(between(a.steps.length, 2, 5) && between(a.successRate, 0.93, 1) && a.runs30d >= 0, at(`automation "${a.name}": 2–5 steps, success rate in range`));
    // Workflows run in GoHighLevel: never before it is connected (ghl.check).
    if (company.ghl.status !== "pending") expect(a.lastRunAt !== undefined && ms(a.lastRunAt) <= now, at(`automation "${a.name}": has run`));
    if (a.trigger.type === "lead_stage_changed") expect(a.trigger.stage !== undefined, at(`automation "${a.name}": names its stage`));
    if (a.trigger.type === "job_status_changed") expect(a.trigger.jobStatus !== undefined, at(`automation "${a.name}": names its job status`));
  }
  expect(ws.automations.some((a) => a.steps.some((s) => s.detail.includes("{{contact.first_name}}"))), at("message previews use merge fields"));

  /* ── sync log ── */
  const status = company.ghl.status;
  const count = (s: string): number => ws.syncEvents.filter((e) => e.status === s).length;
  expect(ws.syncEvents.every((e, i) => i === 0 || e.at <= ws.syncEvents[i - 1].at), at("sync events are newest first"));
  expect(ws.syncEvents.every((e) => ms(e.at) <= now && e.summary.length > 8 && / · \w+$/.test(e.detail)), at("sync events have a summary and an endpoint-like detail"));
  if (status === "pending") expect(ws.syncEvents.length === 0, at("a company that never connected has no sync events"));
  else if (company.seatsUsed >= 4) expect(between(ws.syncEvents.length, 36, 74), at(`sync log size is in range (${ws.syncEvents.length})`));
  // Each entry about a record names it, as the store does, so a record can show its own sync history: the customer for
  // contact and conversation events, the lead or the job for opportunity events, the customer or the job for notes,
  // the appointment, the estimate, the automation for a workflow run. A scheduled pull or a dropped connection is about no record.
  const recordKinds: Record<SyncEntity, { has: (id: string) => boolean }[]> = {
    contact: [customers], conversation: [customers], opportunity: [leads, jobs], note: [customers, jobs],
    appointment: [new Set(ws.appointments.map((a) => a.id))], estimate: [estimates], workflow: [new Set(ws.automations.map((a) => a.id))],
  };
  for (const e of ws.syncEvents) {
    if (e.recordId !== undefined) {
      const id = e.recordId;
      expect(recordKinds[e.entity].some((kind) => kind.has(id)), at(`sync ${e.id}: its ${e.entity} record ${id} is in the workspace`));
    } else {
      const aboutNone =
        ws.customers.length === 0 ||
        /^(Scheduled sync|Scheduled sync failed|Connection lost)$/.test(e.action) ||
        (e.action === "Webhook timed out" && (e.entity === "opportunity" || e.entity === "appointment"));
      expect(aboutNone, at(`sync ${e.id}: "${e.action}" names the record it is about`));
    }
  }
  if (status === "connected" || status === "degraded") {
    expect(ws.syncEvents.every((e) => now - ms(e.at) <= 48 * HOUR + MINUTE), at("sync events are from the last 48 hours"));
    // "N need review" in the header is failed events plus open conflicts; "retrying" is counted apart and never alarming.
    const conflicts = ws.syncEvents.filter((e) => e.status === "conflict");
    const open = conflicts.filter((e) => e.conflict?.resolved === undefined);
    // A conflict needs a record to be about; a company without modules has none.
    if (ws.customers.length > 0) expect(open.length === (status === "degraded" ? 3 : 1), at(`${status === "degraded" ? "three unresolved conflicts" : "one unresolved conflict"} (${open.length})`));
    for (const e of conflicts) {
      const c = e.conflict;
      const stamped = c !== undefined && [c.appUpdatedAt, c.ghlUpdatedAt].every((t) => Number.isFinite(ms(t)) && ms(t) <= ms(e.at));
      expect(c !== undefined && c.field.length > 1 && c.appValue.length > 0 && c.ghlValue.length > 0 && c.appValue !== c.ghlValue && stamped, at(`conflict ${e.id}: both values and both times, neither after the clash`));
      // It is about a record in the workspace, and its summary names it.
      const who = ws.customers.find((x) => e.summary.includes(x.name));
      expect(who !== undefined, at(`conflict ${e.id}: the summary names a customer of the workspace ("${e.summary}")`));
      if (!c || !who) continue;
      if (c.field === "Phone") expect(c.appValue === who.phone, at(`conflict ${e.id}: the app's side is ${who.name}'s phone number`));
      if (e.entity === "appointment") expect(ws.appointments.some((a) => a.customerId === who.id && e.summary.includes(a.title)), at(`conflict ${e.id}: names one of ${who.name}'s appointments`));
      if (c.field === "Pipeline stage") expect(ws.leads.some((l) => l.customerId === who.id && e.summary.includes(l.title) && STAGE_BY_ID[l.stage].name === c.appValue), at(`conflict ${e.id}: names one of ${who.name}'s leads, at the stage the app has`));
      if (c.field === "Opportunity value") expect(ws.estimates.some((x) => x.customerId === who.id && e.summary.includes(x.number)), at(`conflict ${e.id}: names one of ${who.name}'s estimates`));
    }
    expect(count("retrying") === 1, at("one change is retrying"));
    expect(ws.syncEvents.every((e) => (e.status === "failed" || e.status === "retrying") === (e.error !== undefined)), at("failed and retrying events explain themselves"));
    expect(count("success") > ws.syncEvents.length * 0.6, at("most sync events succeeded"));
    for (const entity of SYNC_ENTITIES) if (company.seatsUsed >= 4) expect(ws.syncEvents.some((e) => e.entity === entity), at(`sync log covers ${entity}`));
    for (const direction of ["push", "pull"] as const) expect(ws.syncEvents.some((e) => e.direction === direction), at(`sync log has ${direction} events`));
    // Failures are the admin console's 24-hour error count: nothing older is left in the log.
    expect(ws.syncEvents.every((e) => e.status !== "failed" || now - ms(e.at) <= 24 * HOUR), at("no failed event is older than 24 hours"));
    const lastDay = ws.syncEvents.filter((e) => e.status === "failed" && now - ms(e.at) <= 24 * HOUR).length;
    if (moment.live) expect(lastDay === company.ghl.errors24h, at(`failures in the last 24 h match the connection's error count (${lastDay} vs ${company.ghl.errors24h})`));
    const newest = ws.syncEvents.find((e) => e.status === "success");
    if (moment.live && company.ghl.lastSyncAt) expect(newest !== undefined && Math.abs(ms(newest.at) - ms(company.ghl.lastSyncAt)) <= MINUTE, at("the newest successful sync is the connection's last sync"));
    const named = ws.syncEvents.filter((e) => ws.customers.some((c) => e.summary.includes(c.name))).length;
    if (ws.customers.length > 0) expect(named > ws.syncEvents.length * 0.4, at("sync summaries name real customers"));
  }
  if (status === "disconnected") {
    const lastSync = company.ghl.lastSyncAt ? ms(company.ghl.lastSyncAt) : 0;
    expect(ws.syncEvents.filter((e) => e.status === "success").every((e) => ms(e.at) <= lastSync), at("no sync has succeeded since the connection dropped"));
    expect(ws.syncEvents.some((e) => e.status === "success") && ws.syncEvents.some((e) => e.status === "failed" && e.detail.endsWith("· queued")), at("older successes, recent queued changes"));
    expect(ws.syncEvents[0]?.status === "failed", at("the newest event of a disconnected company is a failure"));
  }

  /* ── feed and notifications ── */
  expect(ws.activity.every((a, i) => i === 0 || a.at <= ws.activity[i - 1].at), at("activity is newest first"));
  if (company.seatsUsed >= 4 && company.modules.length > 0) {
    expect(between(ws.activity.length, 30, 40), at(`about 40 activity items (${ws.activity.length})`));
    // A company that never connected GoHighLevel has no messages, workflow runs or estimates opened online to announce.
    expect(between(ws.notifications.length, company.ghl.status === "pending" ? 5 : 8, 12), at(`about 12 notifications (${ws.notifications.length})`));
    expect(ws.notifications.some((n) => !n.read) && ws.notifications.some((n) => n.read), at("some notifications are unread, some read"));
    expect(new Set(ws.activity.map((a) => a.kind)).size >= 4, at("the feed mixes kinds of activity"));
  }
  for (const a of ws.activity) {
    expect((a.actorId === undefined || members.has(a.actorId)) && a.text.length > 6 && ms(a.at) <= now, at(`activity ${a.id}: actor resolves`));
    expect(a.href === undefined || a.href.startsWith("/app"), at(`activity ${a.id}: links into the workspace`));
    const target = /^\/app\/(pipeline|estimates|jobs|inbox)\/([^/?]+)$/.exec(a.href ?? "");
    if (target) {
      const pool = target[1] === "pipeline" ? leads : target[1] === "estimates" ? estimates : target[1] === "jobs" ? jobs : new Map(ws.conversations.map((c) => [c.id, c]));
      expect(pool.has(target[2]), at(`activity ${a.id}: ${a.href} points at a real record`));
    }
  }
  for (const n of ws.notifications) expect(n.title.length > 3 && n.body.length > 3 && ms(n.at) <= now && (n.href === undefined || n.href.startsWith("/app")), at(`notification ${n.id}: complete`));

  /* ── analytics: the whole business, of which the records are the recent working set ── */
  checkAnalytics(company, ws, moment, trades);
  checkTeamRevenue(company, ws, moment, trades);
  expect(sum(ws.analytics.leadsBySource.map((s) => s.count)) === ws.leads.length, at("leads by source add up to the lead count"));
  expect(ws.analytics.leadsBySource.every((s) => s.count === ws.leads.filter((l) => l.source === s.source).length && s.won === ws.leads.filter((l) => l.source === s.source && l.stage === "won").length), at("leads by source match the leads"));

  /* ── catalog copies and settings ── */
  expect(ws.priceBook.every((p) => p.id.startsWith(`${company.id}_`) && company.modules.includes(p.moduleId) && p.unitCost < p.unitPrice), at("price book items are the company's own copies"));
  expect(ws.estimateTemplates.every((t) => t.id.startsWith(`${company.id}_`) && company.modules.includes(t.moduleId) && t.lineItems.length > 0), at("estimate templates are the company's own copies"));
  expect(Object.keys(ws.calculators).every((id) => (company.modules as string[]).includes(id)), at("calculators only for enabled modules"));
  // A live module ships its whole catalog, so nothing a company sells comes from a trade profile's fallback.
  for (const trade of trades) {
    const mod = MODULE_BY_ID[trade.id];
    if (mod.status !== "live") continue;
    const names = new Set(mod.serviceCategories.map((c) => c.name));
    expect(mod.serviceCategories.length > 0 && trade.categories.every((c) => mod.serviceCategories.includes(c)) && trade.workflow === mod.workflow, at(`${trade.id}: services and workflow are the module's own`));
    expect(ws.jobs.filter((j) => j.moduleId === trade.id).every((j) => names.has(j.serviceCategory)), at(`${trade.id}: job categories are the module's own`));
    expect(ws.priceBook.some((p) => p.moduleId === trade.id) && ws.estimateTemplates.some((t) => t.moduleId === trade.id) && (ws.calculators[trade.id]?.services.length ?? 0) > 0, at(`${trade.id}: price book, templates and calculator were copied`));
  }

  /* ── service scope: everything is inside the company's modules and the categories it was granted ── */
  // The workspace's copies are already narrowed: a company that switched nothing off sees them exactly as stored.
  const catalog = catalogFor(company, ws);
  const ids = (items: { id: string }[]): string => items.map((item) => item.id).sort().join();
  expect(ids(catalog.priceBook) === ids(ws.priceBook), at("the price book is exactly the catalog's"));
  expect(ids(catalog.templates) === ids(ws.estimateTemplates), at("the estimate templates are exactly the catalog's"));
  expect(
    catalog.calculators.length === Object.keys(ws.calculators).length && catalog.calculators.every((config) => ids(config.services) === ids(ws.calculators[config.moduleId]?.services ?? [])),
    at("the calculators are exactly the catalog's"),
  );
  const grantedNames = new Map(catalog.modules.map((entry) => [entry.module.id, new Set(entry.granted.map((c) => c.name))]));
  const grants = (moduleId: ModuleId, category: string): boolean => grantedNames.get(moduleId)?.has(category) ?? false;
  for (const l of ws.leads) expect(grants(l.moduleId, l.serviceCategory), at(`lead ${l.id}: "${l.serviceCategory}" is a category the company was granted`));
  for (const j of ws.jobs) expect(grants(j.moduleId, j.serviceCategory), at(`job ${j.number}: "${j.serviceCategory}" is a category the company was granted`));
  for (const e of ws.estimates) if (e.templateId) expect(catalog.templates.some((t) => t.id === e.templateId && t.moduleId === e.moduleId), at(`estimate ${e.number}: its template is one the company sells`));
  // Calculator records come from a flow the company sells: named after it, filed under its category, priced by its questions.
  const flowFor = (moduleId: ModuleId, title: string): CalcService | undefined =>
    catalog.byModule[moduleId]?.calculator?.services.find((service) => service.name === title);
  for (const l of ws.leads.filter((x) => x.source === "calculator" && catalog.byModule[x.moduleId]?.calculator)) {
    const flow = flowFor(l.moduleId, l.title);
    const filed = flow?.categoryId ? catalog.categories.find((c) => c.id === flow.categoryId)?.name : l.serviceCategory;
    expect(flow !== undefined && filed === l.serviceCategory, at(`lead ${l.id}: "${l.title}" is a calculator flow the company sells, filed under its category`));
  }
  for (const e of ws.estimates.filter((x) => x.origin === "calculator" && catalog.byModule[x.moduleId]?.calculator)) {
    const flow = flowFor(e.moduleId, e.title);
    const asked = new Set(flow?.questions.map((q) => q.id));
    const lines = e.lineItems.map((li) => /^calc:([^:]+)/.exec(li.id)?.[1]);
    expect(flow !== undefined && lines.every((q) => q === "base" || (q !== undefined && asked.has(q))), at(`estimate ${e.number}: built in "${e.title}", a calculator flow the company sells`));
    // Its scope is what the customer chose, read back to the office — not the flow's sales line.
    expect(flow !== undefined && !e.scope.includes(flow.description) && e.scope.startsWith("Built by the customer in the online price calculator."), at(`estimate ${e.number}: the scope lists the customer's answers`));
  }
  // The job is the work itself: "Full bathroom remodel", not the flow the customer clicked ("Remodel my bathroom").
  const flowNames = new Set(catalog.calculators.flatMap((config) => config.services.map((s) => s.name)));
  for (const j of ws.jobs) expect(!flowNames.has(j.title), at(`job ${j.number}: is called after the work, not the calculator flow "${j.title}"`));
  // A narrowed module's catalog is all of the granted work: tagged items are for it, templates and flows quote it.
  for (const entry of catalog.modules.filter((m) => m.scoped)) {
    const granted = new Set(entry.granted.map((c) => c.id));
    expect(entry.priceBook.every((p) => !p.categoryIds || p.categoryIds.some((id) => granted.has(id))), at(`${entry.module.id}: no price-book item is only for work outside the scope`));
    expect(entry.templates.every((t) => t.categoryId !== undefined && granted.has(t.categoryId)), at(`${entry.module.id}: every template quotes a granted category`));
    expect((entry.calculator?.services ?? []).every((s) => s.categoryId !== undefined && granted.has(s.categoryId)), at(`${entry.module.id}: every calculator flow sells a granted category`));
  }
  checkBathroomWords(company, ws, at);
  checkVisitTimes(ws, at);
  checkHomes(ws, moment, at);
  const s = ws.settings;
  expect(between(s.taxRate, 0, 0.11) && s.estimateValidDays === 30 && s.estimatePrefix === "EST" && s.jobPrefix === "JOB", at("settings: tax, validity and prefixes"));
  expect(s.businessHours.start === 7 && s.businessHours.end === 18 && s.disabledServiceCategoryIds.length === 0, at("settings: business hours 7–18, nothing disabled"));
  expect(s.rolePermissions.owner.length > s.rolePermissions.technician.length, at("settings: role permissions are filled in"));
}

/* ── Times in notes ────────────────────────────────────────────────────── */

/** An hour of the working day as notes write it — "9", "12", "3", "4:30" — in minutes past midnight (the day runs 7 to 6). */
function noteTime(hours: string, minutes = "0"): number {
  const h = Number(hours);
  return (h <= 6 ? h + 12 : h) * 60 + Number(minutes);
}

/**
 * A time in a note agrees with the visit it is on: the dispatcher's "approved entry between 9 and 12" is never on a
 * 5 o'clock visit, the adjuster meets the crew when it arrives, a school-run note is on a visit right after one —
 * and a lead's "only available between 2 and 5" or "prefers a morning visit" is what the visit was booked for.
 */
function checkVisitTimes(ws: WorkspaceData, at: (message: string) => string): void {
  const minutesOf = (iso: string): number => new Date(iso).getHours() * 60 + new Date(iso).getMinutes();
  for (const a of ws.appointments) {
    if (!a.notes) continue;
    const start = minutesOf(a.start);
    const end = minutesOf(a.end);
    const label = `${a.id} ${a.type} ${a.start.slice(11, 16)}–${a.end.slice(11, 16)} "${a.notes}"`;
    const window = /between (\d{1,2})(?::(\d\d))? and (\d{1,2})(?::(\d\d))?/.exec(a.notes);
    if (window) expect(start >= noteTime(window[1], window[2]) && end <= noteTime(window[3], window[4]), at(`${label}: the visit is inside the window`));
    const until = /Nobody is home until (\d{1,2})(?::(\d\d))?/.exec(a.notes);
    if (until) expect(end <= noteTime(until[1], until[2]), at(`${label}: the visit is over before anyone is home`));
    if (/school run/.test(a.notes)) expect((start >= 450 && start <= 570) || (start >= 870 && start <= 990), at(`${label}: a school run is just over`));
    const meeting = /on site at (\d{1,2})(?::(\d\d))?/.exec(a.notes);
    if (meeting) expect(noteTime(meeting[1], meeting[2]) === start, at(`${label}: the meeting is when the visit starts`));
    const drop = /scheduled for (\d{1,2}):(\d\d)/.exec(a.notes);
    if (drop) expect(between(noteTime(drop[1], drop[2]), start - 60, start), at(`${label}: the delivery comes as the crew arrives`));
    const booked = /booked for (\d{1,2}):(\d\d)/.exec(a.notes);
    if (booked) expect(between(noteTime(booked[1], booked[2]), start, end), at(`${label}: the disconnect is while the crew is there`));
    const hours = /work hours to (\d{1,2}) to (\d{1,2})/.exec(a.notes);
    if (hours) expect(start >= noteTime(hours[1]) && end <= noteTime(hours[2]), at(`${label}: the crew works inside the HOA's hours`));
    if (/No Saturday work/.test(a.notes)) expect(new Date(a.start).getDay() !== 6, at(`${label}: not on a Saturday`));
  }
  const visitOf = new Map(ws.appointments.filter((a) => a.type === "site_visit" && a.status !== "no_show" && a.leadId).map((a) => [a.leadId, a]));
  for (const lead of ws.leads) {
    const visit = visitOf.get(lead.id);
    if (!visit) continue;
    const start = minutesOf(visit.start);
    const label = `${lead.id} (visit ${visit.start.slice(11, 16)}) "${lead.notes}"`;
    const window = /available for a visit between (\d{1,2}) and (\d{1,2})/.exec(lead.notes);
    if (window) expect(start >= noteTime(window[1]) && minutesOf(visit.end) <= noteTime(window[2]), at(`${label}: the visit is when they are available`));
    if (/Prefers a morning visit/.test(lead.notes)) expect(start < 12 * 60, at(`${label}: a morning visit`));
    if (/Prefers an afternoon visit/.test(lead.notes)) expect(start >= 12 * 60, at(`${label}: an afternoon visit`));
  }
}

/* ── Homes ─────────────────────────────────────────────────────────────── */

/**
 * What work says about a house, written apart from the generator's own tables (gen/homes.ts, gen/trades.ts): wiring
 * and pipes date the house they were put in, equipment that is replaced is old, and a stated age or decade is so.
 */
const HOUSE_AGE: [RegExp, (year: number) => [from: number, to: number]][] = [
  [/knob-and-tube/i, () => [1900, 1945]],
  [/aluminum (branch )?wiring/i, () => [1960, 1975]],
  [/galvanized/i, () => [1900, 1970]],
  [/(gas furnace|boiler|heat pump|central ac|full system|air handler|coil) replacement|replace (ac|furnace)/i, (year) => [1900, year - 12]],
  [/full duct replacement/i, (year) => [1900, year - 25]],
  [/\b1920s house/i, () => [1920, 1929]],
  [/\b1960s house/i, () => [1960, 1969]],
  [/built in the 70s/i, () => [1970, 1979]],
];

/**
 * Property notes fit the customer's work: a furnace job's house has a furnace, a boiler job's a boiler, ducts are not
 * worked on in a house heated by baseboards, a repipe is not of a house repiped in PEX, a 200-amp upgrade is not of a
 * 200-amp house, a roof being replaced has had its years — and no house is younger than what its work says it is.
 */
function checkHomes(ws: WorkspaceData, moment: Moment, at: (message: string) => string): void {
  const year = moment.now.getFullYear();
  const said = new Map<string, { moduleId: ModuleId; text: string }[]>();
  const add = (customerId: string, moduleId: ModuleId, text: string): void => {
    said.set(customerId, [...(said.get(customerId) ?? []), { moduleId, text }]);
  };
  for (const job of ws.jobs) add(job.customerId, job.moduleId, job.title);
  for (const lead of ws.leads) add(lead.customerId, lead.moduleId, `${lead.title}. ${lead.notes}`);
  for (const visit of ws.appointments) if (visit.type === "maintenance") add(visit.customerId, visit.moduleId, visit.title);

  for (const customer of ws.customers) {
    if (customer.type !== "residential") continue;
    const note = customer.property;
    const records = said.get(customer.id) ?? [];
    const all = records.map((r) => r.text).join(" · ");
    const label = `${customer.id} "${note}"`;
    expect(note.length > 0, at(`${customer.id}: a home has a property note`));
    const built = /built (\d{4})/.exec(note);
    if (built) {
      const y = Number(built[1]);
      expect(y <= year - 2, at(`${label}: built in the past`));
      for (const [pattern, range] of HOUSE_AGE) {
        if (!pattern.test(all)) continue;
        const [from, to] = range(year);
        expect(between(y, from, to), at(`${label}: built ${from}–${to} for "${pattern.source}"`));
      }
      for (const match of all.matchAll(/\b(\d{1,2}) years old\b/g)) expect(y <= year - Number(match[1]), at(`${label}: older than the ${match[1]}-year-old thing it has`));
    }
    const size = /Home size: ([\d,]+) sq ft/.exec(all);
    if (size) expect(note.startsWith(`${size[1]} sq ft`), at(`${label}: the size the customer gave (${size[1]} sq ft)`));

    const work = (moduleId: ModuleId): string => records.filter((r) => r.moduleId === moduleId).map((r) => r.text).join(" · ");
    if (/-ton |furnace|boiler|mini-splits|packaged unit/.test(note)) {
      const hvac = work("hvac");
      if (/gas furnace|furnace (repair|tune-?up)|replace furnace/i.test(hvac)) expect(/furnace/.test(note), at(`${label}: furnace work at a house with a furnace`));
      if (/boiler/i.test(hvac)) expect(/boiler/.test(note), at(`${label}: boiler work at a house with a boiler`));
      if (/heat pump replacement/i.test(hvac)) expect(/heat pump/.test(note), at(`${label}: a heat pump replaced at a house with one`));
      if (/\bducts?\b|zoning|humidifier|air cleaner|purifier/i.test(hvac)) expect(!/mini-splits|baseboard/.test(note), at(`${label}: duct work at a house with ducts`));
    }
    if (/water heater|supply lines|sewer line|septic|recirculation|under the slab/.test(note)) {
      const plumbing = work("plumbing");
      if (/slab leak/i.test(plumbing)) expect(/slab/.test(note), at(`${label}: a slab leak under a slab`));
      if (/repipe/i.test(plumbing)) expect(!/PEX repipe/.test(note), at(`${label}: no repipe of a house repiped in PEX`));
      if (/tank water heater|water heater repair|flush and anode|tankless/i.test(plumbing)) expect(!/tankless water heater/.test(note), at(`${label}: tank work at a house with a tank`));
      if (/gas line/i.test(plumbing)) expect(!/electric water heater/.test(note), at(`${label}: gas work at a house with gas`));
      if (/sewer|trenchless/i.test(plumbing)) expect(!/septic/.test(note), at(`${label}: sewer work at a house on the sewer`));
    }
    if (/amp |panel|wiring|knob-and-tube|service,/.test(note)) {
      const electrical = work("electrical");
      if (/knob-and-tube/i.test(electrical)) expect(/knob-and-tube/.test(note), at(`${label}: a knob-and-tube rewire at a knob-and-tube house`));
      if (/aluminum wiring/i.test(electrical)) expect(/aluminum/.test(note), at(`${label}: aluminum remediation at an aluminum-wired house`));
      if (/200-amp panel upgrade|upgrade my electrical panel/i.test(electrical)) expect(!/200-amp/.test(note), at(`${label}: no 200-amp upgrade of a 200-amp house`));
      if (/subpanel/i.test(electrical)) expect(!/sub-panel/.test(note), at(`${label}: no sub-panel added to a house that has one`));
      if (/service mast/i.test(electrical)) expect(!/underground/.test(note), at(`${label}: a service mast on an overhead service`));
    }
    const roof = /(\d+) squares · ([^·]+) · (\d+)-year-old roof/.exec(note);
    if (roof) {
      const roofing = work("roofing");
      const age = Number(roof[3]);
      if (/roof replacement|replace my roof/i.test(roofing)) expect(age >= 15, at(`${label}: a roof being replaced has had its years`));
      if (/tile roof/i.test(roofing)) expect(/tile/.test(roof[2]), at(`${label}: tile work on a tile roof`));
      const told = /Roof is (?:about )?(\d+|ten) years old/.exec(all);
      if (told) expect(age === (told[1] === "ten" ? 10 : Number(told[1])), at(`${label}: the roof is as old as the customer said`));
      const given = /Roof size: (\d+) squares/.exec(all);
      if (given) expect(roof[1] === given[1], at(`${label}: the roof is the size the customer gave`));
    }
    const renovation = work("renovation");
    if (renovation && records.every((r) => r.moduleId === "renovation") && !/basement/i.test(renovation) && records.every((r) => /bath|shower|tub|vanity|powder|accessib/i.test(r.text))) {
      expect(/bath|powder/.test(note), at(`${label}: bathroom work at a house whose bathroom is noted`));
    }
  }
}

/**
 * Words for work a bathroom studio does not do. The client reads a bathroom-only company's screens for "kitchen", so
 * no copy may name one: not a vendor, a stage, a price-book group or a dispatcher's note. ("Additional" is no addition.)
 */
const NOT_BATHROOM_WORK = /kitchen|cabinet|countertop|basement|flooring|hardwood|sunroom|\badditions?\b|garage/i;

/** Every piece of copy in a value, with where it sits. Ids (`id`, `…Id`, `…Ids`), links, flow steps and icons are not copy. */
function copyIn(value: unknown, path: string, out: [where: string, text: string][]): void {
  if (typeof value === "string") out.push([path, value]);
  else if (Array.isArray(value)) for (const item of value) copyIn(item, `${path}[]`, out);
  else if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      if (key !== "id" && key !== "href" && key !== "next" && key !== "icon" && !/Ids?$/.test(key)) copyIn(item, `${path}.${key}`, out);
    }
  }
}

/**
 * A company whose renovation the platform narrowed to bathrooms never names other work. One that sells nothing else
 * (Luxe) is read whole; one with other trades (Summit, whose plumbers do clear kitchen drains) is read for its
 * renovation records and the conversations of customers it only remodels for.
 */
function checkBathroomWords(company: Company, ws: WorkspaceData, at: (message: string) => string): void {
  if (!company.modules.includes("renovation") || company.serviceScope?.renovation?.join() !== "renovation-bathroom") return;
  const reno = <T extends { moduleId: ModuleId }>(items: T[]): T[] => items.filter((item) => item.moduleId === "renovation");
  const remodels = new Set(reno(ws.jobs).map((j) => j.id));
  const otherWork = new Set([...ws.leads, ...ws.jobs, ...ws.appointments, ...ws.estimates].filter((r) => r.moduleId !== "renovation").map((r) => r.customerId));
  const remodelOnly = new Set([...ws.leads, ...ws.jobs, ...ws.appointments, ...ws.estimates].map((r) => r.customerId).filter((id) => !otherWork.has(id)));
  const read: unknown = company.modules.every((id) => id === "renovation")
    ? ws
    : {
        leads: reno(ws.leads),
        appointments: reno(ws.appointments),
        estimates: reno(ws.estimates),
        jobs: reno(ws.jobs),
        expenses: ws.expenses.filter((e) => e.jobId !== undefined && remodels.has(e.jobId)),
        conversations: ws.conversations.filter((c) => remodelOnly.has(c.customerId)),
        priceBook: reno(ws.priceBook),
        estimateTemplates: reno(ws.estimateTemplates),
        calculator: ws.calculators.renovation,
      };
  const copy: [string, string][] = [];
  copyIn(read, "ws", copy);
  expect(copy.length > 100, at(`bathrooms only: the copy was read (${copy.length} strings)`));
  for (const [where, text] of copy) {
    const quote = text.length > 120 ? `${text.slice(0, 117)}…` : text;
    expect(!NOT_BATHROOM_WORK.test(text), at(`bathrooms only: ${where} names other work — "${quote}"`));
  }
}

/* ── The business behind the records ───────────────────────────────────── */

/**
 * What a field person bills in a month, by trade — the rule of thumb an owner checks the dashboard against:
 * HVAC, plumbing and electrical service $22–32K, a roofing field person $35–60K, a remodeling one $30–45K.
 */
const PER_HEAD: Partial<Record<ModuleId, [number, number]>> = {
  hvac: [22_000, 32_000],
  plumbing: [22_000, 32_000],
  electrical: [22_000, 32_000],
  roofing: [35_000, 60_000],
  renovation: [30_000, 45_000],
};
/** Believable average tickets across all completed work: service trades many small tickets, roofers and remodelers few large ones. */
const TICKET: Partial<Record<ModuleId, [number, number]>> = {
  hvac: [700, 1_500],
  plumbing: [420, 950],
  electrical: [480, 1_100],
  roofing: [3_500, 9_500],
  renovation: [13_000, 30_000],
};
const BATHROOM_TICKET: [number, number] = [9_000, 19_000];
const COUNT_KEYS = ["leads", "siteVisits", "estimatesSent", "estimatesAccepted", "jobsCompleted"] as const;

/**
 * The analytics describe the whole business (every service call, replacement and remodel); the records are its
 * recent working set. Levels follow the team and the trade mix, the months the trades' seasons, the days a weekday
 * rhythm that adds up to the months, the funnel narrows, costs leave a believable margin, and the period engine
 * reads one seamless series from it.
 */
function checkAnalytics(company: Company, ws: WorkspaceData, moment: Moment, trades: TradeModule[]): void {
  const at = (message: string): string => `${company.id} @ ${moment.label}: ${message}`;
  const now = moment.now.getTime();
  const { monthly, daily } = ws.analytics;
  const months = Array.from({ length: 12 }, (_, i) => subMonths(startOfMonth(moment.now), 11 - i));
  const climate = metroFor(company).climate;

  /* ── shape ── */
  expect(ms(ws.analytics.generatedAt) === now, at("the series were produced at the generation moment"));
  expect(monthly.length === 12 && monthly.every((m, i) => m.month === format(months[i], "yyyy-MM") && m.label === format(months[i], "MMM")), at("12 consecutive months, oldest first, ending now"));
  for (const m of monthly) {
    expect(Object.keys(m.revenueByModule).sort().join() === trades.map((t) => t.id).sort().join(), at(`${m.month}: revenue is split across exactly the company's trades`));
    expect(sum(Object.values(m.revenueByModule)) === m.revenue, at(`${m.month}: module revenue sums to revenue`));
    expect([...COUNT_KEYS.map((key) => m[key]), m.revenue, m.expenses].every((v) => Number.isInteger(v) && v >= 0), at(`${m.month}: values are non-negative integers`));
    expect(m.siteVisits <= m.leads && m.estimatesSent <= m.siteVisits && m.estimatesAccepted <= m.estimatesSent, at(`${m.month}: the funnel narrows step by step`));
  }
  expect(daily.length === 30 && daily[29].date === format(moment.now, "yyyy-MM-dd") && daily.every((d, i) => d.date === format(subDays(moment.now, 29 - i), "yyyy-MM-dd")), at("30 days of daily metrics ending today"));
  expect(daily.every((d) => [d.leads, d.revenue, d.jobsCompleted].every((v) => Number.isInteger(v) && v >= 0)), at("daily values are non-negative integers"));
  const dayStart = (date: string): number => startOfDay(new Date(`${date}T12:00:00`)).getTime();
  expect(daily.every((d) => !isHolidayDate(new Date(dayStart(d.date))) || d.leads + d.revenue + d.jobsCompleted === 0), at("holidays are empty"));

  /* ── days ↔ months: a month's days inside the window add up to its value, pro rata ── */
  const windowStart = startOfDay(subDays(moment.now, 29)).getTime();
  monthly.forEach((m, i) => {
    const start = months[i].getTime();
    const end = addMonths(months[i], 1).getTime();
    const until = Math.min(end, now);
    const days = daily.filter((d) => dayStart(d.date) >= start && dayStart(d.date) < end);
    // (A month whose only day in the window is a holiday has nowhere to put its share.)
    if (days.length === 0 || days.every((d) => isHolidayDate(new Date(dayStart(d.date))))) return;
    const part = (until - Math.max(start, windowStart)) / (until - start);
    for (const key of ["leads", "revenue", "jobsCompleted"] as const) {
      const got = sum(days.map((d) => d[key]));
      expect(Math.abs(got - m[key] * part) <= 1, at(`${m.month}: the window's days add up to the month's ${key} pro rata (${got} vs ${(m[key] * part).toFixed(1)})`));
    }
  });

  if (company.modules.length === 0 || company.seatsUsed < 4) return;
  const full = monthly.slice(0, 11);
  expect(full.every((m) => m.revenue > 0 && m.leads > 0 && m.jobsCompleted > 0 && m.expenses > 0), at("every full month has revenue, leads, jobs and costs"));

  /* ── levels: revenue per field technician, by trade ── */
  const techs = ws.team.filter((m) => m.role === "technician").length;
  const rated = trades.filter((t) => PER_HEAD[t.id] !== undefined);
  if (techs > 0 && rated.length === trades.length) {
    const weight = sum(rated.map((t) => t.weight));
    const low = sum(rated.map((t) => (t.weight / weight) * (PER_HEAD[t.id]?.[0] ?? 0)));
    const high = sum(rated.map((t) => (t.weight / weight) * (PER_HEAD[t.id]?.[1] ?? 0)));
    const perTech = sum(full.map((m) => m.revenue)) / full.length / techs;
    // A little room under the floor for a slow year's growth and over the top for a hot climate's long peak.
    expect(between(perTech, low * 0.92, high * 1.04), at(`revenue per technician (${Math.round(perTech)}/mo over ${techs}) is inside the trades' range (${Math.round(low)}–${Math.round(high)})`));
  }

  /* ── seasons: every step follows the trades' curves; no cliff ── */
  const shareOf = (id: ModuleId): number => sum(full.map((m) => m.revenueByModule[id] ?? 0)) / Math.max(1, sum(full.map((m) => m.revenue)));
  const season = (index: number): number => sum(trades.map((t) => shareOf(t.id) * (t.profile.seasonality[climate][months[index].getMonth()] ?? 1)));
  for (let i = 1; i < full.length; i += 1) {
    const step = full[i].revenue / full[i - 1].revenue / (season(i) / season(i - 1));
    expect(between(step, 0.86, 1.16), at(`${full[i].month}: revenue moves with the season from ${full[i - 1].month} (${step.toFixed(2)} of what the season says)`));
  }
  const before = (full[7].revenue + full[8].revenue + full[9].revenue) / 3;
  const expectedLast = season(10) / ((season(7) + season(8) + season(9)) / 3);
  const last = full[10].revenue / before / expectedLast;
  expect(between(last, 0.85, 1.15), at(`the last full month is within ±15% of the three before it, season aside (${last.toFixed(2)})`));
  const elapsed = (now - months[11].getTime()) / (addMonths(months[11], 1).getTime() - months[11].getTime());
  const mtd = monthly[11];
  if (mtd.revenue > 0 && elapsed > 0.02) {
    const pace = mtd.revenue / (full[10].revenue * elapsed * (season(11) / season(10)));
    expect(between(pace, 0.82, 1.22), at(`the month to date is in proportion to the days gone by (${pace.toFixed(2)} of last month's pace, season aside)`));
  }

  /* ── volume: tickets and the funnel are those of the trades ── */
  const bathroomsOnly = (t: TradeModule): boolean => t.id === "renovation" && t.categories.every((c) => /bath/i.test(c.id));
  const ticketOf = (t: TradeModule): [number, number] | undefined => (bathroomsOnly(t) ? BATHROOM_TICKET : TICKET[t.id]);
  if (trades.every((t) => ticketOf(t) !== undefined)) {
    // Many small tickets and a few big ones average harmonically, by revenue.
    const low = 1 / sum(trades.map((t) => shareOf(t.id) / (ticketOf(t)?.[0] ?? 1)));
    const high = 1 / sum(trades.map((t) => shareOf(t.id) / (ticketOf(t)?.[1] ?? 1)));
    const ticket = sum(full.map((m) => m.revenue)) / sum(full.map((m) => m.jobsCompleted));
    expect(between(ticket, low, high), at(`the average job (${Math.round(ticket)}) is believable for the trade mix (${Math.round(low)}–${Math.round(high)})`));
  }
  for (const m of full) {
    const rates = [m.siteVisits / m.leads, m.estimatesSent / m.siteVisits, m.estimatesAccepted / m.estimatesSent];
    expect(between(rates[0], 0.2, 0.8) && between(rates[1], 0.7, 0.96) && between(rates[2], 0.25, 0.65), at(`${m.month}: visit, quote and win rates are plausible (${rates.map((r) => r.toFixed(2)).join(" / ")})`));
  }

  /* ── money: job costs and overhead leave a believable margin, a little flatter than revenue ── */
  for (const m of full) expect(between(m.expenses / m.revenue, 0.7, 1), at(`${m.month}: expenses are 70–100% of revenue (${(m.expenses / m.revenue).toFixed(2)})`));
  const margin = 1 - sum(full.map((m) => m.expenses)) / sum(full.map((m) => m.revenue));
  expect(between(margin, 0.08, 0.2), at(`net margin over the last 11 months is 8–20% (${(margin * 100).toFixed(1)}%)`));
  const swing = (values: number[]): number => Math.max(...values) / Math.min(...values);
  expect(swing(full.map((m) => m.expenses)) < swing(full.map((m) => m.revenue)), at("costs swing less than revenue across the seasons"));

  /* ── days: a weekday rhythm ── */
  const past = daily.slice(0, 29).filter((d) => !isHolidayDate(new Date(dayStart(d.date))));
  const weekendDays = past.filter((d) => new Date(dayStart(d.date)).getDay() % 6 === 0);
  const weekdays = past.filter((d) => new Date(dayStart(d.date)).getDay() % 6 !== 0);
  const mean = (days: typeof daily, key: "leads" | "revenue"): number => sum(days.map((d) => d[key])) / Math.max(1, days.length);
  expect(mean(weekendDays, "revenue") < mean(weekdays, "revenue") * 0.4, at("weekends bring in far less work than weekdays"));
  expect(mean(weekendDays, "leads") < mean(weekdays, "leads"), at("fewer leads come in at the weekend"));

  /* ── the records are a slice of the business ── */
  const recent = (iso: string | undefined): boolean => iso !== undefined && ms(iso) >= windowStart && ms(iso) <= now;
  const done = ws.jobs.filter((j) => j.status !== "cancelled" && recent(j.completedAt));
  expect(sum(daily.map((d) => d.leads)) >= ws.leads.filter((l) => recent(l.createdAt)).length, at("the last 30 days count at least the leads on record"));
  expect(sum(daily.map((d) => d.jobsCompleted)) >= done.length && sum(daily.map((d) => d.revenue)) >= sum(done.map((j) => j.revenue)), at("the last 30 days count at least the jobs completed on record"));

  /* ── one seamless series through the period engine ── */
  const source = buildPeriodSource(ws, moment.now);
  const rows = monthlyTotals(source);
  rows.forEach((row, i) => {
    const m = monthly[i];
    const close = COUNT_KEYS.every((key) => Math.abs(row[key] - m[key]) <= 1) && Math.abs(row.revenue - m.revenue) <= 2 && Math.abs(row.costs - m.expenses) <= 2;
    expect(close, at(`${m.month}: the period engine's month is the analytics month (revenue ${Math.round(row.revenue)} vs ${m.revenue})`));
  });
  const range = resolveDateRange("30d", moment.now);
  const current = totalsBetween(source, range.start, range.end);
  const previous = totalsBetween(source, range.previousStart, range.previousEnd);
  const change = current.revenue / previous.revenue - 1;
  expect(isCovered(source, range.previousStart) && between(change, -0.3, 0.4), at(`the last 30 days against the 30 before move like a business does (${(change * 100).toFixed(0)}%)`));
  // (Unless the window opens on a month whose only day in it is a holiday: the month's share is then read by time.)
  const opening = daily.filter((d) => format(new Date(dayStart(d.date)), "yyyy-MM") === daily[0].date.slice(0, 7));
  if (!opening.every((d) => isHolidayDate(new Date(dayStart(d.date))))) {
    expect(Math.abs(current.revenue - sum(daily.map((d) => d.revenue))) <= 2, at("the last 30 days are the daily series"));
  }
}

/**
 * The expense records are sized to the analytics, so Finance's lists and totals agree: every month the 120-day
 * history covers adds up to that month's expenses (pro rata where the history starts, and up to yesterday for the
 * month in progress). Purchases of the last day or two slide with the clock and are left out.
 */
function checkExpenseMonths(company: Company, ws: WorkspaceData, moment: Moment): void {
  if (company.modules.length === 0 || company.seatsUsed < 4) return;
  const at = (message: string): string => `${company.id} @ ${moment.label}: ${message}`;
  const now = moment.now.getTime();
  const horizon = startOfDay(subDays(moment.now, 120)).getTime();
  const yesterday = startOfDay(subDays(moment.now, 1)).getTime();
  const counted = ws.expenses.filter((e) => e.status !== "rejected");
  ws.analytics.monthly.forEach((m, i) => {
    const first = subMonths(startOfMonth(moment.now), 11 - i);
    const start = first.getTime();
    const end = addMonths(first, 1).getTime();
    const from = Math.max(start, horizon);
    const until = Math.min(end, yesterday);
    if (until <= from) return;
    const inSpan = counted.filter((e) => ms(e.date) >= from && ms(e.date) < until);
    if (!inSpan.some((e) => e.description.startsWith("Materials on account"))) return;
    // The month in progress: its month to date, stretched over the whole month, then cut back to yesterday.
    const whole = end > now ? (now > start ? m.expenses / ((now - start) / (end - start)) : 0) : m.expenses;
    if (whole <= 0) return;
    const expected = whole * ((until - from) / (end - start));
    const logged = sum(inSpan.map((e) => e.amount));
    if (end > now) {
      expect(logged >= expected * 0.99, at(`${m.month}: the expenses logged so far cover the month's pace (${Math.round(logged)} vs ${Math.round(expected)})`));
    } else {
      expect(Math.abs(logged - expected) <= Math.max(2, expected * 0.005), at(`${m.month}: the expense records add up to the month's expenses (${Math.round(logged)} vs ${Math.round(expected)})`));
    }
  });
  // Job costs and overhead in the proportions an owner expects: job costs about half to two thirds of revenue.
  const full = ws.analytics.monthly.slice(8, 11);
  const fullStart = subMonths(startOfMonth(moment.now), 3).getTime();
  const fullEnd = startOfMonth(moment.now).getTime();
  const span = counted.filter((e) => ms(e.date) >= fullStart && ms(e.date) < fullEnd && ms(e.date) < yesterday);
  const revenue = sum(full.map((m) => m.revenue));
  const jobCosts = sum(span.filter((e) => ["materials", "labor", "subcontractor"].includes(e.category) || e.jobId !== undefined).map((e) => e.amount));
  const overhead = sum(span.map((e) => e.amount)) - jobCosts;
  expect(between(jobCosts / revenue, 0.45, 0.68) && between(overhead / revenue, 0.15, 0.42), at(`job costs and overhead are ${Math.round((jobCosts / revenue) * 100)}% and ${Math.round((overhead / revenue) * 100)}% of the last three months' revenue`));
}

/**
 * The period engine reads the analytics up to the moment they were produced and counts what happened in the app
 * since on top — once. A brand-new company's analytics are all zero, produced the moment it was created.
 */
function checkLiveActivity(real: Date): void {
  const company = SEED_COMPANIES[0];
  const ws = generateWorkspaceAt(company, real);
  const produced = ms(ws.analytics.generatedAt);
  const later = new Date(produced + 10 * MINUTE);
  const iso = (offset: number): string => new Date(produced + offset).toISOString();
  const job = ws.jobs.find((j) => j.status === "in_progress") ?? ws.jobs[0];
  // The hour around the moment the series were produced, whatever the time of day.
  const totals = (data: WorkspaceData): ReturnType<typeof totalsBetween> => totalsBetween(buildPeriodSource(data, later), new Date(produced - HOUR), later);
  const before = totals(ws);
  const live = totals({
    ...ws,
    leads: [...ws.leads, { ...ws.leads[0], id: "lead_live", createdAt: iso(MINUTE) }],
    jobs: ws.jobs.map((j) => (j.id === job.id ? { ...j, status: "completed" as const, completedAt: iso(2 * MINUTE), revenue: 4_000 } : j)),
    expenses: [{ ...ws.expenses[0], id: "exp_live", date: iso(3 * MINUTE), amount: 250, status: "approved" as const }, ...ws.expenses],
  });
  expect(
    Math.abs(live.leads - before.leads - 1) < 1e-9 &&
      Math.abs(live.jobsCompleted - before.jobsCompleted - 1) < 1e-9 &&
      Math.abs(live.revenue - before.revenue - 4_000) < 0.01 &&
      Math.abs((live.revenueByModule[job.moduleId] ?? 0) - (before.revenueByModule[job.moduleId] ?? 0) - 4_000) < 0.01 &&
      Math.abs(live.costs - before.costs - 250) < 0.01,
    "period engine: a lead, a completed job and an expense logged after the analytics were produced count on top",
  );
  const earlier = totals({ ...ws, leads: [...ws.leads, { ...ws.leads[0], id: "lead_old", createdAt: iso(-MINUTE) }] });
  expect(Math.abs(earlier.leads - before.leads) < 1e-9, "period engine: records from before the analytics were produced are already in them");

  const fresh = createEmptyWorkspace({ ...company, id: "co_fresh", slug: "fresh", name: "Fresh Start Services" }, real);
  const zero = (values: number[]): boolean => values.every((value) => value === 0);
  expect(
    ms(fresh.analytics.generatedAt) === real.getTime() &&
      fresh.analytics.monthly.length === 12 &&
      fresh.analytics.monthly.every((m) => zero([m.leads, m.siteVisits, m.estimatesSent, m.estimatesAccepted, m.jobsCompleted, m.revenue, m.expenses])) &&
      fresh.analytics.daily.length === 30 &&
      fresh.analytics.daily.every((d) => zero([d.leads, d.revenue, d.jobsCompleted])),
    "empty workspace: analytics all zero, produced the moment the company was created",
  );
  const year = totalsBetween(buildPeriodSource(fresh, later), startOfMonth(subMonths(real, 11)), later);
  expect(zero([year.leads, year.siteVisits, year.estimatesSent, year.estimatesAccepted, year.jobsCompleted, year.revenue, year.costs]), "empty workspace: every period reads zero");
}

/** The technicians' month to date is the business's, split by who did the work; career stats keep up with it. */
function checkTeamRevenue(company: Company, ws: WorkspaceData, moment: Moment, trades: TradeModule[]): void {
  const at = (message: string): string => `${company.id} @ ${moment.label}: ${message}`;
  expect(ws.team.every((m) => Number.isInteger(m.stats.revenueMtd) && m.stats.revenueMtd >= 0), at("revenue this month is a whole, non-negative amount for everyone"));
  const techs = ws.team.filter((m) => m.role === "technician");
  if (techs.length === 0 || trades.length === 0) return;
  const mtd = ws.analytics.monthly[11];
  const total = sum(techs.map((m) => m.stats.revenueMtd));
  expect(Math.abs(total - mtd.revenue) <= trades.length, at(`the technicians' revenue this month adds up to the month to date (${total} vs ${mtd.revenue})`));
  // Each trade's revenue went to people who work in it (a small team covers a trade with a second skill).
  for (const trade of trades) {
    const skilled = techs.filter((m) => m.skills.includes(trade.id));
    const theirs = sum(skilled.map((m) => m.stats.revenueMtd));
    const owed = mtd.revenueByModule[trade.id] ?? 0;
    expect(skilled.length > 0 && theirs >= owed - 1, at(`${trade.id}: the trade's revenue this month went to its technicians (${theirs} vs ${owed})`));
  }
  expect(techs.every((m) => m.stats.visitsCompleted >= m.stats.jobsCompleted && m.stats.jobsCompleted >= 0), at("every technician has at least one visit per job"));
  if (mtd.revenue > techs.length * 2_000) {
    const sellers = ws.team.filter((m) => m.role === "sales");
    expect(sellers.every((m) => m.stats.revenueMtd > 0), at("salespeople have sold something this month"));
  }
}

/** Heating and cooling work by title, written apart from the generator's seasons (gen/trades.ts): tune-ups count with their season. */
const HEATING_WORK = /furnace|boiler|heater|air handler|\bhumidifier/i;
const COOLING_WORK = /\bac\b|air condition|compressor|coil|refrigerant|dehumidifier/i;

/**
 * The recent work follows the season and the climate. In December an HVAC company's last month of finished jobs,
 * its open jobs and its board lean to heating and furnace tune-ups, in July to cooling — in Denver and Minneapolis
 * as in Austin and San Diego — and Northwind's December has heating installs on record (Reports splits by them).
 */
function checkSeasons(real: Date): void {
  const moments = [
    { label: "December", now: new Date(real.getFullYear(), 11, 10, 10, 30), heating: true },
    { label: "July", now: new Date(real.getFullYear(), 6, 15, 10, 30), heating: false },
  ];
  for (const company of SEED_COMPANIES.filter((c) => c.modules.includes("hvac"))) {
    for (const moment of moments) {
      const ws = generateWorkspaceAt(company, moment.now);
      const monthAgo = moment.now.getTime() - 30 * DAY;
      const recent = [
        ...ws.jobs.filter((j) => j.moduleId === "hvac" && (j.completedAt === undefined || ms(j.completedAt) >= monthAgo)).map((j) => j.title),
        ...ws.leads.filter((l) => l.moduleId === "hvac" && l.stage !== "won" && l.stage !== "lost").map((l) => l.title),
      ];
      const heating = recent.filter((title) => HEATING_WORK.test(title)).length;
      const cooling = recent.filter((title) => COOLING_WORK.test(title)).length;
      const label = `${company.id} in ${moment.label}: ${heating} heating and ${cooling} cooling jobs and leads in the last month`;
      expect(moment.heating ? heating > 1.5 * cooling : cooling > 1.5 * heating, `${label} — the season's work clearly leads`);
      if (company.id === "co_northwind" && moment.heating) {
        const done = ws.jobs.filter((j) => j.completedAt !== undefined);
        expect(done.some((j) => j.serviceCategory === "Heating installation & replacement"), `${label} — heating installs are among the finished jobs on record`);
        expect(done.some((j) => j.serviceCategory === "Maintenance & tune-ups"), `${label} — so are tune-ups`);
      }
    }
  }
}

/**
 * A famous name on a customer list ("Tom Sawyer", once Summit's first customer) makes the whole list look made up.
 * The name book never hands one out — under any seed or metro mix, not just today's seeds — and it still knows the
 * famous pairs however they are typed.
 */
function checkNameBook(): void {
  const famous = ["Tom Sawyer", "tom  sawyer", "Claire Underwood", "Greg Abbott", "Scott Pruitt", "Kevin OConnor", "Kevin O'Connor"];
  expect(famous.every(isFamousName), "names: the famous list recognises its names, whatever the case or apostrophes");
  expect(!["Tom Thornton", "Paul Dalton", "Kevin Whitfield", "Tom"].some(isFamousName), "names: ordinary names are not famous");
  const mixes = SEED_COMPANIES.map((company) => metroFor(company).nameMix);
  const drawn: string[] = [];
  for (let seed = 0; seed < 40; seed += 1) {
    const book = createNameBook(createRng(`names-check/${seed}`), mixes[seed % mixes.length]);
    for (let i = 0; i < 150; i += 1) drawn.push(book.person({ uniqueFirst: i < 12 }).name);
  }
  const hits = [...new Set(drawn.filter(isFamousName))];
  expect(hits.length === 0, `names: 6,000 draws from the name book include no famous name (${hits.join(", ")})`);
}

const costOf = (job: Job): number => job.costs.labor + job.costs.materials + job.costs.subcontractors + job.costs.other;
const budgetOf = (job: Job): number => job.budget.labor + job.budget.materials + job.budget.subcontractors + job.budget.other;

/* ── The store, on real data ───────────────────────────────────────────── */

/** Boot the workspace store and run a handful of real actions. Returns a one-line note for the report. */
async function checkStore(): Promise<string> {
  const { useWorkspaceStore } = await import("@/store/workspace");
  const boot = useWorkspaceStore.getState().byCompany;
  expect(SEED_COMPANIES.every((c) => boot[c.id]?.companyId === c.id && boot[c.id].team.length === c.seatsUsed), "store: boots with a workspace for every seeded company");

  // Actions schedule their "synced" follow-ups with window.setTimeout; in Node the global timers do the same job.
  if (!("window" in globalThis)) Reflect.set(globalThis, "window", globalThis);
  let actionsModule: typeof import("@/store/actions");
  try {
    actionsModule = await import("@/store/actions");
  } catch (error) {
    return `store boots; actions were not exercised (not importable in Node: ${String(error).slice(0, 80)})`;
  }

  const id = "co_summit";
  const read = (): WorkspaceData => useWorkspaceStore.getState().byCompany[id];
  const actions = actionsModule.createWorkspaceActions(id);
  const before = read();
  let ran = 0;
  const step = (name: string, run: () => void, verify: () => boolean): void => {
    try {
      run();
      ran += 1;
      expect(verify(), `store action ${name}: result is consistent`);
    } catch (error) {
      expect(false, `store action ${name} threw: ${String(error)}`);
    }
  };
  const contiguous = (): boolean =>
    PIPELINE_STAGES.every((stage) => read().leads.filter((l) => l.stage === stage.id).sort((a, b) => a.order - b.order).every((l, i) => l.order === i || stage.id === "new"));

  const newLead = before.leads.filter((l) => l.stage === "new").sort((a, b) => a.order - b.order)[0];
  if (newLead) step("moveLead", () => actions.moveLead(newLead.id, "contacted", 0), () => read().leads.find((l) => l.id === newLead.id)?.stage === "contacted" && contiguous());

  const thread = before.conversations[0];
  if (thread) step("sendMessage", () => actions.sendMessage(thread.id, "Thanks, we'll see you then."), () => read().conversations.find((c) => c.id === thread.id)?.messages.length === thread.messages.length + 1);

  const visit = before.appointments.find((a) => a.type === "site_visit" && (a.status === "confirmed" || a.status === "scheduled"));
  if (visit) {
    step(
      "completeVisit",
      () => actions.completeVisit(visit.id, { summary: "Measured and photographed.", findings: ["All good"], photosCount: 4, recommendedNextStep: "Send estimate" }),
      () => read().appointments.find((a) => a.id === visit.id)?.status === "completed" && read().leads.find((l) => l.id === visit.leadId)?.nextAction?.label === "Send estimate",
    );
  }

  const draft = before.estimates.find((e) => e.status === "draft" && e.leadId !== undefined);
  if (draft) {
    step("setEstimateStatus sent", () => actions.setEstimateStatus(draft.id, "sent"), () => read().leads.find((l) => l.id === draft.leadId)?.stage === "estimate_sent");
    step("setEstimateStatus accepted", () => actions.setEstimateStatus(draft.id, "accepted"), () => read().leads.find((l) => l.id === draft.leadId)?.stage === "won");
    step("convertEstimateToJob", () => void actions.convertEstimateToJob(draft.id), () => {
      const job = read().jobs.find((j) => j.estimateId === draft.id);
      return job !== undefined && job.tasks.length > 0 && job.number === `JOB-${2001 + before.jobs.length}`;
    });
  }

  const running = before.jobs.find((j) => j.status === "in_progress");
  const openTask = running?.tasks.find((t) => !t.done);
  if (running && openTask) {
    step("toggleJobTask", () => actions.toggleJobTask(running.id, openTask.id), () => {
      const job = read().jobs.find((j) => j.id === running.id);
      return job !== undefined && job.progress === Math.round((job.tasks.filter((t) => t.done).length / job.tasks.length) * 100) && job.progress > running.progress;
    });
    step(
      "addExpense",
      () => void actions.addExpense({ date: new Date().toISOString(), category: "materials", vendor: "Test Supply", description: "Fittings", amount: 100, jobId: running.id }),
      () => read().jobs.find((j) => j.id === running.id)?.costs.materials === running.costs.materials + 100,
    );
    step("setJobStatus completed", () => actions.setJobStatus(running.id, "completed"), () => read().jobs.find((j) => j.id === running.id)?.progress === 100);
  }

  const conflict = before.syncEvents.find((e) => e.status === "conflict");
  if (conflict) step("resolveConflict", () => actions.resolveConflict(conflict.id, "app"), () => read().syncEvents.find((e) => e.id === conflict.id)?.conflict?.resolved === "app");

  const automation = before.automations.find((a) => a.enabled);
  if (automation) step("toggleAutomation", () => actions.toggleAutomation(automation.id), () => read().automations.find((a) => a.id === automation.id)?.enabled === false);

  const customer = before.customers[0];
  step(
    "addLead + addAppointment",
    () => {
      const lead = actions.addLead({ customerId: customer.id, title: "Test lead", moduleId: "hvac", serviceCategory: "Repairs & diagnostics", value: 500, source: "phone" });
      const start = set(addDays(new Date(), 3), { hours: 10, minutes: 0, seconds: 0, milliseconds: 0 });
      actions.addAppointment({ type: "site_visit", title: "Test visit", customerId: customer.id, moduleId: "hvac", assigneeIds: [read().team[0].id], start: start.toISOString(), end: new Date(start.getTime() + HOUR).toISOString(), leadId: lead.id });
    },
    () => read().leads.some((l) => l.title === "Test lead" && l.stage === "visit_scheduled") && read().appointments.length === before.appointments.length + 1,
  );

  expect(read().syncEvents.length > before.syncEvents.length && read().activity.length >= before.activity.length, "store actions: the sync log and the feed grew");
  return `store boots; ${ran} real actions ran against Summit's generated workspace`;
}

/* ── Run ───────────────────────────────────────────────────────────────── */

export default async function run(): Promise<void> {
  const real = new Date();
  const at = (date: Date, hours: number, minutes: number): Date => set(date, { hours, minutes, seconds: 0, milliseconds: 0 });
  const nextWeekday = (weekday: number): Date => addDays(real, (weekday - real.getDay() + 7) % 7 || 7);
  const moments: Moment[] = [
    { label: "morning 9:40", now: at(real, 9, 40), live: false, sameDay: true },
    { label: "midday 12:10", now: at(real, 12, 10), live: false, sameDay: true },
    { label: "afternoon 14:20", now: at(real, 14, 20), live: false, sameDay: true },
    { label: "closing 17:45", now: at(real, 17, 45), live: false, sameDay: true },
    { label: "evening 20:30", now: at(real, 20, 30), live: false, sameDay: true },
    { label: "night 3:10", now: at(real, 3, 10), live: false, sameDay: true },
    { label: "Saturday 10:30", now: at(nextWeekday(6), 10, 30), live: false },
    { label: "Sunday 13:00", now: at(nextWeekday(0), 13, 0), live: false },
    { label: "Monday 8:05", now: at(nextWeekday(1), 8, 5), live: false },
    { label: "1st of the month 8:15", now: at(addDays(endOfMonth(real), 1), 8, 15), live: false },
    { label: "end of the month 16:05", now: at(endOfMonth(real), 16, 5), live: false },
    // Two and a half weeks on, whatever today's date: a disconnected company's cut is then four weeks back (as the
    // month's end looks from a run on the 15th).
    { label: "16 days on 16:05", now: at(addDays(real, 16), 16, 5), live: false },
    { label: "17 days on 8:15", now: at(addDays(real, 17), 8, 15), live: false },
  ];

  // What the app pays at start: all nine, one after the other, on code that has never run.
  const coldStarted = performance.now();
  const cold = SEED_COMPANIES.map((company) => {
    const started = performance.now();
    generateWorkspace(company);
    return performance.now() - started;
  });
  const coldTotal = performance.now() - coldStarted;
  // And the generator itself, once the engine has compiled it.
  for (let i = 0; i < 6; i += 1) for (const company of SEED_COMPANIES) generateWorkspace(company);

  const rows: string[][] = [["company", "team", "customers", "leads", "appts (today)", "estimates", "jobs", "expenses", "threads", "sync", "ms", "first run"]];
  /**
   * What the generator costs per company is the fastest of three timed runs taken seconds apart — here, after the
   * moments and at the very end — so a burst of work elsewhere on a busy machine cannot fail the budget on its own.
   */
  const samples = new Map<string, number[]>();
  const timed = (company: Company): WorkspaceData => {
    const started = performance.now();
    const ws = generateWorkspace(company);
    samples.set(company.id, [...(samples.get(company.id) ?? []), performance.now() - started]);
    return ws;
  };
  SEED_COMPANIES.forEach((company, index) => {
    const first = timed(company);
    const second = generateWorkspace(company);
    const now = new Date();

    expect(fingerprint(first) === fingerprint(second), `${company.id}: two generations produce the same ids and counts`);
    expect(plain(generateWorkspaceAt(company, now)) === plain(generateWorkspaceAt(company, now)), `${company.id}: the same moment produces identical data`);
    checkWorkspace(company, generateWorkspaceAt(company, now), { label: "now", now, live: true });
    const through: WorkspaceData[] = [];
    for (const moment of moments) {
      const ws = generateWorkspaceAt(company, moment.now);
      checkWorkspace(company, ws, moment);
      if (moment.sameDay) through.push(ws);
    }
    // Reloading later the same day changes statuses and "minutes ago", never who or what a record is.
    const baseline = settled(through[0]);
    for (const later of through.slice(1)) {
      const snapshot = settled(later);
      for (const section of Object.keys(baseline)) expect(snapshot[section] === baseline[section], `${company.id}: ${section} are the same at any time of day`);
      expect(sameThreads(through[0], later) && sameThreads(later, through[0]), `${company.id}: conversations read the same at any time of day`);
    }

    const todayStart = startOfDay(now).getTime();
    const today = first.appointments.filter((a) => ms(a.start) >= todayStart && ms(a.start) < todayStart + DAY).length;
    rows.push([
      company.id,
      String(first.team.length),
      String(first.customers.length),
      String(first.leads.length),
      `${first.appointments.length} (${today})`,
      String(first.estimates.length),
      String(first.jobs.length),
      String(first.expenses.length),
      String(first.conversations.length),
      String(first.syncEvents.length),
      "", // the fastest timed run, filled in once all three are in
      cold[index].toFixed(1),
    ]);
  });
  expect(coldTotal < 900, `all nine workspaces generate at app start in well under a second (${coldTotal.toFixed(0)} ms)`);
  for (const company of SEED_COMPANIES) timed(company);

  // A company created at runtime in the admin console: tiny, possibly without modules. It must still generate.
  const seedling: Company = { ...SEED_COMPANIES[0], id: "co_seedling", slug: "seedling", name: "Seedling Home Co.", seatsUsed: 1, modules: ["plumbing"], city: "Boise", state: "ID" };
  // And one the platform narrowed to two categories of a module: scope is general, not a bathroom special case.
  const ironclad = SEED_COMPANIES.find((c) => c.id === "co_ironclad") ?? SEED_COMPANIES[0];
  const narrowed: Company = { ...ironclad, id: "co_gutterline", slug: "gutterline", name: "Gutterline Roof Repair", serviceScope: { roofing: ["roofing-repair", "roofing-gutters"] } };
  for (const variant of [seedling, { ...seedling, id: "co_bare", modules: [] }, { ...seedling, id: "co_future", seatsUsed: 3, modules: ["landscaping", "painting"] } satisfies Company, narrowed]) {
    try {
      const ws = generateWorkspaceAt(variant, real);
      expect(ws.team.length === variant.seatsUsed && ws.team[0].role === "owner", `${variant.id}: a runtime company gets its team`);
      checkWorkspace(variant, ws, { label: "now", now: real, live: false });
      if (variant === narrowed) {
        const sells = new Set(["Roof repair", "Gutters & downspouts"]);
        expect([...ws.leads, ...ws.jobs].every((record) => sells.has(record.serviceCategory)), `${variant.id}: leads and jobs are roof repairs and gutter work only`);
        expect(ws.leads.some((l) => l.serviceCategory === "Gutters & downspouts") && ws.leads.some((l) => l.serviceCategory === "Roof repair"), `${variant.id}: both granted lines of work are on the board`);
        expect(ws.appointments.filter((a) => a.type === "maintenance").every((a) => /gutter/i.test(a.title)), `${variant.id}: the only plan visits are gutter cleanings`);
      }
      rows.push([variant.id, String(ws.team.length), String(ws.customers.length), String(ws.leads.length), String(ws.appointments.length), String(ws.estimates.length), String(ws.jobs.length), String(ws.expenses.length), String(ws.conversations.length), String(ws.syncEvents.length), "—", "—"]);
    } catch (error) {
      expect(false, `${variant.id}: generation threw: ${String(error)}`);
    }
  }
  checkLiveActivity(real);
  checkNameBook();
  checkSeasons(real);

  // The client's three scenarios, as the brief puts them.
  const scenario = (id: string): { company: Company; ws: WorkspaceData } | undefined => {
    const company = SEED_COMPANIES.find((c) => c.id === id);
    return company ? { company, ws: generateWorkspaceAt(company, real) } : undefined;
  };
  const BATH = "renovation-bathroom";
  /** Everything a workspace sells or did in a module, by its module id. */
  const modulesIn = (ws: WorkspaceData): Set<string> =>
    new Set([...ws.leads, ...ws.jobs, ...ws.appointments, ...ws.estimates, ...ws.priceBook, ...ws.estimateTemplates].map((record) => record.moduleId));
  /** A renovation catalog and pipeline that are bathroom work and nothing else. */
  const bathroomsOnly = (ws: WorkspaceData): boolean =>
    ws.priceBook.filter((p) => p.moduleId === "renovation").every((p) => !p.categoryIds || p.categoryIds.includes(BATH)) &&
    ws.estimateTemplates.filter((t) => t.moduleId === "renovation").every((t) => t.categoryId === BATH) &&
    (ws.calculators.renovation?.services ?? []).every((s) => s.categoryId === BATH) &&
    [...ws.leads, ...ws.jobs].filter((r) => r.moduleId === "renovation").every((r) => r.serviceCategory === "Bathroom remodels");
  const northwind = scenario("co_northwind");
  if (northwind) {
    expect([...modulesIn(northwind.ws)].join() === "hvac" && Object.keys(northwind.ws.calculators).join() === "hvac", "co_northwind: HVAC only — services, templates, workflows and calculators");
  }
  const luxe = scenario("co_luxe");
  if (luxe) {
    expect([...modulesIn(luxe.ws)].join() === "renovation" && bathroomsOnly(luxe.ws), "co_luxe: bathroom remodeling only — services, templates, pricing and calculator flows");
    expect((luxe.ws.calculators.renovation?.services.length ?? 0) >= 2 && luxe.ws.estimateTemplates.length >= 2, "co_luxe: still a full bathroom toolkit (two or more flows and templates)");
    // A design-led studio is known for whole bathrooms: most of its board and its jobs are remodels and conversions.
    const work = [...luxe.ws.leads, ...luxe.ws.jobs];
    const signature = work.filter((r) => /full bathroom|tub-to-shower|remodel my bathroom/i.test(r.title)).length / work.length;
    expect(signature >= 0.5, `co_luxe: the work leans to full remodels and tub-to-shower conversions (${signature.toFixed(2)})`);
  }
  const summit = scenario("co_summit");
  if (summit) {
    const busy = ["hvac", "plumbing", "renovation"].every((id) => summit.ws.leads.some((l) => l.moduleId === id) && summit.ws.jobs.some((j) => j.moduleId === id));
    expect(busy && bathroomsOnly(summit.ws), "co_summit: HVAC, plumbing and bathroom renovation all active, with work in each and renovation limited to bathrooms");
  }

  // The five launch industries are all written: none of them is a stand-in any more.
  expect(
    LIVE_MODULES.length === 5 &&
      LIVE_MODULES.every(
        (mod) =>
          mod.status === "live" &&
          mod.monthlyPrice > 0 &&
          mod.serviceCategories.length > 0 &&
          mod.workflow.length > 0 &&
          mod.priceBook.length > 0 &&
          mod.estimateTemplates.length > 0 &&
          (mod.calculator?.services.length ?? 0) > 0,
      ),
    "all five launch industries ship services, a workflow, a price book, templates and a calculator",
  );

  const storeNote = await checkStore();

  for (const company of SEED_COMPANIES) timed(company);
  const timings = SEED_COMPANIES.map((company, index) => {
    const best = Math.min(...(samples.get(company.id) ?? []));
    expect(best < 40, `${company.id}: generates in under 40 ms (fastest of ${samples.get(company.id)?.length ?? 0} runs: ${best.toFixed(1)} ms)`);
    rows[index + 1][10] = best.toFixed(1);
    return best;
  });

  console.log(`\ngenerated ${SEED_COMPANIES.length} seeded companies at ${moments.length + 1} moments each`);
  console.log(table(rows));
  console.log(`\ntimings: ${Math.max(...timings).toFixed(1)} ms for the largest company, ${sum(timings).toFixed(0)} ms for all ${timings.length} once warm · ${coldTotal.toFixed(0)} ms for all ${timings.length} on first run (app start)`);
  console.log(storeNote);

  if (failures.size > 0) {
    const list = [...failures].map(([message, times]) => `  ✗ ${message}${times > 1 ? ` (×${times})` : ""}`).join("\n");
    throw new Error(`${failures.size} of ${checks} data checks failed:\n${list}`);
  }
  console.log(`\n✓ ${checks} data checks passed`);
}
