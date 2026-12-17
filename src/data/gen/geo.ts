/**
 * Where each company works: suburbs and ZIP codes, street names, area codes,
 * sales tax, climate and a few local business names. The nine seeded metros
 * are written out; any other city falls back to state-level defaults so a
 * company added at runtime still gets coherent addresses.
 */
import type { Address, Company } from "@/types";
import type { Rng } from "./rng";

export type Climate = "hot" | "cold" | "mild";

export interface Place {
  city: string;
  zips: string[];
  /** Relative share of customers who live here. */
  weight: number;
}

export interface Metro {
  areaCodes: string[];
  places: Place[];
  /** Residential street names, suffix included. */
  streets: string[];
  /** House-number range that looks right for the area. */
  numbers: [number, number];
  /** Commercial corridors, for business addresses. */
  arterials: string[];
  /** Neighbourhood and regional names used in local business names. */
  landmarks: string[];
  climate: Climate;
  /** Combined state and local sales tax. */
  taxRate: number;
  /** Local price level relative to the module defaults. */
  priceFactor: number;
  utility: string;
  fuel: string[];
  permitOffice: string;
  hauler: string;
  /** Weights per naming tradition, in the order of CLUSTERS in names.ts. */
  nameMix: number[];
}

const place = (city: string, weight: number, ...zips: string[]): Place => ({ city, zips, weight });

