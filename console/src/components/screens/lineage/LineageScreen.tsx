// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Clock,
  History,
  Link2,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import type { ApplicationStatsEntry } from "../../../types";
import {
  ApiError,
  api,
  type RecordLineage,
  type RecordLineageConsent,
} from "../../../services/apiClient";
import { screenFromHash } from "../../../services/appRouting";
import { useI18n } from "../../../locales/i18n";
import { useSession } from "../../../services/session";
import { PageHeader } from "../../layout/PageHeader";
import { Button } from "../../common/Button";
import { Badge, type BadgeVariant } from "../../common/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "../../common/Card";
import { DetailDrawer } from "../../common/DetailDrawer";
import { EmptyState } from "../../common/EmptyState";
import { ErrorState } from "../../common/ErrorState";
import { ForbiddenNotice } from "../../common/ForbiddenNotice";
import { LoadingSkeleton } from "../../common/LoadingSkeleton";
import { PermissionDenied } from "../../common/PermissionDenied";
import { RecordPicker } from "./RecordPicker";

type LoadState = "idle" | "loading" | "ready" | "forbidden" | "notfound" | "invalid" | "error";

const inputClass =
  "w-full rounded-md border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]";

const CONSENT_VARIANT: Record<RecordLineageConsent["status"], BadgeVariant> = {
  active: "success",
  revoked: "destructive",
  expired: "warning",
};

const RECENT_KEY = "junctura.console.lineage.recent";
const RECENT_MAX = 8;

interface RecentLookup {
  ownerAppId: string;
  collection: string;
  id: string;
  at: number;
}

// Only identifiers are kept (never record content), in this browser only.
function readRecent(): RecentLookup[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((r): r is RecentLookup => typeof r?.ownerAppId === "string" && typeof r?.collection === "string" && typeof r?.id === "string" && typeof r?.at === "number").slice(0, RECENT_MAX)
      : [];
  } catch {
    return [];
  }
}

function writeRecent(list: RecentLookup[]): void {
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable: the shortcut list is optional */
  }
}

