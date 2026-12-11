import type { CreateReportInput } from "@/services/data-client";

export type DemoPersona = "seeker" | "finder";

export interface DemoIdentity {
  uid: string;
  displayName: string;
  email: string;
}

/** Public demo workspace personas (passwords are never stored or hardcoded). */
export const DEMO_IDENTITIES: Record<DemoPersona, DemoIdentity> = {
  finder: {
    uid: "demo-finder-account",
    displayName: "Demo Finder (Maya)",
    email: "demo.finder@casefile.local",
  },
  seeker: {
    uid: "demo-seeker-account",
    displayName: "Demo Owner (Alex)",
    email: "demo.seeker@casefile.local",
  },
};

export function getDemoIdentity(persona: DemoPersona): DemoIdentity {
  return DEMO_IDENTITIES[persona];
}

/** Short header/greeting label shown when testing both demo personas side by side. */
export function getDemoShortDisplayName(persona?: DemoPersona): string {
  return persona === "seeker" ? "Demo User 2" : "Demo User 1";
}

/** Builds a realistic sample found report payload for interactive demo walkthroughs. */
export function buildSampleFoundCaseInput(
  now = new Date()
): CreateReportInput {
  const twoHoursAgo = new Date(
    now.getTime() - 2 * 60 * 60 * 1000
  ).toISOString();

  return {
    type: "found",
    title: "Navy Waxed Canvas Rucksack with Brass Buckles",
    category: "Wallets & Bags",
    description:
      "Found near the coffee kiosk at Central Station Concourse. Medium navy canvas backpack with tan leather straps and brass clasp.",
    imageUrl: null,
    extractedAttributes: {
      colors: ["Navy Blue", "Tan", "Brass"],
      material: "Waxed Canvas & Leather",
      brandOrModel: "Heritage Daypack",
      distinguishingMarks: ["Brass buckle clasp", "Scuffed bottom corner"],
      summary: "Navy waxed canvas rucksack with tan straps and brass clasp.",
      extractionMode: "manual",
    },
    eventDate: twoHoursAgo,
    locationArea: "Central Station",
    locationLandmark: "Main Concourse Coffee Kiosk",
    clues: [
      {
        promptHint: "Item inside the small front zippered pocket",
        expectedDetail: "Red metro transit card and a silver lip balm",
      },
      {
        promptHint: "Keychain or enamel pin attached to the side loop",
        expectedDetail: "Yellow mountain enamel pin",
      },
    ],
    handoffInstructions:
      "Sample Case Handoff: Pick up at Central Station Security Desk B (Reference #4092).",
  };
}
