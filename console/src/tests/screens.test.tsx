// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import App from "../App";
import { IntegrityCard } from "../components/screens/audit/IntegrityCard";
import { I18nProvider } from "../locales/i18n";
import { api } from "../services/apiClient";
import { en as enStrings } from "../locales/en";
import { vi as viStrings } from "../locales/vi";
import type { ExceptionalAccessTask } from "../types";
import { installApiFetch, json, TEST_IDENTITY } from "./apiMock";

const exceptionalAccess: ExceptionalAccessTask = {
  taskId: "b5f7d6c9-a4d6-44f9-9a43-5159f5f9dad2",
  executionId: "8320e79e-40c3-43c4-a890-ba41cddfe098",
  actor: "operator-example",
  capabilityId: "read-entry",
  subjectId: "subject-example",
  accessedAt: "2026-12-01T10:00:00Z",
  justification: "Xử lý sự cố trong ca trực",
  state: "pending",
  reviewedAt: null,
  reason: null,
};

function resetState() {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  api.setBaseUrl("/api");
  api.setToken(null);
}

async function renderDashboard() {
  window.history.replaceState(null, "", "/#/dashboard");
  render(<App />);
  await screen.findByRole("heading", {
    level: 1,
    name: viStrings.dashboard.title,
  });
}

async function openScreen(hash: string, heading: string) {
  await renderDashboard();
  window.location.hash = `#/${hash}`;
  fireEvent(window, new HashChangeEvent("hashchange"));
  await screen.findByRole("heading", { level: 1, name: heading });
}

describe("Signed-in screens render from real API data", () => {
  beforeEach(() => {
    resetState();
    installApiFetch();
    api.setToken("test-token");
  });

  afterEach(() => {
    resetState();
  });

  it("shows the dashboard and its live identity", async () => {
    await renderDashboard();
    expect(screen.getByRole("heading", { name: viStrings.dashboard.title }))
      .toBeInTheDocument();
    expect(TEST_IDENTITY.subject.length).toBeGreaterThan(0);
  });

  it.each([
    ["queue", viStrings.queue.title, viStrings.queue.emptyTitle],
    ["apps", viStrings.applications.title, viStrings.applications.listEmptyTitle],
    ["caps", viStrings.capabilities.title, viStrings.capabilities.capsEmptyTitle],
    ["catalog", viStrings.catalog.title, viStrings.catalog.emptyTitle],
    ["grants", viStrings.grants.title, viStrings.grants.emptyTitle],
    ["connect-map", viStrings.connect.title, undefined],
    ["records", viStrings.records.title, undefined],
    ["workflows", viStrings.workflows.title, viStrings.workflows.summaryEmptyTitle],
    ["users", viStrings.users.title, viStrings.users.emptyTitle],
    ["orgs", viStrings.orgs.title, undefined],
    ["audit", viStrings.audit.title, undefined],
    ["consents", viStrings.consents.title, viStrings.consents.emptyTitle],
    ["emergency", viStrings.emergency.title, viStrings.emergency.emptyTitle],
    ["settings", viStrings.settings.title, undefined],
    ["profile", viStrings.profile.title, undefined],
    ["platform", viStrings.platform.title, undefined],
    ["docs", viStrings.docs.title, undefined],
  ])("opens %s", async (hash, heading, emptyTitle) => {
    await openScreen(hash, heading);
    if (emptyTitle) {
      expect((await screen.findAllByText(emptyTitle)).length).toBeGreaterThan(0);
    }
  });

  it("shows the API documentation tab from the documentation screen", async () => {
    await renderDashboard();
    window.location.hash = "#/docs/api";
    fireEvent(window, new HashChangeEvent("hashchange"));
    expect(
      await screen.findByText(viStrings.docs.apiDocs.baseUrlTitle)
    ).toBeInTheDocument();
  });

  it("shows consents for the signed-in account and counts expired consents separately", async () => {
    const consent = {
      capabilityId: "read-entry",
      capabilityTitle: "Xem thông tin",
      purposes: ["đối chiếu"],
      createdAt: "2026-01-01T00:00:00Z",
      expiresAt: "2026-02-01T00:00:00Z",
    };
    installApiFetch([
      (url) => url.endsWith("/v1/me/consents") ? json(200, { consents: [
        { ...consent, consentId: "c1", recipientUnit: "Đơn vị A", state: "expired", revokedAt: null },
        { ...consent, consentId: "c2", recipientUnit: "Đơn vị B", state: "expired", revokedAt: null },
        { ...consent, consentId: "c3", recipientUnit: "Đơn vị C", state: "revoked", revokedAt: consent.expiresAt },
      ] }) : undefined,
    ]);

    await openScreen("consents", "Đồng ý của bạn");
    expect(screen.getByText(/chỉ hiển thị các đồng ý.*tài khoản đang đăng nhập/)).toBeInTheDocument();
    const expired = await screen.findAllByText("Đã hết hạn");
    const withdrawn = screen.getAllByText("Đã rút lại");
    expect(expired).toHaveLength(3);
    expect(withdrawn).toHaveLength(2);
    expect(expired[0].parentElement?.parentElement).toHaveTextContent("Đã hết hạn2");
    expect(withdrawn[0].parentElement?.parentElement).toHaveTextContent("Đã rút lại1");
  });

  it("surfaces a friendly error when the trust graph cannot load", async () => {
    installApiFetch([
      (url) =>
        url.includes("/v1/trust/graph") ? json(503, { error: "down" }) : undefined,
    ]);
    await openScreen("grants", viStrings.grants.title);
    expect(
      (await screen.findAllByText(viStrings.grants.loadErrorTitle)).length
    ).toBeGreaterThan(0);
  });
});

