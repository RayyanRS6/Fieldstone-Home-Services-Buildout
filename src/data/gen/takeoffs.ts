/**
 * What a job takes: the takeoff an estimator writes before pricing a job there
 * is no template for. It names the price-book items the job needs and how many
 * of each a small and a large job of its kind take, the crew's own hours beyond
 * what those items already include (an "installed" item, a per-fixture
 * rough-in), one line for whatever else the job needs that the book has no item
 * for, and the permit and haul-away where the work calls for them. The
 * estimator (estimating.ts) sizes every quantity from where the job's price
 * falls in its range: a bigger job has more square feet, more fixtures and more
 * hours, not just a bigger materials line.
 *
 * Each takeoff also says, in the customer's terms, what the work is: the scope
 * printed on the estimate. It describes the job, never a count or a size (those
 * are on the lines), and never an item the takeoff only offers or only adds to
 * bigger jobs — the estimator adds the permit and haul-away it actually priced.
 *
 * Takeoffs are matched to a job by its title, first match wins, and items by
 * name among the company's price-book items for that job's service category.
 * A job with no takeoff is quoted as crew hours plus one line of materials.
 */
import type { ModuleId } from "@/types";

/** How many on a small and on a large job of its kind; one number when it does not change. */
export type Amount = number | readonly [small: number, large: number];

/** A price-book item by name, how many, and whether it is only offered. */
export type TakeoffItem = readonly [item: RegExp, amount: Amount, offered?: "optional"];

export interface Takeoff {
  /** The jobs it is for, by title. */
  job: RegExp;
  /** The work, as the estimate describes it to the customer. */
  scope: string;
  items: readonly TakeoffItem[];
  /** The crew's hours beyond what the items include. */
  hours?: Amount;
  /** Whose hours, when it is always the same rate. Otherwise a crew's from four hours up, one technician's below. */
  by?: RegExp;
  /**
   * Whatever else the job takes, as one line, and the share of the price it comes to. Equipment the book has
   * no item for is one unit of it ("Air handler, matched to the outdoor unit"); anything else is a lot.
   */
  rest?: { name: string; share: readonly [min: number, max: number]; equipment?: true };
  permit?: true;
  haul?: true;
}

/* ── HVAC ──────────────────────────────────────────────────────────────── */

