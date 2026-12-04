// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import App from "../App";
import { api } from "../services/apiClient";
import { vi as viStrings } from "../locales/vi";
import { I18nProvider } from "../locales/i18n";
import { TrustGraphView, buildZones } from "../components/explainers/TrustGraphView";
import { WhoBorrowsView } from "../components/explainers/WhoBorrowsView";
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

describe("Who borrows what", () => {
  beforeEach(resetState);

  it("lists, per application name, what it borrows and from which application", () => {
    render(<I18nProvider><WhoBorrowsView graph={graph} /></I18nProvider>);
    const card = (appName: string) => screen.getAllByText(appName).map((el) => el.closest("li") as HTMLElement).find((li) => li.querySelector("ul") || li.textContent?.includes(s.borrowNothing)) as HTMLElement;
    const board = card("Văn bản");
    expect(within(board).getAllByText(/^mượn/).length).toBe(2);
    expect(within(board).getAllByText("Danh bạ").length).toBe(2);
    expect(within(board).getByText("Tra cứu liên hệ")).toBeTruthy();
    expect(within(board).getByText("Tra cứu nhóm")).toBeTruthy();
    const notices = card("Thông báo");
    expect(within(notices).getByText("Tra cứu liên hệ")).toBeTruthy();
    expect(within(notices).getByText(s.state.pending)).toBeTruthy();
    // the lender and the unconnected application say they borrow nothing; no "function" jargon
    expect(within(card("Danh bạ")).getByText(s.borrowLends(1))).toBeTruthy();
    expect(within(card("Kho lưu")).getByText(s.borrowNothing)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/chức năng/);
  });
});

describe("Layers view", () => {
  beforeEach(resetState);

  it("counts the applications really plugged in and the wires really in force", () => {
    render(<I18nProvider><LayersView graph={graph} /></I18nProvider>);
    expect(screen.getByText(s.layersAppsCount(4))).toBeTruthy();
    // g1 and g3 are active, both a -> b; g2 is pending and not counted
    expect(screen.getByText(s.layersWiring(2, 2))).toBeTruthy();
    expect(screen.getByText(s.layersGatewayCount(4))).toBeTruthy();
    expect(screen.getByText(s.layerCore.name)).toBeTruthy();
    const tile = (appName: string) => screen.getAllByText(appName).map((el) => el.closest("li") as HTMLElement).find((li) => li.textContent?.includes("·")) as HTMLElement;
    expect(within(tile("Danh bạ")).getByText(s.layersTileLinks(0, 1))).toBeTruthy();
    expect(within(tile("Văn bản")).getByText(s.layersTileLinks(1, 0))).toBeTruthy();
    expect(within(tile("Kho lưu")).getByText(s.layersTileLinks(0, 0))).toBeTruthy();
    expect(screen.getByText(/lõi không biết ứng dụng thuộc tầng nào/)).toBeTruthy();
  });
});

describe("Zones and dragging on the map", () => {
  beforeEach(resetState);

  it("puts linked applications in one band, unconnected ones in their own, and bands never overlap", () => {
    const zones = buildZones(graph.nodes, [{ provider: "a", consumer: "b" }, { provider: "a", consumer: "c" }]);
    expect(zones.map((z) => z.nodes.map((n) => n.appId).sort())).toEqual([["a", "b", "c"], ["d"]]);
    expect(zones[1].idle).toBe(true);
    expect(zones[1].y).toBeGreaterThanOrEqual(zones[0].y + zones[0].h);
  });

  it("moves an application by dragging and keeps it inside its band", () => {
    render(<I18nProvider><TrustGraphView graph={graph} now={Date.parse("2026-11-10T00:00:00Z")} /></I18nProvider>);
    const node = screen.getByTestId("tg-node-a");
    const at = () => node.querySelector("g")?.style.transform ?? "";
    const before = at();
    const svg = node.closest("svg") as SVGSVGElement;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 680, height: 400, right: 680, bottom: 400, x: 0, y: 0, toJSON: () => ({}) });
    const pointer = (type: string, clientX: number, clientY: number) =>
      fireEvent(node, new MouseEvent(type, { bubbles: true, clientX, clientY }));
    pointer("pointerdown", 300, 100);
    pointer("pointermove", 5000, 90);
    pointer("pointerup", 5000, 90);
    expect(at()).not.toBe(before);
    expect(at()).toMatch(/translate\((\d+(?:\.\d+)?)px/);
    const x = Number(at().match(/translate\((\d+(?:\.\d+)?)px/)?.[1]);
    expect(x).toBeLessThanOrEqual(680);
    // a drag is not a click: nothing got selected
    expect(screen.getByText(s.hint)).toBeTruthy();
  });
});

