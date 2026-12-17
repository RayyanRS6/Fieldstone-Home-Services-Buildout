/**
 * The demo-data generator: one company in, its whole workspace out.
 *
 * It is pure and deterministic — the same company at the same moment always
 * yields the same records, because every choice is drawn from random streams
 * seeded with the company id (see gen/rng.ts). All dates hang off one "now",
 * so the workspace is always current: today's schedule is today.
 *
 * The steps run in the order a business does: people, customers, the
 * pipeline and its estimates, jobs, then the calendar that ties them
 * together, and finally everything that reports on them (expenses, inbox,
 * sync log, feed, analytics). Each lives in its own file under gen/.
 */
import { DEFAULT_ROLE_PERMISSIONS } from "@/data/permissions";
import { estimateTotals } from "@/lib/estimate";
import type { Appointment, Company, Customer, Estimate, Job, RolePermissions, TeamMember, TeamRole, WorkspaceData } from "@/types";
import { type BusinessPlan, buildAnalytics, planBusiness, thirtyDayVolumes } from "./gen/analytics";
import { createAutomations } from "./gen/automations";
import { BUSINESS_HOURS } from "./gen/clock";
import { buildConversations } from "./gen/conversations";
import { createContext, type GenContext } from "./gen/context";
import { createCustomerBook, historicSource } from "./gen/customers";
import { planJobMix } from "./gen/drafts";
import { addLooseEstimates, createEstimateBook, ESTIMATE_VALID_DAYS, recordEstimateHistory } from "./gen/estimates";
import { buildExpenses } from "./gen/expenses";
import { buildJobs, finishJobs } from "./gen/jobs";
import { buildLeads, finishLeads, repeatLeadCount, wonLeadCount } from "./gen/leads";
import { builtRange } from "./gen/homes";
import { createPhrasebook } from "./gen/phrases";
import { apportion } from "./gen/rng";
import { buildSchedule } from "./gen/schedule";
import type { Team } from "./gen/team";
import { buildTeam } from "./gen/team";
import { buildActivity, buildNotifications, buildSyncLog } from "./gen/timeline";
import { HOME_ONLY } from "./gen/trades";

/**
 * Month-to-date revenue per person. The business's month to date (the plan's) is split by who did the work: each
 * trade's revenue among the technicians hired for it — seniors bill more than apprentices, and whoever is on this
 * month's completed jobs and plan visits on record a little more again — so the technicians add up to the
 * dashboard's revenue. Salespeople and the owner are credited with what they sold: the month's quoted work, split
 * the way they share the leads, and tilted toward the estimates on record they got accepted.
 */
