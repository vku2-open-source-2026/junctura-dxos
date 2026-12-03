// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import React, { useState } from "react";
import { ArrowRight } from "lucide-react";
import type { ScreenId } from "../../../types";
import { useI18n } from "../../../locales/i18n";
import { Card, CardContent, CardHeader, CardTitle } from "../../common/Card";
import { Button } from "../../common/Button";

const STEP_SCREENS: ScreenId[] = ["apps", "queue", "grants", "audit"];

interface GettingStartedProps {
  onNavigate: (screen: ScreenId) => void;
  /** Start folded to one line (the home page keeps the guide out of the way). */
  folded?: boolean;
}

export const GettingStarted: React.FC<GettingStartedProps> = ({
  onNavigate,
  folded = false,
}) => {
  const { t } = useI18n();
  const today = t.dashboard.today;
  const [open, setOpen] = useState(!folded);

  if (!open) {
    return (
      <div className="flex items-center justify-between gap-3 text-sm text-[var(--muted)]">
        <span>{today.startTitle}</span>
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
          {today.startShow}
        </Button>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{today.startTitle}</CardTitle>
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
          {today.startHide}
        </Button>
      </CardHeader>
      <CardContent>
        <ol className="space-y-3">
          {today.startSteps.map((step, index) => (
            <li
              key={step.title}
              className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="flex items-start gap-3 text-sm text-[var(--text)]">
                <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)]">
                  {index + 1}
                </span>
                {step.title}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigate(STEP_SCREENS[index])}
                rightIcon={
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                }
              >
                {step.action}
              </Button>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
};
