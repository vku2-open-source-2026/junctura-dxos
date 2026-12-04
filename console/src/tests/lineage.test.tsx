// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import App from "../App";
import { api } from "../services/apiClient";
import { vi as viStrings } from "../locales/vi";
import { installApiFetch, json, TEST_IDENTITY } from "./apiMock";

const OWNER_ID = "22222222-2222-4222-8222-222222222222";
const RECORD_ID = "11111111-1111-4111-8111-111111111111";
const COLLECTION = "cong-van";

function resetState() {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  api.setBaseUrl("/api");
  api.setToken("test-token");
}

function openHash(hash: string) {
  window.history.replaceState(null, "", `/#/${hash}`);
  render(<App />);
}

function lineageFixture() {
  return {
    record: {
      id: RECORD_ID,
      collection: COLLECTION,
      ownerAppId: OWNER_ID,
      ownerAppName: "Sổ dữ liệu A",
      resourceUnit: "unit-a",
      createdAt: "2026-11-01T00:00:00.000Z",
      version: 3,
      archivedAt: null,
      hasConsentSubject: true,
    },
    shares: [
      {
        shareId: "33333333-3333-4333-8333-333333333333",
        granteeAppId: "app-grantee",
        granteeAppName: "Ứng dụng nhận",
        action: "read",
        expiresAt: "2026-11-02T00:00:00.000Z",
        createdAt: "2026-11-01T01:00:00.000Z",
      },
    ],
    consents: [
      {
        consentId: "44444444-4444-4444-8444-444444444444",
        recipientUnit: "unit-b",
        capabilityId: null,
        status: "active",
        grantedAt: "2026-11-01T02:00:00.000Z",
        revokedAt: null,
      },
      {
        consentId: "44444444-4444-4444-8444-444444444445",
        consumerAppId: "app-consumer",
        capabilityId: "cap-1",
        status: "revoked",
        grantedAt: "2026-11-01T02:30:00.000Z",
        revokedAt: "2026-11-03T02:30:00.000Z",
      },
    ],
    accesses: [
      {
        at: "2026-11-01T03:00:00.000Z",
        action: "resource.read",
        actorAppId: "app-reader",
        actorAppName: "Ứng dụng đọc",
        unit: "unit-a",
        outcome: "success",
        auditId: "55555555-5555-4555-8555-555555555555",
        revision: 0,
      },
    ],
    audit: { verifyHint: "POST /v1/audit-events/verify" },
    generatedAt: "2026-11-01T04:00:00.000Z",
  };
}

function appStats() {
  return {
    generatedAt: "2026-11-10T00:00:00.000Z",
    totals: {
      applications: 1,
      activeApplications: 1,
      activeLast24h: 1,
      activeLast7d: 1,
      activeConnections: 0,
    },
    applications: [
      {
        id: OWNER_ID,
        name: "Sổ dữ liệu A",
        state: "active",
        registeredAt: "2026-11-01T00:00:00.000Z",
        lastActivityAt: "2026-11-10T00:00:00.000Z",
        calls: {
          outgoing: { last24h: 0, last7d: 0 },
          incoming: { last24h: 0, last7d: 0 },
        },
        capabilities: { published: 0 },
        connections: { given: 0, received: 0 },
        data: { collections: 1, records: 1 },
        files: null,
      },
    ],
  };
}

function lineageRoute(status = 200, body: unknown = lineageFixture()) {
  return (url: string) => {
    if (url.includes("/v1/lineage/records/")) {
      return json(status, body);
    }
    if (url.includes("/v1/applications/stats")) return json(200, appStats());
    return undefined;
  };
}

