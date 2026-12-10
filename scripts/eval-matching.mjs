import { registerHooks } from "node:module";
import path from "node:path";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

const rootDir = process.cwd();

// Lightweight hook so Node 22+ runs TypeScript files and `@/` path aliases directly without extra dependencies.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = path.join(rootDir, "src", specifier.slice(2));
      const resolved = existsSync(`${target}.ts`)
        ? `${target}.ts`
        : existsSync(path.join(target, "index.ts"))
          ? path.join(target, "index.ts")
          : target;
      return nextResolve(pathToFileURL(resolved).href, context);
    }
    if (specifier.startsWith(".") && !path.extname(specifier) && context.parentURL?.startsWith("file:")) {
      const parentDir = path.dirname(new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
      const candidate = path.join(parentDir, `${specifier}.ts`);
      if (existsSync(candidate)) {
        return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

const { MATCHING_THRESHOLDS, MATCHING_WEIGHTS } = await import(
  pathToFileURL(path.join(rootDir, "src/config/matching.ts")).href
);
const { computeDeterministicSubScores, computeWeightedScore } = await import(
  pathToFileURL(path.join(rootDir, "src/utils/scoring.ts")).href
);

function makeReport(overrides) {
  return {
    id: overrides.id || "rep-1",
    caseNumber: overrides.caseNumber || "CASE-1000",
    type: overrides.type || "lost",
    ownerId: overrides.ownerId || "user-1",
    ownerName: "Community Member",
    title: overrides.title || "",
    category: overrides.category || "Other",
    description: overrides.description || "",
    imageUrl: null,
    extractedAttributes: {
      colors: [],
      material: "",
      brandOrModel: "",
      distinguishingMarks: [],
      summary: "",
      extractionMode: "manual",
      ...(overrides.extractedAttributes || {}),
    },
    eventDate: overrides.eventDate || "2026-12-09T10:00:00.000Z",
    locationArea: overrides.locationArea || "",
    locationLandmark: overrides.locationLandmark || "",
    status: "active",
    verificationQuestions: [],
    createdAt: "2026-12-09T10:00:00.000Z",
    updatedAt: "2026-12-09T10:00:00.000Z",
  };
}

const LABELED_PAIRS = [
  // --- 8 TRUE MATCHES (expectedMatch: true) ---
  {
    name: "Sony WH-1000XM5 Headphones (typo & hall vs room variance)",
    expectedMatch: true,
    lost: makeReport({
      type: "lost",
      title: "Black Sony Headphones",
      category: "Electronics",
      description: "Left my matte black Sony wireless over-ear headphones on the table",
      locationArea: "Central Engineering Hall",
      locationLandmark: "Room 24",
      eventDate: "2026-12-09T18:00:00.000Z",
      extractedAttributes: {
        colors: ["Black"],
        brandOrModel: "Sony WH-1000XM5",
        material: "Matte plastic",
        distinguishingMarks: ["White dot near hinge"],
      },
    }),
    found: makeReport({
      type: "found",
      title: "Sony WH-1000XM5 Wireless Headphones",
      category: "Electronics",
      description: "Found black over-ear Sony headphones left on study table",
      locationArea: "Central Engineering Hall",
      locationLandmark: "Hall 24",
      eventDate: "2026-12-09T20:30:00.000Z",
      extractedAttributes: {
        colors: ["Black", "Dark Grey"],
        brandOrModel: "Sony WH-1000XM5",
        material: "Leatherette",
        distinguishingMarks: ["Small white dot"],
      },
    }),
  },
  {
    name: "Navy Waxed Canvas Rucksack",
    expectedMatch: true,
    lost: makeReport({
      type: "lost",
      title: "Navy Waxed Canvas Backpack",
      category: "Wallets & Bags",
      description: "Dark blue canvas rucksack with brown leather straps and brass clasp",
      locationArea: "Central Station",
      locationLandmark: "Main Concourse Coffee Kiosk",
      eventDate: "2026-12-08T09:00:00.000Z",
      extractedAttributes: {
        colors: ["Navy Blue", "Brown"],
        material: "Waxed canvas",
        brandOrModel: "Unknown",
        distinguishingMarks: ["Brass clasp"],
      },
    }),
    found: makeReport({
      type: "found",
      title: "Navy Canvas Rucksack with Leather Trim",
      category: "Wallets & Bags",
      description: "Blue waxed canvas backpack left beside kiosk bench",
      locationArea: "Central Station Concourse",
      locationLandmark: "Coffee Kiosk",
      eventDate: "2026-12-08T11:15:00.000Z",
      extractedAttributes: {
        colors: ["Navy", "Tan"],
        material: "Canvas and leather",
        brandOrModel: "Unknown",
        distinguishingMarks: ["Brass buckle"],
      },
    }),
  },
  {
    name: "Apple AirPods Pro in White Silicone Case",
    expectedMatch: true,
    lost: makeReport({
      type: "lost",
      title: "AirPods Pro 2nd Gen",
      category: "Electronics",
      description: "White Apple AirPods Pro charging case near library printer",
      locationArea: "North Library",
      locationLandmark: "2nd floor printer",
      eventDate: "2026-12-09T14:00:00.000Z",
      extractedAttributes: {
        colors: ["White"],
        brandOrModel: "Apple AirPods Pro",
        distinguishingMarks: ["Silver carabiner clip"],
      },
    }),
    found: makeReport({
      type: "found",
      title: "Apple AirPods Wireless Case",
      category: "Electronics",
      description: "White AirPods charging case found by 2nd floor library desk",
      locationArea: "North Library",
      locationLandmark: "2nd floor",
      eventDate: "2026-12-09T16:45:00.000Z",
      extractedAttributes: {
        colors: ["White"],
        brandOrModel: "Apple AirPods",
        distinguishingMarks: ["Carabiner ring"],
      },
    }),
  },
  {
    name: "Toyota Key Fob with Brass House Key",
    expectedMatch: true,
    lost: makeReport({
      type: "lost",
      title: "Car Key Fob & House Key",
      category: "Keys",
      description: "Black Toyota key fob attached to one brass house key and blue tag",
      locationArea: "West Parking Garage",
      locationLandmark: "Level 2 elevator",
      eventDate: "2026-12-07T17:30:00.000Z",
      extractedAttributes: {
        colors: ["Black", "Brass", "Blue"],
        brandOrModel: "Toyota",
        distinguishingMarks: ["Blue plastic keychain tag"],
      },
    }),
    found: makeReport({
      type: "found",
      title: "Toyota Car Key Set",
      category: "Keys",
      description: "Black Toyota fob with brass key and small blue key tag found by elevator",
      locationArea: "West Garage",
      locationLandmark: "Elevator lobby",
      eventDate: "2026-12-07T19:00:00.000Z",
      extractedAttributes: {
        colors: ["Black", "Blue"],
        brandOrModel: "Toyota",
        distinguishingMarks: ["Blue tag"],
      },
    }),
  },
  {
    name: "Brown Leather Bifold Wallet (photo missing on lost post)",
    expectedMatch: true,
    lost: makeReport({
      type: "lost",
      title: "Brown Leather Wallet",
      category: "Wallets & Bags",
      description: "Slim brown Fossil leather bifold wallet dropped in campus cafe",
      locationArea: "Student Union Cafe",
      locationLandmark: "Order counter",
      eventDate: "2026-12-09T12:10:00.000Z",
    }),
    found: makeReport({
      type: "found",
      title: "Fossil Brown Leather Wallet",
      category: "Wallets & Bags",
      description: "Brown leather bifold wallet found on cafe chair",
      locationArea: "Student Union",
      locationLandmark: "Cafe seating",
      eventDate: "2026-12-09T13:00:00.000Z",
      extractedAttributes: {
        colors: ["Brown"],
        brandOrModel: "Fossil",
        material: "Leather",
      },
    }),
  },
  {
    name: "Silver Seiko Wristwatch (48h gap)",
    expectedMatch: true,
    lost: makeReport({
      type: "lost",
      title: "Silver Seiko Analog Watch",
      category: "Jewelry & Accessories",
      description: "Stainless steel Seiko wristwatch with dark blue dial",
      locationArea: "Athletics Locker Room",
      locationLandmark: "Bench B",
      eventDate: "2026-12-05T19:00:00.000Z",
      extractedAttributes: {
        colors: ["Silver", "Blue"],
        brandOrModel: "Seiko",
        material: "Stainless steel",
      },
    }),
    found: makeReport({
      type: "found",
      title: "Seiko Stainless Watch",
      category: "Jewelry & Accessories",
      description: "Silver Seiko analog watch with blue face turned in at athletics desk",
      locationArea: "Athletics Center",
      locationLandmark: "Front desk",
      eventDate: "2026-12-07T10:00:00.000Z",
      extractedAttributes: {
        colors: ["Silver", "Navy Blue"],
        brandOrModel: "Seiko",
        material: "Metal",
      },
    }),
  },
  {
    name: "Green Patagonia Fleece Jacket",
    expectedMatch: true,
    lost: makeReport({
      type: "lost",
      title: "Forest Green Patagonia Fleece",
      category: "Clothing",
      description: "Men's medium green Patagonia half-zip fleece pullover",
      locationArea: "Auditorium B",
      locationLandmark: "Back row seat",
      eventDate: "2026-12-08T15:00:00.000Z",
      extractedAttributes: {
        colors: ["Green"],
        brandOrModel: "Patagonia",
        material: "Fleece",
      },
    }),
    found: makeReport({
      type: "found",
      title: "Green Patagonia Pullover Jacket",
      category: "Clothing",
      description: "Dark green Patagonia fleece medium size left in auditorium",
      locationArea: "Auditorium B",
      locationLandmark: "Row 12",
      eventDate: "2026-12-08T17:30:00.000Z",
      extractedAttributes: {
        colors: ["Forest Green"],
        brandOrModel: "Patagonia",
        material: "Fleece",
      },
    }),
  },
  {
    name: "University Student ID & Transit Card Holder",
    expectedMatch: true,
    lost: makeReport({
      type: "lost",
      title: "Student ID Card in Clear Lanyard",
      category: "Documents & IDs",
      description: "University student ID card with metro pass inside clear plastic sleeve",
      locationArea: "Main Quad",
      locationLandmark: "Bus shelter",
      eventDate: "2026-12-09T08:40:00.000Z",
      extractedAttributes: {
        colors: ["Clear", "Blue"],
        material: "Plastic",
      },
    }),
    found: makeReport({
      type: "found",
      title: "Student ID & Transit Card",
      category: "Documents & IDs",
      description: "Found university ID card and transit pass in plastic lanyard sleeve near bus stop",
      locationArea: "Main Quad Bus Stop",
      locationLandmark: "",
      eventDate: "2026-12-09T09:15:00.000Z",
      extractedAttributes: {
        colors: ["Clear"],
        material: "Plastic",
      },
    }),
  },

  // --- 8 TRUE NON-MATCHES (expectedMatch: false) ---
  {
    name: "Same category Electronics, completely different item (Headphones vs Calculator)",
    expectedMatch: false,
    lost: makeReport({
      type: "lost",
      title: "Black Sony Headphones",
      category: "Electronics",
      description: "Wireless over-ear Bluetooth headphones",
      locationArea: "Library",
      locationLandmark: "3rd floor",
      eventDate: "2026-12-09T10:00:00.000Z",
      extractedAttributes: { colors: ["Black"], brandOrModel: "Sony" },
    }),
    found: makeReport({
      type: "found",
      title: "Texas Instruments TI-84 Calculator",
      category: "Electronics",
      description: "Gray graphing calculator with slide cover",
      locationArea: "Math Building",
      locationLandmark: "Room 102",
      eventDate: "2026-12-09T11:00:00.000Z",
      extractedAttributes: { colors: ["Gray"], brandOrModel: "TI-84" },
    }),
  },
  {
    name: "Same location & time, completely different categories (Keys vs Jacket)",
    expectedMatch: false,
    lost: makeReport({
      type: "lost",
      title: "Apartment Keys on Red Lanyard",
      category: "Keys",
      description: "Two silver house keys with red nylon strap",
      locationArea: "Central Station",
      locationLandmark: "Gate 4",
      eventDate: "2026-12-09T15:00:00.000Z",
      extractedAttributes: { colors: ["Red", "Silver"] },
    }),
    found: makeReport({
      type: "found",
      title: "Black Wool Winter Scarf",
      category: "Clothing",
      description: "Soft knitted wool scarf left on bench",
      locationArea: "Central Station",
      locationLandmark: "Gate 4",
      eventDate: "2026-12-09T15:30:00.000Z",
      extractedAttributes: { colors: ["Black"], material: "Wool" },
    }),
  },
  {
    name: "Same category Electronics, mismatched brand & color (Silver MacBook vs Pink Kindle)",
    expectedMatch: false,
    lost: makeReport({
      type: "lost",
      title: "Silver MacBook Air Laptop",
      category: "Electronics",
      description: "13-inch Apple laptop in silver aluminum",
      locationArea: "Science Hall",
      eventDate: "2026-12-01T10:00:00.000Z",
      extractedAttributes: { colors: ["Silver"], brandOrModel: "Apple MacBook" },
    }),
    found: makeReport({
      type: "found",
      title: "Pink Amazon Kindle Paperwhite",
      category: "Electronics",
      description: "Compact e-reader in pink silicone sleeve",
      locationArea: "Dorm Lounge",
      eventDate: "2026-12-09T18:00:00.000Z",
      extractedAttributes: { colors: ["Pink"], brandOrModel: "Amazon Kindle" },
    }),
  },
  {
    name: "Same brand type bag, wrong color, location, and 3-week gap",
    expectedMatch: false,
    lost: makeReport({
      type: "lost",
      title: "Red Nylon Gym Duffel Bag",
      category: "Wallets & Bags",
      description: "Bright red sports duffel bag with white Nike swoosh",
      locationArea: "Soccer Field",
      eventDate: "2026-11-10T10:00:00.000Z",
      extractedAttributes: { colors: ["Red", "White"], brandOrModel: "Nike" },
    }),
    found: makeReport({
      type: "found",
      title: "Black Leather Clutch Purse",
      category: "Wallets & Bags",
      description: "Small evening clutch bag with gold zipper",
      locationArea: "Downtown Theater",
      eventDate: "2026-12-09T22:00:00.000Z",
      extractedAttributes: { colors: ["Black", "Gold"], material: "Leather" },
    }),
  },
  {
    name: "Passport vs Water Bottle",
    expectedMatch: false,
    lost: makeReport({
      type: "lost",
      title: "Blue Travel Passport",
      category: "Documents & IDs",
      description: "Dark blue passport cover in airport shuttle",
      locationArea: "Terminal B",
      eventDate: "2026-12-09T09:00:00.000Z",
      extractedAttributes: { colors: ["Blue"] },
    }),
    found: makeReport({
      type: "found",
      title: "Yellow HydroFlask Water Bottle",
      category: "Other",
      description: "Insulated stainless steel bottle with mountain stickers",
      locationArea: "Gym Studio",
      eventDate: "2026-12-09T11:00:00.000Z",
      extractedAttributes: { colors: ["Yellow"], brandOrModel: "HydroFlask" },
    }),
  },
  {
    name: "Gold Ring vs Sunglasses",
    expectedMatch: false,
    lost: makeReport({
      type: "lost",
      title: "Plain Gold Wedding Band",
      category: "Jewelry & Accessories",
      description: "Thin 18k yellow gold ring",
      locationArea: "Botanical Garden",
      eventDate: "2026-12-02T14:00:00.000Z",
      extractedAttributes: { colors: ["Gold"], material: "Gold" },
    }),
    found: makeReport({
      type: "found",
      title: "Tortoiseshell Ray-Ban Sunglasses",
      category: "Jewelry & Accessories",
      description: "Brown plastic frame sunglasses",
      locationArea: "Campus Bookstore",
      eventDate: "2026-12-09T14:00:00.000Z",
      extractedAttributes: { colors: ["Brown"], brandOrModel: "Ray-Ban" },
    }),
  },
  {
    name: "Found item 10 days BEFORE lost item at different venue",
    expectedMatch: false,
    lost: makeReport({
      type: "lost",
      title: "Black Umbrella",
      category: "Other",
      description: "Compact folding umbrella with wooden handle",
      locationArea: "Medical Building",
      eventDate: "2026-12-09T16:00:00.000Z",
    }),
    found: makeReport({
      type: "found",
      title: "Clear Plastic Poncho",
      category: "Clothing",
      description: "Disposable rain poncho folded neatly",
      locationArea: "Stadium Gate C",
      eventDate: "2026-11-28T16:00:00.000Z",
    }),
  },
  {
    name: "Silver Bike Key vs Black Bluetooth Speaker",
    expectedMatch: false,
    lost: makeReport({
      type: "lost",
      title: "Kryptonite Bike U-Lock Key",
      category: "Keys",
      description: "Small silver bicycle lock key with black cap",
      locationArea: "Bike Rack East",
      eventDate: "2026-12-09T08:00:00.000Z",
      extractedAttributes: { colors: ["Silver"], brandOrModel: "Kryptonite" },
    }),
    found: makeReport({
      type: "found",
      title: "JBL Flip Portable Speaker",
      category: "Electronics",
      description: "Cylindrical black waterproof Bluetooth speaker",
      locationArea: "Quad Lawn",
      eventDate: "2026-12-09T17:00:00.000Z",
      extractedAttributes: { colors: ["Black"], brandOrModel: "JBL Flip" },
    }),
  },
];

let tp = 0;
let fp = 0;
let tn = 0;
let fn = 0;
const posScores = [];
const negScores = [];

console.log("=== Lost & Found Detective — Offline Matching Benchmark ===");
console.log(
  `Weights: ${JSON.stringify(MATCHING_WEIGHTS)} | Candidate Threshold: ${MATCHING_THRESHOLDS.candidateMin}`
);
console.log("");

for (const pair of LABELED_PAIRS) {
  const sub = computeDeterministicSubScores(pair.lost, pair.found);
  const score = computeWeightedScore(sub);
  const predicted = score >= MATCHING_THRESHOLDS.candidateMin;

  if (pair.expectedMatch) posScores.push(score);
  else negScores.push(score);

  if (pair.expectedMatch && predicted) tp += 1;
  else if (!pair.expectedMatch && predicted) fp += 1;
  else if (!pair.expectedMatch && !predicted) tn += 1;
  else fn += 1;

  const verdict = predicted === pair.expectedMatch ? "PASS" : "MISS";
  console.log(
    `[${verdict}] exp=${pair.expectedMatch ? "MATCH" : "NO   "} pred=${
      predicted ? "MATCH" : "NO   "
    } score=${score.toFixed(2)} (v=${sub.visual.toFixed(2)} d=${sub.description.toFixed(
      2
    )} c=${sub.category.toFixed(2)} l=${sub.location.toFixed(2)} t=${sub.time.toFixed(
      2
    )}) | ${pair.name}`
  );
}

const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
const meanPos = posScores.reduce((a, b) => a + b, 0) / posScores.length;
const meanNeg = negScores.reduce((a, b) => a + b, 0) / negScores.length;

console.log("");
console.log(
  `Confusion Matrix: TP=${tp} FP=${fp} TN=${tn} FN=${fn}`
);
console.log(
  `Precision=${(precision * 100).toFixed(1)}% | Recall=${(recall * 100).toFixed(
    1
  )}% | F1=${(f1 * 100).toFixed(1)}%`
);
console.log(
  `Mean Score -> True Matches: ${meanPos.toFixed(3)} | True Non-Matches: ${meanNeg.toFixed(
    3
  )} | Separation Gap: ${(meanPos - meanNeg).toFixed(3)}`
);

if (precision < 0.85 || recall < 0.85) {
  console.error("Benchmark failed threshold: require Precision >= 85% and Recall >= 85%.");
  process.exit(1);
}