const METROS: Record<string, Metro> = {
  "Austin, TX": {
    areaCodes: ["512", "737"],
    places: [
      place("Austin", 10, "78704", "78745", "78757", "78731", "78702", "78723", "78748", "78759", "78749", "78751"),
      place("Round Rock", 2, "78664", "78681"),
      place("Cedar Park", 2, "78613"),
      place("Pflugerville", 1.5, "78660"),
      place("Georgetown", 1, "78628", "78633"),
      place("Leander", 1, "78641"),
      place("Lakeway", 1, "78734"),
      place("West Lake Hills", 0.8, "78746"),
      place("Kyle", 0.7, "78640"),
      place("Buda", 0.7, "78610"),
      place("Bee Cave", 0.6, "78738"),
      place("Dripping Springs", 0.5, "78620"),
    ],
    streets: [
      "Juniper Ln", "Pecan Grove Rd", "Live Oak Dr", "Barton Hills Dr", "Shoal Creek Blvd", "Bluebonnet Ln",
      "Mesquite Trl", "Cedar Elm Cv", "Lantana Way", "Travis View Loop", "Ridgecrest Ct", "Windsor Rd",
      "Maplewood Ave", "Stonewall Dr", "Brushy Creek Trl", "Lost Maples Trl", "Rain Lily Ln", "Tejas Trl",
      "Balcones Dr", "Agarita Cv", "Prickly Pear Path", "Onion Creek Pkwy", "Wild Basin Ledge", "Sendero Hills Pkwy",
    ],
    numbers: [200, 12900],
    arterials: ["S Lamar Blvd", "Burnet Rd", "W Anderson Ln", "S Congress Ave", "N Lamar Blvd", "E Riverside Dr", "Research Blvd", "Manchaca Rd"],
    landmarks: ["Barton Creek", "Zilker", "Mueller", "Travis Heights", "Bouldin", "Lakeline", "Shoal Creek", "Hill Country", "Lone Star", "Capital City", "Tarrytown", "Onion Creek"],
    climate: "hot",
    taxRate: 0.0825,
    priceFactor: 1,
    utility: "Austin Energy",
    fuel: ["H-E-B Fuel", "Buc-ee's", "Shell", "Valero", "QuikTrip"],
    permitOffice: "City of Austin Development Services",
    hauler: "Texas Disposal Systems",
    nameMix: [44, 24, 8, 8, 8, 3, 5],
  },
  "Denver, CO": {
    areaCodes: ["303", "720"],
    places: [
      place("Denver", 9, "80205", "80210", "80211", "80220", "80209", "80212", "80206", "80223"),
      place("Lakewood", 2, "80226", "80228"),
      place("Aurora", 2, "80012", "80013", "80015"),
      place("Arvada", 1.5, "80003", "80004"),
      place("Littleton", 1.5, "80120", "80123"),
      place("Highlands Ranch", 1.2, "80126", "80129"),
      place("Centennial", 1.2, "80112", "80122"),
      place("Englewood", 1, "80110", "80113"),
      place("Westminster", 1, "80031"),
      place("Wheat Ridge", 0.8, "80033"),
      place("Thornton", 0.8, "80229", "80241"),
      place("Golden", 0.7, "80401"),
    ],
    streets: [
      "S Pearl St", "Aspen Ridge Way", "Columbine Ln", "Sagebrush Ct", "Larkspur Dr", "Clear Creek Dr",
      "S Clarkson St", "Evergreen Pl", "Mountain View Rd", "W 32nd Ave", "S Gaylord St", "Bear Creek Ln",
      "Red Rocks Vista Dr", "Tennyson St", "S Grant St", "Juniper Ridge Ct", "Prospector Way", "E Iliff Ave",
      "W Byers Pl", "Ponderosa Ln", "Lupine Cir", "S Franklin St", "Elk Meadow Dr", "Quincy Ct",
    ],
    numbers: [300, 9800],
    arterials: ["E Colfax Ave", "S Broadway", "W 38th Ave", "S University Blvd", "Wadsworth Blvd", "E Hampden Ave", "Federal Blvd", "S Colorado Blvd"],
    landmarks: ["Front Range", "Mile High", "Wash Park", "Highlands", "Cherry Creek", "Sloan's Lake", "Platte River", "Red Rocks", "Bear Creek", "Central Park", "Berkeley", "Congress Park"],
    climate: "cold",
    taxRate: 0.0881,
    priceFactor: 1.04,
    utility: "Xcel Energy",
    fuel: ["King Soopers Fuel", "Conoco", "Shell", "Maverik", "Costco Gas"],
    permitOffice: "Denver Community Planning & Development",
    hauler: "Waste Connections of Colorado",
    nameMix: [52, 20, 6, 6, 4, 3, 9],
  },
  "Scottsdale, AZ": {
    areaCodes: ["480", "602"],
    places: [
      place("Scottsdale", 9, "85251", "85254", "85255", "85257", "85258", "85260", "85259"),
      place("Phoenix", 3, "85018", "85016", "85028", "85032"),
      place("Paradise Valley", 1.5, "85253"),
      place("Tempe", 1, "85281", "85284"),
      place("Fountain Hills", 1, "85268"),
      place("Mesa", 1, "85201", "85213"),
      place("Cave Creek", 0.8, "85331"),
      place("Chandler", 0.8, "85224", "85226"),
      place("Carefree", 0.4, "85377"),
    ],
    streets: [
      "E Saguaro Dr", "N Palo Verde Ln", "E Ocotillo Rd", "E Desert Willow Dr", "N 68th Pl", "E Cactus Wren Rd",
      "E Ironwood Dr", "E Quail Run Rd", "N 82nd St", "E Pinnacle Vista Dr", "N Invergordon Rd", "E Jackrabbit Rd",
      "E Mountain View Rd", "E Cholla St", "N 74th Way", "E Turquoise Ave", "E Desert Cove Ave", "E Larkspur Dr",
      "E Sweetwater Ave", "E Gold Dust Ave", "E Vista Dr", "N 87th Pl", "E Mescal St", "E Sunnyside Dr",
    ],
    numbers: [4200, 11900],
    arterials: ["N Scottsdale Rd", "E Shea Blvd", "N Hayden Rd", "E Indian School Rd", "E Thomas Rd", "E Camelback Rd", "N Pima Rd", "E Via Linda"],
    landmarks: ["Camelback", "McDowell Mountain", "Old Town", "Sonoran", "Desert Ridge", "Gainey Ranch", "Pinnacle Peak", "Arcadia", "Kierland", "Troon", "Papago", "Mummy Mountain"],
    climate: "hot",
    taxRate: 0.0805,
    priceFactor: 1.02,
    utility: "APS",
    fuel: ["Circle K", "QuikTrip", "Chevron", "Costco Gas", "Shell"],
    permitOffice: "City of Scottsdale One Stop Shop",
    hauler: "Republic Services",
    nameMix: [56, 18, 4, 6, 5, 3, 8],
  },
  "Tampa, FL": {
    areaCodes: ["813", "727"],
    places: [
      place("Tampa", 9, "33602", "33606", "33609", "33611", "33629", "33647", "33614", "33618", "33626"),
      place("Brandon", 1.5, "33511"),
      place("Riverview", 1.5, "33578", "33579"),
      place("St. Petersburg", 1.5, "33701", "33704", "33710"),
      place("Lutz", 1, "33549"),
      place("Wesley Chapel", 1, "33544"),
      place("Valrico", 1, "33594", "33596"),
      place("Clearwater", 1, "33756", "33764"),
      place("Temple Terrace", 0.8, "33617"),
      place("Land O' Lakes", 0.7, "34639"),
      place("Apollo Beach", 0.6, "33572"),
      place("Odessa", 0.6, "33556"),
      place("Plant City", 0.5, "33563"),
    ],
    streets: [
      "W Bay Vista Ave", "Cypress Hollow Dr", "Magnolia Bend Ln", "Gulf Breeze Way", "Mangrove Point Rd",
      "Hibiscus Ave", "Sandpiper Ln", "W San Rafael St", "S Himes Ave", "W Azeele St", "Osprey Ridge Dr",
      "Royal Palm Way", "S Manhattan Ave", "Bayshore Pointe Dr", "N Riverhills Dr", "W Morrison Ave",
      "S Sterling Ave", "Egret Landing Dr", "Palmetto Ct", "Sawgrass Lake Dr", "Pelican Cove Rd", "Heron Marsh Ln",
      "W Empedrado St", "Tarpon Key Ct",
    ],
    numbers: [300, 15900],
    arterials: ["W Kennedy Blvd", "N Dale Mabry Hwy", "S MacDill Ave", "E Fowler Ave", "W Hillsborough Ave", "N Armenia Ave", "Bruce B Downs Blvd", "W Gandy Blvd"],
    landmarks: ["Bayshore", "Hyde Park", "Seminole Heights", "Ybor", "Westchase", "Gulf Coast", "Suncoast", "Davis Islands", "Palma Ceia", "Carrollwood", "Harbour Island", "Bay Area"],
    climate: "hot",
    taxRate: 0.075,
    priceFactor: 0.97,
    utility: "TECO Energy",
    fuel: ["Wawa", "RaceTrac", "Shell", "Circle K", "Costco Gas"],
    permitOffice: "City of Tampa Construction Services",
    hauler: "Waste Management of Tampa",
    nameMix: [44, 24, 14, 4, 4, 3, 7],
  },
  "Charlotte, NC": {
    areaCodes: ["704", "980"],
    places: [
      place("Charlotte", 9, "28203", "28205", "28209", "28210", "28211", "28226", "28277", "28269", "28270"),
      place("Matthews", 1.5, "28105"),
      place("Huntersville", 1.5, "28078"),
      place("Concord", 1, "28027"),
      place("Mint Hill", 0.8, "28227"),
      place("Cornelius", 0.8, "28031"),
      place("Indian Trail", 0.8, "28079"),
      place("Mooresville", 0.8, "28117"),
      place("Gastonia", 0.7, "28054", "28056"),
      place("Pineville", 0.6, "28134"),
      place("Harrisburg", 0.6, "28075"),
      place("Davidson", 0.6, "28036"),
      place("Belmont", 0.6, "28012"),
    ],
    streets: [
      "Hickory Ridge Ct", "Sweetgum Ln", "Sharon View Rd", "Carmel Forest Dr", "Selwyn Farms Ln", "Queens Rd West",
      "Park Crossing Dr", "Ballantyne Trace Ct", "Rea Croft Dr", "Foxcroft Rd", "Sardis Oaks Rd", "Colony Rd",
      "Kingfisher Dr", "Briar Creek Rd", "Wendover Hill Ct", "Stonehaven Dr", "Lansdowne Rd", "Dogwood Hollow Ln",
      "Magnolia Crest Dr", "Providence Glen Rd", "Laurel Park Ln", "Beverly Crest Blvd", "Old Farm Rd", "Mountainbrook Rd",
    ],
    numbers: [400, 15800],
    arterials: ["South Blvd", "Providence Rd", "Park Rd", "N Tryon St", "Monroe Rd", "E Independence Blvd", "Rea Rd", "Central Ave"],
    landmarks: ["Queen City", "Piedmont", "Myers Park", "Dilworth", "SouthPark", "NoDa", "Ballantyne", "Plaza Midwood", "Lake Norman", "Carolina", "Uptown", "Cotswold"],
    climate: "mild",
    taxRate: 0.0725,
    priceFactor: 0.96,
    utility: "Duke Energy",
    fuel: ["QuikTrip", "Sheetz", "Shell", "Circle K", "Harris Teeter Fuel"],
    permitOffice: "Mecklenburg County Code Enforcement",
    hauler: "Waste Connections of the Carolinas",
    nameMix: [46, 12, 22, 5, 7, 3, 5],
  },
  "Portland, OR": {
    areaCodes: ["503", "971"],
    places: [
      place("Portland", 10, "97202", "97206", "97211", "97212", "97214", "97217", "97219", "97229", "97213", "97215"),
      place("Beaverton", 2, "97005", "97006", "97008"),
      place("Lake Oswego", 1.5, "97034", "97035"),
      place("Tigard", 1.2, "97223", "97224"),
      place("Hillsboro", 1.2, "97123", "97124"),
      place("Milwaukie", 1, "97222"),
      place("Gresham", 1, "97030", "97080"),
      place("Tualatin", 0.7, "97062"),
      place("Oregon City", 0.7, "97045"),
      place("West Linn", 0.7, "97068"),
      place("Happy Valley", 0.7, "97086"),
    ],
    streets: [
      "SE Tolman St", "NE Klickitat St", "SE Ellis St", "NE Siskiyou St", "SW Dosch Rd", "SE Rex St", "NE Hancock St",
      "SE Yamhill St", "SW Nevada Ct", "SE Knapp St", "NE Stanton St", "SW Hamilton St", "SE Lambert St",
      "NW Thurman St", "N Wygant St", "SE Clinton St", "NE Shaver St", "SW Fairmount Blvd", "SE Henry St",
      "SE 34th Ave", "NE 21st Ave", "SW Vista Ave", "Douglas Fir Ln", "Alder Creek Dr",
    ],
    numbers: [1200, 13900],
    arterials: ["SE Division St", "NE Sandy Blvd", "SW Barbur Blvd", "N Mississippi Ave", "SE Powell Blvd", "NE Broadway", "SW Canyon Rd", "SE McLoughlin Blvd"],
    landmarks: ["Rose City", "Cascade", "Willamette", "Sellwood", "Laurelhurst", "Mt. Tabor", "Alberta", "Hawthorne", "Forest Park", "St. Johns", "Multnomah", "Bridgetown"],
    climate: "mild",
    // Oregon has no sales tax.
    taxRate: 0,
    priceFactor: 1.06,
    utility: "Portland General Electric",
    fuel: ["Fred Meyer Fuel", "Chevron", "Shell", "76", "Costco Gas"],
    permitOffice: "Portland Permitting & Development",
    hauler: "Waste Management of Oregon",
    nameMix: [58, 10, 5, 10, 4, 3, 10],
  },
  "Nashville, TN": {
    areaCodes: ["615", "629"],
    places: [
      place("Nashville", 9, "37203", "37205", "37206", "37209", "37211", "37212", "37215", "37216", "37221"),
      place("Brentwood", 2, "37027"),
      place("Franklin", 2, "37064", "37067"),
      place("Hendersonville", 1.2, "37075"),
      place("Mt. Juliet", 1.2, "37122"),
      place("Murfreesboro", 1.2, "37128", "37129"),
      place("Spring Hill", 0.8, "37174"),
      place("Smyrna", 0.7, "37167"),
      place("Hermitage", 0.7, "37076"),
      place("Antioch", 0.7, "37013"),
      place("Gallatin", 0.6, "37066"),
      place("Nolensville", 0.6, "37135"),
      place("Goodlettsville", 0.5, "37072"),
    ],
    streets: [
      "Belmont Park Ter", "Harpeth Hills Dr", "Hickory Valley Rd", "Lealand Ln", "Sunnybrook Dr", "Tyne Blvd",
      "Otter Creek Rd", "Glen Echo Rd", "Battery Ln", "Cherokee Rd", "Ensworth Ave", "Estes Rd", "Hobbs Rd",
      "Kenner Ave", "Brook Hollow Rd", "Maplehurst Ln", "Whispering Hills Dr", "Tulip Poplar Ln", "Cumberland Bend Dr",
      "Woodmont Cir", "Radnor Glen Dr", "Shelby Hollow Ct", "Granny White Ct", "Old Hickory Ct",
    ],
    numbers: [100, 9400],
    arterials: ["Nolensville Pike", "Gallatin Pike", "Charlotte Pike", "Franklin Pike", "Hillsboro Pike", "8th Ave S", "Murfreesboro Pike", "Lebanon Pike"],
    landmarks: ["Music City", "Cumberland", "Volunteer", "Belle Meade", "Green Hills", "East Nashville", "Sylvan Park", "12 South", "Harpeth", "Germantown", "Donelson", "Percy Warner"],
    climate: "mild",
    taxRate: 0.0975,
    priceFactor: 0.98,
    utility: "Nashville Electric Service",
    fuel: ["Twice Daily", "Kroger Fuel", "Shell", "Mapco", "Costco Gas"],
    permitOffice: "Metro Nashville Codes & Building Safety",
    hauler: "Republic Services",
    nameMix: [52, 10, 18, 4, 5, 5, 6],
  },
  "San Diego, CA": {
    areaCodes: ["619", "858", "760"],
    places: [
      place("San Diego", 10, "92103", "92104", "92107", "92109", "92115", "92116", "92117", "92120", "92122", "92126", "92127", "92129", "92130"),
      place("Chula Vista", 2, "91910", "91911", "91913"),
      place("La Mesa", 1.2, "91941", "91942"),
      place("Carlsbad", 1.2, "92008", "92009"),
      place("Encinitas", 1, "92024"),
      place("La Jolla", 1, "92037"),
      place("Poway", 0.9, "92064"),
      place("El Cajon", 0.8, "92020"),
      place("Escondido", 0.8, "92025", "92027"),
      place("Oceanside", 0.8, "92054", "92056"),
      place("Coronado", 0.6, "92118"),
      place("Santee", 0.6, "92071"),
      place("Del Mar", 0.4, "92014"),
    ],
    streets: [
      "Calle Miramar", "Via Capri", "Caminito Pintoresco", "Jacaranda Dr", "Sunset Ridge Dr", "Ocean Vista Dr",
      "Marlborough Dr", "Lomitas Dr", "Sea Breeze Dr", "Mt Helix Dr", "Niagara Ave", "Santa Cruz Ave", "Curlew St",
      "Hawk St", "Trias St", "Madison Ave", "Camino Del Oro", "Avenida Playa Azul", "Paseo Del Rey", "Torrey Bluff Dr",
      "Canyon Rim Dr", "Bougainvillea Way", "Via Del Sol", "Hillside Dr",
    ],
    numbers: [900, 13900],
    arterials: ["El Cajon Blvd", "University Ave", "Mission Gorge Rd", "Clairemont Mesa Blvd", "Garnet Ave", "Rosecrans St", "Balboa Ave", "Mira Mesa Blvd"],
    landmarks: ["Mission Bay", "Pacific", "Point Loma", "Balboa", "Torrey Pines", "North Park", "Sunset Cliffs", "Coronado", "La Jolla Shores", "Kensington", "Harbor", "Old Town"],
    climate: "mild",
    taxRate: 0.0775,
    priceFactor: 1.12,
    utility: "SDG&E",
    fuel: ["Chevron", "ARCO", "Shell", "76", "Costco Gas"],
    permitOffice: "City of San Diego Development Services",
    hauler: "EDCO Waste & Recycling",
    nameMix: [38, 28, 5, 14, 6, 4, 5],
  },
  "Minneapolis, MN": {
    areaCodes: ["612", "952", "763", "651"],
    places: [
      place("Minneapolis", 9, "55406", "55407", "55408", "55409", "55410", "55417", "55418", "55419"),
      place("St. Paul", 2.5, "55104", "55105", "55116"),
      place("Edina", 1.5, "55424", "55436"),
      place("Bloomington", 1.2, "55420", "55431"),
      place("St. Louis Park", 1.2, "55416", "55426"),
      place("Plymouth", 1.2, "55441", "55447"),
      place("Minnetonka", 1, "55345"),
      place("Eden Prairie", 1, "55344", "55347"),
      place("Maple Grove", 1, "55369"),
      place("Richfield", 0.8, "55423"),
      place("Roseville", 0.8, "55113"),
      place("Eagan", 0.8, "55122", "55123"),
      place("Woodbury", 0.8, "55125"),
      place("Golden Valley", 0.7, "55422"),
      place("Burnsville", 0.7, "55337"),
      place("Hopkins", 0.5, "55343"),
    ],
    streets: [
      "Xerxes Ave S", "Upton Ave S", "W 46th St", "Nokomis Ave S", "Birchwood Ln", "Tamarack Trl", "Aldrich Ave S",
      "Bryant Ave S", "Colfax Ave S", "Drew Ave S", "Ewing Ave S", "W 54th St", "E 38th St", "Longfellow Ave",
      "Pillsbury Ave S", "Zenith Ave S", "Morgan Ave S", "Wooddale Ave", "Arden Ave", "Pleasant Ave", "Garfield Ave",
      "Minnehaha Pkwy E", "Interlachen Blvd", "Cedar Lake Rd S",
    ],
    numbers: [2100, 6400],
    arterials: ["Lyndale Ave S", "Hennepin Ave", "Nicollet Ave", "France Ave S", "University Ave SE", "Lake St E", "Excelsior Blvd", "Central Ave NE"],
    landmarks: ["North Star", "Twin Cities", "Lake Harriet", "Nokomis", "Linden Hills", "Uptown", "Northeast", "Minnehaha", "Bde Maka Ska", "Longfellow", "Highland Park", "Loring"],
    climate: "cold",
    taxRate: 0.0903,
    priceFactor: 1.03,
    utility: "Xcel Energy",
    fuel: ["Holiday", "Kwik Trip", "BP", "Speedway", "Costco Gas"],
    permitOffice: "Minneapolis Development Review",
    hauler: "Aspen Waste Systems",
    nameMix: [50, 7, 10, 7, 4, 8, 14],
  },
};

