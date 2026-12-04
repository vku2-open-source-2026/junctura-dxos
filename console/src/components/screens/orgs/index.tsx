// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Boxes, Building2, Layers, Users, UsersRound } from "lucide-react";
import { ApiError, api } from "../../../services/apiClient";
import { useI18n } from "../../../locales/i18n";
import type {
  ApiPage, Application, DirectoryAccount, DirectoryGroup, DirectoryMember, DirectoryUnit, DirectoryUnitType,
} from "../../../types";
import { PageHeader } from "../../layout/PageHeader";
import { Button } from "../../common/Button";
import { Card, CardContent } from "../../common/Card";
import { ErrorState } from "../../common/ErrorState";
import { ForbiddenNotice } from "../../common/ForbiddenNotice";
import { appDetailHash } from "../apps/route";
import examples from "../../../demo/orgExamples.json";
import { OrgTree, type OrgNode, type UnitCount } from "./OrgTree";

type ExampleUnit = (typeof examples)[number]["units"][number];
type UnitApplication = Pick<Application, "appId" | "displayName">;

const emptyPage = { items: [], nextCursor: null };

async function readAll<T>(read: (cursor?: string) => Promise<ApiPage<T>>): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  do {
    const next = await read(cursor);
    items.push(...next.items);
    cursor = next.nextCursor ?? undefined;
  } while (cursor);
  return items;
}

const Stat: React.FC<{ icon: React.ReactNode; label: string; value: number }> = ({ icon, label, value }) => (
  <div className="flex items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-alt)]/50 px-3 py-2.5">
    <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--accent-soft)] text-[var(--accent)]">{icon}</span>
    <div>
      <p className="text-xl font-semibold leading-none text-[var(--text)]">{value}</p>
      <p className="mt-1 text-xs text-[var(--muted)]">{label}</p>
    </div>
  </div>
);

