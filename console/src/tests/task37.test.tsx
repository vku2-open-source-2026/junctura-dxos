// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import App from "../App";
import { api } from "../services/apiClient";
import { vi as viStrings } from "../locales/vi";
import { installApiFetch, json } from "./apiMock";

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

function principal(overrides: Record<string, unknown>) {
  return {
    subject: "subject",
    issuer: "https://issuer.example",
    managementClient: "console",
    permissions: [],
    enabled: true,
    displayName: null,
    organization: null,
    jobTitle: null,
    kind: "admin",
    ...overrides,
  };
}

describe("Task 37 — organisation tree", () => {
  beforeEach(resetState);

  it("loads the selected unit's members and deployed applications from the API", async () => {
    installApiFetch([
      url => url.includes("/v1/directory/units?") ? json(200, {
        items: [{ unit: "unit-a", unitType: "team", name: "Đơn vị A" }], nextCursor: null,
      }) : undefined,
      url => url.includes("/v1/directory/units/unit-a/members?") ? json(200, {
        items: [{ subject: "member-a", groups: ["reviewers"] }], nextCursor: null,
      }) : undefined,
      url => url.includes("/v1/directory/principals") ? json(200, {
        items: [principal({ subject: "member-a", displayName: "Trần Thị Thành Viên" })], truncated: false,
      }) : undefined,
      url => url.includes("/v1/applications?") && url.includes("unit=unit-a") ? json(200, {
        items: [{ appId: "app-x", displayName: "App X" }], nextCursor: null,
      }) : undefined,
    ]);
    await openScreen("orgs");
    fireEvent.click(await screen.findByRole("button", { name: "Đơn vị A" }));
    expect(await screen.findByText("Trần Thị Thành Viên")).toBeInTheDocument();
    expect(screen.queryByText("member-a")).toBeNull();
    expect(await screen.findByRole("link", { name: "App X" })).toHaveAttribute("href", "#/apps/app-x");
    expect(screen.queryByText(viStrings.orgs.relationsTitle)).toBeNull();
  });
});

describe("Task 37 — users table", () => {
  beforeEach(resetState);

  it("loads more accounts and restarts from the first page when the search or filters change", async () => {
    const requests: URLSearchParams[] = [];
    const unit = { id: "office-a", name: "Đơn vị xét duyệt", groups: [] };
    const items = [
      { subject: "admin-1", displayName: "Nguyễn Văn A", kind: "admin", enabled: true, applications: [], units: [unit], management: [] },
      { subject: "staff-1", displayName: "Trần Văn B", kind: "staff", enabled: true, applications: [], units: [], management: [] },
    ];
    installApiFetch([
      url => url.includes("/v1/directory/units?") ? json(200, {
        items: [{ unit: unit.id, unitType: "office", name: unit.name }], nextCursor: null,
      }) : undefined,
      url => {
        if (!url.includes("/v1/directory/accounts?")) return undefined;
        const params = new URL(url, "https://console.example").searchParams;
        requests.push(params);
        if (params.has("q") || params.has("kind") || params.has("unit")) return json(200, { items: [items[0]], nextCursor: null });
        return params.get("cursor") === "page-two"
          ? json(200, { items: [items[1]], nextCursor: null })
          : json(200, { items: [items[0]], nextCursor: "page-two" });
      },
    ]);
    await openScreen("users");
    expect(await screen.findByText("Nguyễn Văn A")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: viStrings.users.loadMore }));
    expect(await screen.findByText("Trần Văn B")).toBeInTheDocument();
    expect(requests.at(-1)?.get("cursor")).toBe("page-two");

    fireEvent.change(screen.getByLabelText(viStrings.users.filterUnit), { target: { value: unit.id } });
    expect(await screen.findByText("Nguyễn Văn A")).toBeInTheDocument();
    expect(requests.at(-1)?.get("unit")).toBe(unit.id);
    expect(requests.at(-1)?.has("cursor")).toBe(false);
    expect(screen.queryByText("Trần Văn B")).toBeNull();

    fireEvent.change(screen.getByLabelText(viStrings.users.filterKind), { target: { value: "admin" } });
    expect(await screen.findByText("Nguyễn Văn A")).toBeInTheDocument();
    expect(requests.at(-1)?.get("kind")).toBe("admin");
    fireEvent.change(screen.getByPlaceholderText(viStrings.users.searchPlaceholder), { target: { value: "Nguyễn" } });
    expect(await screen.findByText("Nguyễn Văn A")).toBeInTheDocument();
    expect(requests.at(-1)?.get("q")).toBe("Nguyễn");
    expect(requests.at(-1)?.has("cursor")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: viStrings.users.viewAccount }));
    expect(await screen.findByText(viStrings.users.accountDrawerTitle)).toBeInTheDocument();
    expect(screen.queryByText(viStrings.users.tablePermissions)).toBeNull();
  });
});
