// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../App";
import { api } from "../services/apiClient";
import { vi as viStrings } from "../locales/vi";
import { installApiFetch, json } from "./apiMock";
import type { ApiPage, DirectoryAccount } from "../types";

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
  await screen.findByRole("heading", {
    level: 1,
    name: viStrings.dashboard.title,
  });
  window.location.hash = `#/${hash}`;
  fireEvent(window, new HashChangeEvent("hashchange"));
}

describe("Task 37 — organisation tree", () => {
  beforeEach(resetState);

  it("keeps the live tree and unit details available when the type catalogue returns 403", async () => {
    installApiFetch([
      url => url.includes("/v1/directory/units?") ? json(200, {
        items: [
          { unit: "unit-a", unitType: "team", name: "Đơn vị A" },
          { unit: "unit-b", unitType: null, name: "Đơn vị B" },
        ], nextCursor: null,
      }) : undefined,
      url => url.includes("/v1/directory/unit-types?") || url.includes("/v1/directory/units/unit-a/groups?")
        ? json(403, { error: "forbidden" }) : undefined,
      url => url.includes("/v1/directory/units/unit-a/members?") ? json(200, {
        items: [{ subject: "member-a", groups: ["reviewers"], role: "role-from-api" }], nextCursor: null,
      }) : undefined,
      url => url.includes("/v1/directory/accounts?") && url.includes("unit=unit-a") ? json(200, {
        items: [{
          subject: "member-a", displayName: "Trần Thị Thành Viên", kind: "staff", enabled: true, management: [],
          applications: [{ appId: "app-y", clientId: "app-y-client", name: "App Y" }],
          units: [
            { id: "unit-a", name: "Đơn vị A", groups: [{ id: "reviewers", name: "Nhóm duyệt" }] },
            { id: "unit-b", name: "Đơn vị B", groups: [{ id: "reviewers", name: "Nhóm khác" }] },
          ],
        }], nextCursor: null,
      } satisfies ApiPage<DirectoryAccount>) : undefined,
      url => url.includes("/v1/applications?") && url.includes("unit=unit-a") ? json(200, {
        items: [{ appId: "app-x", displayName: "App X" }], nextCursor: null,
      }) : undefined,
    ]);
    await openScreen("orgs");
    const unit = await screen.findByRole("button", { name: "Đơn vị A" });
    const tree = screen.getByRole("region", { name: viStrings.appAccess.unitTree });
    expect(tree.querySelector(".org-tree-type")).toBeNull();
    expect(tree).not.toHaveTextContent(/team|unit-a|unit-b/);
    expect(screen.queryByText(viStrings.appAccess.orgTypeLoadFailed)).toBeNull();
    fireEvent.click(unit);
    expect(unit).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByText("Trần Thị Thành Viên")).toBeInTheDocument();
    expect(screen.getAllByText("Nhóm duyệt")).toHaveLength(2);
    expect(screen.queryByText("Nhóm khác")).toBeNull();
    expect(screen.queryByText("member-a")).toBeNull();
    expect(screen.queryByText("role-from-api")).toBeNull();
    expect(await screen.findByRole("link", { name: "App X" })).toHaveAttribute("href", "#/apps/app-x");
    expect(screen.queryByText("App Y")).toBeNull();
    expect(screen.queryByText(viStrings.orgs.relationsTitle)).toBeNull();
  });

  it("reads the type catalogue as a viewer and places units without parents in the same row", async () => {
    const catalogueAuth: (string | null)[] = [];
    installApiFetch([
      url => url.includes("/v1/identity") ? json(200, {
        subject: "reader", tenantId: "t", roles: ["core-reader"], consoleRole: "viewer",
      }) : undefined,
      url => url.includes("/v1/directory/units?") ? json(200, url.includes("cursor=") ? {
        items: [{ unit: "unit-b", unitType: "other", name: "Đơn vị Thật B" }], nextCursor: null,
      } : {
        items: [{ unit: "unit-a", unitType: "team", name: "Đơn vị Thật A" }], nextCursor: "more-units",
      }) : undefined,
      (url, init) => {
        if (!url.includes("/v1/directory/unit-types?")) return undefined;
        catalogueAuth.push(new Headers(init?.headers).get("Authorization"));
        return json(200, url.includes("cursor=") ? {
          items: [{ unitType: "team", name: "Loại A" }], nextCursor: null,
        } : {
          items: [{ unitType: "other", name: " " }], nextCursor: "more-types",
        });
      },
      url => url.includes("/v1/directory/units/unit-a/members?") ? json(200, {
        items: [{ subject: url.includes("cursor=") ? "b" : "a", groups: [] }],
        nextCursor: url.includes("cursor=") ? null : "more-members",
      }) : undefined,
      url => url.includes("/v1/applications?") && url.includes("unit=unit-a") ? json(200, {
        items: [{ appId: "app-a", displayName: "Alpha" }], nextCursor: null,
      }) : undefined,
    ]);

    await openScreen("orgs");
    const { appAccess: a } = viStrings;
    expect(screen.getByRole("combobox", { name: a.orgSource })).toHaveValue("");
    const unitA = await screen.findByRole("button", { name: "Đơn vị Thật A" });
    const unitB = screen.getByRole("button", { name: "Đơn vị Thật B" });
    const tree = screen.getByRole("region", { name: a.unitTree });
    const root = within(tree).getByText(a.spaceLabel).parentElement!;
    expect(tree.querySelectorAll(".org-tree-node")).toHaveLength(3);
    expect(within(tree).queryByRole("button", { name: "Loại A" })).toBeNull();
    expect(tree.querySelector("svg.org-tree-links path")).toHaveAttribute("d", expect.stringContaining(" H "));
    expect(parseInt(root.style.left)).toBe((parseInt(unitA.style.left) + parseInt(unitB.style.left)) / 2);
    expect(parseInt(root.style.top)).toBeLessThan(parseInt(unitA.style.top));
    expect(unitA.style.top).toBe(unitB.style.top);
    await waitFor(() => expect(unitA).toHaveAccessibleDescription("Loại A 2 người · 1 ứng dụng"));
    expect(catalogueAuth).toEqual(["Bearer test-token", "Bearer test-token"]);
    expect(unitB.querySelector(".org-tree-type")).toBeNull();
    expect(tree).not.toHaveTextContent(/team|other|unit-a|unit-b/);
    fireEvent.click(screen.getByRole("button", { name: a.zoomIn }));
    expect(screen.getByRole("button", { name: `${a.zoomReset} (125%)` })).toBeInTheDocument();
  });

  it("shows catalogue failures independently and reloads type names on refresh", async () => {
    let unavailable = true;
    installApiFetch([
      url => url.includes("/v1/directory/units?") ? json(200, {
        items: [{ unit: "unit-a", unitType: "team", name: "Đơn vị A" }], nextCursor: null,
      }) : undefined,
      url => url.includes("/v1/directory/unit-types?") ? unavailable
        ? json(503, { error: "unavailable" })
        : json(200, { items: [{ unitType: "team", name: "Loại A" }], nextCursor: null }) : undefined,
    ]);
    await openScreen("orgs");
    const unit = await screen.findByRole("button", { name: "Đơn vị A" });
    expect(await screen.findByText(viStrings.appAccess.orgTypeLoadFailed)).toBeInTheDocument();
    expect(unit.querySelector(".org-tree-type")).toBeNull();
    unavailable = false;
    fireEvent.click(screen.getByRole("button", { name: viStrings.common.refresh }));
    expect(await screen.findByText("Loại A")).toBeInTheDocument();
    expect(screen.queryByText(viStrings.appAccess.orgTypeLoadFailed)).toBeNull();
  });

  it("uses live parent references for multiple levels even when children arrive first", async () => {
    const parent = "2ef0d587-6ee8-4cc4-8af9-d7c12142ad13";
    installApiFetch([
      url => url.includes("/v1/directory/units?") ? json(200, {
        items: [
          { unit: "grandchild", name: "Nhóm A", parent: { unit: "child" } },
          { unit: "child", name: "Đơn vị A", parentUnit: parent },
          { unit: parent, name: "Khối A" },
          { unit: "other", name: "other", parentUnit: "unavailable" },
          { unit: "unknown", name: parent },
        ], nextCursor: null,
      }) : undefined,
    ]);
    await openScreen("orgs");
    const ancestor = await screen.findByRole("button", { name: "Khối A" });
    const child = screen.getByRole("button", { name: "Đơn vị A" });
    const grandchild = screen.getByRole("button", { name: "Nhóm A" });
    const unnamed = screen.getAllByRole("button", { name: viStrings.appAccess.unitUnnamed });
    expect(unnamed).toHaveLength(2);
    expect(child).toHaveAccessibleDescription(/^Trực thuộc Khối A/);
    expect(grandchild).toHaveAccessibleDescription(/^Trực thuộc Đơn vị A/);
    expect(unnamed[0].style.top).toBe(ancestor.style.top);
    expect(parseInt(child.style.top)).toBeGreaterThan(parseInt(ancestor.style.top));
    expect(parseInt(grandchild.style.top)).toBeGreaterThan(parseInt(child.style.top));
    expect(screen.getByRole("region", { name: viStrings.appAccess.unitTree })).not.toHaveTextContent(parent);
  });

  it("wraps many live units and connects every card to its row", async () => {
    installApiFetch([
      url => url.includes("/v1/directory/units?") ? json(200, {
        items: Array.from({ length: 10 }, (_, n) => ({ unit: `id-${n}`, name: `Đơn vị ${n}` })),
        nextCursor: null,
      }) : undefined,
    ]);
    await openScreen("orgs");
    await screen.findByRole("button", { name: "Đơn vị 0" });
    const tree = screen.getByRole("region", { name: viStrings.appAccess.unitTree });
    const cards = [...tree.querySelectorAll<HTMLElement>(".org-tree-unit")];
    const rowTops = cards.map(card => card.style.top);
    expect([...new Set(rowTops)].map(top => rowTops.filter(y => y === top).length)).toEqual([8, 2]);
    const path = tree.querySelector(".org-tree-links path")?.getAttribute("d");
    for (const { style } of cards) {
      const center = parseInt(style.left) + parseInt(style.width) / 2;
      const top = parseInt(style.top);
      expect(path).toContain(`M ${center} ${top - 22} V ${top}`);
    }
  });

  it("opens an example branch and its local details, then returns to live data", async () => {
    const fetchMock = installApiFetch([
      url => url.includes("/v1/directory/units?") ? json(200, {
        items: [{ unit: "unit-live", unitType: "team", name: "Đơn vị Thật" }], nextCursor: null,
      }) : undefined,
    ]);
    const directoryCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).includes("/v1/directory/"));
    await openScreen("orgs");
    const { appAccess: a } = viStrings;
    const source = await screen.findByRole("combobox", { name: a.orgSource });
    const live = await screen.findByRole("button", { name: "Đơn vị Thật" });
    await waitFor(() => expect(live).toHaveAccessibleDescription("0 người · 0 ứng dụng"));
    const liveCalls = directoryCalls().length;
    expect(within(source).getAllByRole("option")).toHaveLength(5);

    fireEvent.change(source, { target: { value: "a" } });
    expect(await screen.findByText(a.orgExampleNotice)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Đơn vị Thật" })).toBeNull();
    const parent = screen.getByRole("button", { name: "Khối A" });
    const child = screen.getByRole("button", { name: "Nhóm A1" });
    expect(parseInt(child.style.top)).toBeGreaterThan(parseInt(parent.style.top));
    expect(child).toHaveAccessibleDescription(/Trực thuộc Khối A/);
    fireEvent.click(parent);
    expect(screen.getByRole("heading", { name: "Khối A" })).toBeInTheDocument();
    expect(screen.getByText("Thành viên A-1")).toBeInTheDocument();
    expect(screen.getAllByText("Nhóm Alpha").length).toBeGreaterThan(0);
    expect(screen.getByText("Ứng dụng Alpha")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ứng dụng Alpha" })).toBeNull();
    expect(directoryCalls()).toHaveLength(liveCalls);
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method && init.method !== "GET")).toHaveLength(0);

    fireEvent.change(source, { target: { value: "" } });
    expect(await screen.findByRole("button", { name: "Đơn vị Thật" })).toBeInTheDocument();
    expect(screen.queryByText(a.orgExampleNotice)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Khối A" })).toBeNull();
    expect(directoryCalls().length).toBeGreaterThan(liveCalls);
  });

  it("fits each example into non-overlapping rows and columns", async () => {
    installApiFetch();
    await openScreen("orgs");
    const { appAccess: a } = viStrings;
    const source = await screen.findByRole("combobox", { name: a.orgSource });

    for (const [id, count] of [["a", 6], ["b", 11], ["c", 5], ["d", 30]] as const) {
      fireEvent.change(source, { target: { value: id } });
      const tree = await screen.findByRole("region", { name: a.unitTree });
      expect(tree.querySelectorAll(".org-tree-unit")).toHaveLength(count);
      const cards = [...tree.querySelectorAll<HTMLElement>(".org-tree-node")].map(({ style }) => ({
        x: parseFloat(style.left), y: parseFloat(style.top),
        width: parseFloat(style.width), height: parseFloat(style.height),
      }));
      for (const [index, first] of cards.entries()) {
        for (const second of cards.slice(index + 1)) {
          expect(first.x < second.x + second.width && second.x < first.x + first.width &&
            first.y < second.y + second.height && second.y < first.y + first.height).toBe(false);
        }
      }
    }
  });

  it("keeps the chosen example in presentation mode at a larger zoom", async () => {
    installApiFetch();
    const prototype = HTMLDialogElement.prototype;
    const previous = Object.getOwnPropertyDescriptor(prototype, "showModal");
    Object.defineProperty(prototype, "showModal", {
      configurable: true,
      value(this: HTMLDialogElement) { this.open = true; },
    });
    try {
      await openScreen("orgs");
      const { appAccess: a } = viStrings;
      fireEvent.change(await screen.findByRole("combobox", { name: a.orgSource }), { target: { value: "b" } });
      fireEvent.click(screen.getByRole("button", { name: a.orgPresent }));
      const dialog = await screen.findByRole("dialog", { name: a.orgPresent });
      expect(within(dialog).getByRole("combobox", { name: a.orgSource })).toHaveValue("b");
      expect(within(dialog).getByText(a.orgExampleNotice)).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: `${a.zoomReset} (125%)` })).toBeInTheDocument();
      fireEvent(dialog, new Event("cancel", { cancelable: true }));
      expect(screen.queryByRole("dialog", { name: a.orgPresent })).toBeNull();
      expect(screen.getByRole("combobox", { name: a.orgSource })).toHaveValue("b");
    } finally {
      if (previous) Object.defineProperty(prototype, "showModal", previous);
      else Reflect.deleteProperty(prototype, "showModal");
    }
  });
});

