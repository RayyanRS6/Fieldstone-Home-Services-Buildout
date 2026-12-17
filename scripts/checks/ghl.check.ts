/**
 * The seeded data tells each company's GoHighLevel story (src/data/gen/ghl.ts).
 *
 *   node scripts/run-ts.mjs scripts/checks/ghl.check.ts
 *
 * GoHighLevel sends every text and email, runs every workflow and delivers every
 * inbound reply. So:
 * - a company that never connected it (pending) has no conversations, no
 *   workflow that has run, nothing in the feed or the bell that says a workflow
 *   ran or a message went anywhere;
 * - a company whose connection dropped (disconnected) keeps the inbox it had at
 *   its last sync — every message at or before the cut — plus one or two texts
 *   the office wrote since, which failed and wait in the sync log's queue, with
 *   no reply after them. Its workflows last ran before the cut, and their 30-day
 *   counts cover only the days before it;
 * - a connected or degraded company is held to its normal story elsewhere
 *   (data.check, workspace.check).
 * Web forms and ad leads arrive by GoHighLevel webhook and every estimate goes
 * out as a GoHighLevel link: while it could not carry them, no lead came from a
 * form or an ad, and no estimate sent was opened — or accepted, except in person.
 * And for everyone: a notification never quotes a message cut mid-word.
 *
 * Checked at the real now and at the moments data.check uses (other hours of
 * today, the weekend, the turn of the month, two and a half weeks on): the
 * connection timestamps stay those of the real now, so the cut moves further back.
 *
 * Prints a summary, then throws (exit 1) if any check fails.
 */
import { addDays, endOfMonth, set } from "date-fns";
import { SEED_COMPANIES } from "@/data/companies";
import { planVolumes } from "@/data/gen/context";
import { DELIVERED_BY_GHL, ghlReach } from "@/data/gen/ghl";
import { generateWorkspaceAt } from "@/data/generate";
import type { Company, Estimate, Lead, Message, WorkspaceData } from "@/types";

/* ── Tiny harness ──────────────────────────────────────────────────────── */

/** message → how many times it failed. Repeated failures of the same kind are counted, not listed. */
const failures = new Map<string, number>();
let checks = 0;

function expect(ok: boolean, message: string): void {
  checks += 1;
  if (!ok) failures.set(message, (failures.get(message) ?? 0) + 1);
}

const DAY = 86_400_000;
const ms = (iso: string): number => Date.parse(iso);
const flat = (text: string): string => text.replace(/\s+/g, " ").trim();
const day = (time: number): string => new Date(time).toDateString().slice(0, 10);

function table(rows: string[][]): string {
  const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => row[column].length)));
  return rows.map((row) => `  ${row.map((cell, column) => cell.padEnd(widths[column])).join("  ").trimEnd()}`).join("\n");
}

interface Moment {
  label: string;
  now: Date;
  /** The real current moment: the seeded connection timestamps line up with it. */
  live: boolean;
}

/** Words in the feed and the bell that say GoHighLevel carried something. */
const CARRIED = /\bworkflow\b|\bmessage\b|\breplied\b|\btext(ed)?\b|\bsms\b|\bemail(ed)?\b|\bdelivered\b|\bmissed call\b/i;

/* ── Everyone: notification excerpts ───────────────────────────────────── */

function checkExcerpts(ws: WorkspaceData, at: (message: string) => string): void {
  const inbound = ws.conversations.flatMap((c) => c.messages.filter((m) => m.direction === "inbound").map((m) => flat(m.body)));
  for (const n of ws.notifications.filter((x) => x.kind === "message")) {
    const body = n.body;
    const whole = inbound.includes(body);
    const clipped = body.endsWith("…") && inbound.some((m) => m.startsWith(body.slice(0, -1)) && /^[\s,.;:!?—–-]/.test(m.slice(body.length - 1)));
    expect(whole || clipped, at(`notification "${n.title}": quotes the whole message or stops at a word with "…" ("${body.slice(-24)}")`));
  }
}

/* ── Leads and estimates: what only GoHighLevel could have delivered ─────── */

/** Titles of the bell items that say a customer opened or accepted an estimate online. */
const ESTIMATE_NEWS = new Set(["Estimate viewed", "Estimate accepted"]);

