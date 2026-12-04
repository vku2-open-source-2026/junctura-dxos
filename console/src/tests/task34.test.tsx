// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import App from "../App";
import { api } from "../services/apiClient";
import { vi as viStrings } from "../locales/vi";
import { installApiFetch, json, TEST_IDENTITY } from "./apiMock";
import type { ApiPage, DirectoryAccount } from "../types";

function resetState() {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  api.setBaseUrl("/api");
  api.setToken("test-token");
}

function renderAt(hash: string) {
  window.history.replaceState(null, "", `/#/${hash}`);
  return render(<App />);
}

async function openScreen(hash: string) {
  renderAt("dashboard");
  await screen.findByRole("heading", {
    level: 1,
    name: viStrings.dashboard.title,
  });
  window.location.hash = `#/${hash}`;
  fireEvent(window, new HashChangeEvent("hashchange"));
}

function trafficFixture() {
  const buckets = Array.from({ length: 60 }, (_, index) => ({
    at: new Date(Date.UTC(2026, 10, 10, 0, index)).toISOString(),
    requests: index % 5 === 0 ? 4 : 2,
    errors4xx: index % 5 === 0 ? 1 : 0,
    errors5xx: index === 30 ? 1 : 0,
    avgLatencyMs: 20 + index,
    maxLatencyMs: 40 + index,
  }));
  return {
    from: buckets[0].at,
    to: "2026-11-10T01:00:00.000Z",
    intervalSeconds: 60,
    buckets,
    totals: {
      requests: buckets.reduce((sum, bucket) => sum + bucket.requests, 0),
      errors4xx: buckets.reduce((sum, bucket) => sum + bucket.errors4xx, 0),
      errors5xx: 1,
      avgLatencyMs: 49,
      maxLatencyMs: 99,
    },
  };
}

function recentFixture() {
  return {
    items: [
      {
        at: "2026-11-10T00:59:30.000Z",
        method: "GET",
        path: "/v1/applications",
        status: 200,
        durationMs: 12.4,
      },
      {
        at: "2026-11-10T00:59:00.000Z",
        method: "POST",
        path: "/v1/trust/grants",
        status: 403,
        durationMs: 31,
      },
    ],
  };
}

function directoryFixture() {
  return { items: [{ unit: "unit-a", unitType: "team", name: "Đơn vị A" }], nextCursor: null };
}

function accountsFixture(): ApiPage<DirectoryAccount> {
  return {
    items: [
      {
        subject: "test-operator", enabled: true, displayName: "Nguyễn Văn A", kind: "admin",
        applications: [],
        units: [{ id: "unit-a", name: "Đơn vị xét duyệt Đà Nẵng", groups: [{ id: "team-a", name: "Nhóm duyệt" }] }],
        management: [
          { clientId: "console", enabled: true, permissions: ["applications.write"] },
          { clientId: "operations", enabled: false, permissions: ["audit.read"] },
        ],
      },
      {
        subject: "another-account", enabled: false, displayName: null, kind: "application",
        units: [], management: [], applications: [],
      },
    ],
    nextCursor: null,
  };
}

describe("Task 34 — grouped sidebar", () => {
  beforeEach(resetState);

  it("shows all screens grouped and a docs footer item", async () => {
    installApiFetch();
    renderAt("dashboard");
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.dashboard.title,
    });
    const sidebar = screen.getByRole("complementary", {
      name: viStrings.session.navigation,
    });
    const nav = sidebar.querySelector("nav");
    expect(nav).not.toBeNull();
    const labels = within(nav as HTMLElement)
      .getAllByRole("button")
      .map((button) => button.textContent?.trim());
    expect(labels).toEqual([
      viStrings.modules.dashboard.label,
      viStrings.modules.queue.label,
      viStrings.modules.ecosystem.label,
      viStrings.modules.apps.label,
      viStrings.modules["connect-map"].label,
      viStrings.modules.caps.label,
      viStrings.modules.catalog.label,
      viStrings.modules["access-requests"].label,
      viStrings.modules.grants.label,
      viStrings.modules.records.label,
      viStrings.modules.files.label,
      viStrings.modules.lineage.label,
      viStrings.modules.orgs.label,
      viStrings.modules.users.label,
      viStrings.modules.consents.label,
      viStrings.modules.emergency.label,
      viStrings.modules.audit.label,
      viStrings.modules.workflows.label,
      viStrings.modules.settings.label,
      viStrings.platform.docsApi,
    ]);
  });
});