describe("Data lineage screen", () => {
  beforeEach(resetState);

  it("opens from a hash link and shows origin, shares, consents and access history", async () => {
    const fetchMock = installApiFetch([lineageRoute()]);
    openHash(
      `lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}&id=${RECORD_ID}`
    );

    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.lineage.title,
    });

    const access = await screen.findByRole("table", { name: viStrings.lineage.accessesTitle });
    expect(screen.getByText("Sổ dữ liệu A", { selector: "dd" })).toBeInTheDocument();
    expect(screen.getByText("unit-a", { selector: "dd" })).toBeInTheDocument();
    expect(screen.getByText(viStrings.lineage.notArchived)).toBeInTheDocument();
    const shares = screen.getByRole("table", { name: viStrings.lineage.sharesTitle });
    expect(within(shares).getByText("Ứng dụng nhận")).toBeInTheDocument();
    expect(within(shares).getByText("read")).toBeInTheDocument();
    expect(within(access).getByText("Ứng dụng đọc")).toBeInTheDocument();
    expect(within(access).getByText("55555555-5555-4555-8555-555555555555")).toBeInTheDocument();
    expect(within(access).getByText(`${viStrings.lineage.revision}: 0`)).toBeInTheDocument();
    expect(screen.getByText(viStrings.lineage.state_active)).toBeInTheDocument();
    expect(screen.getByText(viStrings.lineage.state_revoked)).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls.find(([url]) => String(url).includes("/v1/lineage/"))!;
    expect(url).toBe(`/api/v1/lineage/records/${COLLECTION}/${RECORD_ID}?ownerAppId=${OWNER_ID}`);
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-token");
    expect(fetchMock.mock.calls.some(([url]) => /\/v[12]\/data\//.test(String(url)))).toBe(false);
  });

  it("does not request lineage or its application list without the Console permission", async () => {
    const route = vi.fn((url: string) =>
      url.includes("/v1/identity") ? json(200, { ...TEST_IDENTITY, roles: ["core-writer"] }) : undefined
    );
    installApiFetch([route, lineageRoute()]);
    openHash(`lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}&id=${RECORD_ID}`);
    await screen.findByRole("heading", { level: 1, name: viStrings.lineage.title });
    expect(screen.queryByRole("button", { name: viStrings.lineage.lookup })).toBeNull();
    expect(route.mock.calls.some(([url]) => /\/v1\/(lineage|applications\/stats)/.test(url))).toBe(false);
  });

  it("keeps the latest hash result when an earlier lookup finishes late", async () => {
    const secondId = "11111111-1111-4111-8111-111111111112";
    let resolveFirst!: (response: Response) => void;
    const first = new Promise<Response>((resolve) => { resolveFirst = resolve; });
    installApiFetch([
      (url) => {
        if (url.includes(`/${RECORD_ID}?`)) return first;
        if (url.includes(`/${secondId}?`)) {
          const fixture = lineageFixture();
          return json(200, { ...fixture, record: { ...fixture.record, id: secondId } });
        }
      },
      lineageRoute(),
    ]);
    openHash(`lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}&id=${RECORD_ID}`);
    const id = await screen.findByLabelText(viStrings.lineage.recordId);
    expect(id).toHaveValue(RECORD_ID);
    window.history.replaceState(null, "", `/#/lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}&id=${secondId}`);
    fireEvent(window, new HashChangeEvent("hashchange"));
    await screen.findByText(`${COLLECTION}/${secondId}`);
    await act(async () => resolveFirst(json(200, lineageFixture())));
    expect(id).toHaveValue(secondId);
    expect(screen.queryByText(`${COLLECTION}/${RECORD_ID}`)).toBeNull();
  });

  it("links to the existing audit integrity screen", async () => {
    installApiFetch([lineageRoute()]);
    openHash(
      `lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}&id=${RECORD_ID}`
    );
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.lineage.title,
    });
    const verify = await screen.findByRole("button", {
      name: viStrings.lineage.verifyIntegrity,
    });
    fireEvent.click(verify);
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.audit.title,
    });
    expect(screen.getByRole("button", { name: viStrings.audit.verifyButton })).toBeInTheDocument();
  });

  it("shows a clear permission error on 403", async () => {
    installApiFetch([
      lineageRoute(403, { error: "audit_permission_required" }),
    ]);
    openHash(
      `lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}&id=${RECORD_ID}`
    );
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.lineage.title,
    });
    expect(
      await screen.findByText(viStrings.lineage.permissionError)
    ).toBeInTheDocument();
  });

  it("shows a clear not-found error on 404", async () => {
    installApiFetch([lineageRoute(404, { error: "not_found" })]);
    openHash(
      `lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}&id=${RECORD_ID}`
    );
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.lineage.title,
    });
    expect(
      await screen.findByText(viStrings.lineage.notFound)
    ).toBeInTheDocument();
  });

  it("shows an invalid-parameter error on 400", async () => {
    installApiFetch([lineageRoute(400, { error: "invalid_request" })]);
    openHash(
      `lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}&id=${RECORD_ID}`
    );
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.lineage.title,
    });
    expect(
      await screen.findByText(viStrings.lineage.invalidParams)
    ).toBeInTheDocument();
  });

  it("is reachable from the audit group page tabs", async () => {
    installApiFetch([lineageRoute()]);
    openHash("audit");
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.audit.title,
    });
    const tabs = await screen.findByRole("navigation", {
      name: viStrings.pageTabs.label,
    });
    fireEvent.click(within(tabs).getByRole("button", {
      name: viStrings.modules.lineage.label,
    }));
    await screen.findByRole("heading", { level: 1, name: viStrings.lineage.title });
  });
});

