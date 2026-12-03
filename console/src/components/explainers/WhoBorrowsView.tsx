// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// "Who borrows what", in plain words and by application name: one card per application listing
// what it borrows from which other application, and how many applications borrow from it.
import React from "react";
import { Boxes } from "lucide-react";
import type { TrustGraph, TrustGraphEdge, TrustGrantState } from "../../types";
import { useI18n } from "../../locales/i18n";
import { EDGE_COLOR } from "./TrustGraphView";
import { TRUST_GRAPH_STRINGS } from "./trustGraph.i18n";

const RANK: Record<TrustGrantState, number> = { active: 0, pending: 1, expired: 2, revoked: 3 };

export const WhoBorrowsView: React.FC<{ graph: TrustGraph }> = ({ graph }) => {
  const { language } = useI18n();
  const s = TRUST_GRAPH_STRINGS[language];
  const name = (id: string) => graph.nodes.find((n) => n.appId === id)?.displayName ?? "—";
  const cards = graph.nodes
    .map((node) => ({
      node,
      borrows: graph.edges
        .filter((e) => e.consumerAppId === node.appId)
        .sort((a: TrustGraphEdge, b: TrustGraphEdge) => RANK[a.state] - RANK[b.state] || name(a.providerAppId).localeCompare(name(b.providerAppId))),
      lenders: new Set(graph.edges.filter((e) => e.providerAppId === node.appId && e.state === "active").map((e) => e.consumerAppId)).size,
    }))
    .sort((a, b) => b.borrows.length - a.borrows.length);

  if (cards.length === 0) return <p className="py-10 text-center text-sm text-slate-500">{s.empty}</p>;
  return (
    <div className="space-y-3">
      <p className="text-base text-slate-600 dark:text-slate-300">{s.borrowDesc} {s.nameNote}</p>
      <ul className="grid gap-3 md:grid-cols-2">
        {cards.map(({ node, borrows, lenders }) => (
          <li key={node.appId} className="rounded-md border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-900/40">
            <div className="flex items-center gap-2">
              <Boxes className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <span className="font-semibold text-slate-900 dark:text-slate-100">{node.displayName}</span>
              {lenders > 0 && <span className="ml-auto text-xs text-slate-500">{s.borrowLends(lenders)}</span>}
            </div>
            {borrows.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">{s.borrowNothing}</p>
            ) : (
              <ul className="mt-2 space-y-1.5 border-l border-slate-200 pl-3 dark:border-slate-700">
                {borrows.map((e) => (
                  <li key={e.grantId} className="text-sm text-slate-700 dark:text-slate-200">
                    <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: EDGE_COLOR[e.state] }} aria-hidden="true" />
                    {s.borrowsWord} <span className="font-medium text-slate-900 dark:text-slate-100">{e.title ?? "—"}</span> {s.ofWord}{" "}
                    <span className="font-medium text-slate-900 dark:text-slate-100">{name(e.providerAppId)}</span>
                    <span className="ml-2 text-xs text-slate-500">{s.state[e.state]}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default WhoBorrowsView;
