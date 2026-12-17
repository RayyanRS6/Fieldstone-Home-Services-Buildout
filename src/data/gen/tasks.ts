/**
 * The tasks a job works through. A module's workflow (src/data/modules) is written for the trade's main kind of
 * project — a system replacement, a full remodel, a re-roof, a panel upgrade — so a repair, a tune-up or a smaller
 * project only does the part of it that is about its own work: a diagnostic call never runs a Manual J load
 * calculation, a vanity refresh never flood-tests a shower pan, a gutter job never tears off a roof.
 *
 * Each trade lists the checklist items only some jobs do, and which jobs those are (by job type name); every
 * other item is done on every job. Permit and inspection steps follow the estimate: a job that pulled no permit
 * has no inspector to meet. A job the workflow was not written for gets one task that names its own work (or,
 * for upkeep, the trade's maintenance checklist), and every job starts and ends somewhere.
 *
 * The schedule gives each on-site day of a job the stages it works through (`stagesForDay`), and the job ticks
 * its tasks off on those days, so the field checklist, the job's tasks and its progress agree.
 */
import type { ModuleId } from "@/types";
import type { JobTypeRef, TradeModule } from "./catalog";
import { fitsSubject, inSentence } from "./phrases";

export interface PlannedTask {
  label: string;
  stageId: string;
  /** Index of its stage in the workflow. */
  stage: number;
  /** Done by the office before a crew is on site — the assessment, design, permits and ordering of a quoted project. */
  upFront: boolean;
}

interface TaskRules {
  /** Checklist items only some jobs do, and the jobs (matched against the job type's name) that do them. */
  only: readonly (readonly [item: RegExp, jobs: RegExp])[];
  /** The jobs the workflow is written for. Any other job gets a task that names its own work. */
  main: RegExp;
  /** The stage that task goes in. */
  workStage: string;
}

/** Steps that exist because a permit was pulled. */
const PERMIT_STEP = /permit|inspector|inspection/i;

/** Where a job with no step of its own in the first or last stage begins and ends — the app's one-visit checklist. */
const OPENING = "Go over the work order with the customer";
const CLOSING = "Clean up and collect the sign-off";

/* ── HVAC ──────────────────────────────────────────────────────────────── */

const HVAC_SYSTEM = /central ac|heat pump replacement|full system|mini-split|furnace replacement|air handler|boiler/i;
const HVAC_REFRIGERANT = /central ac|heat pump replacement|full system|mini-split|compressor|coil replacement|refrigerant/i;
const HVAC_AIRFLOW = /central ac|heat pump replacement|full system|furnace replacement|air handler|\bduct\b|zoning|media air|dehumidifier/i;
const HVAC_NEW_EQUIPMENT = /^(?!.*\bduct\b).*(replacement|installation)/i;

const HVAC: TaskRules = {
  main: HVAC_SYSTEM,
  workStage: "hvac-stage-install",
  only: [
    [/^Measure equipment clearances/, HVAC_NEW_EQUIPMENT],
    [/^Inspect ductwork/, HVAC_AIRFLOW],
    [/^Check the electrical panel/, /central ac|heat pump replacement|full system|mini-split|air handler|heater|dehumidifier|ac repair|compressor/i],
    [/Manual J/, HVAC_SYSTEM],
    [/AHRI-matched/, /central ac|heat pump replacement|full system|mini-split|coil replacement/i],
    [/^Recover refrigerant/, /central ac|heat pump replacement|full system|compressor|coil replacement|refrigerant/i],
    [/^Remove old equipment/, /central ac|heat pump replacement|full system|furnace replacement|air handler|boiler/i],
    [/^Set the outdoor unit/, /central ac|heat pump replacement|full system|mini-split|furnace replacement|air handler/i],
    [/^Braze the line set/, HVAC_REFRIGERANT],
    [/^Connect electrical, gas, drain/, HVAC_NEW_EQUIPMENT],
    [/^Seal duct transitions/, HVAC_AIRFLOW],
    [/^Pull a vacuum/, HVAC_REFRIGERANT],
    [/^Set the refrigerant charge/, /central ac|heat pump replacement|full system|mini-split|compressor|coil replacement|refrigerant|ac repair|ac tune-up/i],
    [/^Record temperature split/, /central ac|heat pump|full system|mini-split|furnace|air handler|\bduct\b|zoning|media air|dehumidifier|ac repair|ac tune-up|coil|diagnostic/i],
    [/^Walk the customer through the thermostat/, /replacement|installation/i],
    [/^Register the warranty/, HVAC_NEW_EQUIPMENT],
  ],
};