/** [first three ZIP digits, state sales tax, climate] — used for cities that are not written out above. */
const STATE_DEFAULTS: Record<string, [zip: string, tax: number, climate: Climate]> = {
  AL: ["352", 0.04, "hot"], AK: ["995", 0, "cold"], AZ: ["850", 0.056, "hot"], AR: ["722", 0.065, "hot"],
  CA: ["900", 0.0725, "mild"], CO: ["802", 0.029, "cold"], CT: ["061", 0.0635, "cold"], DE: ["198", 0, "mild"],
  DC: ["200", 0.06, "mild"], FL: ["331", 0.06, "hot"], GA: ["303", 0.04, "hot"], HI: ["968", 0.04, "hot"],
  ID: ["837", 0.06, "cold"], IL: ["606", 0.0625, "cold"], IN: ["462", 0.07, "cold"], IA: ["503", 0.06, "cold"],
  KS: ["672", 0.065, "mild"], KY: ["402", 0.06, "mild"], LA: ["701", 0.0445, "hot"], ME: ["041", 0.055, "cold"],
  MD: ["212", 0.06, "mild"], MA: ["021", 0.0625, "cold"], MI: ["482", 0.06, "cold"], MN: ["554", 0.0688, "cold"],
  MS: ["392", 0.07, "hot"], MO: ["631", 0.0423, "mild"], MT: ["591", 0, "cold"], NE: ["681", 0.055, "cold"],
  NV: ["891", 0.0685, "hot"], NH: ["031", 0, "cold"], NJ: ["070", 0.0663, "mild"], NM: ["871", 0.0513, "hot"],
  NY: ["100", 0.04, "cold"], NC: ["282", 0.0475, "mild"], ND: ["581", 0.05, "cold"], OH: ["432", 0.0575, "cold"],
  OK: ["731", 0.045, "hot"], OR: ["972", 0, "mild"], PA: ["191", 0.06, "cold"], RI: ["029", 0.07, "cold"],
  SC: ["292", 0.06, "hot"], SD: ["571", 0.042, "cold"], TN: ["372", 0.07, "mild"], TX: ["750", 0.0625, "hot"],
  UT: ["841", 0.061, "cold"], VT: ["054", 0.06, "cold"], VA: ["232", 0.053, "mild"], WA: ["981", 0.065, "mild"],
  WV: ["253", 0.06, "mild"], WI: ["532", 0.05, "cold"], WY: ["820", 0.04, "cold"],
};