function settleRevenue(ctx: GenContext, team: Team, plan: BusinessPlan, jobs: Job[], appointments: Appointment[], estimates: Estimate[]): void {
  const rng = ctx.rng("team/revenue");
  const monthStart = ctx.clock.monthStart(0);
  const month = plan.months[plan.months.length - 1].metric;
  const onRecord = new Map<string, number>();
  const credit = (memberId: string, amount: number): void => {
    onRecord.set(memberId, (onRecord.get(memberId) ?? 0) + amount);
  };
  for (const job of jobs) {
    if (!job.completedAt || Date.parse(job.completedAt) < monthStart) continue;
    const helpers = job.crewIds.filter((id) => id !== job.leadTechId);
    // The lead carries most of a job; the crew shares the rest.
    credit(job.leadTechId, helpers.length > 0 ? job.revenue * 0.6 : job.revenue);
    for (const id of helpers) credit(id, (job.revenue * 0.4) / helpers.length);
  }
  for (const visit of appointments) {
    if (visit.type !== "maintenance" || visit.status !== "completed" || Date.parse(visit.start) < monthStart) continue;
    credit(visit.assigneeIds[0], 250);
  }
  for (const estimate of estimates) {
    if (estimate.status !== "accepted" || !estimate.decidedAt || Date.parse(estimate.decidedAt) < monthStart) continue;
    const totals = estimateTotals(estimate);
    credit(estimate.createdById, totals.subtotal - totals.discount);
  }
  const tilt = (members: readonly TeamMember[], memberId: string): number => {
    const all = members.reduce((sum, member) => sum + (onRecord.get(member.id) ?? 0), 0);
    return all > 0 ? 1 + (0.6 * (onRecord.get(memberId) ?? 0)) / all : 1;
  };

  const earned = new Map<string, number>();
  const pay = (members: readonly TeamMember[], amount: number, weights: number[]): void => {
    apportion(Math.round(amount), weights).forEach((part, index) => {
      earned.set(members[index].id, (earned.get(members[index].id) ?? 0) + part);
    });
  };
  // The work: each trade among its own technicians (the owner, when there are none).
  const field = team.techs.length > 0 ? team.techs : [team.owner];
  const pace = (member: TeamMember): number => {
    if (/apprentice|laborer/i.test(member.title)) return 0.55;
    const rank = team.rank.get(member.id) ?? 2;
    return rank === 0 ? 1.3 : rank === 1 ? 1.12 : 1;
  };
  for (const trade of ctx.trades) {
    const hired = field.filter((member) => member.skills[0] === trade.id);
    const crew = hired.length > 0 ? hired : field.filter((member) => member.skills.includes(trade.id));
    const people = crew.length > 0 ? crew : field;
    pay(people, month.revenueByModule[trade.id] ?? 0, people.map((member) => pace(member) * rng.float(0.85, 1.15) * tilt(people, member.id)));
  }
  // The selling: quoted work (most of a remodel or a roof, about half of a service trade's) among whoever sells.
  const sellers = team.sellers.filter(({ member }) => member.role !== "technician");
  const quoted = ctx.trades.reduce((sum, trade) => {
    const project = trade.id === "renovation" || trade.id === "roofing" || trade.id === "painting";
    return sum + (month.revenueByModule[trade.id] ?? 0) * (project ? 0.95 : 0.45);
  }, 0);
  if (sellers.length > 0) {
    const people = sellers.map(({ member }) => member);
    pay(people, quoted, sellers.map(({ member, weight }) => weight * rng.float(0.85, 1.15) * tilt(people, member.id)));
  }
  for (const member of team.members) member.stats.revenueMtd = earned.get(member.id) ?? 0;
}

/** A company's own copy of the default role → permission matrix. */
function rolePermissions(): RolePermissions {
  const roles = Object.keys(DEFAULT_ROLE_PERMISSIONS) as TeamRole[];
  return Object.fromEntries(roles.map((role) => [role, [...DEFAULT_ROLE_PERMISSIONS[role]]])) as RolePermissions;
}

/**
 * Generate a company's workspace as of `now`. Use this form in checks and
 * tests, where the moment has to be chosen; the app calls `generateWorkspace`.
 */