/**
 * Web forms and ad leads arrive by GoHighLevel webhook, and every estimate goes out as a GoHighLevel link. So after
 * `until` (the cut; −∞ when it never connected) no lead came from a form or an ad, no lead turned up without someone
 * adding it (bar the price calculator's own while the estimator is open — a billing suspension pauses it too), and no
 * estimate sent since was opened, or accepted except in person.
 */
function checkCarried(ws: WorkspaceData, until: number, at: (message: string) => string, estimatorOpen = true): void {
  const after = (iso: string | undefined): boolean => iso !== undefined && ms(iso) > until;
  const webLeads = ws.leads.filter((l) => DELIVERED_BY_GHL.has(l.source) && after(l.createdAt));
  expect(webLeads.length === 0, at(`no lead came in through a GoHighLevel form or ad (${webLeads.length}; first: ${webLeads[0]?.id ?? "—"} from ${webLeads[0]?.source ?? "—"})`));
  const leadOf = (href: string | undefined): Lead | undefined => ws.leads.find((l) => href !== undefined && href.endsWith(`/${l.id}`));
  const unattended = ws.activity.filter(
    (a) => a.kind === "lead" && a.actorId === undefined && after(a.at) && !(estimatorOpen && leadOf(a.href)?.source === "calculator"),
  );
  expect(unattended.length === 0, at(`every lead is added by someone${estimatorOpen ? ", bar the calculator's" : ""} (${unattended.length}; first: "${unattended[0]?.text ?? ""}")`));
  const unseen = ws.estimates.filter((e) => after(e.sentAt));
  for (const e of unseen) {
    expect(e.viewedAt === undefined && e.status !== "viewed", at(`estimate ${e.number}: sent when GoHighLevel could not carry it, so never opened (${e.status})`));
  }
  // The bell may announce one signed in person — and says so — but never one opened or accepted from the link.
  const signed = (e: Estimate): boolean => e.status === "accepted" && e.viewedAt === undefined && e.decidedAt !== undefined;
  const news = ws.notifications.filter(
    (n) => ESTIMATE_NEWS.has(n.title) && unseen.some((e) => n.body.includes(e.number) && !(n.title === "Estimate accepted" && signed(e) && n.body.endsWith("signed in person"))),
  );
  expect(news.length === 0, at(`the bell has no estimate opened or accepted online that GoHighLevel never sent (${news.length}; first: "${news[0]?.body ?? ""}")`));
}

/* ── Pending: GoHighLevel never carried anything ───────────────────────── */

function checkPending(ws: WorkspaceData, at: (message: string) => string): void {
  checkCarried(ws, Number.NEGATIVE_INFINITY, at);
  expect(ws.conversations.length === 0, at(`no conversations before GoHighLevel is connected (${ws.conversations.length})`));
  expect(ws.syncEvents.length === 0, at("no sync events"));
  for (const a of ws.automations) {
    expect(a.runs30d === 0 && a.lastRunAt === undefined, at(`workflow "${a.name}" has never run (${a.runs30d} runs, last ${a.lastRunAt ?? "never"})`));
  }
  // Switched on or off as configured: the company set its workflows up, GoHighLevel just never ran them.
  expect(ws.automations.filter((a) => !a.enabled).length === 2, at("the workflows keep their configured on/off switches (two off)"));
  const feed = ws.activity.filter((a) => a.kind === "automation" || a.kind === "message" || CARRIED.test(a.text));
  expect(feed.length === 0, at(`nothing in the feed says a workflow ran or a message went anywhere (${feed.length}; first: "${feed[0]?.text ?? ""}")`));
  // (The connection's own notices may name what it will carry.)
  const bell = ws.notifications.filter((n) => n.kind === "automation" || n.kind === "message" || (n.kind !== "sync" && CARRIED.test(`${n.title} ${n.body}`)));
  expect(bell.length === 0, at(`nothing in the bell says a workflow ran or a message went anywhere (${bell.length}; first: "${bell[0]?.title ?? ""}")`));
  expect(ws.notifications.some((n) => n.kind === "sync" && n.title === "Connect GoHighLevel"), at("the bell asks to connect GoHighLevel"));
}

/* ── Disconnected: frozen at the cut, with the office's failed texts since ── */

interface Frozen {
  threads: number;
  failed: number;
  newestBeforeCut: number;
  ran: number;
}