const HVAC: Takeoff[] = [
  {
    job: /central ac/i,
    scope:
      "Remove the old condenser and indoor coil, then set a new matched condenser and cased coil on a new pad, with a new refrigerant line set and electrical disconnect. The system is evacuated, charged and tested before we leave.",
    items: [[/ac condenser/i, 1], [/evaporator coil/i, 1], [/line set/i, [25, 50]], [/condenser pad/i, 1], [/disconnect/i, 1], [/thermostat/i, 1, "optional"]],
    hours: [7, 11],
    rest: { name: "Refrigerant, fittings and thermostat wire", share: [0.03, 0.07] },
    permit: true,
    haul: true,
  },
  {
    job: /heat pump replacement/i,
    scope:
      "Remove the old heat pump and indoor coil, then set a new matched heat pump and cased coil on a new pad, with a new refrigerant line set and electrical disconnect. The system is evacuated, charged and tested in heating and cooling before we leave.",
    items: [[/ton heat pump/i, 1], [/evaporator coil/i, 1], [/line set/i, [25, 50]], [/condenser pad/i, 1], [/disconnect/i, 1], [/thermostat/i, 1, "optional"]],
    hours: [9, 13],
    rest: { name: "Refrigerant, fittings and thermostat wire", share: [0.03, 0.07] },
    permit: true,
    haul: true,
  },
  {
    job: /air handler/i,
    scope:
      "Replace the air handler with one matched to the outdoor unit, with new sheet-metal transitions to the existing ductwork and new electrical and drain connections. The system is started and tested before we leave.",
    items: [[/plenum/i, 1], [/condensate pump/i, 1, "optional"]],
    hours: [5, 7],
    rest: { name: "Air handler, matched to the outdoor unit", share: [0.38, 0.55], equipment: true },
    permit: true,
    haul: true,
  },
  {
    job: /boiler/i,
    scope:
      "Replace the boiler with a high-efficiency condensing boiler, with new near-boiler piping, PVC venting and the gas and electrical connections. The system is filled, purged and tested on every zone before we leave.",
    items: [[/vent and intake/i, 1]],
    hours: [12, 18],
    rest: { name: "Condensing boiler with near-boiler piping", share: [0.5, 0.62], equipment: true },
    permit: true,
    haul: true,
  },
  {
    job: /heater installation/i,
    scope: "Hang a gas unit heater in the garage or shop, with its vent kit, the gas connection and a thermostat, and test it through a full heating cycle.",
    items: [],
    hours: [3, 5],
    rest: { name: "Gas unit heater, vent kit and gas connection", share: [0.45, 0.62], equipment: true },
    permit: true,
  },
  {
    job: /diagnostic/i,
    scope: "A technician finds out why the system is not heating or cooling and gives you a firm price for the repair before any work starts. The fee is credited toward any repair you approve.",
    items: [[/diagnostic service call/i, 1]],
  },
  {
    job: /ac repair/i,
    scope: "Diagnose the air conditioner, replace the failed capacitor, contactor or fan motor, and run the system through a full cooling cycle to confirm the repair.",
    items: [[/diagnostic service call/i, 1]],
    hours: [1, 2],
    rest: { name: "Replacement parts (capacitor, contactor or fan motor)", share: [0.25, 0.45] },
  },
  {
    job: /furnace repair/i,
    scope: "Diagnose the furnace, replace the failed igniter, flame sensor or inducer motor, then test every safety control and run a full heating cycle.",
    items: [[/diagnostic service call/i, 1]],
    hours: [1, 2],
    rest: { name: "Replacement parts (igniter, flame sensor or inducer)", share: [0.25, 0.45] },
  },
  {
    job: /refrigerant leak/i,
    scope: "Find the refrigerant leak with an electronic detector and a bubble test, seal it, then recharge the system to the manufacturer's specification and confirm it holds.",
    items: [[/^r-\d/i, [2, 6]]],
    hours: [2, 3.5],
    rest: { name: "Leak sealant, valve cores and fittings", share: [0.04, 0.09] },
  },
  {
    job: /coil replacement/i,
    scope: "Recover the refrigerant and replace the failed coil, then braze in nitrogen, pressure test and evacuate the system and recharge it to the manufacturer's specification.",
    items: [[/evaporator coil/i, 1], [/^r-\d/i, [3, 6]]],
    hours: [4, 6],
    rest: { name: "Brazing, nitrogen and fittings", share: [0.04, 0.08] },
  },
  {
    job: /membership/i,
    scope: "A year of the Comfort Club plan: a cooling tune-up in spring and a heating tune-up in fall, priority scheduling and 15% off repairs.",
    items: [[/membership/i, 1]],
  },
  {
    job: /coil cleaning/i,
    scope: "Deep clean the outdoor coil with a foaming cleaner and a low-pressure rinse, straighten bent fins and check the system's temperature split afterward.",
    items: [[/coil deep clean/i, 1]],
  },
  {
    job: /media air cleaner/i,
    scope: "Install a media air cleaner cabinet in the return at the furnace or air handler, sealed to the ductwork, with a MERV 13 filter.",
    items: [],
    hours: [1.5, 2.5],
    rest: { name: "Media air cleaner cabinet and MERV 13 filter", share: [0.5, 0.62], equipment: true },
  },
  {
    job: /uv air purifier/i,
    scope: "Install a UV air purifier in the supply plenum, wired to run with the blower, and show you when the lamp needs changing.",
    items: [[/air purifier/i, 1]],
    hours: [0.5, 1.5],
  },
  {
    // Not "dehumidifier": that one is ducted and has its own takeoff.
    job: /\bhumidifier installation/i,
    scope: "Install a bypass humidifier on the furnace with its damper, water line, drain and humidistat, and set it for the season.",
    items: [],
    hours: [2, 3.5],
    rest: { name: "Bypass humidifier, damper and water line", share: [0.45, 0.6], equipment: true },
  },
  {
    job: /dehumidifier/i,
    scope: "Install a ducted whole-home dehumidifier with its own supply and return ducts, a condensate pump and a wall control, and set the target humidity with you.",
    items: [[/flexible duct/i, [10, 25]], [/condensate pump/i, 1]],
    hours: [4, 6],
    rest: { name: "Ducted whole-home dehumidifier, 70-pint", share: [0.45, 0.58], equipment: true },
  },
  {
    job: /duct sealing/i,
    scope: "Seal the accessible duct seams and joints with mastic and foil tape, and wrap uninsulated runs in R-8 duct insulation. Airflow is measured at the registers before and after.",
    items: [],
    hours: [4, 7],
    rest: { name: "Mastic, foil tape and R-8 duct wrap", share: [0.22, 0.4] },
  },
  {
    job: /duct repair/i,
    scope: "Replace the damaged or disconnected duct run with new insulated flexible duct, sealed and supported at every connection, and check the airflow at the register.",
    items: [[/flexible duct/i, [10, 30]]],
    hours: [2, 4],
    rest: { name: "Collars, mastic and hangers", share: [0.08, 0.15] },
  },
  {
    job: /full duct replacement/i,
    scope:
      "Remove the old ductwork and install a new insulated duct system with new plenums, branch runs, registers and grilles, sealed at every joint. Airflow is balanced room by room when it is done.",
    items: [[/flexible duct/i, [140, 240]], [/plenum/i, [1, 2]]],
    hours: [12, 18],
    rest: { name: "Registers, grilles, collars and mastic", share: [0.06, 0.12] },
    permit: true,
    haul: true,
  },
  {
    job: /zoning/i,
    scope: "Divide the home into zones with motorized dampers, a zone control panel and a thermostat for each zone, then test every zone calling for heating and cooling.",
    items: [[/thermostat/i, [2, 3]]],
    hours: [6, 9],
    rest: { name: "Zone control panel and motorized dampers", share: [0.35, 0.48], equipment: true },
  },
];

/* ── Plumbing ──────────────────────────────────────────────────────────── */

