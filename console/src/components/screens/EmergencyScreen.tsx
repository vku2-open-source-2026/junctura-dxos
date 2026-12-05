// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert } from "lucide-react";
import type { ExceptionalAccessDecision, ExceptionalAccessTask } from "../../types";
import { ApiError, api } from "../../services/apiClient";
import { useI18n } from "../../locales/i18n";
import { useSession } from "../../services/session";
import { PageHeader } from "../layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "../common/Card";
import { Badge, type BadgeVariant } from "../common/Badge";
import { Button } from "../common/Button";
import { ConfirmationDialog } from "../common/ConfirmationDialog";
import { EmptyState } from "../common/EmptyState";
import { ErrorState } from "../common/ErrorState";
import { LoadingSkeleton } from "../common/LoadingSkeleton";
import { PermissionDenied } from "../common/PermissionDenied";
import { SearchFilterBar } from "../common/SearchFilterBar";
import { StatCard } from "../common/StatCard";
import { useToast } from "../common/Toast";

type StateFilter = ExceptionalAccessTask["state"] | "all";

const STATE_VARIANT: Record<ExceptionalAccessTask["state"], BadgeVariant> = {
  pending: "warning",
  valid: "teal",
  invalid: "destructive",
};

const REVIEW_REASON_MAX_LENGTH = 500;

const selectClass =
  "px-2.5 py-1.5 text-sm rounded-md border border-slate-200 dark:border-[#243843] bg-white dark:bg-[#13242D] text-stone-ink dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#176B80] dark:focus:ring-[var(--accent)]";

