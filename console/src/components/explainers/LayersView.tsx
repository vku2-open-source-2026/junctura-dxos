// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// The three layers and how they talk, drawn as an explanation (the core does not classify
// applications by layer), followed by the applications really plugged into the core.
import React from "react";
import { ArrowDownUp } from "lucide-react";
import { useI18n } from "../../locales/i18n";
import { DirectoryTreeView } from "./DirectoryTreeView";
import { TRUST_GRAPH_STRINGS } from "./trustGraph.i18n";

const TONES = [
  "border-teal-200 bg-teal-50/70 dark:border-teal-900 dark:bg-teal-950/30",
  "border-sky-200 bg-sky-50/70 dark:border-sky-900 dark:bg-sky-950/30",
  "border-slate-300 bg-slate-100/80 dark:border-slate-600 dark:bg-slate-800/50",
];

export const LayersView: React.FC = () => {
  const { language } = useI18n();
  const s = TRUST_GRAPH_STRINGS[language];
  return (
    <div className="space-y-4">
      <p className="text-base text-slate-600 dark:text-slate-300">{s.layersFlow}</p>
      <ol aria-label={s.layersTitle} className="mx-auto max-w-3xl space-y-1">
        {s.layers.map((layer, i) => (
          <React.Fragment key={layer.name}>
            <li className={`rounded-md border p-4 ${TONES[i]}`}>
              <p className="font-semibold text-slate-900 dark:text-slate-100">{layer.name}</p>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{layer.role}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{layer.owns}</p>
            </li>
            {i < s.layers.length - 1 && (
              <li aria-hidden="true" className="flex items-center justify-center gap-2 py-1 text-xs text-slate-500">
                <ArrowDownUp className="h-4 w-4" />
                {s.layersGateway}
              </li>
            )}
          </React.Fragment>
        ))}
      </ol>
      <div>
        <h4 className="mb-2 text-base font-semibold text-slate-900 dark:text-slate-100">{s.layersApps}</h4>
        <DirectoryTreeView />
      </div>
    </div>
  );
};

export default LayersView;