const PLUMBING: Takeoff[] = [
  {
    job: /heat pump water heater/i,
    scope:
      "Drain and remove the old water heater and install a heat pump water heater in its place, with a thermal expansion tank, new shutoff valves and PEX connections and a condensate drain, then fill it and set it to its efficiency mode.",
    items: [[/expansion tank/i, 1], [/shutoff valve/i, [1, 2]], [/pex/i, [10, 25]], [/recirculation pump/i, 1, "optional"]],
    hours: [4, 6],
    rest: { name: "Heat pump water heater, 65-gallon", share: [0.48, 0.6], equipment: true },
    permit: true,
    haul: true,
  },
  {
    job: /water heater repair/i,
    scope: "Diagnose the water heater, replace the failed element, thermostat or gas valve, and test it through a full heating cycle.",
    items: [[/service call/i, 1]],
    hours: [1, 2],
    rest: { name: "Replacement parts (element, thermostat or gas valve)", share: [0.2, 0.42] },
  },
  {
    job: /anode rod/i,
    scope: "Flush the sediment out of the tank, replace the anode rod, then refill the water heater and test the temperature and pressure relief valve.",
    items: [],
    hours: [1, 1.5],
    rest: { name: "Magnesium anode rod and fittings", share: [0.15, 0.28] },
  },
  {
    job: /drain clearing/i,
    scope: "Clear the blocked sink, tub or toilet drain with a cable machine through the trap or a cleanout, and run water to confirm it drains freely.",
    items: [[/drain clearing/i, [1, 2]]],
  },
  {
    job: /hydro-?jetting/i,
    scope: "Scour the sewer line with a 4,000 PSI water jet to remove grease, scale and roots, then run a camera through it to confirm it is clear.",
    items: [[/hydro-jetting/i, 1], [/camera inspection/i, 1]],
  },
  {
    job: /camera inspection/i,
    scope: "Run a camera through the sewer line from the cleanout and record the video, with any problem spots located and marked and a written summary of the line's condition.",
    items: [[/camera inspection/i, 1]],
  },
  {
    job: /trenchless/i,
    scope:
      "Repair the damaged sewer line without digging a trench: clean and video the line, cure a resin liner in place through the cleanout, reopen the branch connections and video the line again when it is done.",
    items: [[/camera inspection/i, 1]],
    hours: [10, 16],
    rest: { name: "Liner, resin and reinstatement fittings", share: [0.45, 0.62] },
    permit: true,
    haul: true,
  },
  {
    job: /leak detection/i,
    scope: "Find the hidden leak with acoustic and thermal equipment and a pressure test, mark where it is and give you a price to repair it.",
    items: [[/service call/i, 1]],
    hours: [1, 2],
  },
  {
    job: /pipe leak/i,
    scope: "Open the wall or ceiling where the pipe is leaking, cut out the damaged section and replace it with new PEX and fittings, then pressure test the line.",
    items: [[/pex/i, [4, 12]], [/access patch/i, [0, 1]]],
    hours: [1, 2.5],
    rest: { name: "Repair couplings and fittings", share: [0.06, 0.12] },
  },
  {
    job: /slab leak/i,
    scope:
      "Reroute the leaking line through the walls and attic in new PEX and abandon the old line under the slab, then patch the access openings. The new line is pressure tested before the walls are closed.",
    items: [[/pex/i, [30, 80]], [/access patch/i, [1, 2]]],
    hours: [6, 10],
    rest: { name: "Fittings, pipe insulation and concrete patch", share: [0.06, 0.12] },
    permit: true,
    haul: true,
  },
  {
    job: /repipe, copper/i,
    scope:
      "Replace the water lines with Type L copper from the main shutoff to every fixture, with new shutoff valves at each fixture and drywall patched at every access opening. The new piping is pressure tested before the walls are closed.",
    items: [[/shutoff valve/i, [8, 14]], [/access patch/i, [6, 12]]],
    hours: [28, 42],
    rest: { name: "Type L copper pipe and fittings", share: [0.24, 0.34] },
    permit: true,
    haul: true,
  },
  {
    job: /faucet/i,
    scope: "Remove the old faucet and install the new one with new supply lines, then run it and check under the sink for leaks.",
    items: [[/faucet/i, 1], [/shutoff valve/i, [0, 2]]],
  },
  {
    job: /toilet/i,
    scope: "Remove and haul away the old toilet, set the new one on a new wax ring and closet bolts, and connect a new supply line.",
    items: [[/toilet/i, 1], [/shutoff valve/i, [0, 1]]],
    haul: true,
  },
  {
    job: /disposal replacement/i,
    scope: "Remove the old garbage disposal and install the new one on the existing switch, then run water to check the drain connections for leaks.",
    items: [[/garbage disposal/i, 1]],
  },
  {
    job: /shower valve/i,
    scope: "Replace the shower valve with a pressure-balancing valve and new trim, working through the wall or an access panel, and set the anti-scald limit.",
    items: [[/access patch/i, [0, 1]]],
    hours: [2, 3.5],
    rest: { name: "Pressure-balancing valve and trim kit", share: [0.35, 0.48] },
  },
  {
    job: /hose bib/i,
    scope: "Replace the outdoor faucet with a frost-free sillcock sealed at the wall, and check the connection inside for leaks.",
    items: [],
    hours: [1, 1.5],
    rest: { name: "Frost-free sillcock and fittings", share: [0.2, 0.35] },
  },
  {
    job: /softener installation/i,
    scope: "Install a water softener on the main line with a bypass valve, a drain line and PEX connections, then program it for your water hardness.",
    items: [[/water softener/i, 1], [/pex/i, [10, 25]]],
    hours: [3, 5],
    rest: { name: "Bypass valve, drain line and fittings", share: [0.04, 0.08] },
  },
  {
    job: /filtration system/i,
    scope: "Install a whole-home filtration system on the main line with a bypass loop, and show you how and when to change the filters.",
    items: [[/filtration system/i, 1], [/pex/i, [10, 20]]],
    hours: [2.5, 4],
    rest: { name: "Bypass loop, fittings and first filter change", share: [0.04, 0.08] },
  },
  {
    job: /filter service/i,
    scope: "Service the softener or filter system: replace the cartridges, clean the resin bed and check the settings and the bypass valve.",
    items: [],
    hours: [1, 1.5],
    rest: { name: "Filter cartridges and resin cleaner", share: [0.28, 0.42] },
  },
  {
    job: /gas line for/i,
    scope: "Run a new black iron gas line from the existing supply to the appliance, with a shutoff valve and a flex connector, then pressure test it and light the appliance.",
    items: [[/black iron/i, [1, 3]]],
    hours: [2, 3.5],
    rest: { name: "Shutoff valve, flex connector and fittings", share: [0.06, 0.12] },
    permit: true,
  },
  {
    job: /gas line repair/i,
    scope: "Find and repair the leaking gas line or fitting, then pressure test the whole line and relight the appliances.",
    items: [[/black iron/i, [0, 1]]],
    hours: [1.5, 3],
    rest: { name: "Fittings, sealant and test gauge", share: [0.06, 0.1] },
  },
  {
    job: /gas line upsizing/i,
    scope: "Replace the undersized run of gas line with a larger black iron line sized for the new load, with a new regulator and shutoff valve, then pressure test it.",
    items: [[/black iron/i, [2, 4]]],
    hours: [3, 5],
    rest: { name: "Regulator, shutoff valve and fittings", share: [0.06, 0.12] },
    permit: true,
  },
];

