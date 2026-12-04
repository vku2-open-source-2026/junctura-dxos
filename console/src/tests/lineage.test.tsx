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

const REF_ID = "66666666-6666-4666-8666-666666666666";
function refList(extra: Record<string, unknown> = {}) {
  return {
    ownerAppId: OWNER_ID, ownerAppName: "Sổ dữ liệu A", collection: COLLECTION, nextCursor: null,
    items: [
      { id: RECORD_ID, createdAt: "2026-11-10T09:30:00.000Z", version: 2, archivedAt: null, resourceUnit: "unit-a", hasConsentSubject: true },
      { id: REF_ID, createdAt: "2026-11-09T08:00:00.000Z", version: 1, archivedAt: "2026-11-09T09:00:00.000Z", resourceUnit: null, hasConsentSubject: false },
    ],
    ...extra,
  };
}

function lineageRoute(status = 200, body: unknown = lineageFixture()) {
  return (url: string) => {
    if (/\/v1\/lineage\/records\/[^/?]+\?/.test(url)) {
      return status === 200 ? json(200, refList()) : json(status, { error: "x" });
    }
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

    const dialog = within(await screen.findByRole("dialog", {
      name: `${COLLECTION} · ${RECORD_ID.slice(0, 8)}…`,
    }));
    const access = await dialog.findByRole("table", { name: viStrings.lineage.accessesTitle });
    expect(dialog.getByRole("button", { name: viStrings.common.close })).toHaveFocus();
    expect(dialog.getByText("Sổ dữ liệu A", { selector: "dd" })).toBeInTheDocument();
    expect(dialog.getByText("unit-a", { selector: "dd" })).toBeInTheDocument();
    expect(dialog.getByText(viStrings.lineage.notArchived)).toBeInTheDocument();
    const shares = dialog.getByRole("table", { name: viStrings.lineage.sharesTitle });
    expect(within(shares).getByText("Ứng dụng nhận")).toBeInTheDocument();
    expect(within(shares).getByText("read")).toBeInTheDocument();
    expect(within(access).getByText("Ứng dụng đọc")).toBeInTheDocument();
    expect(within(access).getByText("55555555-5555-4555-8555-555555555555")).toBeInTheDocument();
    expect(within(access).getByText(`${viStrings.lineage.revision}: 0`)).toBeInTheDocument();
    expect(dialog.getByText(viStrings.lineage.state_active)).toBeInTheDocument();
    expect(dialog.getByText(viStrings.lineage.state_revoked)).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls.find(([url]) => String(url).includes(`/v1/lineage/records/${COLLECTION}/`))!;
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

  it.each([
    [403, "audit_permission_required", viStrings.lineage.permissionError],
    [404, "not_found", viStrings.lineage.notFound],
    [400, "invalid_request", viStrings.lineage.invalidParams],
  ])("shows the %i error inside the drawer", async (status, error, message) => {
    installApiFetch([lineageRoute(status, { error })]);
    openHash(
      `lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}&id=${RECORD_ID}`
    );
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText(message)).toBeInTheDocument();
  });

  it("opens the drawer for an invalid link and closes it on an id-less hash", async () => {
    const fetchMock = installApiFetch([lineageRoute()]);
    const base = `/#/lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}`;
    openHash(`lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}&id=invalid`);
    const dialog = await screen.findByRole("dialog", { name: viStrings.lineage.title });
    expect(within(dialog).getByText(viStrings.lineage.invalidParams)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes(`/${COLLECTION}/invalid?`))).toBe(false);

    window.history.replaceState(null, "", base);
    fireEvent(window, new HashChangeEvent("hashchange"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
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

describe("Record picker", () => {
  beforeEach(resetState);

  const pageRoute = (calls: string[]) => (url: string) => {
    if (/\/v1\/lineage\/records\/[^/?]+\?/.test(url)) {
      calls.push(url);
      const first = !url.includes("cursor=");
      return json(200, first ? refList({ nextCursor: "abc_DEF-1" }) : refList({
        items: [{ id: "77777777-7777-4777-8777-777777777777", createdAt: "2026-11-08T07:00:00.000Z", version: 1, archivedAt: null, resourceUnit: "unit-b", hasConsentSubject: false }],
      }));
    }
    return undefined;
  };

  it("lists record references newest first, without any content, and pages with the cursor", async () => {
    const calls: string[] = [];
    installApiFetch([pageRoute(calls), lineageRoute()]);
    openHash(`lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}`);
    const table = await screen.findByRole("table", { name: viStrings.lineage.pickerTitle });
    expect(within(table).getByText(`${RECORD_ID.slice(0, 8)}…`)).toBeInTheDocument();
    expect(within(table).getByText(viStrings.lineage.pickerArchived)).toBeInTheDocument();
    expect(within(table).getByText(viStrings.lineage.pickerConsent)).toBeInTheDocument();
    expect(calls[0]).toContain(`/api/v1/lineage/records/${COLLECTION}?ownerAppId=${OWNER_ID}&limit=50`);
    fireEvent.click(screen.getByRole("button", { name: viStrings.lineage.pickerMore }));
    expect(await within(table).findByText("77777777…")).toBeInTheDocument();
    expect(calls[1]).toContain("cursor=abc_DEF-1");
    expect(screen.queryByRole("button", { name: viStrings.lineage.pickerMore })).toBeNull();
  });

  it("shows the picked record in the drawer and restores focus on Escape", async () => {
    const calls: string[] = [];
    const fetchMock = installApiFetch([pageRoute(calls), lineageRoute()]);
    openHash(`lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}`);
    const table = await screen.findByRole("table", { name: viStrings.lineage.pickerTitle });
    const pick = within(table).getByRole("button", { name: `${viStrings.lineage.pickerView} ${RECORD_ID.slice(0, 8)}` });
    fireEvent.click(pick);
    const dialog = within(screen.getByRole("dialog"));
    const close = dialog.getByRole("button", { name: viStrings.common.close });
    expect(close).toHaveFocus();
    await dialog.findByRole("table", { name: viStrings.lineage.accessesTitle });
    expect(fetchMock.mock.calls.some(([url]) => String(url) === `/api/v1/lineage/records/${COLLECTION}/${RECORD_ID}?ownerAppId=${OWNER_ID}`)).toBe(true);
    expect((screen.getByPlaceholderText(viStrings.lineage.recordIdPlaceholder) as HTMLInputElement).value).toBe(RECORD_ID);
    expect(window.location.hash).toContain(`&id=${RECORD_ID}`);

    fireEvent.keyDown(close, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(window.location.hash).toBe(`#/lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}`);
    expect(pick).toHaveFocus();
    expect(table).toBeInTheDocument();

    fireEvent.click(pick);
    const reopened = screen.getByRole("dialog");
    await within(reopened).findByRole("table", { name: viStrings.lineage.accessesTitle });
    fireEvent.click(reopened);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(pick).toHaveFocus();
  });

  it("opens while loading and ignores a result that arrives after closing", async () => {
    let resolveLookup!: (response: Response) => void;
    const pendingLookup = new Promise<Response>((resolve) => { resolveLookup = resolve; });
    installApiFetch([
      (url) => url.includes(`/${RECORD_ID}?`) ? pendingLookup : undefined,
      lineageRoute(),
    ]);
    openHash(`lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}&id=${RECORD_ID}`);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(viStrings.common.loading)).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await act(async () => resolveLookup(json(200, lineageFixture())));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem("junctura.console.lineage.recent")).toBeNull();
  });

  it("sends the chosen days as a UTC range and rejects a reversed range", async () => {
    const calls: string[] = [];
    installApiFetch([pageRoute(calls), lineageRoute()]);
    openHash(`lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}`);
    await screen.findByRole("table", { name: viStrings.lineage.pickerTitle });
    fireEvent.change(screen.getByLabelText(viStrings.lineage.pickerFrom), { target: { value: "2026-11-05" } });
    fireEvent.change(screen.getByLabelText(viStrings.lineage.pickerTo), { target: { value: "2026-11-09" } });
    await screen.findByText(viStrings.lineage.pickerLoaded.replace("{n}", "2"));
    const last = calls.at(-1)!;
    expect(last).toContain("createdFrom=2026-11-05T00%3A00%3A00Z");
    expect(last).toContain("createdTo=2026-11-10T00%3A00%3A00Z");
    const before = calls.length;
    fireEvent.change(screen.getByLabelText(viStrings.lineage.pickerFrom), { target: { value: "2026-11-20" } });
    expect(await screen.findByText(viStrings.lineage.pickerRangeInvalid)).toBeInTheDocument();
    expect(calls.length).toBe(before);
  });

  it("shows a distinct message when the list is forbidden and offers nothing before the form is complete", async () => {
    installApiFetch([(url) => /\/v1\/lineage\/records\/[^/?]+\?/.test(url) ? json(403, { error: "audit_permission_required" }) : undefined, lineageRoute()]);
    openHash(`lineage?ownerAppId=${OWNER_ID}&collection=${COLLECTION}`);
    expect(await screen.findByText(viStrings.lineage.pickerForbidden)).toBeInTheDocument();
    cleanup();
    installApiFetch([lineageRoute()]);
    openHash("lineage");
    await screen.findByRole("heading", { level: 1, name: viStrings.lineage.title });
    expect(screen.queryByRole("table", { name: viStrings.lineage.pickerTitle })).toBeNull();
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
    expect(screen.queryByRole("button", { name: new RegExp(`${COLLECTION} · ${RECORD_ID.slice(0, 8)}`) })).toBeNull();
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
    const submit = screen.getByRole("button", { name: viStrings.lineage.lookup });
    fireEvent.click(submit);
    const dialog = within(screen.getByRole("dialog"));
    await dialog.findByText(`${COLLECTION}/${RECORD_ID}`);
    fireEvent.click(dialog.getByRole("button", { name: viStrings.common.close }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(submit).toHaveFocus();
  });
});