/* ── Plumbing ──────────────────────────────────────────────────────────── */

const PLUMBING_SUPPLY = /water heater|tankless|repipe|leak|softener|filtration|hose bib|shower valve|faucet/i;
const PLUMBING_EQUIPMENT = /tank water heater|tankless|heat pump water heater|softener installation|filtration system|gas line (for|upsizing)/i;

const PLUMBING: TaskRules = {
  main: /repipe|tank water heater|tankless|heat pump water heater|slab leak|trenchless/i,
  workStage: "plumbing-stage-rough-in",
  only: [
    [/^Locate and test the main water shutoff/, /^(?!.*(drain|sewer|hydro-jetting|gas line)).*/i],
    [/^Record static water pressure/, PLUMBING_SUPPLY],
    [/^Run a camera or leak test/, /drain|sewer|hydro-jetting|leak/i],
    [/^Confirm fixture, pipe and equipment selections/, /^(?!.*(repair|clearing|jetting|camera|detection|service|flush)).*/i],
    [/utility locates/, /trenchless/i],
    [/^Shut off water, and gas where needed/, /^(?!.*(drain clearing|sewer line clearing|hydro-jetting|camera)).*/i],
    [/^Remove old fixtures, piping or equipment/, /replacement|repipe|slab leak|pipe leak|tankless|heat pump water heater/i],
    [/^Run new supply, drain and vent piping/, /repipe|slab leak/i],
    [/^Strap and support piping/, /repipe|slab leak|pipe leak|gas line|softener installation|filtration system|tank water heater|tankless|heat pump water heater/i],
    [/^Set equipment and connect water, gas and venting/, PLUMBING_EQUIPMENT],
    [/^Pressure test supply lines/, /repipe|leak|tank water heater|tankless|heat pump water heater|softener installation|filtration system|shower valve/i],
    [/^Fill-test drains/, /drain|sewer|trenchless|hydro-jetting|toilet|disposal|faucet/i],
    [/^Soap-test gas connections/, /gas line|tank water heater|tankless|water heater repair/i],
    [/^Set and caulk fixtures/, /faucet|toilet|shower valve|repipe|disposal/i],
    [/^Flush the lines, clean aerators/, /repipe|leak|water heater|tankless|softener|filtration|shower valve|faucet/i],
    [/^Patch access openings/, /repipe|slab leak|pipe leak|shower valve/i],
    [/^Show the customer every shutoff/, /replacement|installation|repipe|filtration system/i],
    [/^Register warranties/, /tank water heater|tankless|heat pump water heater|softener installation|filtration system|disposal|toilet|faucet/i],
    [/^Lay floor protection and isolate/, /^(?!.*camera).*/i],
  ],
};

/* ── Roofing ───────────────────────────────────────────────────────────── */

const ROOF_REPLACEMENT = /roof replacement|flat roof/i;
const ROOF_WORK = /roof|flashing|storm|pipe boot|tarp|skylight|ridge vent|attic fan/i;