/* ── Roofing ───────────────────────────────────────────────────────────── */

const ROOFING: Takeoff[] = [
  {
    job: /metal roof/i,
    scope:
      "Tear off the existing roofing down to the deck and install a 24-gauge standing seam metal roof over synthetic underlayment with ice and water shield, with new drip edge, flashing, pipe boots, ridge cap and trim.",
    items: [
      [/tear-off/i, [22, 34]],
      [/metal panels/i, [24, 37]],
      [/underlayment/i, [22, 34]],
      [/drip edge/i, [200, 320]],
      [/step and wall flashing/i, [20, 50]],
      [/pipe boot/i, [2, 4]],
    ],
    hours: [24, 40],
    rest: { name: "Ridge cap, trim and closures", share: [0.04, 0.08] },
    permit: true,
  },
  {
    job: /tile roof/i,
    scope:
      "Tear off the existing roofing down to the deck and install a concrete tile roof on battens over synthetic underlayment with ice and water shield, with new drip edge, flashing, pipe boots, hip and ridge tile and bird stop.",
    items: [
      [/tear-off/i, [24, 36]],
      [/roof tile/i, [26, 40]],
      [/underlayment/i, [24, 36]],
      [/drip edge/i, [210, 330]],
      [/step and wall flashing/i, [20, 50]],
      [/pipe boot/i, [2, 4]],
    ],
    hours: [32, 48],
    rest: { name: "Battens, hip and ridge tile and bird stop", share: [0.06, 0.1] },
    permit: true,
  },
  {
    job: /flat roof|tpo/i,
    scope: "Tear off the existing flat roof and install a fully adhered TPO membrane over new polyiso insulation board, with new edge metal and every seam and penetration sealed.",
    items: [[/tear-off/i, [14, 30]], [/tpo membrane/i, [16, 33]]],
    hours: [16, 28],
    rest: { name: "Polyiso insulation board, edge metal and fasteners", share: [0.15, 0.22] },
    permit: true,
  },
  {
    job: /pipe boot/i,
    scope: "Replace the cracked pipe boot flashing with new boots, sealed and woven in under the surrounding shingles.",
    items: [[/pipe boot/i, [1, 3]]],
    hours: [1, 1.5],
  },
  {
    job: /flashing repair/i,
    scope: "Remove the failed flashing at the chimney, wall or valley and install new step and counterflashing, sealed and tied into the shingles, then water test the area.",
    items: [[/step and wall flashing/i, [8, 30]], [/chimney flashing/i, [0, 1]]],
    hours: [2, 4],
    rest: { name: "Sealant, counterflashing and fasteners", share: [0.05, 0.1] },
  },
  {
    job: /tarp/i,
    scope: "Cover the damaged area with a heavy-duty tarp fastened through battens and sealed at the edges, to keep water out until the permanent repair.",
    items: [[/tarp/i, 1]],
    hours: [0, 2],
  },
  {
    job: /certification letter/i,
    scope: "A full roof inspection with a photo report, and a signed certification letter for the buyer, lender or insurer stating that the roof is leak free, backed by a two-year guarantee.",
    items: [[/photo report/i, 1], [/certification letter/i, 1]],
  },
  {
    job: /insurance claim/i,
    scope: "A detailed inspection of the storm damage, with dated photos, measurements and a written report you can send to your insurer.",
    items: [[/photo report/i, 1]],
    hours: [0, 1.5],
  },
  {
    job: /maintenance tune-up/i,
    scope: "Inspect every slope, flashing and penetration with a photo report, reseal exposed fasteners and flashing, replace cracked pipe boots where needed and clear the valleys.",
    items: [[/photo report/i, 1], [/pipe boot/i, [0, 2]]],
    hours: [1, 2.5],
    rest: { name: "Sealant and replacement fasteners", share: [0.04, 0.08] },
  },
  {
    job: /roof inspection/i,
    scope: "Inspect every slope, flashing, vent and penetration, and the attic underneath, with a photo report of anything that needs attention.",
    items: [[/photo report/i, 1]],
  },
  {
    job: /downspout/i,
    scope: "Install new downspouts or reroute the existing ones so water discharges away from the foundation, with new elbows and straps.",
    items: [[/downspout/i, [2, 3]]],
    hours: [0, 1.5],
  },
  {
    job: /re-hang/i,
    scope: "Re-hang the sagging gutters on new hidden hangers, reset the pitch so they drain, and reseal the seams and end caps.",
    items: [],
    hours: [1.5, 3],
    rest: { name: "Hidden hangers, sealant and end caps", share: [0.12, 0.25] },
  },
  {
    job: /gutter cleaning/i,
    scope: "Clear every gutter run and downspout by hand and flush them with a hose, then check the hangers and seams while we are up there.",
    items: [[/gutter cleaning/i, 1]],
    hours: [0, 1.5],
  },
  {
    job: /skylight/i,
    scope: "Remove the old skylight and install a new one with its flashing kit tied into the surrounding shingles, then finish the light shaft inside.",
    items: [[/skylight/i, 1], [/osb decking/i, [0, 1]]],
    hours: [1, 3],
    rest: { name: "Light shaft drywall, trim and paint", share: [0.08, 0.2] },
  },
  {
    job: /ridge vent/i,
    scope: "Cut a continuous ridge vent along the ridge and cap it with matching shingles, so the attic breathes from the soffits to the ridge.",
    items: [[/ridge vent/i, [1, 2]]],
    hours: [0, 2],
  },
  {
    job: /attic fan/i,
    scope: "Install a solar attic fan on a rear slope with its flashing, set its thermostat and confirm it runs.",
    items: [[/attic fan/i, 1]],
    hours: [0, 1.5],
  },
  {
    job: /fascia|soffit/i,
    scope: "Replace the damaged fascia and soffit with primed fascia board and vented aluminum soffit, with new drip edge along the eaves.",
    items: [[/fascia board/i, [3, 7]], [/soffit/i, [30, 80]], [/drip edge/i, [50, 120]]],
    hours: [2, 5],
  },
  {
    job: /siding repair/i,
    scope: "Replace the damaged siding, and the trim where needed, with matching material over new house wrap, then caulk and paint to match.",
    items: [[/cement trim/i, [0, 24]]],
    hours: [2, 5],
    rest: { name: "Matching siding, house wrap and paint", share: [0.25, 0.4] },
  },
  {
    job: /siding installation/i,
    scope: "Remove the existing siding and install fiber cement lap siding over new house wrap, with fiber cement trim at the corners, windows and doors.",
    items: [[/siding removal/i, [14, 26]], [/house wrap/i, [14, 26]], [/lap siding/i, [14, 26]], [/cement trim/i, [150, 320]]],
    hours: [8, 16],
    permit: true,
  },
];

