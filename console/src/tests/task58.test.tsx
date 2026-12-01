// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { I18nProvider } from "../locales/i18n";
import { vi as viStrings } from "../locales/vi";
import { GettingStarted } from "../components/screens/dashboard/GettingStarted";
import { PendingPanel } from "../components/screens/dashboard/PendingPanel";
import { timeAgo } from "../components/screens/dashboard/metrics";
import App from "../App";
import { api } from "../services/apiClient";
import { installApiFetch } from "./apiMock";

const pendingState = vi.hoisted(() => ({
  items: [] as Array<Record<string, unknown>>,
  loading: false,
}));

vi.mock("../services/pendingApprovals", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../services/pendingApprovals")>();
  return {
    ...actual,
    usePendingApprovals: () => ({
      items: pendingState.items,
      loading: pendingState.loading,
      error: false,
      refresh: async () => {},
      isSelf: () => false,
      canApprove: () => true,
      approve: async () => {},
      reject: async () => {},
    }),
  };
});

function renderWithI18n(node: React.ReactNode) {
  return render(<I18nProvider>{node}</I18nProvider>);
}

const today = viStrings.dashboard.today;

describe("Task 58 — timeAgo", () => {
  const now = Date.UTC(2026, 0, 10, 12, 0, 0);
  const iso = (msAgo: number) => new Date(now - msAgo).toISOString();

  it("formats the four brackets", () => {
    expect(timeAgo(iso(10_000), now, today)).toBe(today.justNow);
    expect(timeAgo(iso(5 * 60_000), now, today)).toBe(
      today.minutesAgo.replace("{n}", "5")
    );
    expect(timeAgo(iso(3 * 60 * 60_000), now, today)).toBe(
      today.hoursAgo.replace("{n}", "3")
    );
    expect(timeAgo(iso(2 * 24 * 60 * 60_000), now, today)).toBe(
      today.daysAgo.replace("{n}", "2")
    );
  });

  it("returns an em dash for an invalid date", () => {
    expect(timeAgo("not-a-date", now, today)).toBe("—");
  });
});

describe("Task 58 — GettingStarted", () => {
  beforeEach(cleanup);

  it("shows four steps and hides when clicking Hide", () => {
    renderWithI18n(<GettingStarted onNavigate={() => {}} />);
    const steps = today.startSteps;
    expect(steps).toHaveLength(4);
    for (const step of steps) {
      expect(screen.getByText(step.title)).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole("button", { name: today.startHide }));
    expect(screen.queryByText(steps[0].title)).toBeNull();
  });
});

describe("Task 58 — PendingPanel", () => {
  beforeEach(() => {
    cleanup();
    pendingState.items = [];
    pendingState.loading = false;
  });

  it("shows the empty state when there is nothing waiting", () => {
    renderWithI18n(<PendingPanel onNavigate={() => {}} />);
    expect(screen.getByText(today.pendingEmptyTitle)).toBeInTheDocument();
    expect(screen.getByText(today.pendingEmptyDesc)).toBeInTheDocument();
  });

  it("lists pending items with their labels", () => {
    pendingState.items = [
      {
        id: "application:a",
        kind: "application",
        createdAt: new Date().toISOString(),
        displayName: "Ứng dụng A",
      },
      {
        id: "grant:g",
        kind: "grant",
        createdAt: new Date().toISOString(),
      },
    ];
    renderWithI18n(<PendingPanel onNavigate={() => {}} />);
    expect(
      screen.getByText(today.pendingApp.replace("{name}", "Ứng dụng A"))
    ).toBeInTheDocument();
    expect(screen.getByText(today.pendingGrant)).toBeInTheDocument();
  });
});

describe("Task 58 — dashboard text", () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, "", "/");
    api.setBaseUrl("/api");
    api.setToken("test-token");
    installApiFetch();
  });

  it("does not contain the forbidden word", async () => {
    window.history.replaceState(null, "", "/#/dashboard");
    render(<App />);
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.dashboard.title,
    });
    expect(document.body.textContent ?? "").not.toContain("giám khảo");
  });
});
