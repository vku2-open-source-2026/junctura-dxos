// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import React from "react";
import { useSession } from "../../../services/session";
import { useI18n } from "../../../locales/i18n";
import { usePlatformServices } from "../../../services/platformStatus";
import { StatusIndicator, type StatusType } from "../../common/StatusIndicator";

const STATUS_TYPES: Record<string, StatusType> = {
  ready: "ready",
  degraded: "warning",
  error: "error",
  unknown: "unknown",
};

export const StatusLine: React.FC = () => {
  const { t } = useI18n();
  const today = t.dashboard.today;
  const { user } = useSession();
  const { aggregate } = usePlatformServices();

  const greeting = user?.name
    ? today.greeting.replace("{name}", user.name)
    : today.greetingAnon;

  const statusText = {
    ready: today.statusReady,
    degraded: today.statusDegraded,
    error: today.statusError,
    unknown: today.statusUnknown,
  }[aggregate];

  return (
    <section
      aria-label={greeting}
      className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
    >
      <h2 className="text-xl font-semibold tracking-tight text-[var(--text)]">
        {greeting}
      </h2>
      <p className="flex items-center gap-2 text-sm text-[var(--muted)]">
        <StatusIndicator
          status={STATUS_TYPES[aggregate] ?? "unknown"}
          label={statusText}
        />
      </p>
    </section>
  );
};