/* ── Renovation ────────────────────────────────────────────────────────── */

const RENOVATION: Takeoff[] = [
  {
    job: /vanity and fixture/i,
    scope:
      "Refresh the bathroom in its existing layout: a new vanity and comfort-height toilet, a new shower valve and trim, and a quiet exhaust fan, finished with a new mirror, lighting, hardware and paint.",
    items: [[/vanity/i, [1, 2]], [/toilet/i, 1], [/shower valve kit/i, 1], [/exhaust fan/i, 1], [/porcelain tile/i, [0, 50]]],
    hours: [16, 28],
    rest: { name: "Mirror, lighting, hardware and paint", share: [0.12, 0.2] },
  },
  {
    job: /powder room/i,
    scope:
      "Remove the existing fixtures and finishes, rough in new plumbing for the sink and toilet, then lay a porcelain tile floor and install the new vanity and toilet. Finished with drywall repairs, paint, a new mirror and lighting.",
    items: [
      [/demolition/i, 1],
      [/plumbing rough-in/i, 2],
      [/electrical rough-in/i, [0, 1]],
      [/porcelain tile/i, [20, 45]],
      [/vanity/i, 1],
      [/toilet/i, 1],
    ],
    hours: [6, 16],
    rest: { name: "Drywall, paint, mirror and lighting", share: [0.06, 0.12] },
    permit: true,
    haul: true,
  },
  {
    job: /cabinet refacing/i,
    scope: "Reface the existing cabinet boxes with new veneer, doors and drawer fronts, and install new quartz countertops templated on site, with design and selections included.",
    items: [[/design and selections/i, 1], [/^quartz top/i, [40, 70]]],
    hours: [40, 64],
    rest: { name: "Refacing veneer, new doors and drawer fronts", share: [0.4, 0.5] },
  },
  {
    job: /countertop replacement/i,
    scope: "Remove the old countertops and install new quartz countertops templated on site, with a new undermount sink and faucet and the plumbing reconnected.",
    items: [[/^quartz top/i, [35, 90]]],
    hours: [4, 8],
    rest: { name: "Undermount sink, faucet and plumbing reconnect", share: [0.08, 0.15] },
  },
  {
    job: /backsplash/i,
    scope: "Tile the backsplash between the countertop and the upper cabinets in porcelain tile, with trim pieces at the edges and extenders at the outlets, then grout and seal it.",
    items: [[/porcelain tile/i, [30, 80]]],
    hours: [3, 6],
    rest: { name: "Thinset, grout, trim pieces and outlet extenders", share: [0.05, 0.1] },
  },
  {
    job: /island/i,
    scope: "Build a new kitchen island from base cabinets with finished end panels, top it with a quartz countertop templated on site, and patch the flooring around it.",
    items: [[/cabinetry/i, [6, 10]], [/^quartz top/i, [20, 36]], [/electrical rough-in/i, [0, 1]]],
    hours: [8, 16],
    rest: { name: "End panels, trim and a flooring patch", share: [0.04, 0.08] },
  },
  {
    job: /hardwood flooring/i,
    scope: "Remove and haul away the old flooring and install engineered hardwood with new baseboard and transitions at the doorways.",
    items: [[/engineered hardwood/i, [300, 1100]], [/baseboard/i, [100, 300]]],
    hours: [4, 12],
    haul: true,
  },
  {
    job: /tile floor/i,
    scope: "Remove and haul away the old flooring and install a porcelain tile floor over cement backer board, with transitions at the doorways.",
    items: [[/porcelain tile/i, [120, 450]], [/baseboard/i, [0, 200]]],
    hours: [4, 12],
    rest: { name: "Backer board, thinset and transitions", share: [0.04, 0.08] },
    haul: true,
  },
  {
    job: /refinishing/i,
    scope: "Sand the wood floors to bare wood, then apply the stain you choose, a sealer and two coats of finish.",
    items: [],
    hours: [12, 28],
    rest: { name: "Stain, sealer and two coats of finish", share: [0.15, 0.25] },
  },
  {
    job: /basement finish/i,
    scope:
      "Finish the basement: frame and insulate the walls, rough in the electrical and any plumbing, hang and paint drywall, and install luxury vinyl plank flooring, interior doors and baseboard. Design and selections are included.",
    items: [
      [/design and selections/i, 1],
      [/electrical rough-in/i, [2, 4]],
      [/plumbing rough-in/i, [0, 3]],
      [/vinyl plank/i, [600, 1200]],
      [/baseboard/i, [180, 360]],
      [/interior door/i, [2, 5]],
    ],
    hours: [90, 180],
    rest: { name: "Framing, insulation, drywall and paint", share: [0.22, 0.3] },
    permit: true,
    haul: true,
  },
  {
    job: /basement bathroom/i,
    scope:
      "Add a bathroom in the basement: rough in the plumbing and electrical, build a tiled shower on a pre-sloped pan with a new valve, and install a vanity, toilet and exhaust fan. Finished with drywall, shower glass and paint.",
    items: [
      [/plumbing rough-in/i, 3],
      [/electrical rough-in/i, 1],
      [/shower pan/i, 1],
      [/shower valve kit/i, 1],
      [/porcelain tile/i, [60, 120]],
      [/vanity/i, 1],
      [/toilet/i, 1],
      [/exhaust fan/i, 1],
    ],
    hours: [12, 30],
    rest: { name: "Framing, drywall, shower glass and paint", share: [0.08, 0.14] },
    permit: true,
  },
  {
    job: /egress/i,
    scope: "Cut the foundation for an egress window, install the window with a window well and ladder outside, and finish the opening inside, to code for a basement bedroom.",
    items: [],
    hours: [12, 18],
    rest: { name: "Egress window, well, ladder and concrete cutting", share: [0.45, 0.6] },
    permit: true,
    haul: true,
  },
  {
    job: /wet bar|kitchenette/i,
    scope: "Build a wet bar with base and wall cabinets, a quartz countertop and a bar sink and faucet, with the plumbing roughed in, a tile backsplash and lighting.",
    items: [[/cabinetry/i, [6, 14]], [/^quartz top/i, [15, 40]], [/plumbing rough-in/i, [1, 2]], [/electrical rough-in/i, [0, 1]]],
    hours: [10, 24],
    rest: { name: "Bar sink, faucet, backsplash and lighting", share: [0.06, 0.1] },
    permit: true,
  },
  {
    job: /built-in|shelving/i,
    scope: "Build and install the built-ins and shelving from cabinet boxes and solid trim, then caulk, fill and paint them to match the room.",
    items: [[/cabinetry/i, [4, 12]]],
    hours: [12, 30],
    by: /lead carpenter/i,
    rest: { name: "Shelving, trim, hardware and paint", share: [0.12, 0.2] },
  },
  {
    job: /molding|trim/i,
    scope: "Install new baseboard, door casing and crown molding in the rooms on the estimate, then caulk, fill and paint.",
    items: [[/baseboard/i, [100, 350]]],
    hours: [6, 16],
    by: /lead carpenter/i,
    rest: { name: "Crown molding, casing and paint", share: [0.15, 0.25] },
  },
  {
    job: /door replacement/i,
    scope: "Replace the interior doors with new prehung doors and lever hardware, then touch up the casing and paint.",
    items: [[/interior door/i, [1, 5]]],
    rest: { name: "Lever hardware, casing touch-up and paint", share: [0.05, 0.1] },
  },
  {
    job: /closet|mudroom/i,
    scope: "Design and install a closet system or mudroom bench with shelving, hooks and hardware, fitted to the space.",
    items: [],
    hours: [8, 20],
    by: /lead carpenter/i,
    rest: { name: "Closet system, shelving and hardware", share: [0.5, 0.65] },
  },
  {
    job: /bump-out/i,
    scope:
      "Build a bump-out to enlarge the room: foundation, framing, roofing, windows and siding outside, and electrical, engineered hardwood and baseboard inside, with the old exterior wall opened up. Design and selections are included.",
    items: [[/design and selections/i, 1], [/demolition/i, 1], [/electrical rough-in/i, 1], [/engineered hardwood/i, [100, 240]], [/baseboard/i, [40, 90]]],
    hours: [100, 200],
    rest: { name: "Foundation, framing, roofing, windows and siding", share: [0.35, 0.45] },
    permit: true,
    haul: true,
  },
  {
    job: /sunroom|four-season/i,
    scope:
      "Build a four-season room on a new foundation, with insulated walls and roof, windows, electrical, luxury vinyl plank flooring and baseboard. Design and selections are included.",
    items: [[/design and selections/i, 1], [/electrical rough-in/i, 1], [/vinyl plank/i, [150, 300]], [/baseboard/i, [50, 80]]],
    hours: [110, 220],
    rest: { name: "Foundation, framing, windows, roofing and insulation", share: [0.4, 0.5] },
    permit: true,
    haul: true,
  },
  {
    job: /garage conversion/i,
    scope:
      "Convert the garage to living space: fill in the garage door opening, frame, insulate and drywall the walls, rough in the electrical, and install luxury vinyl plank flooring, interior doors and baseboard. Design and selections are included.",
    items: [
      [/design and selections/i, 1],
      [/electrical rough-in/i, [1, 2]],
      [/vinyl plank/i, [300, 500]],
      [/baseboard/i, [80, 160]],
      [/interior door/i, [1, 2]],
    ],
    hours: [100, 200],
    rest: { name: "Framing, insulation, drywall and the garage-door infill", share: [0.25, 0.35] },
    permit: true,
    haul: true,
  },
];

