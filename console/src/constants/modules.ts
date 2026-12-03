// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import {
  Activity,
  AlertTriangle,
  AppWindow,
  ArrowLeftRight,
  Boxes,
  Building2,
  CheckCircle2,
  FolderArchive,
  GitBranch,
  Home,
  Inbox,
  LayoutGrid,
  Link2,
  List,
  ListTree,
  Network,
  Plug,
  Settings,
  Table2,
  Users,
  type LucideIcon,
  ScrollText,
} from "lucide-react";

export type PermId =
  | "applications.write"
  | "applications.approve"
  | "trust.write"
  | "trust.approve"
  | "audit.read"
  | "core-reader"
  | "core-writer";

export const MODULE_GROUPS = [
  { id: "home" },
  { id: "apps" },
  { id: "data" },
  { id: "people" },
  { id: "monitoring" },
] as const;

export type ModuleGroupId = (typeof MODULE_GROUPS)[number]["id"];

export interface ModuleDef {
  id: string;
  group: ModuleGroupId;
  icon: LucideIcon;
  perm?: PermId;
  badgeKey?: "pending";
}

export const MODULES = [
  { id: "dashboard", group: "home", icon: Home },
  { id: "queue", group: "home", icon: Inbox, badgeKey: "pending" },
  {
    id: "ecosystem",
    group: "home",
    icon: Boxes,
    perm: "audit.read",
  },
  { id: "apps", group: "apps", icon: AppWindow },
  { id: "connect-map", group: "apps", icon: Network },
  { id: "caps", group: "apps", icon: Plug },
  {
    id: "catalog",
    group: "apps",
    icon: LayoutGrid,
    perm: "core-reader",
  },
  {
    id: "access-requests",
    group: "apps",
    icon: ArrowLeftRight,
    perm: "core-reader",
  },
  { id: "grants", group: "apps", icon: Link2 },
  { id: "records", group: "data", icon: Table2, perm: "audit.read" },
  {
    id: "files",
    group: "data",
    icon: FolderArchive,
    perm: "audit.read",
  },
  {
    id: "lineage",
    group: "data",
    icon: ListTree,
    perm: "audit.read",
  },
  { id: "orgs", group: "people", icon: Building2, perm: "audit.read" },
  { id: "users", group: "people", icon: Users, perm: "audit.read" },
  {
    id: "consents",
    group: "people",
    icon: CheckCircle2,
    perm: "audit.read",
  },
  {
    id: "emergency",
    group: "people",
    icon: AlertTriangle,
    perm: "audit.read",
  },
  { id: "audit", group: "monitoring", icon: ScrollText, perm: "audit.read" },
  { id: "workflows", group: "monitoring", icon: GitBranch },
  { id: "traffic", group: "monitoring", icon: Activity },
  { id: "requests", group: "monitoring", icon: List },
  { id: "settings", group: "monitoring", icon: Settings },
] as const satisfies readonly ModuleDef[];

export type ModuleId = (typeof MODULES)[number]["id"];

export type ScreenId =
  | ModuleId
  | "welcome"
  | "login"
  | "docs"
  | "profile"
  | "platform";

export const MODULE_IDS: ModuleId[] = MODULES.map((module) => module.id);

export const SIDEBAR_ITEM_IDS = [
  "dashboard",
  "queue",
  "ecosystem",
  "apps",
  "connect-map",
  "caps",
  "catalog",
  "access-requests",
  "grants",
  "records",
  "files",
  "lineage",
  "orgs",
  "users",
  "consents",
  "emergency",
  "audit",
  "workflows",
  "settings",
] as const satisfies readonly ModuleId[];

// Traffic and recent requests are tabs of the home page, so the sidebar does not repeat them.

export type SidebarItemId = (typeof SIDEBAR_ITEM_IDS)[number];


export const SYSTEM_SCREEN_IDS: ScreenId[] = ["settings"];

export const DASHBOARD_SCREEN_IDS = [
  "dashboard",
  "traffic",
  "requests",
] as const satisfies readonly ScreenId[];

export function isModuleId(value: string): value is ModuleId {
  return (MODULE_IDS as string[]).includes(value);
}

export function getModule(id: string): ModuleDef | undefined {
  return MODULES.find((module) => module.id === id);
}

export function getModuleGroup(
  id: string
): (typeof MODULE_GROUPS)[number] | undefined {
  return MODULE_GROUPS.find((group) => group.id === id);
}