export function generateWorkspaceAt(company: Company, now: Date): WorkspaceData {
  const ctx = createContext(company, now);
  const { clock, trades, volumes } = ctx;
  const setup = ctx.rng("setup");

  // Each step writes from its own phrasebook, so how much one step says never changes what another picks.
  const phrasesFor = (step: string) => createPhrasebook(ctx.rng(`phrases/${step}`));
  const team = buildTeam(ctx);
  // The whole business at its real size; the records below are its recent working set.
  const plan = planBusiness(ctx, team);
  const customers = createCustomerBook(ctx);
  const estimates = createEstimateBook(ctx);
  const automations = createAutomations(ctx);
  const mix = planJobMix(volumes, team.techs.length);

  // Customers the company already had before the leads on today's board: they own most jobs and the maintenance plans.
  const returningCount = repeatLeadCount(volumes.leads);
  const directJobs = Math.max(0, mix.inProgress + mix.scheduled + mix.onHold + mix.done - wonLeadCount(volumes.leads));
  const establishedCount =
    trades.length === 0 ? 0 : Math.max(volumes.customers - (volumes.leads - returningCount), Math.ceil(directJobs * 0.85) + 2, returningCount);
  const established = Array.from({ length: establishedCount }, (_, index) =>
    customers.create({
      createdMs: clock.at(-setup.int(50, 1300), setup.int(8 * 60, 18 * 60)),
      source: historicSource(setup),
      trade: setup.weighted(trades, (t) => t.weight),
      // Every company has at least one commercial account; about one established customer in seven is one.
      commercial: setup.chance(0.14) || index === returningCount,
    }),
  );
  const returning = established.slice(0, returningCount);

  const leadDrafts = buildLeads({ ctx, team, customers, estimates, phrases: phrasesFor("leads"), returning: [...returning], mix });
  const jobDrafts = buildJobs({ ctx, team, customers, estimates, leads: leadDrafts, established, returning, mix });
  const withJobs = new Set(jobDrafts.map((draft) => draft.customer));
  // Once everyone without a job has been asked, a past customer asks about more work — work their house can be having
  // done — before anyone new joins the book: the customer list has a size to keep to too.
  const year = new Date(clock.nowMs).getFullYear();
  const workOf = new Map<Customer, string[]>();
  for (const { customer, text } of [
    ...leadDrafts.map((draft) => ({ customer: draft.customer, text: `${draft.subject}. ${draft.lead.notes}` })),
    ...jobDrafts.map((draft) => ({ customer: draft.customer, text: draft.subject })),
  ]) {
    workOf.set(customer, [...(workOf.get(customer) ?? []), text]);
  }
  const pastCustomers = established.filter((customer) => withJobs.has(customer) && !returning.includes(customer));
  const askAgain = (work: string): Customer => {
    const index = pastCustomers.findIndex((customer) => {
      if (customer.type !== "residential" && HOME_ONLY.test(work)) return false;
      const [from, to] = builtRange([...(workOf.get(customer) ?? []), work].join(" · "), year);
      return from <= to;
    });
    if (index >= 0) return pastCustomers.splice(index, 1)[0];
    return customers.create({ createdMs: clock.at(-setup.int(40, 400), setup.int(8 * 60, 18 * 60)), source: historicSource(setup), trade: trades[0] });
  };
  addLooseEstimates(
    ctx,
    estimates,
    team,
    established.filter((customer) => !withJobs.has(customer) && !returning.includes(customer)),
    askAgain,
  );
  estimates.number();

  const appointments = buildSchedule({ ctx, team, customers, leads: leadDrafts, jobs: jobDrafts, phrases: phrasesFor("schedule"), automations });
  const jobs = finishJobs({ ctx, drafts: jobDrafts, team, customers, phrases: phrasesFor("jobs"), automations });
  const leads = finishLeads(ctx, leadDrafts, customers, team, automations);
  recordEstimateHistory(ctx, estimates.list, customers, automations);

  const expenses = buildExpenses(ctx, team, jobDrafts, plan);
  const conversations = buildConversations({ ctx, team, customers, leads: leadDrafts, jobs: jobDrafts, appointments, automations });
  const estimateList = [...estimates.list].reverse();
  settleRevenue(ctx, team, plan, jobs, appointments, estimateList);

  const customerList = customers.finish({ jobs, leads, appointments, estimates: estimateList });
  // The sync log goes first: its conflicts and failures also surface in the feed and the bell.
  const syncEvents = buildSyncLog({
    ctx,
    customers: customerList,
    leads,
    appointments,
    estimates: estimateList,
    workflow: automations.active("appointment_reminder"),
  });
  const templateUses = new Map<string, number>();
  for (const estimate of estimateList) {
    if (estimate.templateId) templateUses.set(estimate.templateId, (templateUses.get(estimate.templateId) ?? 0) + 1);
  }
  // Workflows run for the whole business, not just the records: their 30-day counts follow the period engine's.
  const analytics = buildAnalytics({ plan, leads });

  return {
    companyId: company.id,
    team: team.members,
    customers: customerList,
    leads,
    appointments,
    estimates: estimateList,
    jobs,
    expenses,
    conversations,
    automations: automations.finish(thirtyDayVolumes(analytics)),
    syncEvents,
    activity: buildActivity(ctx),
    notifications: buildNotifications(ctx),
    analytics,
    priceBook: trades.flatMap((trade) => trade.priceBook),
    estimateTemplates: trades.flatMap((trade) =>
      trade.templates.map((template) => ({ ...template, usageCount: template.usageCount + (templateUses.get(template.id) ?? 0) })),
    ),
    calculators: Object.fromEntries(trades.flatMap((trade) => (trade.calculator ? [[trade.id, { ...trade.calculator }]] : []))),
    settings: {
      taxRate: ctx.metro.taxRate,
      estimateValidDays: ESTIMATE_VALID_DAYS,
      estimatePrefix: "EST",
      jobPrefix: "JOB",
      businessHours: { ...BUSINESS_HOURS },
      disabledServiceCategoryIds: [],
      rolePermissions: rolePermissions(),
    },
  };
}

/** Generate the demo workspace for a company, relative to the current moment. */
export function generateWorkspace(company: Company): WorkspaceData {
  return generateWorkspaceAt(company, new Date());
}
