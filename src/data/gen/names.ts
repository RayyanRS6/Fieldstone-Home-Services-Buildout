/**
 * People and business names. Names are drawn from a few naming traditions and
 * mixed in proportions that fit each metro, so a customer list reads like a
 * real American city rather than a list of first and last names shuffled together.
 */
import type { Rng } from "./rng";

interface NameCluster {
  first: string[];
  last: string[];
}

/** Order matters: `Metro.nameMix` gives one weight per cluster, in this order. */
const CLUSTERS: NameCluster[] = [
  {
    first: [
      "James", "Robert", "Tom", "Greg", "Paul", "Dennis", "Walter", "Frank", "Ethan", "Noah", "Tyler", "Brandon",
      "Connor", "Caleb", "Trevor", "Derek", "Kevin", "Scott", "Brian", "Matt", "Doug", "Hannah", "Emily", "Megan",
      "Lauren", "Rachel", "Brooke", "Chloe", "Stephanie", "Linda", "Carol", "Deborah", "Patricia", "Susan", "Karen",
      "Amy", "Heather", "Julie", "Dana", "Olivia", "Claire", "Abby", "Natalie", "Allison", "Beth", "Russell",
    ],
    last: [
      "Whitfield", "Brennan", "Sullivan", "Thompson", "Baker", "Carter", "Foster", "Hughes", "Bennett", "Barnes",
      "Henderson", "Patterson", "Hayes", "Griffin", "Palmer", "Wagner", "Fitzgerald", "Donovan", "Abbott",
      "Blackwell", "Dalton", "Fairchild", "Gallagher", "Holloway", "Ingram", "Keller", "Lambert", "Monroe", "Norris",
      "Prescott", "Quinn", "Randall", "Sawyer", "Thornton", "Underwood", "Vaughn", "Whitaker", "Yates", "Zimmerman",
      "Cohen", "Kaplan", "Rosen", "O'Connor", "McAllister", "Hartley", "Pruitt", "Stanton", "Winslow",
    ],
  },
  {
    first: [
      "Luis", "Carlos", "Miguel", "Javier", "Hector", "Eduardo", "Mateo", "Diego", "Rafael", "Alejandro", "Maria",
      "Camila", "Elena", "Gabriela", "Valentina", "Rosa", "Isabel", "Lucia", "Daniela", "Marisol", "Adriana",
    ],
    last: [
      "Alvarez", "Garcia", "Martinez", "Hernandez", "Rodriguez", "Ramirez", "Perez", "Flores", "Rivera", "Gomez",
      "Diaz", "Morales", "Ortiz", "Castillo", "Mendoza", "Vargas", "Romero", "Delgado", "Espinoza", "Fuentes",
      "Salazar", "Santiago", "Vega", "Zamora", "Castellanos",
    ],
  },
  {
    first: [
      "Darnell", "Jerome", "DeShawn", "Malik", "Jamal", "Rashad", "Terrence", "Isaiah", "Xavier", "Keisha", "Latoya",
      "Monique", "Simone", "Nia", "Jasmine", "Tasha", "Imani", "Ebony", "Aaliyah",
    ],
    last: [
      "Washington", "Jackson", "Robinson", "Banks", "Coleman", "Jenkins", "Bryant", "Dixon", "Brooks", "Williams",
      "Johnson", "Harris", "Booker", "Gaines", "Mosley", "Tolliver", "Freeman", "Hawkins",
    ],
  },
  {
    first: ["Wei", "Mei", "Hiro", "Yuki", "Jin", "Minh", "Linh", "Kenji", "Thanh", "Hana", "Jun", "Akira", "Mina", "Tuan", "Yuna"],
    last: [
      "Chen", "Kim", "Nguyen", "Tran", "Nakamura", "Park", "Wu", "Zhang", "Liu", "Huang", "Vu", "Pham", "Sato",
      "Yamamoto", "Choi", "Lee", "Lin", "Wong", "Takahashi", "Le",
    ],
  },
  {
    first: [
      "Priya", "Raj", "Arjun", "Anjali", "Sanjay", "Neha", "Vikram", "Deepa", "Rohan", "Anita", "Kiran", "Meera",
      "Amit", "Sunita", "Nikhil", "Divya",
    ],
    last: ["Patel", "Singh", "Gupta", "Shah", "Desai", "Iyer", "Raman", "Reddy", "Kapoor", "Mehta", "Chowdhury", "Banerjee", "Joshi"],
  },
  {
    first: [
      "Omar", "Ahmed", "Yusuf", "Karim", "Tariq", "Samir", "Fatima", "Leila", "Aisha", "Amira", "Layla", "Zainab",
      "Kwame", "Chidi", "Ngozi", "Amara", "Hodan",
    ],
    last: [
      "Hassan", "Ali", "Haddad", "Khoury", "Nasser", "Adeyemi", "Mensah", "Osei", "Mohamud", "Farah", "Rahman",
      "Aziz", "Okonkwo", "Bello",
    ],
  },
  {
    first: [
      "Viktor", "Nikolai", "Lars", "Stefan", "Anders", "Marek", "Luca", "Henrik", "Ingrid", "Anika", "Katarina",
      "Greta", "Marta", "Astrid", "Petra",
    ],
    last: [
      "Petrov", "Kowalczyk", "Schmidt", "Olsen", "Jensen", "Novak", "Halvorsen", "Lindgren", "Marchetti", "Rossi",
      "Moretti", "Johansson", "Larsen", "Hoffman", "Dvorak", "Sorensen",
    ],
  },
];

