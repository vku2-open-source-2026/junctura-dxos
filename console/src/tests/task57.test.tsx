// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import App from "../App";
import { api } from "../services/apiClient";
import { vi as viStrings } from "../locales/vi";
import { installApiFetch } from "./apiMock";

function resetState() {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  api.setBaseUrl("/api");
  api.setToken("test-token");
  installApiFetch();
}

describe("Task 57 — five navigation areas", () => {
  beforeEach(resetState);

  it("renders the sidebar groups in the required order with their labels", async () => {
    window.history.replaceState(null, "", "/#/dashboard");
    render(<App />);
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.dashboard.title,
    });

    const sidebar = screen.getByRole("complementary", {
      name: viStrings.session.navigation,
    });
    const nav = sidebar.querySelector("nav");
    if (!nav) throw new Error("sidebar navigation is missing");

    const groups = within(nav as HTMLElement).getAllByTestId("sidebar-group");
    expect(groups).toHaveLength(5);

    const labels = groups.map(
      (group) => group.querySelector("p")?.textContent?.trim() ?? ""
    );
    expect(labels).toEqual([
      viStrings.moduleGroups.home,
      viStrings.moduleGroups.apps,
      viStrings.moduleGroups.data,
      viStrings.moduleGroups.people,
      viStrings.moduleGroups.monitoring,
    ]);
  });
});
