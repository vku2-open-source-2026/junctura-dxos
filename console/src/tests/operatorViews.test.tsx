// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import App from "../App";
import { api } from "../services/apiClient";
import { vi as viStrings } from "../locales/vi";
import { I18nProvider } from "../locales/i18n";
import { FunctionTreeView } from "../components/explainers/FunctionTreeView";
import { LayersView } from "../components/explainers/LayersView";
import { TRUST_GRAPH_STRINGS } from "../components/explainers/trustGraph.i18n";
import { installApiFetch, json } from "./apiMock";
import type { TrustGraph } from "../types";

const s = TRUST_GRAPH_STRINGS.vi;
const day = 86_400_000;
const edge = (id: string, provider: string, consumer: string, cap: string, title: string, state: "active" | "pending") => ({
  grantId: id, providerAppId: provider, consumerAppId: consumer, capabilityId: cap, version: "1.0.0", title,
  operations: ["invoke" as const], revision: 1, state, createdAt: "2026-11-01T00:00:00Z",
  activatedAt: "2026-11-02T00:00:00Z", revokedAt: null, expiresAt: new Date(Date.now() + 30 * day).toISOString(),
});
const graph: TrustGraph = {
  scope: "tenant", truncated: false, generatedAt: "2026-11-10T00:00:00Z",
  nodes: [
    { appId: "a", displayName: "Danh bạ", state: "active", owned: false },
    { appId: "b", displayName: "Văn bản", state: "active", owned: false },
    { appId: "c", displayName: "Thông báo", state: "active", owned: false },
    { appId: "d", displayName: "Kho lưu", state: "active", owned: false },
  ],
  edges: [
    edge("g1", "a", "b", "cap-1", "Tra cứu liên hệ", "active"),
    edge("g2", "a", "c", "cap-1", "Tra cứu liên hệ", "pending"),
    edge("g3", "a", "b", "cap-2", "Tra cứu nhóm", "active"),
  ],
};

function resetState() {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  api.setBaseUrl("/api");
  api.setToken("test-token");
}

async function openScreen(hash: string) {
  window.history.replaceState(null, "", "/#/dashboard");
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: viStrings.dashboard.title });
  window.location.hash = `#/${hash}`;
  fireEvent(window, new HashChangeEvent("hashchange"));
}

describe("By-function tree", () => {
  beforeEach(resetState);

  it("lists providing application, then function, then the applications using it", () => {
    render(<I18nProvider><FunctionTreeView graph={graph} /></I18nProvider>);
    const provider = screen.getByText("Danh bạ").closest("li") as HTMLElement;
    expect(within(provider).getByText(s.fnProvides(2))).toBeTruthy();
    expect(within(provider).getByText("Tra cứu liên hệ")).toBeTruthy();
    expect(within(provider).getByText("Tra cứu nhóm")).toBeTruthy();
    expect(within(provider).getAllByText("Văn bản").length).toBe(2);
    expect(within(provider).getAllByText("Thông báo").length).toBe(1);
    expect(screen.getByText(new RegExp(s.fnIdle))).toBeTruthy();
    expect(screen.getByText(/Kho lưu/)).toBeTruthy();
  });
});

describe("Layers view", () => {
  beforeEach(resetState);

  it("draws the three layers and does not classify any application", async () => {
    installApiFetch([
      (url) =>
        url.includes("/v1/directory/organizations")
          ? json(200, { truncated: false, relations: [], root: { id: "t", name: "t", kind: "platform", children: [
              { id: "a", name: "Danh bạ", kind: "application", children: [] }] } })
          : undefined,
    ]);
    render(<I18nProvider><LayersView /></I18nProvider>);
    for (const layer of s.layers) expect(screen.getByText(layer.name)).toBeTruthy();
    expect(screen.getByText(/Lõi không phân biệt ứng dụng thuộc tầng nào/)).toBeTruthy();
    expect(await screen.findByText("Danh bạ")).toBeTruthy();
  });
});

describe("Sidebar, users and units", () => {
  beforeEach(resetState);

  it("does not repeat traffic and recent requests in the sidebar but keeps Today highlighted on them", async () => {
    installApiFetch();
    await openScreen("traffic");
    await screen.findByRole("heading", { level: 1, name: viStrings.dashboard.trafficTitle });
    const nav = screen.getByRole("complementary", { name: viStrings.session.navigation });
    expect(within(nav).queryByRole("button", { name: viStrings.modules.requests.label })).toBeNull();
    expect(within(nav).queryByRole("button", { name: viStrings.modules.traffic.label })).toBeNull();
    expect(
      within(nav).getAllByRole("button", { name: viStrings.modules.dashboard.label }).some((b) => b.getAttribute("aria-current") === "page")
    ).toBe(true);
  });

  it("groups accounts by type", async () => {
    installApiFetch([
      (url) =>
        url.includes("/v1/directory/principals")
          ? json(200, { truncated: false, items: [
              { subject: "s1", issuer: "i", managementClient: "console", permissions: [], enabled: true, displayName: "Quản trị A", organization: null, jobTitle: null, kind: "admin" },
              { subject: "s2", issuer: "i", managementClient: "console", permissions: [], enabled: true, displayName: "Ứng dụng B", organization: null, jobTitle: null, kind: "application" },
            ] })
          : undefined,
    ]);
    await openScreen("users");
    await screen.findByText("Quản trị A");
    expect(screen.getByText(new RegExp(`${viStrings.users.kindAdmin} · 1`))).toBeTruthy();
    expect(screen.getByText(new RegExp(`${viStrings.users.kindApplication} · 1`))).toBeTruthy();
  });

  it("groups units by type and shows the groups of a unit", async () => {
    installApiFetch([
      (url) => url.includes("/v1/directory/units?")
        ? json(200, { items: [
            { unit: "unit-a", unitType: "loai-1", name: "Đơn vị A" },
            { unit: "unit-b", unitType: "loai-2", name: "Đơn vị B" },
          ], nextCursor: null }) : undefined,
      (url) => url.includes("/v1/directory/units/unit-a/members?")
        ? json(200, { items: [
            { subject: "u1", groups: ["nhom-x"] }, { subject: "u2", groups: ["nhom-x", "nhom-y"] },
          ], nextCursor: null }) : undefined,
    ]);
    await openScreen("orgs");
    expect(await screen.findByText(`${viStrings.appAccess.unitTypeLabel}: loai-1`)).toBeTruthy();
    expect(screen.getByText(`${viStrings.appAccess.unitTypeLabel}: loai-2`)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Đơn vị A" }));
    expect(await screen.findByText(viStrings.appAccess.groups)).toBeTruthy();
    expect(await screen.findByText(viStrings.appAccess.groupCount.replace("{n}", "2"))).toBeTruthy();
    expect(screen.getByText(viStrings.appAccess.groupCount.replace("{n}", "1"))).toBeTruthy();
  });
});
