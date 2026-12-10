/**
 * @module components/tutorial/tutorialData
 * Shared plain-English tutorial steps rendered by both the first-visit
 * welcome modal and `/tutorial`, keeping both guides in sync without duplication.
 */

export const SELF_TEST_STEPS = [
  {
    step: "Step A",
    title: "Switch to Finder (Maya) & post a found item",
    body: "Click Finder in the top bar, open Report item → I found an item, upload a photo (the box below tells you what is in the image), add 1–3 secret questions + expected answers and pickup info, and submit.",
  },
  {
    step: "Step B",
    title: "Switch to Owner (Alex) & answer approximately",
    body: "Click Owner in the top bar, open Browse (newest listed first), click This is mine on Maya's post, and give an approximate answer—exact word-for-word spelling is not required.",
  },
  {
    step: "Step C",
    title: "Switch back to Finder (Maya) & confirm manually",
    body: "Click Switch to Demo Finder (Maya) (or Finder in the top bar), review Alex's answers + AI score, and click Confirm owner & share pickup info. The website never auto-approves on its own.",
  },
] as const;

export const FINDER_REAL_STEPS = [
  {
    step: "1",
    title: "Post what you found",
    body: "Open Report item → I found an item and upload a photo. A box directly underneath the picture shows what the image contains (object, brand, and colors).",
  },
  {
    step: "2",
    title: "Write secret questions only the owner knows",
    body: "Add 1 to 3 private security questions and expected answers (e.g. \"What sticker is inside?\" → \"Blue star\"). Expected answers stay encrypted and hidden from the public.",
  },
  {
    step: "3",
    title: "Add private pickup instructions",
    body: "Write where the genuine owner can meet or collect the item. Nobody sees these details until you approve them.",
  },
  {
    step: "4",
    title: "Check answers & confirm manually",
    body: "When an owner claims it and answers, open Dashboard → Matches, read their approximate answer + AI score, and click Confirm owner & share pickup info (no auto-approval).",
  },
] as const;

export const OWNER_REAL_STEPS = [
  {
    step: "1",
    title: "Browse found items (or log a lost report)",
    body: "Open Browse—the newest listings always appear at the top with exact listing times. You can also post on Report item → I lost an item so AI watches for matches.",
  },
  {
    step: "2",
    title: "Click \"This is mine\"",
    body: "When you spot your item on Browse, click This is mine and enter a short note about where and roughly when you lost it.",
  },
  {
    step: "3",
    title: "Give an approximate answer",
    body: "Answer the finder's security questions on the match page. Exact wording is not needed—close descriptions, colors, synonyms, and minor typos are understood.",
  },
  {
    step: "4",
    title: "Wait for finder confirmation & collect safely",
    body: "Once the human finder reviews and clicks Confirm, your Pickup Pass unlocks with handover details. After pickup, click Mark returned.",
  },
] as const;

export const TUTORIAL_STORAGE_KEY = "ofi_welcome_tutorial_seen_v1";
