// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import React, { useCallback, useEffect, useState } from "react";
import { LayoutGrid, RefreshCw } from "lucide-react";
import { ApiError, api } from "../../../services/apiClient";
import { useI18n } from "../../../locales/i18n";
import type {
  CapabilityCatalogItem,
  CatalogVisibility,
  TrustGraph,
} from "../../../types";
import { formatDate } from "../apps/format";
import { PageHeader } from "../../layout/PageHeader";
import { Badge } from "../../common/Badge";
import { Button } from "../../common/Button";
import { Card, CardContent } from "../../common/Card";
import { EmptyState } from "../../common/EmptyState";
import { ErrorState } from "../../common/ErrorState";
import { ForbiddenNotice } from "../../common/ForbiddenNotice";
import { LoadingSkeleton } from "../../common/LoadingSkeleton";

const PAGE_LIMIT = 50;

export const CatalogScreen: React.FC = () => {
  const { t, language } = useI18n();
  const c = t.catalog;

  const [items, setItems] = useState<CapabilityCatalogItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);

  // Best effort: who provides and who uses a function comes from the trust graph.
  const [graph, setGraph] = useState<TrustGraph | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setLoadMoreFailed(false);
    try {
      const page = await api.listCapabilityCatalog({ limit: PAGE_LIMIT });
      setItems(page.items);
      setNextCursor(page.nextCursor);
      api
        .getTrustGraph()
        .then(setGraph)
        .catch(() => setGraph(null));
    } catch (failure) {
      setItems([]);
      setNextCursor(null);
      setError(failure instanceof ApiError ? failure.status : 503);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMore = useCallback(async () => {
    if (!nextCursor) return;
    setLoadingMore(true);
    setLoadMoreFailed(false);
    try {
      const page = await api.listCapabilityCatalog({
        limit: PAGE_LIMIT,
        cursor: nextCursor,
      });
      setItems((previous) => [...previous, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch {
      setLoadMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }, [nextCursor]);

  const visibilityLabel = (visibility: CatalogVisibility): string => {
    if (visibility === "tenant") return c.visibilityTenant;
    if (visibility === "units") return c.visibilityUnits;
    if (visibility === "applications") return c.visibilityApplications;
    return c.visibilityHidden;
  };

  const providerName = (appId: string): string =>
    graph?.nodes.find((node) => node.appId === appId)?.displayName ?? appId;

  const usedBy = (item: CapabilityCatalogItem): number | null =>
    graph
      ? new Set(
          graph.edges
            .filter(
              (edge) =>
                edge.capabilityId === item.capabilityId &&
                edge.version === item.version &&
                edge.state === "active"
            )
            .map((edge) => edge.consumerAppId)
        ).size
      : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title={c.title}
        subtitle={c.subtitle}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void load()}
            isLoading={loading}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            {t.common.refresh}
          </Button>
        }
      />

      {error === 403 ? (
        <ForbiddenNotice />
      ) : error ? (
        <ErrorState
          title={c.loadErrorTitle}
          message={c.loadErrorDesc}
          onRetry={() => void load()}
        />
      ) : loading ? (
        <Card>
          <CardContent>
            <p className="sr-only">{t.common.loading}</p>
            <LoadingSkeleton rows={5} />
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              title={c.emptyTitle}
              description={c.emptyDesc}
              icon={<LayoutGrid className="h-6 w-6" aria-hidden="true" />}
              actionLabel={t.common.refresh}
              onAction={() => void load()}
            />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600 dark:text-slate-300">
                <thead className="border-b border-slate-200/80 bg-slate-50 text-sm font-semibold uppercase text-slate-500 dark:border-[#243843] dark:bg-[#1B303B]/40 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">{c.colName}</th>
                    <th className="px-4 py-3">{c.colProvider}</th>
                    <th className="px-4 py-3">{c.colVersion}</th>
                    <th className="px-4 py-3">{c.colVisibility}</th>
                    <th className="px-4 py-3">{c.colPublished}</th>
                    <th className="px-4 py-3">{c.colUsedBy}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#243843]/70">
                  {items.map((item) => (
                    <tr
                      key={`${item.capabilityId}:${item.version}`}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-[#1B303B]/30"
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-stone-ink dark:text-slate-100">
                          {item.title}
                        </p>
                        {item.description && (
                          <p
                            className="mt-0.5 text-xs text-slate-500 dark:text-slate-400"
                            title={item.capabilityId}
                          >
                            {item.description}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {providerName(item.providerAppId)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {item.version}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline">{visibilityLabel(item.visibility)}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {formatDate(item.publishedAt, language)}
                      </td>
                      <td className="px-4 py-3">
                        {(() => {
                          const n = usedBy(item);
                          if (n === null) return "—";
                          if (n === 0)
                            return (
                              <span className="text-slate-500 dark:text-slate-400">
                                {c.usedByNone}
                              </span>
                            );
                          return (
                            <a
                              href="#/grants"
                              className="text-[var(--accent)] underline-offset-2 hover:underline"
                            >
                              {c.usedByCount.replace("{n}", String(n))}
                            </a>
                          );
                        })()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {loadMoreFailed && (
              <ErrorState
                title={c.loadMoreErrorTitle}
                message={c.loadMoreErrorDesc}
                onRetry={() => void loadMore()}
              />
            )}
            {nextCursor && (
              <div className="flex justify-center">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void loadMore()}
                  isLoading={loadingMore}
                >
                  {c.nextPage}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};
