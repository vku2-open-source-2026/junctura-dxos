// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import App from "../App";
import { api } from "../services/apiClient";
import { vi as viStrings } from "../locales/vi";
import { installApiFetch, json } from "./apiMock";
import type { CapabilityCatalogItem } from "../types";

function resetState() {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  api.setBaseUrl("/api");
  api.setToken("test-token");
}

function catalogItem(overrides: Partial<CapabilityCatalogItem> = {}): CapabilityCatalogItem {
  return {
    capabilityId: "urn:junctura:capability:11111111-1111-4111-8111-111111111111:echo",
    versionId: "22222222-2222-4222-8222-222222222222",
    providerAppId: "33333333-3333-4333-8333-333333333333",
    version: "1.0.0",
    digest: "sha256:0000000000000000000000000000000000000000000000000000000000000000",
    state: "published",
    visibility: "tenant",
    title: "Kỹ thuật echo",
    description: "Trả lại giá trị được cung cấp.",
    publishedAt: "2026-01-01T00:00:00Z",
    myAccess: "none",
    ...overrides,
  };
}

async function openCatalog() {
  window.history.replaceState(null, "", "/#/dashboard");
  render(<App />);
  await screen.findByRole("heading", {
    level: 1,
    name: viStrings.dashboard.title,
  });
  window.location.hash = "#/catalog";
  fireEvent(window, new HashChangeEvent("hashchange"));
  await screen.findByRole("heading", {
    level: 1,
    name: viStrings.catalog.title,
  });
}

function catalogRoutes(pages: { items: CapabilityCatalogItem[]; nextCursor: string | null }[]) {
  let call = 0;
  return [
    (url: string) => {
      if (!url.includes("/v1/capabilities/catalog")) return undefined;
      const page = pages[Math.min(call, pages.length - 1)];
      call += 1;
      return json(200, page);
    },
  ];
}

describe("Catalog screen", () => {
  beforeEach(resetState);

  it("fetches the catalog with the page limit and renders rows", async () => {
    const fetchMock = installApiFetch(
      catalogRoutes([
        {
          items: [
            catalogItem(),
            catalogItem({
              capabilityId: "urn:junctura:capability:44444444-4444-4444-8444-444444444444:sign",
              version: "2.1.0",
              title: "Ký số",
              providerAppId: "55555555-5555-4555-8555-555555555555",
              visibility: "units",
              myAccess: "granted",
            }),
          ],
          nextCursor: null,
        },
      ])
    );

    await openCatalog();

    const urls = fetchMock.mock.calls.map(([input]) => String(input));
    expect(
      urls.some((url) => url.includes("/api/v1/capabilities/catalog?limit=50"))
    ).toBe(true);
    expect(screen.getByText("Kỹ thuật echo")).toBeInTheDocument();
    expect(screen.getByText("Ký số")).toBeInTheDocument();
    expect(screen.getAllByText("1.0.0").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(viStrings.catalog.visibilityTenant).length
    ).toBeGreaterThan(0);
  });

  it("loads the next page with the cursor and appends rows", async () => {
    const fetchMock = installApiFetch(
      catalogRoutes([
        { items: [catalogItem()], nextCursor: "abc123" },
        {
          items: [
            catalogItem({
              capabilityId: "urn:junctura:capability:44444444-4444-4444-8444-444444444444:sign",
              title: "Ký số",
            }),
          ],
          nextCursor: null,
        },
      ])
    );

    await openCatalog();

    expect(screen.queryByText("Ký số")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: viStrings.catalog.nextPage })
    );

    expect(await screen.findByText("Ký số")).toBeInTheDocument();
    const urls = fetchMock.mock.calls.map(([input]) => String(input));
    expect(
      urls.some((url) =>
        url.includes("/api/v1/capabilities/catalog?limit=50&cursor=abc123")
      )
    ).toBe(true);
    expect(screen.getByText("Kỹ thuật echo")).toBeInTheDocument();
  });

  it("offers no request button to a console account", async () => {
    installApiFetch(
      catalogRoutes([{ items: [catalogItem()], nextCursor: null }])
    );

    await openCatalog();

    expect(screen.getByText("Kỹ thuật echo")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Xin dùng/ })).toBeNull();
    expect(screen.queryByText("Quyền của bạn")).toBeNull();
  });

  it("names the provider and counts the applications using each function", async () => {
    const item = catalogItem();
    installApiFetch([
      (url) =>
        url.includes("/v1/trust/graph")
          ? json(200, {
              scope: "tenant",
              truncated: false,
              generatedAt: "2026-11-10T00:00:00Z",
              nodes: [
                { appId: item.providerAppId, displayName: "Danh bạ", state: "active", owned: false },
                { appId: "app-b", displayName: "Văn bản", state: "active", owned: false },
                { appId: "app-c", displayName: "Thông báo", state: "active", owned: false },
              ],
              edges: ["app-b", "app-c"].map((consumer, i) => ({
                grantId: `g${i}`,
                providerAppId: item.providerAppId,
                consumerAppId: consumer,
                capabilityId: item.capabilityId,
                version: item.version,
                title: item.title,
                operations: ["invoke"],
                revision: 1,
                state: i === 0 ? "active" : "revoked",
                createdAt: "2026-11-01T00:00:00Z",
                activatedAt: "2026-11-02T00:00:00Z",
                revokedAt: null,
                expiresAt: "2027-11-02T00:00:00Z",
              })),
            })
          : undefined,
      ...catalogRoutes([{ items: [item], nextCursor: null }]),
    ]);

    await openCatalog();

    const row = screen.getByText("Kỹ thuật echo").closest("tr");
    expect(row).not.toBeNull();
    if (row) {
      expect(await within(row).findByText("Danh bạ")).toBeInTheDocument();
      expect(
        within(row).getByText(viStrings.catalog.usedByCount.replace("{n}", "1"))
      ).toBeInTheDocument();
    }
  });

  it("shows an error state when the catalog cannot load", async () => {
    installApiFetch([
      (url) =>
        url.includes("/v1/capabilities/catalog")
          ? json(503, { error: "capability_catalog_unavailable" })
          : undefined,
    ]);

    await openCatalog();

    expect(
      await screen.findByText(viStrings.catalog.loadErrorTitle)
    ).toBeInTheDocument();
  });

  it("shows the forbidden notice when the catalog rejects the reader", async () => {
    installApiFetch([
      (url) =>
        url.includes("/v1/capabilities/catalog") ? json(403, {}) : undefined,
    ]);

    await openCatalog();

    expect(
      await screen.findByText(viStrings.common.forbiddenView)
    ).toBeInTheDocument();
  });
});
