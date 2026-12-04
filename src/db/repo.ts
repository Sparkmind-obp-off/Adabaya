import type { AppUser, Role } from "../auth/rbac";
import { isRole } from "../auth/rbac";
import { newId, today } from "../lib/http";

type UserRow = {
  id: string;
  clerk_user_id: string;
  email: string | null;
  display_name: string;
  role: string;
  status: AppUser["status"];
  consent_at: string | null;
  consent_version: string | null;
};

export function mapUser(row: UserRow): AppUser {
  return {
    id: row.id,
    clerkUserId: row.clerk_user_id,
    email: row.email,
    displayName: row.display_name,
    role: isRole(row.role) ? row.role : "learner",
    status: row.status,
    consentAt: row.consent_at,
    consentVersion: row.consent_version,
  };
}

export async function findUserByClerkId(db: D1Database, clerkUserId: string): Promise<AppUser | null> {
  const row = await db.prepare("SELECT * FROM users WHERE clerk_user_id = ?").bind(clerkUserId).first<UserRow>();
  return row ? mapUser(row) : null;
}

export async function findUserById(db: D1Database, id: string): Promise<AppUser | null> {
  const row = await db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<UserRow>();
  return row ? mapUser(row) : null;
}

export async function insertUser(
  db: D1Database,
  input: { clerkUserId: string; email: string | null; displayName: string; role: Role },
): Promise<AppUser> {
  const id = newId("usr");
  // INSERT OR IGNORE protects against two concurrent first requests for the same identity.
  await db
    .prepare("INSERT OR IGNORE INTO users (id, clerk_user_id, email, display_name, role) VALUES (?, ?, ?, ?, ?)")
    .bind(id, input.clerkUserId, input.email, input.displayName, input.role)
    .run();
  const user = await findUserByClerkId(db, input.clerkUserId);
  if (!user) throw new Error("user_insert_failed");
  return user;
}

/** Append-only audit trail. `detail` must not contain secrets or free-text personal data. */
export async function logEvent(
  db: D1Database,
  e: { actorId?: string | null; type: string; entity?: string; entityId?: string; detail?: Record<string, unknown> },
): Promise<void> {
  await db
    .prepare("INSERT INTO events (id, actor_id, type, entity, entity_id, detail) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(newId("evt"), e.actorId ?? null, e.type, e.entity ?? null, e.entityId ?? null, e.detail ? JSON.stringify(e.detail) : null)
    .run();
}

/**
 * Atomically increments a daily counter if it is below `limit`.
 * Returns false when the limit has been reached (no increment performed).
 */
export async function consumeQuota(db: D1Database, scope: string, limit: number): Promise<boolean> {
  if (limit <= 0) return false;
  const row = await db
    .prepare(
      `INSERT INTO usage_counters (scope, day, count) VALUES (?, ?, 1)
       ON CONFLICT(scope, day) DO UPDATE SET count = count + 1 WHERE count < ?
       RETURNING count`,
    )
    .bind(scope, today(), limit)
    .first<{ count: number }>();
  return !!row;
}

export async function notify(
  db: D1Database,
  userId: string,
  n: { title: string; body?: string; link?: string },
): Promise<void> {
  await db
    .prepare("INSERT INTO notifications (id, user_id, title, body, link) VALUES (?, ?, ?, ?, ?)")
    .bind(newId("ntf"), userId, n.title, n.body ?? "", n.link ?? null)
    .run();
}