/* ── Electrical ────────────────────────────────────────────────────────── */

const ELECTRICAL: Takeoff[] = [
  {
    job: /panel replacement/i,
    scope:
      "Replace the existing panel with a new main panel of the same size, move every circuit to a new breaker with AFCI/GFCI protection where code calls for it, and coordinate the shutoff and reconnection with the utility.",
    items: [[/main panel/i, 1], [/dual-function breaker/i, [2, 6]], [/utility disconnect/i, 1]],
    hours: [5, 7],
    permit: true,
  },
  {
    job: /400-amp/i,
    scope:
      "Upgrade the service to 400 amps with a new meter base, service mast and two main panels, new grounding and feeders, and coordinate the disconnect and reconnect with the utility.",
    items: [[/main panel/i, 2], [/service mast/i, 1], [/utility disconnect/i, 1]],
    hours: [10, 16],
    rest: { name: "400-amp meter base, grounding and feeders", share: [0.08, 0.15] },
    permit: true,
  },
  {
    job: /subpanel/i,
    scope: "Install a subpanel fed from the main panel, with its feeder cable, conduit and breakers, grounded and bonded to code.",
    items: [[/subpanel/i, 1]],
    hours: [2, 4],
    rest: { name: "Feeder cable, conduit and breakers", share: [0.1, 0.2] },
    permit: true,
  },
  {
    job: /meter socket|service mast/i,
    scope: "Replace the damaged meter socket, and the service mast and weatherhead where needed, and coordinate the disconnect and reconnect with the utility.",
    items: [[/meter socket/i, 1], [/service mast/i, [0, 1]], [/utility disconnect/i, 1]],
    hours: [2, 4],
    permit: true,
  },
  {
    job: /ev outlet/i,
    scope: "Run a dedicated 240-volt circuit in conduit from the panel to a NEMA 14-50 outlet where you park, ready for a plug-in Level 2 charger.",
    items: [[/dedicated 240-volt/i, 1], [/copper circuit/i, [15, 50]]],
    hours: [0, 1.5],
    rest: { name: "NEMA 14-50 receptacle and weatherproof cover", share: [0.04, 0.08] },
    permit: true,
  },
  {
    job: /load management/i,
    scope: "Install a Level 2 charger on a dedicated circuit with a load management device, so the charger slows down instead of overloading the panel when the house needs the power.",
    items: [[/level 2 charger/i, 1], [/load management/i, 1], [/copper circuit/i, [20, 60]]],
    hours: [3, 5],
    permit: true,
  },
  {
    job: /fan installation|fixture installation/i,
    scope: "Take down the old fixtures and install the new light fixtures or ceiling fans on fan-rated boxes and braces, then test each one with its switch.",
    items: [[/ceiling fan installation/i, [1, 3]]],
    rest: { name: "Fan-rated box and brace", share: [0.1, 0.2] },
  },
  {
    job: /landscape lighting/i,
    scope: "Install low-voltage landscape spotlights on direct-burial cable, powered by a transformer with a timer, and aim them with you.",
    items: [[/landscape spotlight/i, [4, 16]]],
    hours: [1, 3],
    rest: { name: "Transformer, timer and direct-burial cable", share: [0.15, 0.25] },
  },
  {
    job: /under-cabinet/i,
    scope: "Install hardwired LED light bars under the upper cabinets on an LED driver and a dimmer, with no visible cords.",
    items: [[/light bar/i, [3, 7]]],
    hours: [0, 1.5],
    rest: { name: "LED driver, dimmer and wiring", share: [0.08, 0.15] },
  },
  {
    job: /dedicated circuit/i,
    scope: "Run new dedicated 20-amp circuits from the panel to the outlets where you need them, each on its own breaker.",
    items: [[/dedicated 20-amp/i, [1, 3]]],
    permit: true,
  },
  {
    job: /switch installation|outlet installation/i,
    scope: "Install the new switches and outlets where you want them, including smart switches, and test each one.",
    items: [[/smart switch/i, [2, 3]]],
  },
  {
    job: /troubleshooting/i,
    scope: "Track down the electrical fault, replace the failed devices or breakers, and test the circuit before we leave. The first hour is credited toward the repair.",
    items: [[/diagnostic call/i, 1]],
    hours: [0, 2],
    rest: { name: "Replacement devices and breakers", share: [0.1, 0.25] },
  },
  {
    job: /knob-and-tube/i,
    scope:
      "Rewire the home to retire the knob-and-tube wiring: new copper circuits on AFCI/GFCI breakers, new devices and hardwired smoke and CO detectors, with the drywall patched at every access opening.",
    items: [[/dual-function breaker/i, [8, 16]], [/smoke and co detector/i, [3, 6]]],
    hours: [44, 90],
    rest: { name: "Wire, boxes, devices and drywall patching", share: [0.18, 0.25] },
    permit: true,
  },
  {
    job: /aluminum wiring/i,
    scope: "Make the aluminum branch wiring safe by pigtailing every connection to copper with AlumiConn connectors, at each outlet, switch and fixture.",
    items: [],
    hours: [10, 24],
    rest: { name: "AlumiConn connectors and copper pigtails", share: [0.15, 0.25] },
    permit: true,
  },
  {
    job: /inlet and interlock/i,
    scope: "Install a generator inlet outside and an interlock kit with a backfeed breaker at the panel, so a portable generator can safely power the circuits you choose.",
    items: [[/inlet and interlock/i, 1]],
    hours: [2, 3.5],
    rest: { name: "Inlet cable and backfeed breaker", share: [0.03, 0.06] },
    permit: true,
  },
  {
    job: /transfer switch/i,
    scope: "Install a manual transfer switch for the circuits you choose, with an inlet box, cord and conduit for your portable generator.",
    items: [[/transfer switch/i, 1]],
    hours: [3, 5],
    rest: { name: "Inlet box, cord and conduit", share: [0.06, 0.12] },
    permit: true,
  },
  {
    job: /generator maintenance/i,
    scope: "Service the standby generator: change the oil and filter, replace the spark plugs, test the battery and run it under load.",
    items: [[/generator maintenance/i, 1]],
  },
  {
    job: /smoke and co/i,
    scope: "Install hardwired, interconnected smoke and CO detectors in the bedrooms, the hallways and on every level, and test them together.",
    items: [[/smoke and co detector/i, [3, 8]]],
    hours: [1, 2],
  },
  {
    job: /surge protection/i,
    scope: "Install a whole-home surge protector at the panel on its own breaker.",
    items: [[/surge protector/i, 1]],
    hours: [0, 1],
  },
  {
    job: /gfci and afci/i,
    scope: "Upgrade the circuits that need it to dual-function AFCI/GFCI breakers and test each one.",
    items: [[/dual-function breaker/i, [2, 8]]],
    hours: [1, 3],
  },
  {
    job: /smart switches/i,
    scope: "Replace the switches you choose with smart switches and dimmers, and set them up in the app with you.",
    items: [[/smart switch/i, [2, 8]]],
    hours: [0, 1.5],
  },
  {
    job: /safety inspection/i,
    scope: "A room-by-room safety inspection of the panel, grounding, outlets and detectors, with a written report of anything that needs attention.",
    items: [[/safety inspection/i, 1]],
  },
];

const TAKEOFFS: Partial<Record<ModuleId, Takeoff[]>> = {
  hvac: HVAC,
  plumbing: PLUMBING,
  roofing: ROOFING,
  renovation: RENOVATION,
  electrical: ELECTRICAL,
};

/** The takeoff for a job of a trade, by its title. */
export function takeoffFor(moduleId: ModuleId, title: string): Takeoff | undefined {
  return TAKEOFFS[moduleId]?.find((takeoff) => takeoff.job.test(title));
}