describe("Account names and roles", () => {
  beforeEach(resetState);

  it("names accounts from where they come from, and shows a console role instead of core roles", async () => {
    const principal = (subject: string, mc: string, permissions: string[]) => ({
      subject, issuer: "i", managementClient: mc, permissions, enabled: true, displayName: null, organization: null, jobTitle: null, kind: null,
    });
    installApiFetch([
      (url) => url.includes("/v1/identity") ? json(200, { subject: "me", tenantId: "t", roles: ["core-reader"], consoleRole: "viewer" }) : undefined,
      (url) => url.includes("/v1/directory/principals")
        ? json(200, { truncated: false, items: [
            principal("srv", "m", ["trust.write"]), principal("ap", "m", ["trust.approve"]),
            principal("p1", "health-web", ["audit.read"]), principal("p2", "health-web", ["audit.read"]),
          ] }) : undefined,
      (url) => url.includes("/v1/applications?")
        ? json(200, { items: [
            { appId: "a1", displayName: "Bệnh viện", ownerSubject: "srv", state: "active" },
            { appId: "a2", displayName: "Cũ", ownerSubject: "srv", state: "revoked" },
          ], nextCursor: null }) : undefined,
    ]);
    await openScreen("users");
    expect(await screen.findByText(`${viStrings.users.nameServer} · Bệnh viện`)).toBeTruthy();
    expect(screen.getByText(viStrings.users.nameApprover)).toBeTruthy();
    expect(screen.getByText(`${viStrings.users.namePortalStaff} 1`)).toBeTruthy();
    expect(screen.getByText(`${viStrings.users.namePortalStaff} 2`)).toBeTruthy();
    const nav = screen.getByRole("complementary", { name: viStrings.session.navigation });
    expect(within(nav).getByText(viStrings.session.roleViewer)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/core-reader|core-writer/);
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

  it("sub-groups application accounts by the application they own", async () => {
    const principal = (subject: string, displayName: string | null, kind: "admin" | "application" | null) => ({
      subject, issuer: "i", managementClient: "m", permissions: [], enabled: true, displayName, organization: null, jobTitle: null, kind,
    });
    const app = (appId: string, displayName: string, ownerSubject: string) => ({ appId, displayName, ownerSubject, state: "active" });
    installApiFetch([
      (url) => url.includes("/v1/directory/principals")
        ? json(200, { truncated: false, items: [
            principal("s1", "Quản trị A", "admin"),
            principal("s2", "Tài khoản máy chủ", null),
            principal("s3", "Tài khoản riêng", "application"),
            principal("s4", "Chưa gắn", "application"),
          ] }) : undefined,
      (url) => url.includes("/v1/applications?")
        ? json(200, { items: [
            app("a1", "Lịch họp", "s2"), app("a2", "Danh bạ", "s2"), app("a3", "Văn bản", "s3"),
          ], nextCursor: null }) : undefined,
    ]);
    await openScreen("users");
    await screen.findByText("Quản trị A");
    expect(await screen.findByText(`${viStrings.users.ownerApps}: Danh bạ · Lịch họp`)).toBeTruthy();
    expect(screen.getByText(`${viStrings.users.ownerApps}: Văn bản`)).toBeTruthy();
    expect(screen.getByText(viStrings.users.ownerUnknown)).toBeTruthy();
    // an untyped account that owns applications counts as an application account
    expect(screen.getByText(new RegExp(`${viStrings.users.kindApplication} · 3`))).toBeTruthy();
    expect(screen.queryByText(new RegExp(`${viStrings.users.kindUnknown} · `))).toBeNull();
  });

  it("gives every account a role from its permissions and ties portal staff to their application", async () => {
    const principal = (subject: string, managementClient: string, permissions: string[]) => ({
      subject, issuer: "i", managementClient, permissions, enabled: true, displayName: null, organization: null, jobTitle: null, kind: null,
    });
    installApiFetch([
      (url) => url.includes("/v1/directory/principals")
        ? json(200, { truncated: false, items: [
            principal("s1", "health-portal-web", ["audit.read"]),
            principal("s2", "console", ["applications.approve", "trust.approve", "audit.read"]),
            principal("s3", "console", ["directory.write"]),
            principal("s4", "console", ["audit.read"]),
            principal("s5", "console", []),
          ] }) : undefined,
      (url) => url.includes("/v1/applications?")
        ? json(200, { items: [
            { appId: "a1", displayName: "Cổng sức khỏe", ownerSubject: "x", state: "active", oauthClientId: "health-portal-backend-demo" },
            { appId: "a2", displayName: "Cổng đã thu hồi", ownerSubject: "x", state: "revoked", oauthClientId: "health-portal-old" },
          ], nextCursor: null }) : undefined,
    ]);
    await openScreen("users");
    expect(await screen.findByText(`${viStrings.users.ownerApps}: Cổng sức khỏe`)).toBeTruthy();
    for (const label of [viStrings.users.rolePortalStaff, viStrings.users.roleApprover, viStrings.users.roleDirectory, viStrings.users.roleViewer, viStrings.users.roleOther]) {
      expect(screen.getAllByText(new RegExp(`^${label}( · 1)?$`)).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText(new RegExp(`${viStrings.users.kindUnknown}`))).toBeNull();
  });

  it("groups units by type name and shows group and member names, never keys", async () => {
    installApiFetch([
      (url) => url.includes("/v1/directory/units?")
        ? json(200, { items: [
            { unit: "unit-a", unitType: "loai-1", name: "Đơn vị A" },
            { unit: "unit-b", unitType: "loai-2", name: "Đơn vị B" },
          ], nextCursor: null }) : undefined,
      (url) => url.includes("/v1/directory/unit-types?")
        ? json(200, { items: [
            { unitType: "loai-1", name: "Khối chuyên môn" }, { unitType: "loai-2", name: "Khối hỗ trợ" },
          ], nextCursor: null }) : undefined,
      (url) => url.includes("/v1/directory/units/unit-a/groups?")
        ? json(200, { items: [
            { unit: "unit-a", group: "nhom-x", name: "Nhóm duyệt" }, { unit: "unit-a", group: "nhom-y", name: "Nhóm xem" },
          ], nextCursor: null }) : undefined,
      (url) => url.includes("/v1/directory/units/unit-a/members?")
        ? json(200, { items: [
            { subject: "u1", groups: ["nhom-x"] }, { subject: "u2", groups: ["nhom-x", "nhom-y"] },
          ], nextCursor: null }) : undefined,
      (url) => url.includes("/v1/directory/principals")
        ? json(200, { truncated: false, items: [
            { subject: "u1", issuer: "i", managementClient: "c", permissions: [], enabled: true, displayName: "Lê Văn Một", organization: null, jobTitle: null, kind: "admin" },
          ] }) : undefined,
    ]);
    await openScreen("orgs");
    expect(await screen.findByText("Khối chuyên môn")).toBeTruthy();
    expect(screen.getByText("Khối hỗ trợ")).toBeTruthy();
    expect(screen.queryByText(/loai-1/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Đơn vị A" }));
    expect(await screen.findByText(viStrings.appAccess.groups)).toBeTruthy();
    expect(await screen.findByText("Lê Văn Một")).toBeTruthy();
    expect(screen.getAllByText("Nhóm duyệt").length).toBeGreaterThan(1);
    expect(screen.getByText(`· ${viStrings.appAccess.groupCount.replace("{n}", "2")}`)).toBeTruthy();
    expect(screen.getByText(`· ${viStrings.appAccess.groupCount.replace("{n}", "1")}`)).toBeTruthy();
    expect(screen.queryByText(/nhom-x/)).toBeNull();
    expect(screen.queryByText("unit-a")).toBeNull();
  });
});
