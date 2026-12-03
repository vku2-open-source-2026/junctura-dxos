// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// Who talks to whom, read as a tree: providing application → function → applications using it.
import React from "react";
import { Boxes, Plug } from "lucide-react";
import type { TrustGraph, TrustGraphEdge, TrustGrantState } from "../../types";
import { useI18n } from "../../locales/i18n";
import { EDGE_COLOR } from "./TrustGraphView";
import { TRUST_GRAPH_STRINGS } from "./trustGraph.i18n";

const RANK: Record<TrustGrantState, number> = { active: 0, pending: 1, expired: 2, revoked: 3 };

export const FunctionTreeView: React.FC<{ graph: TrustGraph }> = ({ graph }) => {
  const { language } = useI18n();
  const s = TRUST_GRAPH_STRINGS[language];
  const name = (id: string) => graph.nodes.find((n) => n.appId === id)?.displayName ?? "—";
  const providers = graph.nodes
    .filter((n) => graph.edges.some((e) => e.providerAppId === n.appId))
    .map((n) => {
      const edges = graph.edges.filter((e) => e.providerAppId === n.appId);
      const byFunction = new Map<string, TrustGraphEdge[]>();
      for (const e of edges) byFunction.set(e.capabilityId, [...(byFunction.get(e.capabilityId) ?? []), e]);
      return { node: n, functions: [...byFunction.values()].map((list) => list.sort((a, b) => RANK[a.state] - RANK[b.state])) };
    });
  const idle = graph.nodes.filter((n) => !graph.edges.some((e) => e.providerAppId === n.appId || e.consumerAppId === n.appId));

  if (providers.length === 0 && idle.length === 0) return <p className="py-10 text-center text-sm text-slate-500">{s.empty}</p>;
  return (
    <div className="space-y-3">
      <p className="text-base text-slate-600 dark:text-slate-300">{s.fnDesc} {s.nameNote}</p>
      {providers.length === 0 && <p className="text-sm text-slate-500">{s.fnNoEdges}</p>}
      <ul className="space-y-3 rounded-md border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-900/40">
        {providers.map(({ node, functions }) => (
          <li key={node.appId}>
            <div className="flex items-center gap-2 py-1">
              <Boxes className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <span className="font-semibold text-slate-900 dark:text-slate-100">{node.displayName}</span>
              <span className="text-xs text-slate-500">{s.fnProvides(functions.length)}</span>
            </div>
            <ul className="ml-2 border-l border-slate-200 pl-4 dark:border-slate-700">
              {functions.map((list) => (
                <li key={list[0].capabilityId} className="py-1">
                  <div className="flex items-center gap-2">
                    <Plug className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    <span className="text-slate-800 dark:text-slate-100">{list[0].title ?? "—"}</span>
                  </div>
                  <ul className="ml-2 border-l border-slate-200 pl-4 dark:border-slate-700">
                    {list.map((e) => (
                      <li key={e.grantId} className="flex items-center gap-2 py-0.5 text-sm text-slate-700 dark:text-slate-200">
                        <span className="h-2 w-2 rounded-full" style={{ background: EDGE_COLOR[e.state] }} aria-hidden="true" />
                        {name(e.consumerAppId)}
                        <span className="text-xs text-slate-500">{s.state[e.state]}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {idle.length > 0 && (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          <span className="font-medium">{s.fnIdle}: </span>
          {idle.map((n) => n.displayName).join(", ")}
        </p>
      )}
    </div>
  );
};

export default FunctionTreeView;