const UnitDetail: React.FC<{ unit: string; name: string; typeName?: string; example?: ExampleUnit }> = ({ unit, name, typeName, example }) => {
  const { t } = useI18n();
  const a = t.appAccess;
  const [members, setMembers] = useState<ApiPage<DirectoryMember>>(() => example ? { ...emptyPage, items: example.members } : emptyPage);
  const [groups, setGroups] = useState<DirectoryGroup[]>(() => example?.groups ?? []);
  const [apps, setApps] = useState<ApiPage<UnitApplication>>(() => example ? { ...emptyPage, items: example.apps } : emptyPage);
  const [accounts, setAccounts] = useState<DirectoryAccount[]>([]);
  const [memberError, setMemberError] = useState(false);
  const [appsError, setAppsError] = useState(false);
  const [loading, setLoading] = useState(!example);

  useEffect(() => {
    if (example) return;
    let current = true;
    const controller = new AbortController();
    void Promise.all([
      api.listDirectoryMembers(unit, undefined, controller.signal).then(page => { if (current) setMembers(page); })
        .catch(() => { if (current) setMemberError(true); }),
      readAll<DirectoryGroup>(cursor => api.listDirectoryGroups(unit, cursor))
        .then(list => { if (current) setGroups(list); }).catch(() => undefined),
      readAll(cursor => api.listDirectoryAccounts({ unit, cursor }, controller.signal))
        .then(list => { if (current) setAccounts(list); })
        .catch(() => undefined),
      api.listApplications({ unit }, controller.signal).then(page => { if (current) setApps(page); })
        .catch(() => { if (current) setAppsError(true); }),
    ]).finally(() => { if (current) setLoading(false); });
    return () => {
      current = false;
      controller.abort();
    };
  }, [unit, example]);

  const names = useMemo(() => new Map(
    (example?.members ?? accounts).map(account => [account.subject, account.displayName?.trim()]),
  ), [accounts, example]);
  const groupName = useMemo(() => {
    const names = new Map<string, string>();
    for (const account of accounts) {
      for (const group of account.units.find(entry => entry.id === unit)?.groups ?? []) {
        if (group.name?.trim()) names.set(group.id, group.name);
      }
    }
    for (const group of groups) {
      if (group.name?.trim()) names.set(group.group, group.name);
    }
    return names;
  }, [accounts, groups, unit]);
  const label = (key: string) => groupName.get(key) ?? a.groupUnnamed;
  const groupCounts = new Map<string, number>([...groupName.keys()].map(key => [key, 0]));
  members.items.forEach(member => member.groups.forEach(key => groupCounts.set(key, (groupCounts.get(key) ?? 0) + 1)));
  const counts = [...groupCounts].sort(([x], [y]) => label(x).localeCompare(label(y)));

  return (
    <Card>
      <CardContent className="space-y-5">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="break-words text-xl font-semibold text-[var(--text)]">{name}</h2>
            {typeName && <span className="mt-1 inline-block rounded-full border border-[var(--border)] px-2.5 py-0.5 text-xs text-[var(--muted)]">{typeName}</span>}
          </div>
        </div>
        {loading && <p role="status" className="text-sm text-[var(--muted)]">{a.loading}</p>}
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat icon={<Layers className="h-4 w-4" aria-hidden="true" />} label={a.statGroups} value={counts.length} />
          <Stat icon={<Users className="h-4 w-4" aria-hidden="true" />} label={a.statMembers} value={members.items.length} />
          <Stat icon={<Boxes className="h-4 w-4" aria-hidden="true" />} label={a.statApps} value={apps.items.length} />
        </div>
        <section>
          <h3 className="mb-2 font-semibold">{a.groups}</h3>
          {!loading && counts.length === 0 && <p className="text-sm text-[var(--muted)]">{a.noGroups}</p>}
          <ul className="flex flex-wrap gap-2 text-sm">
            {counts.map(([key, count]) => <li key={key} className="flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1">
              <UsersRound className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              {label(key)}<span className="text-[var(--muted)]">· {a.groupCount.replace("{n}", String(count))}</span>
            </li>)}
          </ul>
        </section>
        <section className="border-t border-[var(--border)] pt-4">
          <h3 className="mb-2 font-semibold">{a.members}</h3>
          {memberError ? <p role="alert">{a.failed}</p> : (
            <>
              {!loading && members.items.length === 0 && <p className="text-sm text-[var(--muted)]">{a.noMembers}</p>}
              <ul className="divide-y divide-[var(--border)] text-sm">
                {members.items.map(member => {
                  const name = names.get(member.subject) || t.users.unnamed;
                  return <li className="flex flex-wrap items-center gap-3 py-2" key={member.subject}>
                    <span className="min-w-0 break-words font-medium text-[var(--text)]">{name}</span>
                    <span className="flex flex-wrap gap-1.5">
                      {member.groups.length === 0
                        ? <span className="text-xs text-[var(--muted)]">{a.memberNoGroup}</span>
                        : member.groups.map(key => <span key={key} className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-xs text-[var(--accent)]">{label(key)}</span>)}
                    </span>
                  </li>;
                })}
              </ul>
              {members.nextCursor && <Button size="sm" variant="outline" onClick={() => {
                void api.listDirectoryMembers(unit, members.nextCursor ?? undefined)
                  .then(page => setMembers({ ...page, items: [...members.items, ...page.items] }))
                  .catch(() => setMemberError(true));
              }}>{a.nextPage}</Button>}
            </>
          )}
        </section>
        <section className="border-t border-[var(--border)] pt-4">
          <h3 className="mb-2 font-semibold">{a.unitApps}</h3>
          {appsError ? <p role="alert">{a.failed}</p> : (
            <>
              {!loading && apps.items.length === 0 && <p className="text-sm text-[var(--muted)]">{a.noUnitApps}</p>}
              <ul className="flex flex-wrap gap-2 text-sm">
                {apps.items.map(app => <li key={app.appId}>
                  {example ? (
                    <span className="block rounded-md border border-[var(--border)] px-3 py-1.5">{app.displayName}</span>
                  ) : (
                    <a className="flex items-center gap-1.5 rounded-md border border-[var(--border)] px-3 py-1.5 text-[var(--accent)] hover:bg-[var(--surface-alt)]" href={appDetailHash(app.appId)}>
                      <Boxes className="h-3.5 w-3.5" aria-hidden="true" />{app.displayName}
                    </a>
                  )}
                </li>)}
              </ul>
              {apps.nextCursor && <Button size="sm" variant="outline" onClick={() => {
                void api.listApplications({ unit, cursor: apps.nextCursor ?? undefined })
                  .then(page => setApps({ ...page, items: [...apps.items, ...page.items] }))
                  .catch(() => setAppsError(true));
              }}>{a.nextPage}</Button>}
            </>
          )}
        </section>
      </CardContent>
    </Card>
  );
};

function displayName(name: string | undefined, code: string | null) {
  const label = typeof name === "string" ? name.trim() : "";
  if (label && label !== code && !/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i.test(label)) return label;
}

function parentId(unit: DirectoryUnit | ExampleUnit) {
  const reference = unit.parentUnit ?? ("parent" in unit ? unit.parent : null);
  return typeof reference === "string" ? reference : reference?.unit ?? reference?.id;
}

async function countItems<T>(read: (cursor?: string) => Promise<ApiPage<T>>): Promise<number | null> {
  try {
    return (await readAll(read)).length;
  } catch {
    return null;
  }
}

export const OrganizationsScreen: React.FC = () => {
  const { t } = useI18n();
  const a = t.appAccess;
  const [source, setSource] = useState("");
  const [presenting, setPresenting] = useState(false);
  const [units, setUnits] = useState<DirectoryUnit[]>([]);
  const [types, setTypes] = useState<DirectoryUnitType[]>([]);
  const [unitKey, setUnitKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<number | null>(null);
  const [typesError, setTypesError] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [counts, setCounts] = useState(new Map<string, UnitCount>());
  const dialog = useRef<HTMLDialogElement>(null);
  const presentationButton = useRef<HTMLButtonElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const example = examples.find(item => item.id === source);

  useEffect(() => {
    if (example) return;
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError(null);
    setTypes([]);
    setTypesError(false);
    setCounts(new Map());
    void readAll(cursor => api.listDirectoryUnits(cursor, signal))
      .then(nextUnits => { if (!signal.aborted) setUnits(nextUnits); })
      .catch(failure => {
        if (!signal.aborted) setError(failure instanceof ApiError ? failure.status : 503);
      }).finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    void readAll(cursor => api.listDirectoryUnitTypes(cursor, signal))
      .then(nextTypes => { if (!signal.aborted) setTypes(nextTypes); })
      .catch(failure => {
        if (!signal.aborted && !(failure instanceof ApiError && failure.status === 403)) setTypesError(true);
      });
    return () => controller.abort();
  }, [example, nonce]);

  useEffect(() => {
    if (example || loading || error) return;
    const controller = new AbortController();
    const { signal } = controller;
    const pending = units.values();

    async function loadCounts() {
      for (const { unit } of pending) {
        if (signal.aborted) return;
        const [members, apps] = await Promise.all([
          countItems(cursor => api.listDirectoryMembers(unit, cursor, signal)),
          countItems(cursor => api.listApplications({ unit, cursor }, signal)),
        ]);
        if (!signal.aborted) setCounts(previous => new Map(previous).set(unit, { members, apps }));
      }
    }

    // Limit simultaneous per-unit reads while keeping the tree usable during loading.
    for (let worker = 0; worker < 4; worker++) void loadCounts();
    return () => controller.abort();
  }, [example, loading, error, units]);

  useEffect(() => {
    if (presenting && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [presenting]);

  useEffect(() => {
    if (unitKey) detail.current?.scrollIntoView?.({ block: "nearest" });
  }, [unitKey]);

  const { root, byId } = useMemo(() => {
    const root: OrgNode = { id: "root", name: a.spaceLabel, children: [] };
    const typeNames = new Map(types.map(type => [type.unitType, displayName(type.name, type.unitType)]));
    const rows = example?.units ?? units;
    const byId = new Map(rows.map(row => {
      const unitType = "unitType" in row ? row.unitType : null;
      const typeName = "typeName" in row ? row.typeName : typeNames.get(unitType ?? "");
      const name = displayName(row.name, row.unit);
      const node: OrgNode = {
        id: `unit:${row.unit}`,
        name: name && name !== unitType ? name : a.unitUnnamed,
        unit: { id: row.unit, typeName },
        children: [],
      };
      return [row.unit, node];
    }));
    const parents = new Map(rows.map(row => [row.unit, parentId(row)]));
    for (const [id, node] of byId) {
      const parent = parents.get(id);
      const ancestors = new Set([id]);
      let ancestor = parent;
      while (ancestor && !ancestors.has(ancestor)) {
        ancestors.add(ancestor);
        ancestor = parents.get(ancestor);
      }
      const container = !ancestor && parent ? byId.get(parent) ?? root : root;
      container.children.push(node);
    }
    return { root, byId };
  }, [a.spaceLabel, a.unitUnnamed, example, units, types]);

  const exampleCounts = useMemo(() => new Map(example?.units.map(unit => [
    unit.unit, { members: unit.members.length, apps: unit.apps.length },
  ])), [example]);
  const exampleUnit = example?.units.find(item => item.unit === unitKey);
  const selectedUnit = byId.get(unitKey);
  const refresh = () => setNonce(value => value + 1);
  const leavePresentation = () => {
    setPresenting(false);
    requestAnimationFrame(() => presentationButton.current?.focus());
  };

  const sourcePicker = (
    <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
      {a.orgSource}
      <select className="rounded-md border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-[var(--text)]"
        value={source} onChange={event => {
          if (!event.target.value) setLoading(true);
          setUnitKey("");
          setSource(event.target.value);
        }}>
        <option value="">{a.orgLive}</option>
        {examples.map(item => <option key={item.id} value={item.id}>{a.orgExample.replace("{name}", item.name)}</option>)}
      </select>
    </label>
  );

  const content = (
    <>
      {example ? (
        <p role="status" className="rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-2 font-semibold">
          {a.orgExampleNotice}
        </p>
      ) : !loading && !error && typesError ? (
        <p role="status" className="text-sm text-[var(--muted)]">{a.orgTypeLoadFailed}</p>
      ) : null}

      {!example && error === 403 ? <ForbiddenNotice /> : !example && error ? (
        <ErrorState title={error === 401 ? t.orgs.sessionExpiredTitle : t.orgs.loadErrorTitle}
          message={error === 401 ? t.orgs.sessionExpiredDesc : a.failed} onRetry={refresh} />
      ) : !example && loading ? <p role="status">{a.loading}</p> : (
        <>
          <div className={selectedUnit ? "grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(20rem,2fr)]" : ""}>
            <OrgTree key={source} root={root} counts={example ? exampleCounts : counts} selected={unitKey}
              onSelect={id => setUnitKey(current => current === id ? "" : id)} presenting={presenting} />
            {selectedUnit && (
              <div ref={detail} className="min-w-0">
                <UnitDetail key={unitKey} unit={unitKey} name={selectedUnit.name}
                  typeName={selectedUnit.unit?.typeName} example={exampleUnit} />
              </div>
            )}
          </div>
          {!root.children.length && <p className="text-sm text-[var(--muted)]">{a.noUnits}</p>}
        </>
      )}
    </>
  );

  return presenting ? (
    <dialog ref={dialog} aria-label={a.orgPresent}
      onCancel={event => { event.preventDefault(); leavePresentation(); }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none space-y-4 overflow-y-auto bg-[var(--bg)] p-4 text-[var(--text)] md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {sourcePicker}
        <Button variant="outline" onClick={leavePresentation}>{a.orgExitPresentation}</Button>
      </div>
      {content}
    </dialog>
  ) : (
    <div className="min-w-0 space-y-4">
      <PageHeader title={t.orgs.title} actions={<>
        {sourcePicker}
        {!example && <Button variant="outline" isLoading={loading} onClick={refresh}>{t.common.refresh}</Button>}
        <Button ref={presentationButton} variant="outline" onClick={() => setPresenting(true)}>{a.orgPresent}</Button>
      </>} />
      {content}
    </div>
  );
};
