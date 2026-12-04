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
import type { DirectoryAccount, TrustGraph } from "../types";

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

describe("Accounts by application", () => {
  beforeEach(resetState);

  it("lists each account under all its applications and leaves one unlinked group at the end", async () => {
    const base = { enabled: true, units: [], management: [], applications: [] };
    const workspace = { appId: "app-workspace", clientId: "workspace", name: null };
    const processor = { appId: "app-processor", clientId: "processor", name: null };
    const items: DirectoryAccount[] = [
      { ...base, subject: "admin", displayName: "An", kind: "admin" },
      { ...base, subject: "staff", displayName: "Bình", kind: "staff" },
      { ...base, subject: "user-a", displayName: "Chi", kind: "end-user", applications: [workspace, processor] },
      { ...base, subject: "user-b", displayName: "Dung", kind: "unclassified", applications: [{ ...workspace, name: "Workspace" }],
        units: [{ id: "unit-a", name: "Đơn vị A", groups: [] }] },
      { ...base, subject: "user-c", displayName: "Hà", kind: "unclassified",
        management: [{ clientId: "console", enabled: true, permissions: [] }] },
      { ...base, subject: "server", displayName: "Worker", kind: "application", applications: [workspace], enabled: false },
      { ...base, subject: "server-b", displayName: null, kind: "application", applications: [processor] },
      { ...base, subject: "server-c", displayName: null, kind: "application" },
    ];
    installApiFetch([
      url => url.includes("/v1/identity")
        ? json(200, { subject: "me", tenantId: "t", roles: ["core-reader"], consoleRole: "viewer" }) : undefined,
      url => url.includes("/v1/directory/accounts") ? json(200, {
        nextCursor: null, items,
      }) : undefined,
    ]);
    await openScreen("users");
    await screen.findByRole("rowheader", { name: "Workspace" });
    const table = screen.getByRole("table", { name: viStrings.users.title });
    const groups = [...table.querySelectorAll('th[scope="rowgroup"]')];
    expect(groups.map(group => group.textContent)).toEqual(["processor", "Workspace", viStrings.users.noApplication]);
    const expectedIds = [["user-a", "server-b"], ["user-a", "user-b", "server"], ["admin", "staff", "user-c", "server-c"]];
    groups.forEach((group, index) => {
      const groupRows = within(group.closest("tbody")!);
      expect(groupRows.getAllByRole("row")).toHaveLength(expectedIds[index].length + 1);
      for (const id of expectedIds[index]) {
        expect(groupRows.getByRole("cell", { name: id })).toBeInTheDocument();
      }
    });
    const serverRow = within(table).getByRole("cell", { name: "server" }).closest("tr")!;
    expect(within(serverRow).getByText(viStrings.users.statusDisabled)).toBeInTheDocument();
    expect(within(table).queryByText("Đơn vị A")).toBeNull();
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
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

  it("labels unit cards by type name and shows group and member names, never keys", async () => {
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
      (url) => url.includes("/v1/directory/accounts?") && url.includes("unit=unit-a")
        ? url.includes("cursor=")
          ? json(200, { nextCursor: null, items: [
              { subject: "u2", displayName: "Lê Thị Hai", kind: "staff", enabled: true, units: [], management: [], applications: [] },
            ] })
          : json(200, { nextCursor: "page-two", items: [
              { subject: "u1", displayName: "Lê Văn Một", kind: "staff", enabled: true, units: [], management: [], applications: [] },
            ] })
        : undefined,
    ]);
    await openScreen("orgs");
    await screen.findByText("Khối chuyên môn");
    expect(screen.getByRole("button", { name: "Đơn vị A" })).toHaveAccessibleDescription(/^Khối chuyên môn/);
    expect(screen.getByRole("button", { name: "Đơn vị B" })).toHaveAccessibleDescription(/^Khối hỗ trợ/);
    expect(screen.queryByText(/loai-1/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Đơn vị A" }));
    expect(await screen.findByText(viStrings.appAccess.groups)).toBeTruthy();
    expect(await screen.findByText("Lê Văn Một")).toBeTruthy();
    expect(screen.getByText("Lê Thị Hai")).toBeTruthy();
    expect(screen.getAllByText("Nhóm duyệt").length).toBeGreaterThan(1);
    expect(screen.getByText(`· ${viStrings.appAccess.groupCount.replace("{n}", "2")}`)).toBeTruthy();
    expect(screen.getByText(`· ${viStrings.appAccess.groupCount.replace("{n}", "1")}`)).toBeTruthy();
    expect(screen.queryByText(/nhom-x/)).toBeNull();
    expect(screen.queryByText("unit-a")).toBeNull();
  });
});