describe("Exceptional access reviews", () => {
  beforeEach(() => {
    resetState();
    api.setToken("test-token");
    window.history.replaceState(null, "", "/#/emergency");
  });

  afterEach(resetState);

  it.each([
    { language: "vi", strings: viStrings, decision: "valid" },
    { language: "en", strings: enStrings, decision: "invalid" },
  ] as const)("lists and confirms reviews in $language", async ({ language, strings, decision }) => {
    localStorage.setItem("junctura_lang", language);
    const copy = strings.emergency;
    const reviewPath = `/v1/exceptional-accesses/${exceptionalAccess.executionId}/review`;
    const fetchMock = installApiFetch([
      (url) => url.endsWith("/v1/exceptional-accesses") ? json(200, { tasks: [exceptionalAccess] }) : undefined,
      (url) => url.endsWith(reviewPath) ? json(200, {
        taskId: exceptionalAccess.taskId,
        executionId: exceptionalAccess.executionId,
        state: decision,
        reviewedAt: "2026-12-01T11:00:00Z",
      }) : undefined,
    ]);
    render(<App />);
    const row = within(await screen.findByRole("row", { name: /operator-example/ }));
    expect(row.getByText(exceptionalAccess.subjectId)).toBeInTheDocument();
    expect(row.getByText(exceptionalAccess.capabilityId)).toBeInTheDocument();
    expect(row.getByText(exceptionalAccess.justification)).toBeInTheDocument();
    expect(row.getByText(copy.statePending)).toBeInTheDocument();
    expect(screen.getByText(copy.unavailableDetails)).toBeInTheDocument();

    fireEvent.click(row.getByRole("button", { name: copy.review }));
    const dialog = within(screen.getByRole("dialog", { name: copy.reviewTitle }));
    expect(dialog.getByRole("button", { name: strings.common.close })).toBeEnabled();
    const confirm = dialog.getByRole("button", { name: copy.reviewConfirm });
    const conclusion = dialog.getByLabelText(copy.conclusionLabel);
    const reason = dialog.getByLabelText(copy.noteLabel);
    expect(conclusion).toHaveValue("");
    expect(conclusion).toHaveFocus();
    fireEvent.change(reason, { target: { value: "Có căn cứ" } });
    expect(confirm).toBeDisabled();
    fireEvent.change(reason, { target: { value: "   " } });
    fireEvent.change(conclusion, { target: { value: decision } });
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith(reviewPath))).toBe(false);

    fireEvent.change(reason, { target: { value: " Có căn cứ " } });
    fireEvent.click(confirm);
    expect(await row.findByText(decision === "valid" ? copy.stateValid : copy.stateViolation)).toBeInTheDocument();
    expect(row.getByText("Có căn cứ")).toBeInTheDocument();
    expect(row.getByText(new RegExp(copy.reviewedAt))).toBeInTheDocument();
    expect(row.queryByRole("button", { name: copy.review })).toBeNull();
    expect(await screen.findByText(copy.reviewedToast)).toBeInTheDocument();
    const request = fetchMock.mock.calls.find(([url]) => String(url).endsWith(reviewPath))?.[1];
    expect(request?.method).toBe("POST");
    expect(new Headers(request?.headers).get("Content-Type")).toBe("application/json");
    expect(JSON.parse(String(request?.body))).toEqual({ decision, reason: "Có căn cứ" });
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/v1/emergency-accesses"))).toBe(false);
  });

  it("explains a reviewer group denial without showing review actions", async () => {
    installApiFetch([
      (url) => url.endsWith("/v1/exceptional-accesses") ? json(403, { error: "exceptional_review_required" }) : undefined,
    ]);
    render(<App />);
    expect(await screen.findByText(viStrings.emergency.permissionHint)).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: viStrings.emergency.tableCaption })).toBeNull();
    expect(screen.queryByRole("button", { name: viStrings.emergency.review })).toBeNull();
  });

  it("reloads the result when someone else has already reviewed the access", async () => {
    let alreadyReviewed = false;
    const copy = viStrings.emergency;
    installApiFetch([
      (url) => url.endsWith("/v1/exceptional-accesses") ? json(200, {
        tasks: [alreadyReviewed ? {
          ...exceptionalAccess,
          state: "invalid",
          reason: "Kết luận từ người hậu kiểm khác",
          reviewedAt: "2026-12-01T11:00:00Z",
        } : exceptionalAccess],
      }) : undefined,
      (url) => {
        if (!url.endsWith("/review")) return;
        alreadyReviewed = true;
        return json(409, { error: "already_reviewed" });
      },
    ]);
    render(<App />);
    const row = await screen.findByRole("row", { name: /operator-example/ });
    fireEvent.click(within(row).getByRole("button", { name: copy.review }));
    const dialog = within(screen.getByRole("dialog", { name: copy.reviewTitle }));
    fireEvent.change(dialog.getByLabelText(copy.conclusionLabel), { target: { value: "valid" } });
    fireEvent.change(dialog.getByLabelText(copy.noteLabel), { target: { value: "Có căn cứ" } });
    const confirm = dialog.getByRole("button", { name: copy.reviewConfirm });
    fireEvent.click(confirm);
    expect(await dialog.findByRole("alert")).toHaveTextContent(copy.alreadyReviewed);
    expect(confirm).toBeDisabled();
    expect(await screen.findByText("Kết luận từ người hậu kiểm khác")).toBeInTheDocument();
  });
});

