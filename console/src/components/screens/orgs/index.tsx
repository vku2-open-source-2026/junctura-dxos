// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// Units as the core's directory records them: a flat list grouped by unit type. Only human names
// are shown (unit type, unit, group, member); the keys stay internal.
import React, { useEffect, useMemo, useState } from "react";
import { Boxes, Building2, Layers, Users, UsersRound } from "lucide-react";
import { ApiError, api } from "../../../services/apiClient";
import { useI18n } from "../../../locales/i18n";
import type {
  ApiPage, Application, DirectoryGroup, DirectoryMember, DirectoryUnit, DirectoryUnitType,
} from "../../../types";
import { PageHeader } from "../../layout/PageHeader";
import { Button } from "../../common/Button";
import { Card, CardContent } from "../../common/Card";
import { ErrorState } from "../../common/ErrorState";
import { ForbiddenNotice } from "../../common/ForbiddenNotice";
import { appDetailHash } from "../apps/route";

const emptyPage = { items: [], nextCursor: null };

/** Reads every page of a keyset list; lists here are small (a unit has few groups). */
async function readAll<T>(read: (cursor?: string) => Promise<ApiPage<T>>): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 20; page += 1) {
    const next = await read(cursor);
    items.push(...next.items);
    if (!next.nextCursor) break;
    cursor = next.nextCursor;
  }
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