describe("Task 37 — users table", () => {
  beforeEach(resetState);

  it("loads every page and combines application filtering with name search", async () => {
    const requests: URLSearchParams[] = [];
    const second = { appId: "app-b", clientId: "second", name: "App B" };
    const items: DirectoryAccount[] = [
      { subject: "account-a", displayName: "Nguyễn Văn A", kind: "admin", enabled: true, units: [], management: [],
        applications: [{ appId: "app-a", clientId: "first", name: "App A" }] },
      { subject: "account-b", displayName: "Nguyễn Văn B", kind: "staff", enabled: true, units: [], management: [],
        applications: [second] },
      { subject: "account-c", displayName: "Trần Văn C", kind: "end-user", enabled: true, units: [], management: [],
        applications: [] },
      { subject: "account-d", displayName: "Trần Văn D", kind: "end-user", enabled: true, units: [], management: [],
        applications: [second, { appId: "app-d", clientId: "fourth", name: null }] },
    ];
    installApiFetch([
      url => {
        if (!url.includes("/v1/directory/accounts?")) return undefined;
        const params = new URL(url, "https://console.example").searchParams;
        requests.push(params);
        return params.get("cursor") === "page-two"
          ? json(200, { items: items.slice(1), nextCursor: null })
          : json(200, { items: items.slice(0, 1), nextCursor: "page-two" });
      },
    ]);
    await openScreen("users");
    expect(await screen.findByText("Nguyễn Văn B")).toBeInTheDocument();
    expect(requests.map(params => [...params.keys()])).toEqual([["limit"], ["limit", "cursor"]]);
    expect(requests[1].get("cursor")).toBe("page-two");

    const filter = screen.getByLabelText(viStrings.users.filterApplication);
    const search = screen.getByPlaceholderText(viStrings.users.searchPlaceholder);
    fireEvent.change(filter, { target: { value: "app:app-d" } });
    expect(screen.getByRole("rowheader", { name: "fourth" })).toBeInTheDocument();
    expect(screen.getByText("Trần Văn D")).toBeInTheDocument();
    expect(screen.queryByText("Nguyễn Văn B")).toBeNull();
    fireEvent.change(filter, { target: { value: "app:app-b" } });
    expect(screen.getByText("Nguyễn Văn B")).toBeInTheDocument();
    expect(screen.getByText("Trần Văn D")).toBeInTheDocument();
    expect(screen.queryByText("Nguyễn Văn A")).toBeNull();
    fireEvent.change(search, { target: { value: " account-b " } });
    expect(screen.getByText(viStrings.users.noMatchesTitle)).toBeInTheDocument();
    fireEvent.change(search, { target: { value: " NGUYỄN " } });
    expect(screen.getByText("Nguyễn Văn B")).toBeInTheDocument();
    expect(screen.queryByText("Nguyễn Văn A")).toBeNull();
    expect(screen.queryByText("Trần Văn D")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: viStrings.users.viewAccount }));
    expect(await screen.findByText(viStrings.users.accountDrawerTitle)).toBeInTheDocument();
    expect(screen.queryByText(viStrings.users.tablePermissions)).toBeNull();

    fireEvent.change(filter, { target: { value: "unlinked" } });
    expect(screen.getByText(viStrings.users.noMatchesTitle)).toBeInTheDocument();
    fireEvent.change(search, { target: { value: "" } });
    expect(screen.getByText("Trần Văn C")).toBeInTheDocument();
    expect(screen.queryByText("Nguyễn Văn B")).toBeNull();
    expect(requests).toHaveLength(2);
  });
});
