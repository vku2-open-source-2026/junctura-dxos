// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import type { DirectoryAccount } from "../../../types";

export function accountName(account: DirectoryAccount, unnamed: string): string {
  return account.displayName?.trim() || unnamed;
}