describe("Audit chain integrity details", () => {
  afterEach(resetState);

  it.each([
    ["vi", "vi-VN", "Chuỗi đứt tại sự kiện số 1.234", "Mã tra cứu sự kiện", "Mã kiểm tra cuối chuỗi", "nội dung đã bị sửa"],
    ["en", "en-GB", "Chain breaks at event 1,234", "Event reference", "Chain head checksum", "content was modified"],
  ])("shows the broken link and head hash in %s", (language, numberLocale, location, eventLabel, hashLabel, reason) => {
    localStorage.setItem("junctura_lang", language);
    const eventId = "b9982179-af42-418d-90a1-e42bcce5676d";
    const headHash = "a".repeat(64);
    render(
      <I18nProvider>
        <IntegrityCard
          verification={{
            verified: false, entries: 1234, newlySealed: 0, headHash,
            firstBreak: { chainSeq: 1234, eventId, reason: "content_modified" },
            verifiedAt: "2026-11-10T00:00:00Z",
          }}
          verifying={false}
          error={null}
          numberLocale={numberLocale}
          onVerify={() => {}}
        />
      </I18nProvider>
    );

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(location);
    expect(status).toHaveTextContent(reason);
    expect(within(status).getByText(eventId).parentElement).toHaveTextContent(`${eventLabel} ${eventId}`);
    expect(within(status).getByText(headHash).parentElement).toHaveTextContent(`${hashLabel} ${headHash}`);
  });

  it("labels unavailable details when the backend reports a missing event", () => {
    render(
      <I18nProvider>
        <IntegrityCard
          verification={{
            verified: false, entries: 3, newlySealed: 0, headHash: null,
            firstBreak: { chainSeq: 4, eventId: null, reason: "missing_entry" },
            verifiedAt: "2026-11-10T00:00:00Z",
          }}
          verifying={false}
          error={null}
          numberLocale="vi-VN"
          onVerify={() => {}}
        />
      </I18nProvider>
    );

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Chuỗi đứt tại sự kiện số 4");
    expect(status).toHaveTextContent("Mã tra cứu sự kiện Không có thông tin");
    expect(status).toHaveTextContent("Mã kiểm tra cuối chuỗi Không có thông tin");
  });
});