describe("Lineage form helpers", () => {
  beforeEach(resetState);

  const summaryRoute = (url: string) =>
    url.includes("/v1/storage/summary")
      ? json(200, {
          applications: [{ id: OWNER_ID, name: "Sổ dữ liệu A", state: "active", collections: [{ name: COLLECTION, records: 5, updatedAt: null }], files: null }],
          totals: { collections: [], files: null },
        })
      : undefined;

  it("offers the collections of the chosen application and enables the lookup only when all three fields are valid", async () => {
    installApiFetch([summaryRoute, lineageRoute()]);
    openHash("lineage");
    await screen.findByRole("heading", { level: 1, name: viStrings.lineage.title });
    const lookup = screen.getByRole("button", { name: viStrings.lineage.lookup });
    expect((lookup as HTMLButtonElement).disabled).toBe(true);

    const [appSelect, collectionSelect] = screen.getAllByRole("combobox") as HTMLSelectElement[];
    expect(collectionSelect.disabled).toBe(true);
    await screen.findByRole("option", { name: "Sổ dữ liệu A" });
    fireEvent.change(appSelect, { target: { value: OWNER_ID } });
    expect(collectionSelect.disabled).toBe(false);
    await screen.findByRole("option", { name: `${COLLECTION} (5)` });
    fireEvent.change(collectionSelect, { target: { value: COLLECTION } });
    expect((lookup as HTMLButtonElement).disabled).toBe(true);

    const idInput = screen.getByPlaceholderText(viStrings.lineage.recordIdPlaceholder);
    fireEvent.change(idInput, { target: { value: "not-a-uuid" } });
    expect(screen.getByText(viStrings.lineage.recordIdHint)).toBeInTheDocument();
    expect((lookup as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(idInput, { target: { value: RECORD_ID } });
    expect((lookup as HTMLButtonElement).disabled).toBe(false);
  });

  it("remembers successful lookups as shortcuts, identifiers only, and can clear them", async () => {
    installApiFetch([summaryRoute, lineageRoute()]);
    openHash(`lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}&id=${RECORD_ID}`);
    await screen.findByRole("table", { name: viStrings.lineage.accessesTitle });
    const stored = JSON.parse(localStorage.getItem("junctura.console.lineage.recent") ?? "[]");
    expect(stored).toHaveLength(1);
    expect(Object.keys(stored[0]).sort()).toEqual(["at", "collection", "id", "ownerAppId"]);
    const shortcut = await screen.findByRole("button", { name: new RegExp(`${COLLECTION} · ${RECORD_ID.slice(0, 8)}`) });
    expect(shortcut).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: viStrings.lineage.recentClear }));
    expect(screen.queryByRole("button", { name: new RegExp(RECORD_ID.slice(0, 8)) })).toBeNull();
    expect(JSON.parse(localStorage.getItem("junctura.console.lineage.recent") ?? "[]")).toEqual([]);
  });
});

describe("Records screen lineage action", () => {
  beforeEach(resetState);

  it("opens lineage from a collection row, then looks up the entered record ID", async () => {
    installApiFetch([
      (url) =>
        url.includes("/v1/storage/summary")
          ? json(200, {
              applications: [
                {
                  id: OWNER_ID,
                  name: "Sổ dữ liệu A",
                  state: "active",
                  collections: [
                    {
                      name: COLLECTION,
                      records: 5,
                      updatedAt: "2026-11-10T00:00:00.000Z",
                    },
                  ],
                  files: null,
                },
              ],
              totals: {
                collections: [
                  {
                    name: COLLECTION,
                    records: 5,
                    updatedAt: "2026-11-10T00:00:00.000Z",
                  },
                ],
                files: null,
              },
            })
          : undefined,
      lineageRoute(),
    ]);

    openHash("records");
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.records.title,
    });
    const link = await screen.findByRole("link", {
      name: viStrings.records.lineageAction.replace("{name}", COLLECTION),
    });
    window.location.hash = link.getAttribute("href")!;
    fireEvent(window, new HashChangeEvent("hashchange"));
    await screen.findByRole("heading", {
      level: 1,
      name: viStrings.lineage.title,
    });
    expect(window.location.hash).toContain(`ownerAppId=${OWNER_ID}`);
    expect(window.location.hash).toContain(`collection=${COLLECTION}`);
    expect(screen.getByLabelText(viStrings.lineage.ownerApp)).toHaveValue(OWNER_ID);
    expect(screen.getByLabelText(viStrings.lineage.collection)).toHaveValue(COLLECTION);
    const id = screen.getByLabelText(viStrings.lineage.recordId);
    expect(id).toHaveValue("");
    fireEvent.change(id, { target: { value: RECORD_ID } });
    fireEvent.click(screen.getByRole("button", { name: viStrings.lineage.lookup }));
    await screen.findByText(`${COLLECTION}/${RECORD_ID}`);
  });
});
