/**
 * @module components/tutorial/tutorialData
 * Shared plain-English tutorial steps rendered by both the first-visit
 * welcome modal and `/tutorial`, explaining the unified 2+ question workflow
 * without requiring account or role switching.
 */

export const SELF_TEST_STEPS = [
  {
    step: "Step A",
    title: "Post as Demo 1 (Lost or Found)",
    body: "Click Demo 1 in the top bar and post either a Lost item or a Found item (with 2+ secret verification questions). Every posted item appears once cleanly.",
  },
  {
    step: "Step B",
    title: "Switch to Demo 2 & click I found this or This is mine",
    body: "Tap Demo 2 in the top bar, open Browse (newest listed first): on a Lost post click I found this to submit found details + 2+ encrypted questions right in that popup (no duplicate listing!), or on a Found post click This is mine.",
  },
  {
    step: "Step C",
    title: "Check alert as Demo 1, answer, confirm & recover",
    body: "Switch back to Demo 1 to check your Bell notification, answer the 2+ questions approximately, then confirm ownership (no automatic approval) and click Mark returned to auto-delete the listing.",
  },
] as const;

export const FINDER_REAL_STEPS = [
  {
    step: "1",
    title: "Found an un-listed item OR spotted a Lost post",
    body: "Either post directly in Report item → I found an item, or click I found this right on someone's Lost post in Browse so no duplicate card is added.",
  },
  {
    step: "2",
    title: "Add 2 or more secret questions",
    body: "Enter at least 2 private security questions and expected answers (up to 5). Expected answers stay AES-256-GCM encrypted and hidden.",
  },
  {
    step: "3",
    title: "Owner is notified automatically",
    body: "When replying I found this on a Lost report, the owner who reported it lost receives an immediate alert linking straight to your verification questions.",
  },
  {
    step: "4",
    title: "Review approximate answers & confirm",
    body: "Inspect the owner's answers + AI score and click Confirm owner & share pickup info (no automatic approval).",
  },
] as const;

export const OWNER_REAL_STEPS = [
  {
    step: "1",
    title: "Register what you lost (listed once)",
    body: "Post your lost item once in Report item → I lost an item or Detective Chat, or browse Found posts (newest first).",
  },
  {
    step: "2",
    title: "Wait for alert or click \"This is mine\"",
    body: "When someone taps I found this on your Lost item, your Alerts bell notifies you—or click This is mine on any Found post.",
  },
  {
    step: "3",
    title: "Answer the 2+ questions approximately",
    body: "Reply to each question in your own words. Exact spelling is not needed—close descriptions, colors, and minor typos are understood.",
  },
  {
    step: "4",
    title: "Unlock pickup & clear automatically",
    body: "Once confirmed, pickup details unlock. After handover, click Mark returned to clear the listing automatically.",
  },
] as const;

export const TUTORIAL_STORAGE_KEY = "ofi_welcome_tutorial_seen_v3";