/**
 * First + last names of someone famous, real or fictional. The clusters above can pair into them ("Tom Sawyer",
 * "Claire Underwood", "Greg Abbott"), and one on a customer list makes the whole list read as made up. Spelled the way
 * the clusters would spell them, so a near-homophone counts too ("Kevin McAllister", "Linda Carter").
 */
const FAMOUS_NAMES = [
  // Characters from books, film and television
  "Tom Sawyer", "Frank Underwood", "Claire Underwood", "Viktor Petrov", "Frank Gallagher", "Hannah Baker", "Brian Griffin",
  "Megan Griffin", "Kevin McAllister", "Brian O'Connor", "Hiro Nakamura",
  // Real people: presidents, politicians, performers, athletes, authors and other household names
  "James Monroe", "James Baker", "Greg Abbott", "Scott Pruitt", "Amit Shah", "Tariq Aziz", "Tom Baker", "Robert Wagner",
  "Robert Vaughn", "Robert Palmer", "Robert Johnson", "Robert Zimmerman", "Robert Lee", "Robert Rodriguez", "Brandon Lee",
  "Brian Williams", "Julie Chen", "Sanjay Gupta", "Kevin O'Connor", "Linda Carter", "Natalie Holloway", "Walter Palmer",
  "Isaiah Washington", "DeShawn Jackson", "Latoya Jackson", "Frank Robinson", "Leila Ali", "Yuna Kim", "Raj Kapoor",
  "Arjun Kapoor", "Scott Fitzgerald", "James Patterson", "Walter Mosley", "Carlos Fuentes", "Anita Desai", "Kiran Desai",
  "Astrid Lindgren", "Diego Rivera", "Deepa Mehta", "Luis Alvarez", "Abby Hoffman",
];

/** "Kevin O'Connor" → "kevin oconnor": case, apostrophes and spacing don't make a name less famous. */
function nameKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z\s]/g, "").replace(/\s+/g, " ").trim();
}

const FAMOUS = new Set(FAMOUS_NAMES.map(nameKey));
/** The list as written — the clusters spell names the same way, so the name book can look them up as they are. */
const FAMOUS_AS_WRITTEN = new Set(FAMOUS_NAMES);

/** True when a full name belongs to someone famous ("Tom Sawyer") — the name book never hands one out. */
export function isFamousName(name: string): boolean {
  return FAMOUS.has(nameKey(name));
}

/**
 * The same first name with the next surname of the same tradition when the pair is famous: "Tom Sawyer" → "Tom
 * Thornton". It takes no draw, so every other name, address and record of the workspace stays as it was.
 */
function ordinary(person: Person): Person {
  if (!FAMOUS_AS_WRITTEN.has(person.name)) return person;
  const cluster = CLUSTERS.find((c) => c.last.includes(person.last)) ?? CLUSTERS[0];
  const from = Math.max(0, cluster.last.indexOf(person.last));
  for (let step = 1; step < cluster.last.length; step += 1) {
    const last = cluster.last[(from + step) % cluster.last.length];
    const name = `${person.first} ${last}`;
    if (!FAMOUS_AS_WRITTEN.has(name)) return { first: person.first, last, name };
  }
  return person;
}

