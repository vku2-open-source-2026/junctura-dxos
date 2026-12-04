// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Users } from "lucide-react";
import type { DirectoryAccount } from "../../../types";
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
import { accountName } from "./userMeta";
import { UserPermissionsDrawer } from "./UserPermissionsDrawer";

const SELECT_CLASS =
  "rounded-md border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-sm text-[var(--text)] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]";

export const UsersScreen: React.FC = () => {
  const { t, language } = useI18n();
  const u = t.users;
  const { user } = useSession();
  const [items, setItems] = useState<DirectoryAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<"generic" | "permission" | null>(null);
  const [query, setQuery] = useState("");
  const [application, setApplication] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => api.subscribe(refresh), [refresh]);

  useEffect(() => {
    const controller = new AbortController();
    setItems([]);
    setSelected(null);
    setError(null);
    setLoading(true);

    async function loadAccounts() {
      const accounts = new Map<string, DirectoryAccount>();
      let cursor: string | undefined;
      try {
        do {
          const page = await api.listDirectoryAccounts({ cursor }, controller.signal);
          if (controller.signal.aborted) return;
          for (const account of page.items) accounts.set(account.subject, account);
          cursor = page.nextCursor ?? undefined;
        } while (cursor);
        setItems([...accounts.values()]);
      } catch (failure) {
        if (!controller.signal.aborted) {
          setError(failure instanceof ApiError && failure.status === 403 ? "permission" : "generic");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadAccounts();
    return () => controller.abort();
  }, [revision, user?.id]);

  const groups = useMemo(() => {
    const apps = new Map<string, { clientId: string; name?: string; accounts: Map<string, DirectoryAccount> }>();
    const unlinked: DirectoryAccount[] = [];
    for (const account of items) {
      const applications = account.applications ?? [];
      if (!applications.length) unlinked.push(account);
      for (const { appId, clientId, name } of applications) {
        const group = apps.get(appId) ?? { clientId, accounts: new Map<string, DirectoryAccount>() };
        group.name ||= name?.trim();
        group.accounts.set(account.subject, account);
        apps.set(appId, group);
      }
    }
    const linked = [...apps].map(([appId, group]) => ({
      key: `app:${appId}`, name: group.name || group.clientId, accounts: [...group.accounts.values()],
    })).sort((a, b) => a.name.localeCompare(b.name, language));
    if (unlinked.length) linked.push({ key: "unlinked", name: u.noApplication, accounts: unlinked });
    return linked;
  }, [items, language, u.noApplication]);

  const q = query.trim().normalize().toLocaleLowerCase(language);
  const appFilter = groups.some(group => group.key === application) ? application : "";
  const filtered = groups
    .filter(group => !appFilter || group.key === appFilter)
    .map(group => ({
      ...group,
      accounts: q ? group.accounts.filter(account =>
        accountName(account, u.unnamed).normalize().toLocaleLowerCase(language).includes(q)
      ) : group.accounts,
    }))
    .filter(group => group.accounts.length > 0);
  const current = items.find(account => account.subject === selected) ?? null;

  return (
    <div className="space-y-4">
      <PageHeader title={u.title} subtitle={u.subtitle} actions={
        <Button variant="outline" size="sm" onClick={refresh} isLoading={loading}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}>
          {t.common.refresh}
        </Button>
      } />
      {error === "permission" ? <ForbiddenNotice /> : (
        <Card>
          <CardContent className="space-y-4">
            <SearchFilterBar searchQuery={query}
              onSearchChange={value => { setQuery(value); setSelected(null); }}
              placeholder={u.searchPlaceholder}
              filterComponent={
                <>
                  <label className="sr-only" htmlFor="user-app-filter">{u.filterApplication}</label>
                  <select id="user-app-filter" value={appFilter}
                    onChange={event => { setApplication(event.target.value); setSelected(null); }} className={SELECT_CLASS}>
                    <option value="">{u.allApplications}</option>
                    {groups.map(group => <option key={group.key} value={group.key}>{group.name}</option>)}
                  </select>
                </>
              }
            />
            {loading ? (
              <div aria-label={u.loading} role="status"><LoadingSkeleton rows={6} /></div>
            ) : error ? (
              <ErrorState title={u.loadErrorTitle} message={u.loadErrorDesc} onRetry={refresh} />
            ) : filtered.length === 0 ? (
              <EmptyState title={q || appFilter ? u.noMatchesTitle : u.emptyTitle}
                description={q || appFilter ? u.noMatchesDesc : u.emptyDesc}
                icon={<Users className="h-6 w-6" aria-hidden="true" />} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[34rem] text-sm">
                  <caption className="sr-only">{u.title}</caption>
                  <thead>
                    <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--muted)]">
                      {[u.tableUser, u.tableLoginId, u.tableStatus, u.tableAction].map(label => (
                        <th scope="col" key={label} className="px-2 py-2 font-semibold">{label}</th>
                      ))}
                    </tr>
                  </thead>
                  {filtered.map(({ key, name, accounts }) => (
                    <tbody key={key}>
                      <tr className="bg-[var(--accent-soft)]/40">
                        <th scope="rowgroup" colSpan={4} className="px-2 py-2 text-left font-semibold">{name}</th>
                      </tr>
                      {accounts.map(account => (
                        <tr key={account.subject} className="border-b border-[var(--border)]/60">
                          <th scope="row" className="px-2 py-3 text-left font-medium">
                            {accountName(account, u.unnamed)}
                          </th>
                          <td className="break-all px-2 py-3 font-mono">{account.subject}</td>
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
                  ))}
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      <UserPermissionsDrawer account={current} name={current ? accountName(current, u.unnamed) : ""}
        onClose={() => setSelected(null)} />
    </div>
  );
};