export const EmergencyScreen: React.FC = () => {
  const { t, language } = useI18n();
  const e = t.emergency;
  const { can } = useSession();
  const canRead = can("audit.read");
  const { showToast } = useToast();

  const [accesses, setAccesses] = useState<ExceptionalAccessTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<StateFilter>("all");
  const [reviewTarget, setReviewTarget] = useState<ExceptionalAccessTask | null>(null);
  const [decision, setDecision] = useState<ExceptionalAccessDecision | "">("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<number | null>(null);

  const numberLocale = language === "vi" ? "vi-VN" : "en-GB";
  const stateLabel = {
    pending: e.statePending,
    valid: e.stateValid,
    invalid: e.stateViolation,
  };

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    setForbidden(false);
    try {
      setAccesses(await api.getExceptionalAccesses());
    } catch (failure) {
      setAccesses([]);
      setForbidden(failure instanceof ApiError && failure.status === 403);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (canRead) void load();
  }, [canRead, load]);

  const openReview = (access: ExceptionalAccessTask) => {
    setDecision("");
    setReason("");
    setReviewError(null);
    setReviewTarget(access);
  };
  const closeReview = useCallback(() => setReviewTarget(null), []);

  const confirmReview = async () => {
    const trimmedReason = reason.trim();
    if (!reviewTarget || !decision || !trimmedReason || submitting) return;
    setSubmitting(true);
    setReviewError(null);
    try {
      const result = await api.reviewExceptionalAccess(reviewTarget.executionId, {
        decision,
        reason: trimmedReason,
      });
      setAccesses((previous) => previous.map((access) =>
        access.executionId === result.executionId
          ? { ...access, state: result.state, reviewedAt: result.reviewedAt, reason: trimmedReason }
          : access
      ));
      closeReview();
      showToast(e.reviewedToast);
    } catch (failure) {
      const status = failure instanceof ApiError ? failure.status : 0;
      setReviewError(status);
      if (status === 409) void load();
    } finally {
      setSubmitting(false);
    }
  };

  const counts = useMemo(
    () => ({
      pending: accesses.filter((item) => item.state === "pending").length,
      valid: accesses.filter((item) => item.state === "valid").length,
      invalid: accesses.filter((item) => item.state === "invalid").length,
    }),
    [accesses]
  );

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return accesses
      .filter((access) => {
        if (stateFilter !== "all" && access.state !== stateFilter) return false;
        if (!needle) return true;
        return [
          access.actor,
          access.subjectId,
          access.capabilityId,
          access.justification,
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      })
      .sort((left, right) => {
        const pendingFirst = Number(right.state === "pending") - Number(left.state === "pending");
        return pendingFirst || Date.parse(right.accessedAt) - Date.parse(left.accessedAt);
      });
  }, [accesses, query, stateFilter]);

  if (!canRead) {
    return <PermissionDenied actionName={e.title} requiredRole="audit.read" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={e.title}
        subtitle={e.subtitle}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void load()}
            isLoading={loading}
            disabled={reviewTarget !== null}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            {t.common.refresh}
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          title={e.pendingCount}
          value={counts.pending}
          icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
        />
        <StatCard
          title={e.validCount}
          value={counts.valid}
          icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
        />
        <StatCard
          title={e.violationCount}
          value={counts.invalid}
          icon={<ShieldAlert className="h-4 w-4" aria-hidden="true" />}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{e.listTitle}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="border-b border-slate-100 px-5 py-4 dark:border-[#243843]/70">
            <SearchFilterBar
              searchQuery={query}
              onSearchChange={setQuery}
              placeholder={e.searchPlaceholder}
              filterComponent={
                <select
                  aria-label={e.colState}
                  value={stateFilter}
                  onChange={(event) =>
                    setStateFilter(event.target.value as StateFilter)
                  }
                  className={selectClass}
                >
                  <option value="all">{e.allStates}</option>
                  <option value="pending">{e.statePending}</option>
                  <option value="valid">{e.stateValid}</option>
                  <option value="invalid">{e.stateViolation}</option>
                </select>
              }
            />
          </div>

          {loadError ? (
            <div className="p-5">
              {forbidden ? (
                <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
                  {e.permissionHint}
                </p>
              ) : (
                <ErrorState
                  message={t.common.error}
                  onRetry={() => void load()}
                />
              )}
            </div>
          ) : loading ? (
            <div className="p-5">
              <LoadingSkeleton rows={4} />
            </div>
          ) : visible.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title={e.emptyTitle}
                description={accesses.length === 0 ? e.emptyDesc : e.noMatches}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600 dark:text-slate-300">
                <caption className="sr-only">{e.tableCaption}</caption>
                <thead className="border-b border-slate-200/80 bg-slate-50 text-sm font-semibold uppercase text-slate-500 dark:border-[#243843] dark:bg-[#1B303B]/40 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3">{e.colTime}</th>
                    <th className="px-5 py-3">{e.colRequester}</th>
                    <th className="px-5 py-3">{e.colSubject}</th>
                    <th className="px-5 py-3">{e.colCapability}</th>
                    <th className="px-5 py-3">{e.colReason}</th>
                    <th className="px-5 py-3">{e.colState}</th>
                    <th className="px-5 py-3">{e.colAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#243843]/70">
                  {visible.map((access) => (
                    <tr
                      key={access.taskId}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-[#1B303B]/30"
                    >
                      <td className="whitespace-nowrap px-5 py-3 text-slate-500 dark:text-slate-400">
                        {new Date(access.accessedAt).toLocaleString(
                          numberLocale
                        )}
                      </td>
                      <td className="break-all px-5 py-3 font-semibold text-stone-ink dark:text-slate-100">
                        {access.actor}
                      </td>
                      <td className="break-all px-5 py-3">{access.subjectId}</td>
                      <td className="break-words px-5 py-3">{access.capabilityId}</td>
                      <td className="min-w-40 break-words px-5 py-3">{access.justification}</td>
                      <td className="min-w-36 px-5 py-3">
                        <Badge variant={STATE_VARIANT[access.state]}>
                          {stateLabel[access.state]}
                        </Badge>
                        {access.reason && <p className="mt-1 break-words">{access.reason}</p>}
                        {access.reviewedAt && (
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {e.reviewedAt} {new Date(access.reviewedAt).toLocaleString(numberLocale)}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        {access.state === "pending" && (
                          <Button variant="outline" size="sm" disabled={reviewTarget !== null} onClick={() => openReview(access)}>
                            {e.review}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {accesses.length > 0 && (
        <p className="text-sm text-slate-500 dark:text-slate-400">{e.unavailableDetails}</p>
      )}

      {reviewTarget && (
        <ConfirmationDialog
          isOpen
          title={e.reviewTitle}
          description={e.reviewDesc.replace("{actor}", () => reviewTarget.actor)}
          confirmLabel={e.reviewConfirm}
          cancelLabel={t.common.cancel}
          closeLabel={t.common.close}
          isLoading={submitting}
          confirmDisabled={!decision || !reason.trim() || reviewError === 403 || reviewError === 409}
          onConfirm={() => void confirmReview()}
          onCancel={closeReview}
        >
          <div className="space-y-3 text-sm">
            <p className="break-words">{reviewTarget.justification}</p>
            <label className="block">
              {e.conclusionLabel}
              <select
                className={`${selectClass} mt-1 block w-full`}
                autoFocus
                required
                value={decision}
                disabled={submitting}
                onChange={(event) => setDecision(event.target.value as typeof decision)}
              >
                <option value="" disabled>{e.conclusionRequired}</option>
                <option value="valid">{e.accept}</option>
                <option value="invalid">{e.violation}</option>
              </select>
            </label>
            <label className="block">
              {e.noteLabel}
              <input
                className={`${selectClass} mt-1 block w-full`}
                required
                maxLength={REVIEW_REASON_MAX_LENGTH}
                value={reason}
                disabled={submitting}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
            {reviewError !== null && (
              <p role="alert" className="text-rose-700 dark:text-rose-300">
                {reviewError === 409 ? e.alreadyReviewed : reviewError === 403 ? e.permissionHint : e.reviewError}
              </p>
            )}
          </div>
        </ConfirmationDialog>
      )}
    </div>
  );
};
