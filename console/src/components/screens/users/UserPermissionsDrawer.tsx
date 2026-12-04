// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import React from "react";
import type { DirectoryAccount } from "../../../types";
import { useI18n } from "../../../locales/i18n";
import { Badge } from "../../common/Badge";
import { DetailDrawer } from "../../common/DetailDrawer";
import { groupPermissions } from "./userMeta";

interface UserPermissionsDrawerProps {
  account: DirectoryAccount | null;
  name: string;
  kindLabel: string;
  onClose: () => void;
}

export const UserPermissionsDrawer: React.FC<UserPermissionsDrawerProps> = ({ account, name, kindLabel, onClose }) => {
  const { t } = useI18n();
  const u = t.users;
  const permissionNames = u.permissionNames as Record<string, string>;
  const management = account?.management.filter(entry => entry.permissions.length > 0) ?? [];

  return (
    <DetailDrawer isOpen={account !== null} onClose={onClose} title={u.accountDrawerTitle} subtitle={name}>
      {account && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">{kindLabel}</Badge>
            <Badge variant={account.enabled ? "success" : "outline"}>
              {account.enabled ? u.statusEnabled : u.statusDisabled}
            </Badge>
          </div>
          <section className="space-y-2 text-sm">
            <h4 className="font-semibold">{u.tableUnit}</h4>
            {account.units.length > 0 ? (
              <ul className="space-y-2">
                {account.units.map(unit => (
                  <li key={unit.id}>
                    {unit.name}
                    {unit.groups.length > 0 && (
                      <p className="text-[var(--muted)]">{unit.groups.map(group => group.name).join(", ")}</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className="text-[var(--muted)]">{u.noOrganization}</p>}
          </section>
          {management.length > 0 && (
            <section className="space-y-3 text-sm">
              <h4 className="font-semibold">{u.tablePermissions}</h4>
              {management.map(entry => (
                <section key={entry.clientId} className="space-y-3 rounded-md border border-[var(--border)] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h5 className="break-all font-medium">{entry.clientId}</h5>
                    <Badge variant={entry.enabled ? "success" : "outline"}>
                      {entry.enabled ? u.statusEnabled : u.statusDisabled}
                    </Badge>
                  </div>
                  {groupPermissions(entry.permissions).map(({ group, permissions }) => (
                    <div key={group}>
                      <h6 className="text-xs font-semibold text-[var(--muted)]">{u.permissionGroups[group]}</h6>
                      <ul className="mt-1 space-y-1">
                        {permissions.map(permission => <li key={permission}>{permissionNames[permission] ?? permission}</li>)}
                      </ul>
                    </div>
                  ))}
                </section>
              ))}
            </section>
          )}
        </div>
      )}
    </DetailDrawer>
  );
};