const GENERIC_STREETS = [
  "Maple St", "Oak Ave", "Cedar Ln", "Elm St", "Lakeview Dr", "Hillcrest Rd", "Park Ave", "Meadow Ln", "Sunset Blvd",
  "Willow Ct", "Ridge Rd", "Church St", "Highland Ave", "Forest Dr", "Valley View Rd", "Sycamore St", "Birch Ln",
  "Chestnut St", "Spruce St", "Orchard Way", "Mill Pond Rd", "Fairview Ave",
];

/** The metro a company serves, or state-level defaults built around its own city. */
export function metroFor(company: Pick<Company, "city" | "state" | "phone">): Metro {
  const known = METROS[`${company.city}, ${company.state}`];
  if (known) return known;
  const [zip, taxRate, climate] = STATE_DEFAULTS[company.state] ?? ["100", 0.06, "mild"];
  const areaCode = /\((\d{3})\)/.exec(company.phone)?.[1] ?? "555";
  return {
    areaCodes: [areaCode],
    places: [place(company.city, 1, `${zip}01`, `${zip}04`, `${zip}09`, `${zip}12`, `${zip}17`)],
    streets: GENERIC_STREETS,
    numbers: [100, 8900],
    arterials: ["Main St", "Commerce Dr", "Market St", "Industrial Blvd"],
    landmarks: [company.city, "Main Street", "Riverside", "Lakeside", "Heritage", "Northside"],
    climate,
    taxRate,
    priceFactor: 1,
    utility: `${company.city} Utilities`,
    fuel: ["Shell", "Chevron", "Costco Gas", "Circle K"],
    permitOffice: `City of ${company.city} Building Department`,
    hauler: "Waste Management",
    nameMix: [50, 16, 12, 7, 6, 4, 5],
  };
}

