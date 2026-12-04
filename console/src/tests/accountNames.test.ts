// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from "vitest";
import { accountName } from "../components/screens/users/userMeta";
import type { DirectoryAccount } from "../types";

const account: DirectoryAccount = {
  subject: "account-1", displayName: null, kind: "unclassified", enabled: true, management: [], units: [], applications: [],
};

describe("accountName", () => {
  it("uses the profile name while the sign-in ID can distinguish accounts with the same name", () => {
    const first = { ...account, displayName: " Lê Văn An " };
    const second = { ...first, subject: "account-2" };
    expect(accountName(first, "Chưa đặt tên")).toBe("Lê Văn An");
    expect(accountName(second, "Chưa đặt tên")).toBe("Lê Văn An");
  });

  it("uses the same fallback for unnamed accounts of every kind", () => {
    const kinds = ["admin", "staff", "end-user", "application", "unclassified"] as const;
    for (const kind of kinds) {
      expect(accountName({
        ...account, kind, applications: [{ appId: "app-worker", clientId: "worker", name: "Worker" }],
        management: [{ clientId: "admin-client", enabled: true, permissions: ["audit.read"] }],
      }, "Chưa đặt tên")).toBe("Chưa đặt tên");
    }
    expect(accountName({ ...account, displayName: "   " }, "Chưa đặt tên")).toBe("Chưa đặt tên");
  });
});
