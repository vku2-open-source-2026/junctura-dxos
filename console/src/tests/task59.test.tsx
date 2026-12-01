// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import App from "../App";
import { api } from "../services/apiClient";
import { installApiFetch } from "./apiMock";
import { vi as viStrings } from "../locales/vi";

function renderLanding() {
  localStorage.clear();
  sessionStorage.clear();
  api.setBaseUrl("/api");
  api.setToken(null);
  installApiFetch();
  window.history.replaceState(null, "", "/#/welcome");
  return render(<App />);
}

describe("Landing page hero cards (task 59)", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("renders the platform layers diagram only once", async () => {
    renderLanding();
    const headings = await screen.findAllByRole("heading", {
      name: viStrings.landing.layersTitle,
    });
    expect(headings).toHaveLength(1);
  });

  it("shows the three hero cards", async () => {
    renderLanding();
    for (const card of viStrings.landing.heroCards) {
      expect(await screen.findByText(card.title)).toBeInTheDocument();
      expect(screen.getByText(card.desc)).toBeInTheDocument();
    }
  });

  it("does not contain the word 'giám khảo'", async () => {
    renderLanding();
    await screen.findByRole("heading", { name: viStrings.landing.layersTitle });
    expect(document.body.textContent ?? "").not.toContain("giám khảo");
  });
});
