import fs from "node:fs/promises";
import path from "node:path";
import type {
  ItemReport,
  MatchRecord,
  NotificationItem,
  PrivateVerificationData,
  ReportSecretRecord,
  UserProfile,
} from "@/types";

export interface LocalSandboxDatabase {
  users: Record<string, UserProfile>;
  passwordHashes: Record<string, string>;
  reports: Record<string, ItemReport>;
  reportSecrets: Record<string, ReportSecretRecord>;
  privateVerification: Record<string, PrivateVerificationData>;
  matches: Record<string, MatchRecord>;
  notifications: Record<string, NotificationItem>;
}

const DB_PATH = path.join(process.cwd(), ".local-demo-db.json");

const EMPTY_DB: LocalSandboxDatabase = {
  users: {},
  passwordHashes: {},
  reports: {},
  reportSecrets: {},
  privateVerification: {},
  matches: {},
  notifications: {},
};

let writeQueue: Promise<unknown> = Promise.resolve();

export async function readLocalDb(): Promise<LocalSandboxDatabase> {
  try {
    const raw = await fs.readFile(DB_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalSandboxDatabase>;
    return {
      users: parsed.users || {},
      passwordHashes: parsed.passwordHashes || {},
      reports: parsed.reports || {},
      reportSecrets: parsed.reportSecrets || {},
      privateVerification: parsed.privateVerification || {},
      matches: parsed.matches || {},
      notifications: parsed.notifications || {},
    };
  } catch {
    return structuredClone(EMPTY_DB);
  }
}

export async function updateLocalDb<T>(
  mutator: (db: LocalSandboxDatabase) => T | Promise<T>
): Promise<T> {
  const run = async () => {
    const db = await readLocalDb();
    const result = await mutator(db);
    const tmpPath = `${DB_PATH}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(db, null, 2), "utf8");
    await fs.rename(tmpPath, DB_PATH);
    return result;
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.catch(() => undefined);
  return next;
}