export interface AddressBook {
  /** A home address somewhere in the metro. */
  home: () => Address;
  /** A business address on a commercial corridor, sometimes with a suite. */
  business: () => Address;
  /** A fictional phone number (555-01xx) with a local area code, unique within the workspace. */
  phone: () => string;
}

/**
 * Unique addresses and phone numbers for one workspace.
 * @param reservedPhone a number that must not be handed out (the company's own line)
 */
export function createAddressBook(metro: Metro, state: string, rng: Rng, reservedPhone?: string): AddressBook {
  const usedLines = new Set<string>();
  // 555-0100…0199 is the block reserved for fiction. The main area code comes up first and most often;
  // overlay codes are mixed in the way they are in a real contact list.
  const phonePool = metro.areaCodes
    .flatMap((code, codeIndex) =>
      Array.from({ length: 100 }, (_, n) => ({
        number: `(${code}) 555-${String(100 + n).padStart(4, "0")}`,
        order: codeIndex === 0 ? rng.next() : 0.35 + rng.next() * 2,
      })),
    )
    .filter((slot) => slot.number !== reservedPhone)
    .sort((a, b) => a.order - b.order);
  let nextPhone = 0;

  const line = (streets: readonly string[], [min, max]: [number, number]): string => {
    let value = "";
    for (let attempt = 0; attempt < 30; attempt += 1) {
      value = `${rng.int(min, max)} ${rng.pick(streets)}`;
      if (!usedLines.has(value)) break;
    }
    usedLines.add(value);
    return value;
  };

  const locate = (): { city: string; zip: string } => {
    const chosen = rng.weighted(metro.places, (p) => p.weight);
    return { city: chosen.city, zip: rng.pick(chosen.zips) };
  };

  return {
    home: () => ({ line1: line(metro.streets, metro.numbers), ...locate(), state }),
    business: () => ({
      line1: line(metro.arterials, [Math.max(100, metro.numbers[0]), Math.max(900, Math.round(metro.numbers[1] * 0.7))]),
      ...(rng.chance(0.55) ? { line2: `Suite ${rng.pick([100, 110, 120, 200, 210, 230, 300, 310, 400])}` } : {}),
      ...locate(),
      state,
    }),
    phone: () => {
      const slot = phonePool[nextPhone];
      nextPhone += 1;
      if (slot) return slot.number;
      // Past the reserved block (hundreds of numbers in one workspace) fall back to other 555 numbers.
      const overflow = nextPhone - phonePool.length;
      const code = metro.areaCodes[overflow % metro.areaCodes.length];
      return `(${code}) 555-${String(1000 + ((overflow * 37) % 9000)).padStart(4, "0")}`;
    },
  };
}
