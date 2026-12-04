// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from "vitest";
import { accountKeyOf, uniqueAccountNames } from "../components/screens/users/userMeta";
import type { DirectoryPrincipal } from "../types";

function account(subject: string, managementClient: string): DirectoryPrincipal {
  return {
    subject,
    issuer: "https://issuer.example",
    managementClient,
    permissions: ["applications.approve"],
    enabled: true,
    displayName: null,
    organization: null,
    jobTitle: null,
    kind: null,
  } as unknown as DirectoryPrincipal;
}

describe("uniqueAccountNames", () => {
  it("keeps a name that is shown once as it is", () => {
    const only = account("0bcbfe94-aaaa", "junctura-console");
    expect(uniqueAccountNames([only], () => "Người duyệt")).toEqual(new Map([[accountKeyOf(only), "Người duyệt"]]));
  });

  it("tells two accounts with the same name apart by client and subject", () => {
    const first = account("0bcbfe94-aaaa", "junctura-console");
    const second = account("50221223-bbbb", "junctura-demo-management-production");
    const names = uniqueAccountNames([first, second], () => "Người duyệt");
    expect(names.get(accountKeyOf(first))).toBe("Người duyệt (junctura-console · 0bcbfe94)");
    expect(names.get(accountKeyOf(second))).toBe("Người duyệt (junctura-demo-management-production · 50221223)");
  });

  it("tells the same subject apart when it signs in through two clients", () => {
    const first = account("0bcbfe94-aaaa", "junctura-console");
    const second = account("0bcbfe94-aaaa", "health-portal-web");
    const names = uniqueAccountNames([first, second], () => "Chưa đặt tên");
    expect(names.get(accountKeyOf(first))).not.toBe(names.get(accountKeyOf(second)));
  });
});
