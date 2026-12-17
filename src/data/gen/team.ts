/**
 * The company's people: exactly `seatsUsed` members — the owner, a small
 * office, sales, and technicians whose titles and skills follow the company's
 * trades. A technician's career jobs and visits run at the pace of their trade
 * (gen/analytics.ts). Statuses and month-to-date revenue are filled in later,
 * once the business plan, the schedule and the jobs exist.
 */
import { initials } from "@/lib/format";
import type { MemberStats, ModuleId, TeamMember, TeamRole } from "@/types";
import { monthlyWorkload } from "./analytics";
import type { TradeModule } from "./catalog";
import { DAY, HOUR } from "./clock";
import type { GenContext } from "./context";
import { hueOf, slug } from "./names";
import { apportion, type Rng } from "./rng";

export interface Team {
  members: TeamMember[];
  byId: Map<string, TeamMember>;
  owner: TeamMember;
  /** Admins and dispatchers. */
  office: TeamMember[];
  dispatchers: TeamMember[];
  sales: TeamMember[];
  techs: TeamMember[];
  /** The first technician — the default persona of the field app, so their day is planned with care. */
  hero?: TeamMember;
  /** Who owns leads, with how often each is picked. */
  sellers: { member: TeamMember; weight: number }[];
  /** Seniority within their trade (0 = most senior), for technicians. */
  rank: Map<string, number>;
}

interface RoleCounts {
  admin: number;
  dispatcher: number;
  sales: number;
  tech: number;
}