const ROOFING: TaskRules = {
  main: ROOF_REPLACEMENT,
  workStage: "roofing-stage-install",
  only: [
    [/^Measure every roof plane/, /roof replacement|flat roof|ridge vent/i],
    [/^Photograph shingles, flashing/, ROOF_WORK],
    [/^Check the attic/, /roof replacement|flat roof|leak|storm|inspection|ridge vent|attic fan|skylight|tune-up/i],
    [/^Count the existing layers/, ROOF_REPLACEMENT],
    [/^Confirm the shingle line/, /asphalt shingle|storm damage repair/i],
    [/insurance estimate/, /storm|insurance|asphalt shingle/i],
    [/^Order materials and schedule the rooftop delivery/, /roof replacement|flat roof|siding installation/i],
    [/^Protect landscaping/, /roof replacement|flat roof|siding installation/i],
    [/^Tear off the old roofing/, ROOF_REPLACEMENT],
    [/decking and re-nail/, /roof replacement|flat roof|leak repair|storm damage repair/i],
    [/^Photograph the bare deck/, ROOF_REPLACEMENT],
    [/^Install drip edge, then ice and water shield/, ROOF_REPLACEMENT],
    [/^Lay synthetic underlayment/, ROOF_REPLACEMENT],
    [/^Replace step, wall and chimney flashing/, /roof replacement|flat roof|flashing repair|storm damage repair|leak repair/i],
    [/dry-in inspection/, ROOF_REPLACEMENT],
    [/^Install starter strip/, /asphalt shingle/i],
    [/^Lay field shingles/, /asphalt shingle|leak repair|storm damage repair/i],
    [/^Cut in the ridge vent/, /asphalt shingle|ridge vent/i],
    [/^Seal exposed fasteners/, /roof replacement|flat roof|leak repair|flashing|storm damage repair|pipe boot|tune-up|skylight|attic fan|ridge vent/i],
    [/^Run a magnetic sweep/, /^(?!.*(inspection|report|gutter cleaning|downspout|re-hang)).*/i],
    [/^Clean the gutters and haul away the dumpster/, /roof replacement|flat roof|siding installation/i],
    [/^Walk the finished roof/, ROOF_WORK],
    [/^Register the manufacturer warranty/, /roof replacement|flat roof|gutter installation|siding installation|skylight/i],
    [/completion certificate to the insurer/, /roof replacement|flat roof|storm|insurance/i],
  ],
};

/* ── Renovation ────────────────────────────────────────────────────────── */

const BATH_WORK = /bath|powder|tub-to-shower|vanity/i;
const WET_ROOMS = /full bathroom|tub-to-shower|powder|full kitchen|basement bathroom|wet bar|full basement|bump-out|garage conversion/i;
const FRAMED_ROOMS = /full bathroom|tub-to-shower|powder|full kitchen|basement|bump-out|sunroom|garage conversion/i;

const RENOVATION: TaskRules = {
  main: /full bathroom|tub-to-shower|powder room|full kitchen|basement bathroom|full basement/i,
  workStage: "renovation-stage-finishes",
  only: [
    [/^Locate the plumbing, electrical and vent runs/, /bath|powder|tub-to-shower|vanity|kitchen|island|wet bar|basement|bump-out|sunroom|garage conversion|countertop/i],
    [/^Check for water damage, soft subfloor/, /bath|powder|tub-to-shower|vanity|kitchen|floor|basement|bump-out|sunroom|garage conversion/i],
    [/^Shut off water and power/, /bath|powder|tub-to-shower|vanity|kitchen|island|wet bar|countertop|backsplash/i],
    [/^Demolish to the agreed scope/, /^(?!.*(refinishing|built-ins|molding|door replacement|closet|island)).*/i],
    [/^Inspect framing and subfloor/, /^(?!.*(refinishing|built-ins|molding|door replacement|closet|island|backsplash|countertop|cabinet refacing)).*/i],
    [/^Run supply, drain and vent lines/, WET_ROOMS],
    [/^Rough in circuits, boxes and the exhaust fan duct/, /full bathroom|powder|full kitchen|basement|bump-out|sunroom|garage conversion|wet bar|island/i],
    [/^Install blocking for the vanity, grab bars and glass/, BATH_WORK],
    [/rough plumbing and electrical inspections/, WET_ROOMS],
    [/^Hang drywall and cement board/, FRAMED_ROOMS],
    [/^Flood test any shower pan/, /tub-to-shower|basement bathroom/i],
    [/^Set, grout and seal the tile/, /full bathroom|tub-to-shower|powder|accessibility|basement bathroom|backsplash|tile floor/i],
    [/^Set the vanity/, /full bathroom|powder|vanity|basement bathroom/i],
    [/^Set the cabinets/, /full kitchen|cabinet refacing|countertop|island|wet bar/i],
    [/^Install the toilet, faucets, shower trim and glass/, BATH_WORK],
    [/^Hang lighting, mirrors and accessories/, /full bathroom|powder|vanity|accessibility|basement bathroom|full kitchen|wet bar/i],
    [/^Finish trim, caulk and paint/, /^(?!.*refinishing).*/i],
  ],
};

