// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// Lists the records of the chosen collection, newest first, so a record can be picked instead of
// typed. Only identifiers and metadata are shown: the Core never returns record content here.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api, type RecordRef } from "../../../services/apiClient";
import { useI18n } from "../../../locales/i18n";
import { Badge } from "../../common/Badge";
import { Button } from "../../common/Button";
import { Card, CardContent, CardHeader, CardTitle } from "../../common/Card";
import { LoadingSkeleton } from "../../common/LoadingSkeleton";

const PAGE = 50;
const DAY = 24 * 60 * 60 * 1000;
const inputClass =
  "rounded-md border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-sm text-[var(--text)] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]";

interface Props {
  ownerAppId: string;
  collection: string;
  selectedId: string;
  onPick: (id: string, trigger: HTMLButtonElement) => void;
}

// A date picked by the person is a UTC day: from the start of that day, up to the start of the day after the end date.
const dayStart = (day: string): string => `${day}T00:00:00Z`;
const dayAfter = (day: string): string => `${new Date(Date.parse(`${day}T00:00:00Z`) + DAY).toISOString().slice(0, 19)}Z`;

export const RecordPicker: React.FC<Props> = ({ ownerAppId, collection, selectedId, onPick }) => {
  const { t, language } = useI18n();
  const l = t.lineage;
  const numberLocale = language === "vi" ? "vi-VN" : "en-US";
  const [items, setItems] = useState<RecordRef[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<"forbidden" | "generic" | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const request = useRef(0);

  const dateTime = new Intl.DateTimeFormat(numberLocale, { dateStyle: "short", timeStyle: "medium" });

  const load = useCallback(
    async (next: string | null) => {
      const mine = ++request.current;
      setLoading(true);
      setFailure(null);
      try {
        const page = await api.listRecordRefs({
          ownerAppId,
          collection,
          limit: PAGE,
          cursor: next,
          createdFrom: from ? dayStart(from) : undefined,
          createdTo: to ? dayAfter(to) : undefined,
        });
        if (mine !== request.current) return;
        const fresh = Array.isArray(page.items) ? page.items : [];
        setItems((current) => (next ? [...current, ...fresh] : fresh));
        setCursor(typeof page.nextCursor === "string" ? page.nextCursor : null);
      } catch (error) {
        if (mine !== request.current) return;
        if (!next) setItems([]);
        setCursor(null);
        setFailure(error instanceof ApiError && error.status === 403 ? "forbidden" : "generic");
      } finally {
        if (mine === request.current) setLoading(false);
      }
    },
    [ownerAppId, collection, from, to]
  );

  useEffect(() => {
    if (from !== "" && to !== "" && from > to) {
      setItems([]);
      setCursor(null);
      return;
    }
    void load(null);
    return () => {
      request.current += 1;
    };
  }, [load, from, to]);

  const rangeInvalid = from !== "" && to !== "" && from > to;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{l.pickerTitle}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs font-medium text-[var(--muted)]">{l.pickerFrom}</span>
            <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className={inputClass} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-medium text-[var(--muted)]">{l.pickerTo}</span>
            <input type="date" value={to} onChange={(event) => setTo(event.target.value)} className={inputClass} />
          </label>
          {(from || to) && (
            <Button variant="ghost" size="sm" onClick={() => { setFrom(""); setTo(""); }}>
              {l.pickerClearDates}
            </Button>
          )}
          <p className="ml-auto text-xs text-[var(--muted)]">{l.pickerLoaded.replace("{n}", new Intl.NumberFormat(numberLocale).format(items.length))}</p>
        </div>
        <p className="text-xs text-[var(--muted)]">{l.pickerHint}</p>

        {rangeInvalid ? (
          <p role="status" className="text-sm text-[var(--muted)]">{l.pickerRangeInvalid}</p>
        ) : failure ? (
          <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
            {failure === "forbidden" ? l.pickerForbidden : l.pickerError}
          </p>
        ) : loading && items.length === 0 ? (
          <>
            <p className="sr-only">{t.common.loading}</p>
            <LoadingSkeleton rows={4} />
          </>
        ) : items.length === 0 ? (
          <p className="py-4 text-center text-sm text-[var(--muted)]">{l.pickerEmpty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <caption className="sr-only">{l.pickerTitle}</caption>
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs uppercase tracking-wide text-[var(--muted)]">
                  <th scope="col" className="px-2 py-2 font-semibold">{l.pickerColCreated}</th>
                  <th scope="col" className="px-2 py-2 font-semibold">{l.pickerColId}</th>
                  <th scope="col" className="px-2 py-2 font-semibold">{l.pickerColVersion}</th>
                  <th scope="col" className="px-2 py-2 font-semibold">{l.pickerColState}</th>
                  <th scope="col" className="px-2 py-2 font-semibold">{l.pickerColUnit}</th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    <span className="sr-only">{l.pickerView}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const when = Date.parse(item.createdAt);
                  const selected = item.id === selectedId;
                  return (
                    <tr key={item.id} aria-selected={selected} className={`border-b border-[var(--border)]/60 last:border-0 ${selected ? "bg-[var(--accent-soft)]/50" : ""}`}>
                      <td className="px-2 py-2 text-[var(--text)]">{Number.isFinite(when) ? dateTime.format(when) : l.notAvailable}</td>
                      <td className="px-2 py-2 font-mono text-xs text-[var(--text)]" title={item.id}>{item.id.slice(0, 8)}…</td>
                      <td className="px-2 py-2 text-[var(--text)]">{item.version}</td>
                      <td className="px-2 py-2">
                        <span className="flex flex-wrap gap-1">
                          <Badge variant={item.archivedAt ? "outline" : "success"}>{item.archivedAt ? l.pickerArchived : l.pickerActive}</Badge>
                          {item.hasConsentSubject && <Badge variant="default">{l.pickerConsent}</Badge>}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-[var(--text)]">{item.resourceUnit ?? "—"}</td>
                      <td className="px-2 py-2 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={`${l.pickerView} ${item.id.slice(0, 8)}`}
                          onClick={(event) => onPick(item.id, event.currentTarget)}
                        >
                          {l.pickerView}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {cursor && !failure && (
          <div className="text-center">
            <Button variant="outline" size="sm" isLoading={loading} onClick={() => void load(cursor)}>
              {l.pickerMore}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default RecordPicker;
