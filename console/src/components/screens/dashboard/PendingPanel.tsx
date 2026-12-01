// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import React from "react";
import { ArrowRight, Inbox } from "lucide-react";
import type { ScreenId } from "../../../types";
import { useI18n } from "../../../locales/i18n";
import { usePendingApprovals } from "../../../services/pendingApprovals";
import { Card, CardContent, CardHeader, CardTitle } from "../../common/Card";
import { Button } from "../../common/Button";
import { EmptyState } from "../../common/EmptyState";
import { LoadingSkeleton } from "../../common/LoadingSkeleton";
import { timeAgo } from "./metrics";

interface PendingPanelProps {
  onNavigate: (screen: ScreenId) => void;
}

export const PendingPanel: React.FC<PendingPanelProps> = ({ onNavigate }) => {
  const { t } = useI18n();
  const today = t.dashboard.today;
  const { items, loading } = usePendingApprovals();

  const visible = items.slice(0, 5);
  const empty = !loading && visible.length === 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{today.pendingTitle}</CardTitle>
        {!empty && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigate("queue")}
            rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            {today.pendingViewAll}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {loading && visible.length === 0 ? (
          <LoadingSkeleton rows={3} />
        ) : empty ? (
          <EmptyState
            title={today.pendingEmptyTitle}
            description={today.pendingEmptyDesc}
            actionLabel={today.pendingEmptyAction}
            onAction={() => onNavigate("apps")}
            icon={<Inbox className="h-6 w-6" aria-hidden="true" />}
          />
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {visible.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="min-w-0 text-sm text-[var(--text)]">
                  {item.kind === "application"
                    ? today.pendingApp.replace("{name}", item.displayName)
                    : today.pendingGrant}
                </span>
                <span className="whitespace-nowrap text-xs text-[var(--muted)]">
                  {timeAgo(item.createdAt, Date.now(), today)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
};