/* ── Electrical ────────────────────────────────────────────────────────── */

/** Work that runs new cable. */
const NEW_WIRING = /circuit|outlet|recessed|fixture|charger|ev outlet|subpanel|smoke|rewire|landscape|under-cabinet|transfer switch|interlock|standby generator$/i;
/** Projects whose walls stay open for a rough-in inspection; a one-visit install only has the final one. */
const ROUGH_INSPECTION = /knob-and-tube|recessed|landscape lighting|subpanel|service upgrade|panel upgrade|standby generator$/i;
const SERVICE_WORK = /panel upgrade|panel replacement|service upgrade|meter socket|service mast|subpanel|standby generator$/i;

const ELECTRICAL: TaskRules = {
  main: /panel upgrade|panel replacement|service upgrade|knob-and-tube|standby generator$/i,
  workStage: "electrical-stage-trim-out",
  only: [
    [/^Complete the load calculation/, /panel upgrade|service upgrade|subpanel|charger|ev outlet|standby generator$|transfer switch|interlock|dedicated circuit/i],
    [/^Check grounding, bonding/, /^(?!.*(recessed|fixture|landscape|under-cabinet|smart switches|smoke)).*/i],
    [/^Agree on the wiring route/, /^(?!.*(panel upgrade|panel replacement|service upgrade|meter socket|aluminum|troubleshooting|maintenance|safety inspection|surge|gfci)).*/i],
    [/utility disconnect and reconnect/, /panel upgrade|panel replacement|service upgrade|meter socket|service mast|standby generator$/i],
    [/^Order the panel, breakers and materials/, /^(?!.*(troubleshooting|maintenance|safety inspection|outlet or switch|fixture|smart switches|surge|smoke)).*/i],
    [/^Lock out the circuit or service/, /^(?!.*(safety inspection|maintenance)).*/i],
    [/^Mount boxes, panels and equipment/, /^(?!.*(troubleshooting|maintenance|safety inspection|aluminum|gfci|smart switches)).*/i],
    [/^Pull, staple and label each cable run/, NEW_WIRING],
    [/^Install grounding electrodes/, SERVICE_WORK],
    [/^Leave boxes open and wiring visible/, ROUGH_INSPECTION],
    [/^Meet the inspector and correct any notes/, ROUGH_INSPECTION],
    [/rough-in approval on the permit card/, ROUGH_INSPECTION],
    [/^Land conductors and torque every lug/, /panel|service|subpanel|meter socket|charger|standby generator$|transfer switch|interlock|ev outlet|dedicated circuit|surge/i],
    [/^Install devices, fixtures and cover plates/, /outlet|switch|recessed|fixture|lighting|smoke|rewire|aluminum|gfci|dedicated circuit|ev outlet/i],
    [/^Label each circuit/, /panel|subpanel|service|circuit|rewire|charger|ev outlet|standby generator$|transfer switch|interlock|gfci|surge/i],
    [/^Energize and test every circuit/, /^(?!.*maintenance).*/i],
    [/^Check voltage and load balance/, /panel|service|subpanel|meter socket|charger|ev outlet|generator|transfer switch|interlock|rewire|troubleshooting/i],
    [/^Walk the customer through the panel/, /^(?!.*(maintenance|safety inspection)).*/i],
  ],
};

