// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import type { DirectoryPrincipal } from "../../../types";

export type PermissionGroup =
  | "applications"
  | "sharing"
  | "audit"
  | "data"
  | "identity"
  | "system"
  | "other";

const PERMISSION_GROUPS: Record<string, PermissionGroup> = {
  "applications.write": "applications",
  "applications.approve": "applications",
  "trust.write": "sharing",
  "trust.approve": "sharing",
  "audit.read": "audit",
  "core-reader": "data",
  "core-writer": "data",
  "identity.admin": "identity",
  "system.admin": "system",
};

export const PERMISSION_GROUP_ORDER: PermissionGroup[] = [
  "applications",
  "sharing",
  "audit",
  "data",
  "identity",
  "system",
  "other",
];

export function permissionGroup(permission: string): PermissionGroup {
  return PERMISSION_GROUPS[permission] ?? "other";
}

export function displayNameOf(
  principal: DirectoryPrincipal,
  unnamed: string
): string {
  return principal.displayName?.trim() || unnamed;
}

export interface NameLabels {
  unnamed: string;
  server: string;
  approver: string;
  directory: string;
  portalStaff: string;
  apps: string; // "{n} ứng dụng"
}

/**
 * The account's own display name, else a name derived from where the Core says it comes from:
 * the applications it owns, the approval permission it holds, the directory permission or the
 * portal client it signs in through. `portalIndex` numbers portal accounts stably.
 */
export function accountNameOf(
  principal: DirectoryPrincipal,
  ownedApps: readonly string[],
  portalIndex: number,
  labels: NameLabels
): string {
  const own = principal.displayName?.trim();
  if (own) return own;
  if (ownedApps.length > 0) {
    const what = ownedApps.length <= 2 ? ownedApps.join(", ") : labels.apps.replace("{n}", String(ownedApps.length));
    return `${labels.server} · ${what}`;
  }
  if (principal.permissions.includes("trust.approve") || principal.permissions.includes("applications.approve")) return labels.approver;
  if (principal.permissions.includes("directory.write")) return labels.directory;
  if (principal.managementClient.endsWith("-web")) return `${labels.portalStaff} ${portalIndex}`;
  return labels.unnamed;
}

/** The key that identifies one account row: the same subject can sign in through several clients. */
export const accountKeyOf = (principal: DirectoryPrincipal): string => `${principal.subject}:${principal.managementClient}`;

/**
 * Names for a list of accounts. When two accounts would show the same name, each of them gets the
 * client it signs in through and the start of its subject, which the Core records for every account,
 * so a person can tell them apart without anything being invented.
 */
export function uniqueAccountNames(
  principals: readonly DirectoryPrincipal[],
  nameOf: (principal: DirectoryPrincipal) => string
): Map<string, string> {
  const names = principals.map((principal) => nameOf(principal));
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  const result = new Map<string, string>();
  principals.forEach((principal, index) => {
    const name = names[index];
    result.set(
      accountKeyOf(principal),
      (counts.get(name) ?? 0) > 1 ? `${name} (${principal.managementClient} · ${principal.subject.slice(0, 8)})` : name
    );
  });
  return result;
}

export type AccountRole = "admin" | "application" | "portalStaff" | "approver" | "directory" | "viewer" | "other";

export const ACCOUNT_ROLE_ORDER: AccountRole[] = ["admin", "application", "portalStaff", "approver", "directory", "viewer", "other"];

/**
 * The account's role, read from what the Core actually records: its type, whether it owns
 * applications, and the permissions it holds. Nothing is invented: an account whose permissions
 * say nothing falls to "other".
 */
export function accountRoleOf(principal: DirectoryPrincipal, ownsApps: boolean): AccountRole {
  if (principal.kind === "admin") return "admin";
  if (principal.kind === "application" || ownsApps) return "application";
  const perms = principal.permissions;
  if (perms.some((p) => p.endsWith(".approve"))) return "approver";
  if (perms.includes("directory.write")) return "directory";
  if (perms.some((p) => /\.(write|register|publish)$/.test(p))) return "application";
  if (principal.managementClient.endsWith("-web")) return "portalStaff";
  if (perms.length > 0 && perms.every((p) => p.endsWith(".read"))) return "viewer";
  return "other";
}

export interface AppRef {
  displayName: string;
  oauthClientId: string;
  state: string;
}

/**
 * The applications an account is for: those it owns (application.ownerSubject), else, for a
 * portal sign-in client such as "health-portal-web", the applications whose client id starts with
 * the same name ("health-portal-").
 */
export function appsOfAccount(principal: DirectoryPrincipal, owned: readonly string[], apps: readonly AppRef[]): string[] {
  if (owned.length > 0) return [...owned];
  if (!principal.managementClient.endsWith("-web")) return [];
  const prefix = `${principal.managementClient.slice(0, -4)}-`;
  return apps.filter((a) => a.state !== "revoked" && (a.oauthClientId ?? "").startsWith(prefix)).map((a) => a.displayName).sort();
}

export function organizationOf(
  principal: DirectoryPrincipal,
  fallback: string
): string {
  return principal.organization?.trim() || fallback;
}

export function groupPermissions(
  permissions: string[]
): Array<{ group: PermissionGroup; permissions: string[] }> {
  const groups = new Map<PermissionGroup, string[]>();
  for (const permission of permissions) {
    const group = permissionGroup(permission);
    const list = groups.get(group) ?? [];
    list.push(permission);
    groups.set(group, list);
  }
  return PERMISSION_GROUP_ORDER.filter((group) => groups.has(group)).map(
    (group) => ({ group, permissions: groups.get(group) ?? [] })
  );
}