describe("Task 34 — dashboard tabs and traffic chart", () => {
  beforeEach(resetState);

  it("renders 60 chart points from the traffic fixture", async () => {
    installApiFetch([
      (url) =>
        url.includes("/v1/metrics/traffic")
          ? json(200, trafficFixture())
          : undefined,
      (url) =>
        url.includes("/v1/metrics/requests")
          ? json(200, recentFixture())
          : undefined,
    ]);
    renderAt("dashboard");
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.dashboard.title,
    });
    await waitFor(() => {
      expect(screen.getAllByTestId("traffic-point")).toHaveLength(60);
    });
  });

  it("navigates from the overview to the traffic and request tabs", async () => {
    installApiFetch([
      (url) =>
        url.includes("/v1/metrics/traffic")
          ? json(200, trafficFixture())
          : undefined,
      (url) =>
        url.includes("/v1/metrics/requests")
          ? json(200, recentFixture())
          : undefined,
    ]);
    renderAt("dashboard");
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.dashboard.title,
    });
    const tabs = await screen.findByRole("navigation", {
      name: viStrings.pageTabs.label,
    });
    fireEvent.click(
      within(tabs).getByRole("button", {
        name: viStrings.modules.traffic.label,
      })
    );
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.dashboard.trafficTitle,
    });
    fireEvent.click(
      within(tabs).getByRole("button", {
        name: viStrings.modules.requests.label,
      })
    );
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.dashboard.logsTitle,
    });
  });

  it("shows a friendly empty state when the core has no requests", async () => {
    installApiFetch();
    renderAt("dashboard");
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.dashboard.title,
    });
    expect(
      (await screen.findAllByText(viStrings.dashboard.noRequestsTitle)).length
    ).toBeGreaterThan(0);
  });
});

describe("Task 34 — users and organisations from the directory API", () => {
  beforeEach(resetState);

  it("shows account status and exact permissions per management client", async () => {
    installApiFetch([
      (url) =>
        url.includes("/v1/identity")
          ? json(200, { ...TEST_IDENTITY, preferredUsername: "nguyen.van.a" })
          : undefined,
      (url) =>
        url.includes("/v1/directory/accounts")
          ? json(200, accountsFixture())
          : undefined,
    ]);
    await openScreen("users");
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.users.title,
    });
    expect(await screen.findByText("Nguyễn Văn A")).toBeInTheDocument();
    expect(screen.getByText(viStrings.users.unnamed)).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: viStrings.users.noApplication })).toBeInTheDocument();
    expect(screen.getByText(viStrings.users.statusDisabled)).toBeInTheDocument();
    const accountRow = screen.getByRole("rowheader", { name: "Nguyễn Văn A" }).closest("tr")!;
    expect(within(accountRow).getByText("test-operator")).toBeInTheDocument();
    expect(screen.queryByText("Đơn vị xét duyệt Đà Nẵng")).toBeNull();

    fireEvent.click(within(accountRow).getByRole("button", { name: viStrings.users.viewAccount }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Đơn vị xét duyệt Đà Nẵng")).toBeInTheDocument();
    expect(within(dialog).getByText("Nhóm duyệt")).toBeInTheDocument();
    expect(within(dialog).getByText(viStrings.users.tablePermissions)).toBeInTheDocument();
    const consoleClient = within(dialog).getByRole("heading", { name: "console" }).closest("section")!;
    expect(within(consoleClient).getByText("applications.write")).toBeInTheDocument();
    const operationsClient = within(dialog).getByRole("heading", { name: "operations" }).closest("section")!;
    expect(within(operationsClient).getByText("audit.read")).toBeInTheDocument();
    expect(within(operationsClient).getByText(viStrings.users.statusDisabled)).toBeInTheDocument();
  });

  it("shows a friendly permission message when the directory returns 403", async () => {
    installApiFetch([
      (url) =>
        url.includes("/v1/directory/accounts")
          ? json(403, { error: "forbidden" })
          : undefined,
    ]);
    await openScreen("users");
    expect(
      await screen.findByText(viStrings.common.forbiddenView)
    ).toBeInTheDocument();
  });

  it("shows a friendly permission message when organisations return 403", async () => {
    installApiFetch([
      (url) =>
        url.includes("/v1/directory/units?")
          ? json(403, { error: "forbidden" })
          : undefined,
    ]);
    await openScreen("orgs");
    expect(
      await screen.findByText(viStrings.common.forbiddenView)
    ).toBeInTheDocument();
  });

  it("draws the organisation tree and opens a node detail card", async () => {
    installApiFetch([
      (url) =>
        url.includes("/v1/directory/units?")
          ? json(200, directoryFixture())
          : undefined,
    ]);
    await openScreen("orgs");
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.orgs.title,
    });
    fireEvent.click(await screen.findByRole("button", { name: "Đơn vị A" }));
    expect(await screen.findByRole("heading", { name: viStrings.appAccess.members })).toBeInTheDocument();
    expect(await screen.findByText(viStrings.appAccess.noUnitApps)).toBeInTheDocument();
  });
});