const RULES: Partial<Record<ModuleId, TaskRules>> = { hvac: HVAC, plumbing: PLUMBING, roofing: ROOFING, renovation: RENOVATION, electrical: ELECTRICAL };

/** The task that names a job's own work: the trade's upkeep checklist for a maintenance visit, otherwise the job itself. */
function ownWork(trade: TradeModule, ref: JobTypeRef): string[] {
  if (ref.kind === "maintenance") {
    const upkeep = trade.profile.maintenance?.checklist.filter((line) => fitsSubject(line, ref.type.name)).map((line) => line.value) ?? [];
    return upkeep.length > 0 ? upkeep : [`Complete the ${inSentence(ref.title)} visit`];
  }
  return [`Complete the ${inSentence(ref.title)}`];
}

/**
 * The tasks of one job, in workflow order.
 * @param permit whether the job pulled a permit (its estimate carries one)
 */
export function planTasks(trade: TradeModule, ref: JobTypeRef, permit: boolean): PlannedTask[] {
  const rules = RULES[trade.id];
  const name = ref.type.name;
  const quoted = ref.kind === "project";
  const last = trade.workflow.length - 1;
  const tasks: PlannedTask[] = [];
  trade.workflow.forEach((stage, index) => {
    const upFront = quoted && index < trade.siteStage;
    const own: PlannedTask[] = [];
    if (rules && stage.id === rules.workStage && !rules.main.test(name)) {
      for (const label of ownWork(trade, ref)) own.push({ label, stageId: stage.id, stage: index, upFront });
    }
    for (const label of stage.checklist) {
      const rule = rules?.only.find(([item]) => item.test(label));
      if (rule && !rule[1].test(name)) continue;
      if (PERMIT_STEP.test(label) && !permit) continue;
      own.push({ label, stageId: stage.id, stage: index, upFront });
    }
    // A job always starts with the customer and ends with the sign-off, even where the workflow's own first and
    // last steps are about other work.
    if (index === 0 && own.length === 0 && !quoted) own.push({ label: OPENING, stageId: stage.id, stage: index, upFront: false });
    if (index === last && own.length === 0) own.push({ label: CLOSING, stageId: stage.id, stage: index, upFront: false });
    tasks.push(...own);
  });
  return tasks;
}

/** The workflow stages, in order, that have on-site tasks in a plan. */
export function siteStages(plan: readonly PlannedTask[]): number[] {
  return [...new Set(plan.filter((task) => !task.upFront).map((task) => task.stage))].sort((a, b) => a - b);
}

/**
 * The stages a crew works through on on-site day `day` (0-based) of a job that takes `days`: the stages are spread
 * over the days in order. A long job spends several days on a stage; a short one gets through several in a day.
 */
export function stagesForDay(stages: readonly number[], day: number, days: number): number[] {
  const count = stages.length;
  if (count === 0) return [];
  const from = Math.floor((day * count) / days);
  const to = Math.max(from, Math.floor(((day + 1) * count) / days) - 1);
  return stages.slice(Math.min(from, count - 1), Math.min(to, count - 1) + 1);
}

/**
 * The on-site day (0-based) by whose end each on-site task of a plan is done: a stage's tasks are spread over the
 * days the stage takes, in order, the last one on its last day. Up-front tasks get -1.
 */
export function dueDays(plan: readonly PlannedTask[], days: number): number[] {
  const stages = siteStages(plan);
  return plan.map((task, index) => {
    if (task.upFront) return -1;
    const on = Array.from({ length: days }, (_, day) => day).filter((day) => stagesForDay(stages, day, days).includes(task.stage));
    const first = on[0] ?? days - 1;
    const span = on.length > 0 ? on[on.length - 1] - first + 1 : 1;
    const peers = plan.filter((other) => !other.upFront && other.stage === task.stage);
    const position = plan.slice(0, index).filter((other) => !other.upFront && other.stage === task.stage).length;
    return first + Math.max(0, Math.floor(((position + 1) * span) / peers.length) - 1);
  });
}
