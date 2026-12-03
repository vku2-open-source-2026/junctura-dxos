// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// How the platform is really wired, drawn from live data: the applications registered with the
// core, how many borrow from or lend to others, and the core underneath behind the API gateway.
// The core does not classify applications by layer, so none is placed in one.
import React from "react";
import { ArrowDownUp, Boxes, Server } from "lucide-react";
import type { TrustGraph } from "../../types";
import { useI18n } from "../../locales/i18n";
import { EDGE_COLOR } from "./TrustGraphView";
import { TRUST_GRAPH_STRINGS } from "./trustGraph.i18n";

const STATE_COLOR: Record<string, string> = { active: EDGE_COLOR.active, pending: EDGE_COLOR.pending, suspended: EDGE_COLOR.expired, revoked: EDGE_COLOR.revoked };

export const LayersView: React.FC<{ graph: TrustGraph }> = ({ graph }) => {
  const { language } = useI18n();
  const s = TRUST_GRAPH_STRINGS[language];
  const live = graph.edges.filter((e) => e.state === "active");
  const tiles = graph.nodes.map((node) => ({
    node,
    borrows: new Set(live.filter((e) => e.consumerAppId === node.appId).map((e) => e.providerAppId)).size,
    lends: new Set(live.filter((e) => e.providerAppId === node.appId).map((e) => e.consumerAppId)).size,
  }));
  const linked = new Set(live.flatMap((e) => [e.providerAppId, e.consumerAppId])).size;

  return (
    <div className="space-y-4">
      <p className="text-base text-slate-600 dark:text-slate-300">{s.layersFlow}</p>
      <div className="mx-auto max-w-3xl">
        <section aria-label={s.layersApps} className="rounded-md border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-900 dark:bg-sky-950/30">
          <p className="font-semibold text-slate-900 dark:text-slate-100">{s.layersAppsCount(graph.nodes.length)}</p>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{s.layersWiring(live.length, linked)}</p>
          {tiles.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">{s.empty}</p>
          ) : (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {tiles.map(({ node, borrows, lends }) => (
                <li key={node.appId} className="rounded-md border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex items-center gap-2">
                    <Boxes className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                    <span className="font-medium text-slate-900 dark:text-slate-100">{node.displayName}</span>
                    <span className="ml-auto flex items-center gap-1 text-xs text-slate-500">
                      <span className="h-2 w-2 rounded-full" style={{ background: STATE_COLOR[node.state] ?? EDGE_COLOR.expired }} aria-hidden="true" />
                      {s.appState[node.state] ?? node.state}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{s.layersTileLinks(borrows, lends)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div aria-hidden="true" className="flex items-center justify-center gap-2 py-2 text-xs text-slate-500">
          <ArrowDownUp className="h-4 w-4" />
          {s.layersGatewayCount(graph.nodes.length)}
        </div>
        <section className="rounded-md border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-900 dark:bg-teal-950/30">
          <p className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
            <Server className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            {s.layerCore.name}
          </p>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{s.layerCore.role}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{s.layerCore.owns}</p>
        </section>
      </div>
      <div className="mx-auto max-w-3xl rounded-md border border-slate-200 p-3 dark:border-slate-700">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{s.layersTitle}</h4>
        <ul className="mt-1 space-y-1 text-sm text-slate-600 dark:text-slate-300">
          {s.layers.map((layer) => (
            <li key={layer.name}>
              <span className="font-medium text-slate-800 dark:text-slate-100">{layer.name}</span>: {layer.role}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default LayersView;
