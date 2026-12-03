// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// Relationship tree built only from the core directory (/v1/directory/organizations):
// whatever levels the directory returns are drawn, none are invented.
import React, { useEffect, useState } from "react";
import { Boxes, Building2, Server } from "lucide-react";
import type { DirectoryNode, DirectoryTree } from "../../types";
import { ApiError, api } from "../../services/apiClient";
import { useI18n } from "../../locales/i18n";
import { ForbiddenNotice } from "../common/ForbiddenNotice";
import { TRUST_GRAPH_STRINGS } from "./trustGraph.i18n";

const ICON = { platform: Server, organization: Building2, application: Boxes } as const;

function indexNames(node: DirectoryNode, into = new Map<string, string>()): Map<string, string> {
  into.set(node.id, node.name);
  node.children.forEach((child) => indexNames(child, into));
  return into;
}

const Branch: React.FC<{ node: DirectoryNode; kinds: Record<string, string>; empty: string }> = ({ node, kinds, empty }) => {
  const Icon = ICON[node.kind] ?? Boxes;
  return (
    <li>
      <div className="flex items-center gap-2 py-1">
        <Icon className="h-4 w-4 flex-shrink-0 text-[var(--accent)]" aria-hidden="true" />
        <span className="font-medium text-slate-900 dark:text-slate-100">{node.name}</span>
        <span className="rounded-full border border-slate-200 px-2 py-0.5 text-xs text-slate-500 dark:border-slate-700">{kinds[node.kind] ?? node.kind}</span>
      </div>
      {node.children.length > 0 ? (
        <ul className="ml-2 border-l border-slate-200 pl-4 dark:border-slate-700">
          {node.children.map((child) => (
            <Branch key={child.id} node={child} kinds={kinds} empty={empty} />
          ))}
        </ul>
      ) : node.kind === "organization" ? (
        <p className="ml-6 pb-1 text-xs text-slate-500">{empty}</p>
      ) : null}
    </li>
  );
};

export const DirectoryTreeView: React.FC = () => {
  const { language } = useI18n();
  const s = TRUST_GRAPH_STRINGS[language];
  const [tree, setTree] = useState<DirectoryTree | null>(null);
  const [error, setError] = useState<"generic" | "forbidden" | null>(null);

  useEffect(() => {
    let live = true;
    api
      .getDirectoryOrganizations()
      .then((next) => live && setTree(next))
      .catch((failure) => live && setError(failure instanceof ApiError && failure.status === 403 ? "forbidden" : "generic"));
    return () => {
      live = false;
    };
  }, []);

  if (error === "forbidden") return <ForbiddenNotice className="my-6" />;
  if (error) return <p role="alert" className="py-8 text-center text-sm text-rose-700 dark:text-rose-300">{s.treeError}</p>;
  if (!tree) return <div className="h-40 animate-pulse rounded-md bg-slate-100 dark:bg-slate-800" />;

  const names = indexNames(tree.root);
  return (
    <div className="space-y-3">
      <p className="text-base text-slate-600 dark:text-slate-300">{s.treeDesc}</p>
      {tree.root.children.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">{s.treeEmpty}</p>
      ) : (
        <ul aria-label={s.modeTree} className="rounded-md border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-900/40">
          <Branch node={tree.root} kinds={s.treeKind} empty={s.treeNoChildren} />
        </ul>
      )}
      {tree.relations.length > 0 && (
        <div>
          <p className="mb-1 text-sm font-medium text-slate-800 dark:text-slate-100">{s.treeRelations}</p>
          <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-200">
            {tree.relations.map((r, i) => (
              <li key={`${r.from}-${r.to}-${i}`}>
                {names.get(r.from) ?? r.from} → {names.get(r.to) ?? r.to}
                <span className="ml-2 text-slate-500">{r.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {tree.truncated && <p className="text-xs text-slate-500">{s.treeTruncated}</p>}
    </div>
  );
};

export default DirectoryTreeView;