function checkDisconnected(company: Company, ws: WorkspaceData, moment: Moment, at: (message: string) => string): Frozen {
  const now = moment.now.getTime();
  const cut = ghlReach(company, now).cut ?? Number.NaN;
  expect(Number.isFinite(cut) && cut < now, at("the connection has a cut: its last sync"));
  const after = (iso: string): boolean => ms(iso) > cut;
  const all = ws.conversations.flatMap((c) => c.messages.map((m) => ({ c, m })));
  // A billing suspension pauses the online estimator at the cut too; a company that is only disconnected keeps it.
  const suspended = company.status === "suspended";
  checkCarried(ws, cut, at, !suspended);

  /* the paused estimator: no calculator lead, estimate, feed line or bell item after a suspension's cut */
  if (suspended) {
    const calcLeads = ws.leads.filter((l) => l.source === "calculator" && after(l.createdAt));
    expect(calcLeads.length === 0, at(`no lead came through the paused price calculator (${calcLeads.length}; first: ${calcLeads[0]?.id ?? "—"})`));
    const calcEstimates = ws.estimates.filter((e) => e.origin === "calculator" && after(e.createdAt));
    expect(calcEstimates.length === 0, at(`no estimate was built in the paused price calculator (${calcEstimates.length}; first: ${calcEstimates[0]?.number ?? "—"})`));
    const built = ws.activity.filter((a) => after(a.at) && a.text.includes("in the price calculator"));
    expect(built.length === 0, at(`nothing in the feed was built in the price calculator after the cut (${built.length}; first: "${built[0]?.text ?? ""}")`));
    const rang = ws.notifications.filter((n) => after(n.at) && n.title === "New lead from the price calculator");
    expect(rang.length === 0, at(`no bell item announces a price-calculator lead after the cut (${rang.length}; first: "${rang[0]?.body ?? ""}")`));
  }

  /* the inbox */
  const late = all.filter(({ m }) => after(m.at));
  const failed = all.filter(({ m }) => m.status === "failed");
  expect(
    late.every(({ m }) => m.direction === "outbound" && !m.automated && m.authorId !== undefined && m.status === "failed"),
    at(`after the cut the inbox only has the office's failed texts (${late.filter(({ m }) => m.status !== "failed").length} other messages)`),
  );
  expect(failed.every(({ m }) => after(m.at)), at("every failed text was sent after the cut"));
  expect(late.every(({ m }) => m.direction !== "inbound"), at("no reply came in after the cut"));
  const withFailed = ws.conversations.filter((c) => c.messages.some((m) => m.status === "failed"));
  expect(withFailed.length <= 2, at(`one or two threads hold a failed text (${withFailed.length})`));
  if (moment.live) expect(withFailed.length >= 1, at("the office tried to text a customer since the cut, and it failed"));
  for (const c of withFailed) {
    const first = c.messages.findIndex((m) => m.status === "failed");
    expect(c.messages.slice(first).every((m) => m.status === "failed"), at(`conversation ${c.id}: nothing follows a failed text but more failed texts`));
    expect(c.unreadCount === 0, at(`conversation ${c.id}: a thread that ends with the office's text has nothing unread`));
  }
  // Each failed text is one of the queued pushes in the sync log, at its minute, naming its customer.
  const queued = ws.syncEvents.filter((e) => e.status === "failed" && e.entity === "conversation" && e.detail === "POST /conversations/messages · queued");
  for (const { c, m } of failed) {
    const who = ws.customers.find((x) => x.id === c.customerId)?.name ?? "?";
    expect(queued.some((e) => e.at === m.at && e.summary.includes(who)), at(`conversation ${c.id}: the failed text of ${m.at.slice(0, 16)} waits in the sync queue`));
  }
  expect(queued.length === failed.length, at(`the sync queue holds exactly the inbox's failed texts (${queued.length} vs ${failed.length})`));
  // A frozen inbox is still a believable one: about as many threads as a connected company of this size has.
  const wanted = planVolumes(company).conversations;
  if (company.seatsUsed >= 4 && company.modules.length > 0) expect(ws.conversations.length >= Math.min(6, wanted), at(`the frozen inbox keeps its history (${ws.conversations.length} threads)`));
  // However long ago the cut, the inbox it froze shows the workflows that ran before it.
  if (ws.conversations.length >= 6) expect(all.some(({ m }) => m.automated && !after(m.at)), at("the frozen inbox still shows texts its workflows sent before the cut"));
  expect(ws.conversations.every((c) => ms(c.lastMessageAt) <= now && c.lastMessageAt === c.messages[c.messages.length - 1]?.at), at("every thread ends at its last message"));

  /* workflows */
  const monthAgo = now - 30 * DAY;
  expect(ws.automations.filter((a) => !a.enabled).length === 2, at("the workflows keep their configured on/off switches (two off)"));
  for (const a of ws.automations) {
    const last = a.lastRunAt ? ms(a.lastRunAt) : undefined;
    expect(last !== undefined && last <= cut, at(`workflow "${a.name}": last ran at or before the cut (${a.lastRunAt ?? "never"})`));
    expect(a.runs30d === 0 || (last !== undefined && last >= monthAgo), at(`workflow "${a.name}": runs in the last 30 days only if it last ran inside them`));
    if (cut <= monthAgo) expect(a.runs30d === 0, at(`workflow "${a.name}": no runs in 30 days when the cut is older than that`));
  }
  // The inbox and the list agree: a workflow's texts before the cut are no later than its last run.
  for (const { c, m } of all.filter(({ m: x }) => x.automated)) {
    const a = ws.automations.find((x) => x.ghlWorkflowName === m.workflowName);
    expect(a?.lastRunAt !== undefined && ms(a.lastRunAt) >= ms(m.at), at(`conversation ${c.id}: "${m.workflowName}" sent a text no later than its last run`));
  }
  // A connected company of this size runs its live workflows a few times a month; the cut takes away the days after it.
  const share = Math.max(0, Math.min(1, (cut - monthAgo) / (30 * DAY)));
  const ran = ws.automations.reduce((total, a) => total + a.runs30d, 0);
  if (share > 0.4) expect(ran > 0, at(`workflows ran in the part of the month before the cut (${ran} runs)`));

  /* the feed, the bell and the sync log */
  const feed = ws.activity.filter((a) => after(a.at) && (a.kind === "automation" || a.kind === "message" || /\bworkflow\b/i.test(a.text)));
  expect(feed.length === 0, at(`no workflow started and no message moved after the cut, as far as the feed goes (${feed.length}; first: "${feed[0]?.text ?? ""}")`));
  const bell = ws.notifications.filter((n) => after(n.at) && (n.kind === "automation" || n.kind === "message"));
  expect(bell.length === 0, at(`nothing in the bell says a message came in after the cut (${bell.length}; first: "${bell[0]?.title ?? ""}")`));
  const workflowEvents = ws.syncEvents.filter((e) => e.entity === "workflow" && after(e.at));
  expect(workflowEvents.length === 0, at(`no workflow was triggered in GoHighLevel after the cut (${workflowEvents.length})`));
  // The log's last successful texts are the frozen inbox's: each names someone with a thread there.
  const threadOf = new Set(ws.conversations.map((c) => ws.customers.find((x) => x.id === c.customerId)?.name ?? ""));
  const texts = ws.syncEvents.filter((e) => e.status === "success" && e.entity === "conversation");
  const strangers = texts.filter((e) => ![...threadOf].some((name) => name !== "" && e.summary.endsWith(name)));
  expect(strangers.length === 0, at(`the texts synced before the cut are with people in the inbox (${strangers.length}; first: "${strangers[0]?.summary ?? ""}")`));

  const newest = ws.conversations
    .flatMap((c) => c.messages)
    .filter((m: Message) => !after(m.at))
    .reduce((latest, m) => Math.max(latest, ms(m.at)), 0);
  return { threads: ws.conversations.length, failed: failed.length, newestBeforeCut: newest, ran };
}

