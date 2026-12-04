// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Users } from "lucide-react";
import type { DirectoryAccount, DirectoryAccountKind, DirectoryUnit } from "../../../types";
import { ApiError, api } from "../../../services/apiClient";
import { useSession } from "../../../services/session";
import { useI18n } from "../../../locales/i18n";
import { PageHeader } from "../../layout/PageHeader";
import { Badge } from "../../common/Badge";
import { Button } from "../../common/Button";
import { Card, CardContent } from "../../common/Card";
import { EmptyState } from "../../common/EmptyState";
import { ErrorState } from "../../common/ErrorState";
import { ForbiddenNotice } from "../../common/ForbiddenNotice";
import { LoadingSkeleton } from "../../common/LoadingSkeleton";
import { SearchFilterBar } from "../../common/SearchFilterBar";
import { ACCOUNT_KIND_ORDER, uniqueAccountNames } from "./userMeta";
import { UserPermissionsDrawer } from "./UserPermissionsDrawer";

const SELECT_CLASS =
  "rounded-md border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-sm text-[var(--text)] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]";

export const UsersScreen: React.FC = () => {
  const { t, language } = useI18n();
  const u = t.users;
  const { user } = useSession();
  const [items, setItems] = useState<DirectoryAccount[]>([]);
  const [units, setUnits] = useState<DirectoryUnit[]>([]);
  const [unitsFailed, setUnitsFailed] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<"generic" | "permission" | null>(null);
  const [query, setQuery] = useState("");
  const [unit, setUnit] = useState("");
  const [kind, setKind] = useState<DirectoryAccountKind | "">("");
  const [selected, setSelected] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const request = useRef<AbortController | null>(null);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  const q = query.trim();

  useEffect(() => api.subscribe(refresh), [refresh]);

  useEffect(() => {
    const controller = new AbortController();
    setUnitsFailed(false);
    async function loadUnits() {
      const all: DirectoryUnit[] = [];
      let cursor: string | undefined;
      do {
        const page = await api.listDirectoryUnits(cursor, controller.signal);
        if (controller.signal.aborted) return;
        all.push(...page.items);
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      setUnits(all);
    }
    void loadUnits().catch(() => {
      if (!controller.signal.aborted) setUnitsFailed(true);
    });
    return () => controller.abort();
  }, [revision, user?.id]);

  const loadPage = useCallback(async (controller: AbortController, cursor?: string) => {
    setLoading(true);
    setError(null);
    try {
      const page = await api.listDirectoryAccounts({ q, unit, kind: kind || undefined, cursor }, controller.signal);
      if (controller.signal.aborted) return;
      setItems(previous => cursor
        ? [...new Map([...previous, ...page.items].map(item => [item.subject, item])).values()]
        : page.items);
      setNextCursor(page.nextCursor);
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure instanceof ApiError && failure.status === 403) {
        setItems([]);
        setSelected(null);
        setNextCursor(null);
        setError("permission");
      } else {
        setError("generic");
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [q, kind, unit]);

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    setItems([]);
    setNextCursor(null);
    setSelected(null);
    setError(null);
    setLoading(true);
    const timer = window.setTimeout(() => void loadPage(controller), q ? 200 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadPage, q, revision, user?.id]);

  const loadMore = () => {
    if (!loading && request.current && nextCursor) void loadPage(request.current, nextCursor);
  };
  const names = useMemo(() => uniqueAccountNames(items, u.unnamed), [items, u.unnamed]);
  const unitOptions = useMemo(() => [...units].sort((a, b) => a.name.localeCompare(b.name, language)), [units, language]);
  const current = items.find(account => account.subject === selected) ?? null;
  const labels: Record<DirectoryAccountKind, string> = {
    admin: u.kindAdmin, staff: u.kindStaff, "end-user": u.kindEndUser,
    application: u.kindApplication, unclassified: u.kindUnknown,
  };

  return (
    <div className="space-y-4">
      <PageHeader title={u.title} subtitle={u.subtitle} actions={
        <Button variant="outline" size="sm" onClick={refresh} isLoading={loading && !nextCursor}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}>
          {t.common.refresh}
        </Button>
      } />
      {error === "permission" ? <ForbiddenNotice /> : (
        <Card>
          <CardContent className="space-y-4">
            <SearchFilterBar searchQuery={query} onSearchChange={setQuery} placeholder={u.searchPlaceholder}
              filterComponent={
                <div className="flex flex-wrap gap-2">
                  <label className="sr-only" htmlFor="user-unit-filter">{u.filterUnit}</label>
                  <select id="user-unit-filter" value={unit} onChange={event => setUnit(event.target.value)} className={SELECT_CLASS}>
                    <option value="">{u.allUnits}</option>
                    {unitOptions.map(option => <option key={option.unit} value={option.unit}>{option.name}</option>)}
                  </select>
                  <label className="sr-only" htmlFor="user-kind-filter">{u.filterKind}</label>
                  <select id="user-kind-filter" value={kind}
                    onChange={event => setKind(event.target.value as DirectoryAccountKind | "")} className={SELECT_CLASS}>
                    <option value="">{u.allKinds}</option>
                    {ACCOUNT_KIND_ORDER.map(value => <option key={value} value={value}>{labels[value]}</option>)}
                  </select>
                </div>
              }
            />
            {unitsFailed && <p role="status" className="text-sm text-[var(--muted)]">{u.unitsLoadError}</p>}
            {loading && items.length === 0 ? (
              <div aria-label={u.loading} role="status"><LoadingSkeleton rows={6} /></div>
            ) : error && items.length === 0 ? (
              <ErrorState title={u.loadErrorTitle} message={u.loadErrorDesc} onRetry={refresh} />
            ) : items.length === 0 ? (
              <EmptyState title={q || kind || unit ? u.noMatchesTitle : u.emptyTitle}
                description={q || kind || unit ? u.noMatchesDesc : u.emptyDesc}
                icon={<Users className="h-6 w-6" aria-hidden="true" />} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[34rem] text-sm">
                  <caption className="sr-only">{u.title}</caption>
                  <thead>
                    <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--muted)]">
                      {[u.tableUser, u.tableUnit, u.tableStatus, u.tableAction].map(label => (
                        <th scope="col" key={label} className="px-2 py-2 font-semibold">{label}</th>
                      ))}
                    </tr>
                  </thead>
                  {ACCOUNT_KIND_ORDER.map(value => {
                    const accounts = items.filter(account => account.kind === value);
                    return accounts.length > 0 && (
                      <tbody key={value}>
                        <tr className="bg-[var(--accent-soft)]/40">
                          <th scope="rowgroup" colSpan={4} className="px-2 py-2 text-left font-semibold">{labels[value]}</th>
                        </tr>
                        {accounts.map(account => (
                          <tr key={account.subject} className="border-b border-[var(--border)]/60">
                            <th scope="row" className="px-2 py-3 text-left font-medium">
                              <span className="mr-2">{names.get(account.subject)}</span>
                              {user?.id === account.subject && <Badge variant="junctura">{u.self}</Badge>}
                            </th>
                            <td className="px-2 py-3">
                              {account.units.length ? (
                                <ul className="space-y-1">
                                  {account.units.map(entry => (
                                    <li key={entry.id}>
                                      {entry.name}
                                      {entry.groups.length > 0 && (
                                        <span className="block text-xs text-[var(--muted)]">
                                          {entry.groups.map(group => group.name).join(", ")}
                                        </span>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              ) : u.noOrganization}
                            </td>
                            <td className="px-2 py-3">
                              <Badge variant={account.enabled ? "success" : "outline"}>
                                {account.enabled ? u.statusEnabled : u.statusDisabled}
                              </Badge>
                            </td>
                            <td className="px-2 py-3">
                              <Button variant="outline" size="sm" onClick={() => setSelected(account.subject)}>
                                {u.viewAccount}
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    );
                  })}
                </table>
              </div>
            )}
            {nextCursor && (
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" onClick={loadMore} isLoading={loading}>{u.loadMore}</Button>
                {error === "generic" && <p role="status" className="text-sm text-[var(--muted)]">{u.loadMoreError}</p>}
              </div>
            )}
          </CardContent>
        </Card>
      )}
      <UserPermissionsDrawer account={current} name={current ? names.get(current.subject) ?? u.unnamed : ""}
        kindLabel={current ? labels[current.kind] : ""} onClose={() => setSelected(null)} />
    </div>
  );
};
