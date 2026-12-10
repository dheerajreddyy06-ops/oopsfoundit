"use client";

/**
 * Unified client data barrel for Oops! Found It.
 * Modules are split by domain so each layer stays small and easy to follow:
 *   - shared.ts:       Auth headers, uploads, image analysis, notifications
 *   - reports.ts:      Report creation, paginated catalog, dashboard & AI matching
 *   - verification.ts: Match bundles, ownership checks, decisions & recovery
 */

export {
  type CallerSession,
  analyzeUploadedImage,
  getUnreadNotificationCount,
  markNotificationsRead,
  uploadImageFile,
  upsertUserProfile,
} from "./data-client/shared";

export {
  type CreateReportInput,
  claimFoundReportDirectly,
  createReportAndRunMatching,
  getUserDashboardData,
  listPublicReports,
  listPublicReportsPage,
  runMatchScanForReport,
} from "./data-client/reports";

export {
  getMatchBundle,
  markMatchAsRecovered,
  requestOwnershipVerification,
  submitFinderDecision,
  submitVerificationAnswers,
} from "./data-client/verification";