/** How a team of a given size splits into roles. Small shops have no office; everyone has at least one technician. */
function roleCounts(seats: number, trades: TradeModule[]): RoleCounts {
  const estimatorLed = trades.some((t) => t.id === "roofing" || t.id === "renovation");
  const counts: RoleCounts = {
    admin: seats >= 16 ? 2 : seats >= 8 ? 1 : 0,
    dispatcher: seats >= 20 ? 2 : seats >= 3 ? 1 : 0,
    sales: seats >= 16 ? 3 : seats >= 10 ? 2 : seats >= 6 || (seats >= 5 && estimatorLed) ? 1 : 0,
    tech: 0,
  };
  counts.tech = seats - 1 - counts.admin - counts.dispatcher - counts.sales;
  return counts;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

/** What the career totals below were first written for: about 3.2 jobs and 8 visits a month. */
const BASE_WORKLOAD = { jobs: 3.2, visits: 8 };

/**
 * Starting stats. A technician's jobs and visits are career totals with the company, at the pace of their trade
 * (`workload`: a service tech closes a couple of tickets a day, a remodeling carpenter two or three jobs a month).
 */
function stats(rng: Rng, role: TeamRole, seniority: number, junior: boolean, workload = BASE_WORKLOAD): MemberStats {
  const months = role === "technician" ? (junior ? rng.int(2, 9) : seniority === 0 ? rng.int(30, 70) : rng.int(8, 48)) : rng.int(10, 60);
  const base: MemberStats = {
    jobsCompleted: 0,
    visitsCompleted: 0,
    revenueMtd: 0,
    rating: Math.round(rng.float(junior ? 4.3 : 4.5, junior ? 4.7 : 5) * 10) / 10,
    onTimeRate: round2(rng.float(0.86, 0.98)),
    utilization: round2(rng.float(0.7, 0.9)),
    closeRate: 0,
  };
  if (role === "technician") {
    const jobs = Math.round(months * rng.float(2.2, 4.2) * (workload.jobs / BASE_WORKLOAD.jobs) * (junior ? 0.6 : 1));
    return {
      ...base,
      jobsCompleted: jobs,
      // Every job takes at least one visit; plan visits and multi-day work add the rest.
      visitsCompleted: Math.max(jobs, Math.round(months * rng.float(5, 11) * (workload.visits / BASE_WORKLOAD.visits) * (junior ? 0.6 : 1))),
      onTimeRate: round2(rng.float(junior ? 0.82 : 0.87, 0.98)),
      utilization: round2(rng.float(0.62, 0.9)),
      // Senior techs quote repairs and replacements on site.
      closeRate: seniority <= 1 && !junior ? round2(rng.float(0.22, 0.4)) : 0,
    };
  }
  if (role === "sales") {
    return {
      ...base,
      visitsCompleted: Math.round(months * rng.float(9, 16)),
      utilization: round2(rng.float(0.58, 0.8)),
      closeRate: round2(rng.float(0.3, 0.5)),
    };
  }
  if (role === "owner") {
    return {
      ...base,
      jobsCompleted: Math.round(months * 0.6),
      visitsCompleted: Math.round(months * rng.float(2, 4)),
      utilization: round2(rng.float(0.55, 0.7)),
      closeRate: round2(rng.float(0.42, 0.58)),
    };
  }
  return base;
}

/** Build the team for the company in `ctx`. */
export function buildTeam(ctx: GenContext): Team {
  const { company, trades, tag, clock } = ctx;
  const rng = ctx.rng("team");
  const seats = Math.max(1, company.seatsUsed);
  const counts = roleCounts(seats, trades);
  const moduleIds = trades.map((t) => t.id);
  const createdMs = Date.parse(company.createdAt);
  // Measured to the start of today, so nobody's join date moves as the day goes on.
  const accountAge = Math.max(HOUR, clock.at(0, 0) - createdMs);

  const members: TeamMember[] = [];
  const rank = new Map<string, number>();
  ctx.names.reserve(company.ownerName);

  const nextId = (): string => `mem_${tag}_${String(members.length + 1).padStart(2, "0")}`;

  /** When someone was added to the workspace: most at setup, the rest as the team grew. */
  const joined = (recentHire: boolean): string => {
    if (recentHire && accountAge > 45 * DAY) return clock.iso(clock.at(-rng.int(5, 30), rng.int(9 * 60, 16 * 60)));
    const share = rng.chance(0.55) ? rng.float(0, Math.min(1, (12 * DAY) / accountAge)) : rng.float(0.05, 0.97);
    // (The cap only matters for an account created minutes ago.)
    return clock.iso(Math.min(clock.nowMs, createdMs + share * accountAge));
  };

  const add = (role: TeamRole, title: string, skills: ModuleId[], hourlyRate: number, seniority = 0, workload?: { jobs: number; visits: number }): TeamMember => {
    const junior = /apprentice|laborer/i.test(title);
    const isOwner = role === "owner";
    const person = isOwner ? undefined : ctx.names.person({ uniqueFirst: true });
    const name = person ? person.name : company.ownerName;
    const member: TeamMember = {
      id: nextId(),
      companyId: company.id,
      name,
      initials: initials(name),
      hue: hueOf(name),
      role,
      title,
      email: person ? `${slug(person.first)}@${ctx.domain}` : company.ownerEmail,
      phone: ctx.addresses.phone(),
      skills,
      status: "available",
      joinedAt: isOwner ? company.createdAt : joined(junior),
      hourlyRate,
      stats: stats(rng, role, seniority, junior, workload),
    };
    members.push(member);
    return member;
  };

  const owner = add(
    "owner",
    trades.length === 1 ? trades[0].profile.ownerTitle : trades.length > 1 ? "Owner & General Manager" : "Owner",
    moduleIds,
    rng.int(72, 95),
  );

  const admins = Array.from({ length: counts.admin }, (_, i) =>
    add("admin", i === 0 ? (seats >= 16 ? "Operations Manager" : "Office Manager") : "Office Manager", [], rng.int(30, 38)),
  );
  const dispatchers = Array.from({ length: counts.dispatcher }, (_, i) =>
    add(
      "dispatcher",
      counts.admin === 0 ? "Office Manager & Dispatcher" : i === 0 ? "Dispatcher" : "Customer Service & Dispatch",
      [],
      rng.int(22, 27),
    ),
  );
  const sales = Array.from({ length: counts.sales }, (_, i) => {
    const trade = trades[i % Math.max(1, trades.length)];
    const titles = trade?.profile.salesTitles ?? ["Estimator"];
    return add("sales", titles[Math.floor(i / Math.max(1, trades.length)) % titles.length], moduleIds, rng.int(27, 34));
  });

  // Technicians: split across the company's trades by workload, most senior of each trade first.
  const techs: TeamMember[] = [];
  if (counts.tech > 0 && trades.length > 0) {
    const perTrade = apportion(counts.tech, trades.map((t) => t.weight));
    if (counts.tech >= trades.length) {
      for (let i = 0; i < perTrade.length; i += 1) {
        if (perTrade[i] > 0) continue;
        const richest = perTrade.indexOf(Math.max(...perTrade));
        perTrade[richest] -= 1;
        perTrade[i] += 1;
      }
    }
    const deepest = Math.max(...perTrade);
    for (let seniority = 0; seniority < deepest; seniority += 1) {
      trades.forEach((trade, tradeIndex) => {
        if (seniority >= perTrade[tradeIndex]) return;
        const titles = trade.profile.techTitles;
        const title = titles[Math.min(seniority, titles.length - 1)];
        const junior = /apprentice|laborer/i.test(title);
        const rate = junior ? rng.int(19, 23) : seniority === 0 ? rng.int(40, 48) : seniority === 1 ? rng.int(34, 40) : rng.int(26, 34);
        const skills: ModuleId[] = [trade.id];
        // Some experienced techs are cross-trained in another of the company's trades.
        if (trades.length > 1 && seniority >= 1 && !junior && rng.chance(0.25)) {
          skills.push(rng.pick(moduleIds.filter((id) => id !== trade.id)));
        }
        const tech = add("technician", title, skills, rate, seniority, monthlyWorkload(trade));
        rank.set(tech.id, seniority);
        techs.push(tech);
      });
    }
    // A team smaller than its list of trades covers the rest with second skills.
    const covered = new Set(techs.flatMap((t) => t.skills));
    moduleIds
      .filter((id) => !covered.has(id))
      .forEach((id, i) => {
        techs[i % techs.length].skills.push(id);
      });
  } else {
    for (let i = 0; i < counts.tech; i += 1) techs.push(add("technician", "Technician", [], rng.int(26, 36), i));
  }

  const office = [...admins, ...dispatchers];
  const sellers =
    sales.length > 0
      ? [...sales.map((member) => ({ member, weight: 1 })), { member: owner, weight: 0.45 }, ...admins.slice(0, 1).map((member) => ({ member, weight: 0.12 }))]
      : [{ member: owner, weight: 1 }, ...admins.slice(0, 1).map((member) => ({ member, weight: 0.25 }))];

  return {
    members,
    byId: new Map(members.map((m) => [m.id, m])),
    owner,
    office,
    dispatchers,
    sales,
    techs,
    hero: techs[0],
    sellers,
    rank,
  };
}
