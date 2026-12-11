"use client";

/**
 * Unified client data barrel for Oops! Found It.
 * Modules are split by domain so each layer stays small and easy to follow:
 *   - shared.ts:       Auth headers, uploads, image analysis, notifications
 *   - queries.ts:      Paginated public catalog & dashboard data loaders
 *   - reports.ts:      Report creation, claim initiation & AI match persistence
 *   - verification.ts: Match bundles, ownership checks, decisions & recovery
 */

export {
  type CallerSession,
  analyzeUploadedImage,
  getUnreadNotificationCount,
  markNotificationsRead,
  uploadImageFile,
  upsertUserProfile,
} from "./shared";

export {
  getUserDashboardData,
  listPublicReports,
  listPublicReportsPage,
} from "./queries";

export {
  type CreateReportInput,
  attachReportPhoto,
  claimFoundReportDirectly,
  createReportAndRunMatching,
  respondFoundToLostReport,
  runMatchScanForReport,
} from "./reports";

export {
  getMatchBundle,
  markMatchAsRecovered,
  requestOwnershipVerification,
  submitFinderDecision,
  submitVerificationAnswers,
} from "./verification";