const BUSINESS_TYPES = [
  "Animal Clinic", "Family Dental", "Property Management", "Realty Group", "Montessori School", "Coffee Roasters",
  "Brewing Co.", "Fitness", "Auto Care", "Chiropractic", "Pediatrics", "Day Spa", "Bakery", "Apartments",
  "Senior Living", "Veterinary Hospital", "Self Storage", "Preschool", "Yoga Studio", "Physical Therapy",
];
const SURNAME_BUSINESS_TYPES = [
  "Family Dental", "& Sons Auto Repair", "Law Offices", "Orthodontics", "Insurance Agency", "Architects", "Accounting",
];
const ASSOCIATION_TYPES = ["Townhomes HOA", "Lofts HOA", "Condominiums", "Homeowners Association"];

const EMAIL_DOMAINS = ["gmail.com", "gmail.com", "gmail.com", "yahoo.com", "outlook.com", "icloud.com", "hotmail.com", "me.com"];

export interface Person {
  first: string;
  last: string;
  name: string;
}

export interface NameBook {
  /** A new person whose full name has not been used yet. `uniqueFirst` also keeps first names distinct (team email addresses). */
  person: (options?: { uniqueFirst?: boolean }) => Person;
  /** A local business, association or property manager. */
  business: (landmarks: readonly string[]) => string;
  /** Mark a name as taken (the company owner, for example). */
  reserve: (name: string) => void;
}

/** Same tint rule as runtime-created records in the store, so seeded and new avatars follow one scheme. */
export function hueOf(text: string): number {
  let hue = 0;
  for (let i = 0; i < text.length; i += 1) hue = (hue * 31 + text.charCodeAt(i)) % 360;
  return hue;
}

/** Lower-case letters only: "O'Connor" → "oconnor". */
export function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/** A personal email address in one of the shapes people actually use. */
export function personalEmail(person: Person, rng: Rng): string {
  const first = slug(person.first);
  const last = slug(person.last);
  const domain = rng.pick(EMAIL_DOMAINS);
  const local = rng.weighted(
    [`${first}.${last}`, `${first}${last}`, `${first[0]}${last}`, `${first}.${last}${rng.int(2, 89)}`, `${last}.${first}`, `${first}${last[0]}${rng.int(71, 99)}`],
    (_, index) => [5, 3, 2, 2, 1, 1][index],
  );
  return `${local}@${domain}`;
}

/** Office address for a business: "office@bartoncreekanimalclinic.com". */
export function businessEmail(name: string, rng: Rng): string {
  const host = slug(name.replace(/&/g, "and").replace(/\b(HOA|Co\.)\b/g, ""));
  return `${rng.pick(["office", "info", "manager", "frontdesk", "admin"])}@${host}.com`;
}

/**
 * A source of unique names for one workspace.
 * @param mix one weight per naming tradition (see CLUSTERS) — a metro's rough makeup
 */
export function createNameBook(rng: Rng, mix: readonly number[]): NameBook {
  const usedNames = new Set<string>();
  const usedFirst = new Set<string>();
  const usedBusinesses = new Set<string>();
  const english = CLUSTERS[0];

  const draw = (): Person => {
    const cluster = rng.weighted(CLUSTERS, (_, index) => mix[index] ?? 1);
    // Plenty of families pair an English first name with a family surname.
    const first = cluster !== english && rng.chance(0.28) ? rng.pick(english.first) : rng.pick(cluster.first);
    const last = rng.pick(cluster.last);
    return { first, last, name: `${first} ${last}` };
  };

  return {
    person: (options = {}) => {
      let candidate = ordinary(draw());
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const taken = usedNames.has(candidate.name) || (options.uniqueFirst && usedFirst.has(candidate.first));
        if (!taken) break;
        candidate = ordinary(draw());
      }
      usedNames.add(candidate.name);
      usedFirst.add(candidate.first);
      return candidate;
    },
    business: (landmarks) => {
      let name = "";
      for (let attempt = 0; attempt < 40; attempt += 1) {
        const style = rng.next();
        if (style < 0.5 && landmarks.length > 0) name = `${rng.pick(landmarks)} ${rng.pick(BUSINESS_TYPES)}`;
        else if (style < 0.8 || landmarks.length === 0) name = `${draw().last} ${rng.pick(SURNAME_BUSINESS_TYPES)}`;
        else name = `${rng.pick(landmarks)} ${rng.pick(ASSOCIATION_TYPES)}`;
        if (!usedBusinesses.has(name)) break;
      }
      usedBusinesses.add(name);
      return name;
    },
    reserve: (name) => {
      usedNames.add(name);
      usedFirst.add(name.trim().split(/\s+/)[0] ?? name);
    },
  };
}
