// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// Loads the trust graph through the API client and renders TrustGraphView.
import React, { useCallback, useEffect, useState } from "react";
import type { TrustGraph, TrustGraphEdge } from "../../types";
import { ApiError, api } from "../../services/apiClient";
import { useI18n } from "../../locales/i18n";
import { ForbiddenNotice } from "../common/ForbiddenNotice";
import { TrustGraphView } from "./TrustGraphView";
import { WhoBorrowsView } from "./WhoBorrowsView";
import { LayersView } from "./LayersView";
import { TRUST_GRAPH_STRINGS } from "./trustGraph.i18n";

export const TrustGraphCard: React.FC<{ canRevoke?: boolean; onChanged?: () => void }> = ({ canRevoke = false, onChanged }) => {
  const { language } = useI18n();
  const s = TRUST_GRAPH_STRINGS[language];
  const [graph, setGraph] = useState<TrustGraph | null>(null);
  const [failed, setFailed] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [mode, setMode] = useState<"map" | "borrow" | "layers">("map");

  const load = useCallback(async () => {
    try {
      setGraph(await api.getTrustGraph());
      setFailed(false);
      setForbidden(false);
    } catch (failure) {
      const isForbidden = failure instanceof ApiError && failure.status === 403;
      setGraph(null);
      setForbidden(isForbidden);
      setFailed(!isForbidden);
    }
  }, []);

  useEffect(() => {
    void load();
    return api.subscribe(() => void load());
  }, [load]);

  const revoke = async (edge: TrustGraphEdge, reason: string) => {
    await api.revokeTrustGrant(edge, reason);
    await load();
    onChanged?.();
  };

  return (
    <section className="rounded-md border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900/40">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{s.title}</h3>
        <div role="group" aria-label={s.modeLabel} className="flex gap-1">
          {(["map", "borrow", "layers"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
              className={`rounded-full border px-3 py-1 text-sm ${mode === m
                ? "border-slate-800 bg-slate-800 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"}`}>
              {m === "map" ? s.modeMap : m === "borrow" ? s.modeBorrow : s.modeLayers}
            </button>
          ))}
        </div>
      </div>
      {forbidden ? (
        <ForbiddenNotice className="my-6" />
      ) : failed ? (
        <p role="alert" className="py-8 text-center text-sm text-rose-700 dark:text-rose-300">
          {language === "vi" ? "Chưa tải được sơ đồ. Thử lại sau." : "Could not load the map. Try again later."}
        </p>
      ) : graph && mode === "borrow" ? (
        <WhoBorrowsView graph={graph} />
      ) : graph && mode === "layers" ? (
        <LayersView graph={graph} />
      ) : graph ? (
        <TrustGraphView
          graph={graph}
          canRevoke={canRevoke && graph.readOnly !== true}
          onRevoke={revoke}
        />
      ) : (
        <div className="h-72 animate-pulse rounded-md bg-slate-100 dark:bg-slate-800" />
      )}
    </section>
  );
};

export default TrustGraphCard;
