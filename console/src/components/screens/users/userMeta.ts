// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import type { DirectoryAccount, DirectoryAccountKind } from "../../../types";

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
  "directory.write": "identity",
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

export const ACCOUNT_KIND_ORDER: DirectoryAccountKind[] = ["admin", "staff", "end-user", "application", "unclassified"];

export function uniqueAccountNames(accounts: readonly DirectoryAccount[], unnamed: string): Map<string, string> {
  const names = accounts.map(account => account.displayName?.trim() || unnamed);
  const counts = new Map<string, number>();
  const prefixes = new Map<string, number>();
  for (const [index, name] of names.entries()) {
    counts.set(name, (counts.get(name) ?? 0) + 1);
    const prefix = accounts[index].subject.slice(0, 8);
    prefixes.set(prefix, (prefixes.get(prefix) ?? 0) + 1);
  }
  return new Map(accounts.map(({ subject }, index) => {
    const name = names[index];
    const prefix = subject.slice(0, 8);
    const reference = prefixes.get(prefix) === 1 ? prefix : subject;
    return [subject, (counts.get(name) ?? 0) > 1 ? `${name} (${reference})` : name];
  }));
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
