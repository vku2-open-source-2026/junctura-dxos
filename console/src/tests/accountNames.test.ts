// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from "vitest";
import { uniqueAccountNames } from "../components/screens/users/userMeta";
import type { DirectoryAccount } from "../types";

function account(subject: string, displayName: string | null): DirectoryAccount {
  return { subject, displayName, kind: "unclassified", enabled: true, applications: [], management: [], units: [] };
}

describe("uniqueAccountNames", () => {
  it("uses the profile name or fallback", () => {
    const first = account("0bcbfe94-aaaa", "Người duyệt");
    const second = account("50221223-bbbb", null);
    const names = uniqueAccountNames([first, second], "Chưa đặt tên");
    expect(names.get(first.subject)).toBe("Người duyệt");
    expect(names.get(second.subject)).toBe("Chưa đặt tên");
  });

  it("distinguishes accounts with identical names by subject", () => {
    const first = account("0bcbfe94-aaaa", "Người duyệt");
    const second = account("50221223-bbbb", "Người duyệt");
    const names = uniqueAccountNames([first, second], "Chưa đặt tên");
    expect(names.get(first.subject)).toBe("Người duyệt (0bcbfe94)");
    expect(names.get(second.subject)).toBe("Người duyệt (50221223)");
    const sharedPrefix = account("0bcbfe94-cccc", "Người duyệt");
    expect(uniqueAccountNames([first, sharedPrefix], "Chưa đặt tên").get(first.subject))
      .toBe("Người duyệt (0bcbfe94-aaaa)");
  });
});