const UnitDetail: React.FC<{ unit: DirectoryUnit; typeName: string }> = ({ unit, typeName }) => {
  const { t } = useI18n();
  const a = t.appAccess;
  const [members, setMembers] = useState<ApiPage<DirectoryMember>>(emptyPage);
  const [groups, setGroups] = useState<DirectoryGroup[]>([]);
  const [apps, setApps] = useState<ApiPage<Application>>(emptyPage);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [memberError, setMemberError] = useState(false);
  const [appsError, setAppsError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let current = true;
    void Promise.all([
      api.listDirectoryMembers(unit.unit).then(page => { if (current) setMembers(page); })
        .catch(() => { if (current) setMemberError(true); }),
      readAll<DirectoryGroup>(cursor => api.listDirectoryGroups(unit.unit, cursor))
        .then(list => { if (current) setGroups(list); }).catch(() => undefined),
      api.getDirectoryPrincipals()
        .then(page => { if (current) setNames(new Map(page.items.filter(p => p.displayName).map(p => [p.subject, p.displayName as string]))); })
        .catch(() => undefined),
      api.listApplications({ unit: unit.unit }).then(page => { if (current) setApps(page); })
        .catch(() => { if (current) setAppsError(true); }),
    ]).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [unit.unit]);

  const groupName = useMemo(() => new Map(groups.map(group => [group.group, group.name])), [groups]);
  const label = (key: string) => groupName.get(key) ?? a.groupUnnamed;
  const counts = useMemo(() => {
    const map = new Map<string, number>(groups.map(group => [group.group, 0]));
    members.items.forEach(member => member.groups.forEach(key => map.set(key, (map.get(key) ?? 0) + 1)));
    return [...map].sort(([x], [y]) => label(x).localeCompare(label(y)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, members.items]);

  return (
    <Card>
      <CardContent className="space-y-5">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="break-words text-xl font-semibold text-[var(--text)]">{unit.name}</h2>
            <span className="mt-1 inline-block rounded-full border border-[var(--border)] px-2.5 py-0.5 text-xs text-[var(--muted)]">{typeName}</span>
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
                  const name = names.get(member.subject) ?? t.users.unnamed;
                  return <li className="flex flex-wrap items-center gap-3 py-2" key={member.subject}>
                    <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-alt)] text-xs font-semibold text-[var(--muted)]">
                      {name.trim().charAt(0).toUpperCase()}
                    </span>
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
                void api.listDirectoryMembers(unit.unit, members.nextCursor ?? undefined)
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
                  <a className="flex items-center gap-1.5 rounded-md border border-[var(--border)] px-3 py-1.5 text-[var(--accent)] hover:bg-[var(--surface-alt)]" href={appDetailHash(app.appId)}>
                    <Boxes className="h-3.5 w-3.5" aria-hidden="true" />{app.displayName}
                  </a>
                </li>)}
              </ul>
              {apps.nextCursor && <Button size="sm" variant="outline" onClick={() => {
                void api.listApplications({ unit: unit.unit, cursor: apps.nextCursor ?? undefined })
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

export const OrganizationsScreen: React.FC = () => {
  const { t } = useI18n();
  const a = t.appAccess;
  const [units, setUnits] = useState<ApiPage<DirectoryUnit>>(emptyPage);
  const [types, setTypes] = useState<DirectoryUnitType[]>([]);
  const [unitKey, setUnitKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<number | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    void Promise.all([
      api.listDirectoryUnits().then(page => { if (current) setUnits(page); }),
      readAll<DirectoryUnitType>(cursor => api.listDirectoryUnitTypes(cursor))
        .then(list => { if (current) setTypes(list); }).catch(() => undefined),
    ]).catch(failure => { if (current) setError(failure instanceof ApiError ? failure.status : 503); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [nonce]);

  const typeName = (key: string) => types.find(item => item.unitType === key)?.name ?? a.unitTypeOther;
  const unit = units.items.find(item => item.unit === unitKey);
  const typeKeys = [...new Set(units.items.map(item => item.unitType))]
    .sort((x, y) => typeName(x).localeCompare(typeName(y)));

  return (
    <div className="space-y-4">
      <PageHeader title={t.orgs.title} subtitle={a.orgSubtitle}
        actions={<Button variant="outline" isLoading={loading} onClick={() => setNonce(value => value + 1)}>{t.common.refresh}</Button>} />
      {error === 403 ? <ForbiddenNotice /> : error ? (
        <ErrorState title={error === 401 ? t.orgs.sessionExpiredTitle : t.orgs.loadErrorTitle}
          message={error === 401 ? t.orgs.sessionExpiredDesc : a.failed} onRetry={() => setNonce(value => value + 1)} />
      ) : loading ? <p role="status">{a.loading}</p> : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(14rem,1fr)_minmax(0,2fr)]">
          <Card>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Building2 size={18} aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-[var(--text)]">{a.spaceLabel}</p>
                  <p className="text-xs text-[var(--muted)]">{a.unitsCount.replace("{n}", String(units.items.length))}</p>
                </div>
              </div>
              {units.items.length === 0 && <p className="text-sm text-[var(--muted)]">{a.noUnits}</p>}
              {typeKeys.map(key => {
                const inType = units.items.filter(item => item.unitType === key);
                return <div key={key} className="ml-4 border-l-2 border-[var(--border)] pl-3">
                  <p className="flex items-center gap-2 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />{typeName(key)}
                    <span className="rounded-full bg-[var(--surface-alt)] px-1.5 py-0.5 text-xs font-medium normal-case tracking-normal">{inType.length}</span>
                  </p>
                  <ul className="space-y-1">
                    {inType.map(item => <li key={item.unit}>
                      <button type="button" aria-pressed={item.unit === unitKey}
                        className="flex w-full items-center gap-2 break-words rounded-md border border-transparent px-2.5 py-2 text-left text-sm text-[var(--text)] hover:bg-[var(--surface-alt)] aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:font-semibold"
                        onClick={() => setUnitKey(item.unit)}>
                        <Building2 className="h-4 w-4 flex-shrink-0 text-[var(--accent)]" aria-hidden="true" />{item.name}
                      </button>
                    </li>)}
                  </ul>
                </div>;
              })}
              {units.nextCursor && <Button size="sm" variant="outline" onClick={() => {
                void api.listDirectoryUnits(units.nextCursor ?? undefined)
                  .then(page => setUnits({ ...page, items: [...units.items, ...page.items] }))
                  .catch(() => setError(503));
              }}>{a.nextPage}</Button>}
            </CardContent>
          </Card>
          {unit ? <UnitDetail key={unit.unit} unit={unit} typeName={typeName(unit.unitType)} /> : units.items.length > 0 && (
            <Card><CardContent><p className="py-10 text-center text-sm text-[var(--muted)]">{a.pickUnit}</p></CardContent></Card>
          )}
        </div>
      )}
    </div>
  );
};