/* ── Run ───────────────────────────────────────────────────────────────── */

export default function run(): void {
  const real = new Date();
  const at = (date: Date, hours: number, minutes: number): Date => set(date, { hours, minutes, seconds: 0, milliseconds: 0 });
  const nextWeekday = (weekday: number): Date => addDays(real, (weekday - real.getDay() + 7) % 7 || 7);
  const moments: Moment[] = [
    { label: "now", now: real, live: true },
    { label: "morning 9:40", now: at(real, 9, 40), live: false },
    { label: "midday 12:10", now: at(real, 12, 10), live: false },
    { label: "closing 17:45", now: at(real, 17, 45), live: false },
    { label: "evening 20:30", now: at(real, 20, 30), live: false },
    { label: "night 3:10", now: at(real, 3, 10), live: false },
    { label: "Saturday 10:30", now: at(nextWeekday(6), 10, 30), live: false },
    { label: "Sunday 13:00", now: at(nextWeekday(0), 13, 0), live: false },
    { label: "Monday 8:05", now: at(nextWeekday(1), 8, 5), live: false },
    { label: "1st of the month 8:15", now: at(addDays(endOfMonth(real), 1), 8, 15), live: false },
    { label: "end of the month 16:05", now: at(endOfMonth(real), 16, 5), live: false },
    // The cut four weeks back, whatever today's date: how the month's end looked from a run on the 15th.
    { label: "16 days on 16:05", now: at(addDays(real, 16), 16, 5), live: false },
    { label: "17 days on 8:15", now: at(addDays(real, 17), 8, 15), live: false },
  ];

  const rows: string[][] = [["company", "GHL", "moment", "threads", "failed texts", "newest before cut", "workflow runs (30 d)", "feed", "bell"]];
  for (const company of SEED_COMPANIES) {
    const status = company.ghl.status;
    for (const moment of moments) {
      const ws = generateWorkspaceAt(company, moment.now);
      const label = (message: string): string => `${company.id} @ ${moment.label}: ${message}`;
      checkExcerpts(ws, label);
      if (status === "pending") {
        checkPending(ws, label);
        if (moment.live || moment.label.startsWith("1st")) {
          rows.push([company.id, status, moment.label, String(ws.conversations.length), "—", "—", String(ws.automations.reduce((t, a) => t + a.runs30d, 0)), String(ws.activity.length), String(ws.notifications.length)]);
        }
      } else if (status === "disconnected") {
        const frozen = checkDisconnected(company, ws, moment, label);
        rows.push([
          company.id,
          status,
          moment.label,
          String(frozen.threads),
          String(frozen.failed),
          frozen.newestBeforeCut > 0 ? day(frozen.newestBeforeCut) : "—",
          String(frozen.ran),
          String(ws.activity.length),
          String(ws.notifications.length),
        ]);
      }
    }
  }

  // The rules follow the connection, not the company: a connected company switched to pending or disconnected obeys them.
  const summit = SEED_COMPANIES.find((c) => c.id === "co_summit") ?? SEED_COMPANIES[0];
  const twelveDaysAgo = set(addDays(real, -12), { hours: 10, minutes: 36, seconds: 0, milliseconds: 0 }).toISOString();
  const variants: Company[] = [
    { ...summit, id: "co_summit_pending", ghl: { ...summit.ghl, status: "pending", lastSyncAt: undefined, connectedAt: undefined } },
    { ...summit, id: "co_summit_cut", ghl: { ...summit.ghl, status: "disconnected", lastSyncAt: twelveDaysAgo } },
    // A suspension pauses the price calculator as well: Summit gets a quarter of its leads through it.
    { ...summit, id: "co_summit_suspended", status: "suspended", ghl: { ...summit.ghl, status: "disconnected", lastSyncAt: twelveDaysAgo } },
  ];
  for (const variant of variants) {
    const ws = generateWorkspaceAt(variant, real);
    const label = (message: string): string => `${variant.id} @ now: ${message}`;
    if (variant.ghl.status === "pending") checkPending(ws, label);
    else {
      const frozen = checkDisconnected(variant, ws, { label: "now", now: real, live: true }, label);
      rows.push([variant.id, variant.ghl.status, "now", String(frozen.threads), String(frozen.failed), frozen.newestBeforeCut > 0 ? day(frozen.newestBeforeCut) : "—", String(frozen.ran), String(ws.activity.length), String(ws.notifications.length)]);
    }
  }

  console.log(`GoHighLevel story at ${moments.length} moments for ${SEED_COMPANIES.length} companies (+${variants.length} variants)\n`);
  console.log(table(rows));

  if (failures.size > 0) {
    const list = [...failures].map(([message, times]) => `  ✗ ${message}${times > 1 ? ` (×${times})` : ""}`).join("\n");
    throw new Error(`${failures.size} of ${checks} GoHighLevel checks failed:\n${list}`);
  }
  console.log(`\n✓ ${checks} GoHighLevel checks passed`);
}
