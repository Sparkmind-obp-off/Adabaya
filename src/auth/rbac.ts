/**
 * ADABAYA application authorization. Clerk proves identity; roles live in D1 and are
 * never accepted from the browser.
 */
export const ROLES = ["learner", "educator", "reviewer", "operator", "administrator"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "learn:self",
  "content:read_all",
  "content:draft",
  "content:review",
  "progress:cohort",
  "escalation:handle",
  "ops:read",
  "approval:decide_ops",
  "contact:read",
  "users:manage",
  "programs:manage",
  "cohorts:manage",
  "agent:learner_support",
  "agent:learning_ops",
  "agent:content_ops",
  "agent:research",
  "agent:institution_ops",
  "agent:growth",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  learner: ["learn:self", "agent:learner_support"],
  educator: [
    "learn:self",
    "agent:learner_support",
    "content:read_all",
    "content:draft",
    "progress:cohort",
    "escalation:handle",
    "agent:learning_ops",
    "agent:content_ops",
    "agent:research",
  ],
  reviewer: [
    "learn:self",
    "agent:learner_support",
    "content:read_all",
    "content:review",
    "escalation:handle",
    "agent:research",
  ],
  operator: [
    "learn:self",
    "agent:learner_support",
    "ops:read",
    "approval:decide_ops",
    "contact:read",
    "agent:institution_ops",
    "agent:growth",
    "agent:research",
  ],
  administrator: PERMISSIONS,
};

export type AppUser = {
  id: string;
  clerkUserId: string;
  email: string | null;
  displayName: string;
  role: Role;
  status: "active" | "suspended" | "deleted";
  consentAt: string | null;
  consentVersion: string | null;
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function permissionsFor(role: Role): Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}

export function can(user: Pick<AppUser, "role" | "status"> | null | undefined, permission: Permission): boolean {
  if (!user || user.status !== "active") return false;
  return ROLE_PERMISSIONS[user.role].includes(permission);
}