const collectionPattern = /^[a-z][a-z0-9_-]{0,62}$/;
const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function hashQueryParams(): URLSearchParams {
  const hash = window.location.hash.replace(/^#/, "");
  const index = hash.indexOf("?");
  return new URLSearchParams(index >= 0 ? hash.slice(index + 1) : "");
}

function consentTarget(consent: RecordLineageConsent): string | null {
  if ("consumerAppId" in consent && consent.consumerAppId) {
    return consent.consumerAppId;
  }
  if ("recipientUnit" in consent && consent.recipientUnit) {
    return consent.recipientUnit;
  }
  return null;
}

export const LineageScreen: React.FC = () => {
  const { t, language } = useI18n();
  const l = t.lineage;
  const { can } = useSession();
  const allowed = can("audit.read");

  const [applications, setApplications] = useState<ApplicationStatsEntry[]>([]);
  const [applicationsError, setApplicationsError] = useState(false);
  const [ownerAppId, setOwnerAppId] = useState(
    () => hashQueryParams().get("ownerAppId") ?? ""
  );
  const [collection, setCollection] = useState(
    () => hashQueryParams().get("collection") ?? ""
  );
  const [recordId, setRecordId] = useState(
    () => hashQueryParams().get("id") ?? ""
  );
  const [lineage, setLineage] = useState<RecordLineage | null>(null);
  const [state, setState] = useState<LoadState>("idle");
  const [returnFocusTo, setReturnFocusTo] = useState<HTMLElement | null>(null);
  const lookupRequest = useRef(0);
  const lastHash = useRef<string | undefined>(undefined);

  const numberLocale = language === "vi" ? "vi-VN" : "en-US";
  const dateFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(numberLocale, {
        dateStyle: "short",
        timeStyle: "short",
      }),
    [numberLocale]
  );
  const formatDate = (value: string | null): string => {
    const time = value ? Date.parse(value) : NaN;
    return Number.isFinite(time) ? dateFormat.format(time) : l.notAvailable;
  };

  // Collection names of each application, to offer them in the form instead of making people type them.
  const [collectionsByApp, setCollectionsByApp] = useState<Record<string, Array<{ name: string; records: number }>>>({});
  const [recent, setRecent] = useState<RecentLookup[]>(() => readRecent());

  const loadApplications = useCallback(async () => {
    setApplicationsError(false);
    try {
      const stats = await api.getApplicationStats();
      setApplications(stats.applications.filter((app) => app.state !== "revoked"));
      void api.getStorageSummary().then((summary) => setCollectionsByApp(
        Object.fromEntries(summary.applications.map((app) => [app.id, app.collections.map((c) => ({ name: c.name, records: c.records }))]))
      )).catch(() => undefined);
    } catch {
      setApplications([]);
      setApplicationsError(true);
    }
  }, []);

  const runLookup = useCallback(
    async (owner: string, coll: string, id: string) => {
      const request = ++lookupRequest.current;
      setLineage(null);
      if (!uuidPattern.test(owner) || !collectionPattern.test(coll.trim()) || !uuidPattern.test(id.trim())) {
        setState("invalid");
        return;
      }
      setState("loading");
      try {
        const data = await api.getRecordLineage({
          ownerAppId: owner,
          collection: coll.trim(),
          id: id.trim(),
        });
        if (request !== lookupRequest.current) return;
        setLineage(data);
        setState("ready");
        setRecent((current) => {
          const entry = { ownerAppId: owner, collection: coll.trim(), id: id.trim(), at: Date.now() };
          const next = [entry, ...current.filter((r) => !(r.ownerAppId === entry.ownerAppId && r.collection === entry.collection && r.id === entry.id))].slice(0, RECENT_MAX);
          writeRecent(next);
          return next;
        });
      } catch (failure) {
        if (request !== lookupRequest.current) return;
        if (failure instanceof ApiError && failure.status === 403) {
          setState("forbidden");
        } else if (failure instanceof ApiError && failure.status === 404) {
          setState("notfound");
        } else if (failure instanceof ApiError && failure.status === 400) {
          setState("invalid");
        } else {
          setState("error");
        }
      }
    },
    []
  );

  const clearResult = useCallback(() => {
    lookupRequest.current += 1;
    setLineage(null);
    setState("idle");
    setReturnFocusTo(null);
  }, []);

  useEffect(() => {
    if (!allowed) return;
    void loadApplications();
  }, [allowed, loadApplications]);

  useEffect(() => {
    if (!allowed) return;
    const loadHash = () => {
      if (screenFromHash() !== "lineage" || lastHash.current === window.location.hash) return;
      lastHash.current = window.location.hash;
      const params = hashQueryParams();
      const owner = params.get("ownerAppId") ?? "";
      const coll = params.get("collection") ?? "";
      const id = params.get("id") ?? "";
      setOwnerAppId(owner);
      setCollection(coll);
      setRecordId(id);
      if (params.has("id")) {
        void runLookup(owner, coll, id);
      } else {
        clearResult();
      }
    };
    loadHash();
    window.addEventListener("hashchange", loadHash);
    return () => {
      lookupRequest.current += 1;
      lastHash.current = undefined;
      window.removeEventListener("hashchange", loadHash);
    };
  }, [allowed, clearResult, runLookup]);

  const closeDrawer = useCallback(() => {
    clearResult();
    const params = hashQueryParams();
    params.delete("id");
    window.history.replaceState(null, "", `#/lineage?${params.toString()}`);
    lastHash.current = window.location.hash;
  }, [clearResult]);

  const openResult = (owner: string, coll: string, id: string) => {
    window.history.replaceState(
      null,
      "",
      `#/lineage?${new URLSearchParams({
        ownerAppId: owner,
        collection: coll.trim(),
        id: id.trim(),
      }).toString()}`
    );
    lastHash.current = window.location.hash;
    void runLookup(owner, coll, id);
  };

  const lookupForm = () => openResult(ownerAppId, collection, recordId);
  const ownerValid = uuidPattern.test(ownerAppId);
  const collectionValid = collectionPattern.test(collection.trim());
  const idValid = uuidPattern.test(recordId.trim());
  const canLookup = ownerValid && collectionValid && idValid;
  const knownCollections = collectionsByApp[ownerAppId] ?? [];
  const appName = (id: string): string => applications.find((app) => app.id === id)?.name ?? id;

  const pickRecord = (id: string, trigger: HTMLButtonElement) => {
    setRecordId(id);
    setReturnFocusTo(trigger);
    openResult(ownerAppId, collection, id);
  };

  const pickRecent = (entry: RecentLookup, trigger: HTMLButtonElement) => {
    setOwnerAppId(entry.ownerAppId);
    setCollection(entry.collection);
    setRecordId(entry.id);
    setReturnFocusTo(trigger);
    openResult(entry.ownerAppId, entry.collection, entry.id);
  };

  const errorMessage = (): string => {
    switch (state) {
      case "forbidden":
        return l.permissionError;
      case "notfound":
        return l.notFound;
      case "invalid":
        return l.invalidParams;
      default:
        return l.errorGeneric;
    }
  };

  const appLabel = (id: string | null, name: string | null): string =>
    name || id || l.notAvailable;

  return (
    <div className="space-y-6">
      <PageHeader title={l.title} subtitle={l.subtitle} />

      {!allowed ? (
        <Card>
          <CardContent>
            <PermissionDenied actionName={l.title} requiredRole="audit.read" />
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardContent>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  setReturnFocusTo((event.nativeEvent as SubmitEvent).submitter);
                  lookupForm();
                }}
                className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto] md:items-end"
              >
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-[var(--text)]">
                    {l.ownerApp}
                  </span>
                  <select
                    value={ownerAppId}
                    onChange={(event) => setOwnerAppId(event.target.value)}
                    className={inputClass}
                  >
                    <option value="">{l.ownerAppPlaceholder}</option>
                    {ownerAppId && !applications.some((app) => app.id === ownerAppId) && (
                      <option value={ownerAppId}>{ownerAppId}</option>
                    )}
                    {applications.map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-[var(--text)]">
                    {l.collection}
                  </span>
                  <select
                    value={collection}
                    onChange={(event) => setCollection(event.target.value)}
                    disabled={!ownerAppId}
                    className={inputClass}
                  >
                    <option value="">{ownerAppId && knownCollections.length === 0 ? l.collectionNone : l.collectionPlaceholder}</option>
                    {collection && !knownCollections.some((c) => c.name === collection) && (
                      <option value={collection}>{collection}</option>
                    )}
                    {knownCollections.map((c) => (
                      <option key={c.name} value={c.name}>
                        {`${c.name} (${new Intl.NumberFormat(numberLocale).format(c.records)})`}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-[var(--text)]">
                    {l.recordId}
                  </span>
                  <input
                    type="text"
                    value={recordId}
                    onChange={(event) => setRecordId(event.target.value)}
                    placeholder={l.recordIdPlaceholder}
                    aria-invalid={recordId.trim() !== "" && !idValid}
                    className={inputClass}
                  />
                  {recordId.trim() !== "" && !idValid && (
                    <span role="status" className="mt-1 block text-xs text-[var(--muted)]">{l.recordIdHint}</span>
                  )}
                </label>
                <Button
                  type="submit"
                  disabled={!canLookup}
                  leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
                >
                  {l.lookup}
                </Button>
              </form>
              {applicationsError && (
                <ErrorState
                  title={l.applicationsError}
                  message={l.errorGeneric}
                  onRetry={() => void loadApplications()}
                />
              )}
              {recent.length > 0 && (
                <div className="mt-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--text)]">{l.recentTitle}</p>
                    <button
                      type="button"
                      className="text-xs text-[var(--muted)] underline hover:text-[var(--text)]"
                      onClick={() => { writeRecent([]); setRecent([]); }}
                    >
                      {l.recentClear}
                    </button>
                  </div>
                  <ul className="mt-1.5 flex flex-wrap gap-2">
                    {recent.map((entry) => (
                      <li key={`${entry.ownerAppId}:${entry.collection}:${entry.id}`}>
                        <button
                          type="button"
                          onClick={(event) => pickRecent(entry, event.currentTarget)}
                          title={`${appName(entry.ownerAppId)} · ${entry.collection} · ${entry.id}`}
                          className="rounded-full border border-[var(--border)] px-3 py-1 text-xs text-[var(--text)] hover:bg-[var(--accent-soft)]"
                        >
                          {appName(entry.ownerAppId)} · {entry.collection} · {entry.id.slice(0, 8)}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="mt-3 text-xs text-[var(--muted)]">{l.recordIdHelp}</p>
              <p className="mt-1 text-xs text-[var(--muted)]">{l.privacyNote}</p>
            </CardContent>
          </Card>

          {ownerValid && collectionValid && (
            <RecordPicker ownerAppId={ownerAppId} collection={collection.trim()} selectedId={recordId.trim()} onPick={pickRecord} />
          )}

          {state === "idle" && (
            <Card>
              <CardContent>
                <EmptyState
                  title={l.promptTitle}
                  description={l.promptDesc}
                  icon={<History className="h-6 w-6" aria-hidden="true" />}
                />
              </CardContent>
            </Card>
          )}
          <DetailDrawer
            isOpen={state !== "idle"}
            onClose={closeDrawer}
            title={collectionValid && idValid ? `${collection.trim()} · ${recordId.trim().slice(0, 8)}…` : l.title}
            width="xl"
            returnFocusTo={returnFocusTo}
          >
            {state === "loading" ? (
              <Card>
                <CardContent>
                  <p className="sr-only">{t.common.loading}</p>
                  <LoadingSkeleton rows={5} />
                </CardContent>
              </Card>
            ) : state === "forbidden" ? (
              <div className="space-y-2">
                <ForbiddenNotice />
                <p className="text-sm text-[var(--muted)]">{l.permissionError}</p>
              </div>
            ) : state !== "ready" || !lineage ? (
              <ErrorState
                title={l.errorTitle}
                message={errorMessage()}
                onRetry={lookupForm}
              />
            ) : (
              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <History className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
                      {l.originTitle}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <dt className="text-[var(--muted)]">{l.originApp}</dt>
                        <dd className="font-medium text-[var(--text)]">
                          {appLabel(
                            lineage.record.ownerAppId,
                            lineage.record.ownerAppName
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted)]">{l.originUnit}</dt>
                        <dd className="font-medium text-[var(--text)]">
                          {lineage.record.resourceUnit ?? l.notAvailable}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted)]">{l.originCreatedAt}</dt>
                        <dd className="font-medium text-[var(--text)]">
                          {formatDate(lineage.record.createdAt)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted)]">{l.originVersion}</dt>
                        <dd className="font-mono text-[var(--text)]">
                          {lineage.record.version}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted)]">{l.originArchived}</dt>
                        <dd>
                          <Badge
                            variant={lineage.record.archivedAt ? "warning" : "success"}
                          >
                            {lineage.record.archivedAt
                              ? l.archivedAt.replace(
                                  "{date}",
                                  formatDate(lineage.record.archivedAt)
                                )
                              : l.notArchived}
                          </Badge>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted)]">{l.originRecord}</dt>
                        <dd className="break-all font-mono text-xs text-[var(--text)]">
                          {lineage.record.collection}/{lineage.record.id}
                        </dd>
                      </div>
                    </dl>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Link2 className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
                      {l.sharesTitle}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className={lineage.shares.length === 0 ? "" : "p-0"}>
                    {lineage.shares.length === 0 ? (
                      <p className="text-sm text-[var(--muted)]">{l.sharesEmpty}</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <caption className="sr-only">{l.sharesTitle}</caption>
                          <thead className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
                            <tr>
                              <th className="px-5 py-3">{l.colGrantee}</th>
                              <th className="px-5 py-3">{l.colAction}</th>
                              <th className="px-5 py-3">{l.colCreatedAt}</th>
                              <th className="px-5 py-3">{l.colExpiresAt}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border)]/60">
                            {lineage.shares.map((share) => (
                              <tr key={share.shareId}>
                                <td className="px-5 py-3 text-[var(--text)]">
                                  {appLabel(share.granteeAppId, share.granteeAppName)}
                                </td>
                                <td className="px-5 py-3 font-mono text-xs text-[var(--text)]">
                                  {share.action}
                                </td>
                                <td className="whitespace-nowrap px-5 py-3 text-[var(--muted)]">
                                  {formatDate(share.createdAt)}
                                </td>
                                <td className="whitespace-nowrap px-5 py-3 text-[var(--muted)]">
                                  {formatDate(share.expiresAt)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <ShieldCheck
                        className="h-5 w-5 text-[var(--accent)]"
                        aria-hidden="true"
                      />
                      {l.consentsTitle}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className={lineage.consents.length === 0 ? "" : "p-0"}>
                    {lineage.consents.length === 0 ? (
                      <p className="text-sm text-[var(--muted)]">{l.consentsEmpty}</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <caption className="sr-only">{l.consentsTitle}</caption>
                          <thead className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
                            <tr>
                              <th className="px-5 py-3">{l.colConsentTarget}</th>
                              <th className="px-5 py-3">{l.colStatus}</th>
                              <th className="px-5 py-3">{l.colGrantedAt}</th>
                              <th className="px-5 py-3">{l.colRevokedAt}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border)]/60">
                            {lineage.consents.map((consent) => (
                              <tr key={consent.consentId}>
                                <td className="px-5 py-3 text-[var(--text)]">
                                  {consentTarget(consent) ?? l.notAvailable}
                                </td>
                                <td className="px-5 py-3">
                                  <Badge variant={CONSENT_VARIANT[consent.status]}>
                                    {l[`state_${consent.status}`]}
                                  </Badge>
                                </td>
                                <td className="whitespace-nowrap px-5 py-3 text-[var(--muted)]">
                                  {formatDate(consent.grantedAt)}
                                </td>
                                <td className="whitespace-nowrap px-5 py-3 text-[var(--muted)]">
                                  {formatDate(consent.revokedAt)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <CardTitle className="flex items-center gap-2">
                        <Clock
                          className="h-5 w-5 text-[var(--accent)]"
                          aria-hidden="true"
                        />
                        {l.accessesTitle}
                      </CardTitle>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          window.location.hash = "#/audit";
                          window.dispatchEvent(new HashChangeEvent("hashchange"));
                        }}
                        leftIcon={
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        }
                      >
                        {l.verifyIntegrity}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className={lineage.accesses.length === 0 ? "" : "p-0"}>
                    {lineage.accesses.length === 0 ? (
                      <p className="text-sm text-[var(--muted)]">{l.accessesEmpty}</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <caption className="sr-only">{l.accessesTitle}</caption>
                          <thead className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
                            <tr>
                              <th className="px-5 py-3">{l.colAt}</th>
                              <th className="px-5 py-3">{l.colAction}</th>
                              <th className="px-5 py-3">{l.colActor}</th>
                              <th className="px-5 py-3">{l.colUnit}</th>
                              <th className="px-5 py-3">{l.colOutcome}</th>
                              <th className="px-5 py-3">{l.colAuditEvent}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border)]/60">
                            {lineage.accesses.map((access) => (
                              <tr
                                key={access.auditId}
                                className="align-top"
                              >
                                <td className="whitespace-nowrap px-5 py-3 text-[var(--muted)]">
                                  {formatDate(access.at)}
                                </td>
                                <td className="px-5 py-3 font-mono text-xs text-[var(--text)]">
                                  {access.action}
                                </td>
                                <td className="px-5 py-3 text-[var(--text)]">
                                  {appLabel(access.actorAppId, access.actorAppName)}
                                </td>
                                <td className="px-5 py-3 text-[var(--muted)]">
                                  {access.unit ?? l.notAvailable}
                                </td>
                                <td className="px-5 py-3">
                                  <Badge
                                    variant={
                                      access.outcome === "success"
                                        ? "success"
                                        : "destructive"
                                    }
                                  >
                                    {access.outcome}
                                  </Badge>
                                </td>
                                <td className="px-5 py-3">
                                  <span className="block break-all font-mono text-xs text-[var(--text)]">
                                    {access.auditId}
                                  </span>
                                  <span className="text-xs text-[var(--muted)]">
                                    {l.revision}: {access.revision}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    <div className="border-t border-[var(--border)] px-5 py-3 text-xs text-[var(--muted)]">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={lookupForm}
                        leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        {t.common.refresh}
                      </Button>
                      <span className="ml-2">{l.generatedAt.replace("{date}", formatDate(lineage.generatedAt))}</span>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </DetailDrawer>
        </>
      )}
    </div>
  );
};
