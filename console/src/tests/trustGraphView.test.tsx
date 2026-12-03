// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { I18nProvider } from "../locales/i18n";
import { TrustGraphView } from "../components/explainers/TrustGraphView";
import type { TrustGraph } from "../types";

const now = Date.parse("2026-11-09T00:00:00Z");
const day = 86_400_000;
const graph: TrustGraph = {
  scope: "tenant",
  truncated: false,
  generatedAt: new Date(now).toISOString(),
  nodes: [
    { appId: "a", displayName: "Danh bạ", state: "active", owned: true },
    { appId: "b", displayName: "Văn bản", state: "active", owned: false },
    { appId: "c", displayName: "Thông báo", state: "active", owned: false },
  ],
  edges: [
    { grantId: "g1", providerAppId: "a", consumerAppId: "b", capabilityId: "x", version: "1.0.0", title: "Tra cứu liên hệ",
      operations: ["discover", "invoke"], revision: 1, state: "active", createdAt: new Date(now).toISOString(),
      activatedAt: new Date(now - day).toISOString(), revokedAt: null, expiresAt: new Date(now + 40 * day).toISOString() },
    { grantId: "g2", providerAppId: "a", consumerAppId: "c", capabilityId: "y", version: "2.0.0", title: "Tra cứu nhóm liên hệ",
      operations: ["invoke"], revision: 1, state: "pending", createdAt: new Date(now).toISOString(),
      activatedAt: null, revokedAt: null, expiresAt: new Date(now + 10 * day).toISOString() },
  ],
};

const renderView = (onRevoke = vi.fn()) =>
  render(<I18nProvider><TrustGraphView graph={graph} now={now} canRevoke onRevoke={onRevoke} /></I18nProvider>);

describe("TrustGraphView", () => {
  it("enlarges the clicked node and shows its info without moving others", () => {
    renderView();
    const node = screen.getByTestId("tg-node-a");
    const before = screen.getByTestId("tg-node-b").innerHTML;
    fireEvent.click(node);
    expect(node.getAttribute("aria-pressed")).toBe("true");
    expect(node.innerHTML).toContain("scale(1.25)");
    expect(screen.getByTestId("tg-node-b").innerHTML).toBe(before);
    const card = screen.getByRole("complementary");
    expect(within(card).getByText("Danh bạ")).toBeTruthy();
    expect(within(card).getByText(/Cho ứng dụng khác dùng 2 quyền/)).toBeTruthy();
  });

  it("shows edge details in plain words and never exposes ids or versions", () => {
    renderView();
    fireEvent.click(screen.getByTestId("tg-edge-g1"));
    const card = screen.getByRole("complementary");
    expect(within(card).getByText("Tra cứu liên hệ")).toBeTruthy();
    expect(within(card).getByText(/Danh bạ cho Văn bản dùng/)).toBeTruthy();
    expect(within(card).getByText(/gọi chức năng/)).toBeTruthy();
    expect(card.textContent).not.toContain("1.0.0");
    expect(card.textContent).not.toContain("v1");
  });

  it("revokes only after a reason is given", () => {
    const onRevoke = vi.fn();
    renderView(onRevoke);
    fireEvent.click(screen.getByTestId("tg-edge-g1"));
    fireEvent.click(screen.getByRole("button", { name: "Thu hồi quyền này" }));
    const confirm = screen.getByRole("button", { name: "Xác nhận thu hồi" });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Lý do thu hồi"), { target: { value: "hết nhu cầu" } });
    fireEvent.click(confirm);
    expect(onRevoke).toHaveBeenCalledWith(graph.edges[0], "hết nhu cầu");
  });

  it("filters by state and supports the keyboard", () => {
    renderView();
    fireEvent.click(screen.getByRole("button", { name: /Chờ duyệt · 1/ }));
    expect(screen.queryByTestId("tg-edge-g1")).toBeNull();
    fireEvent.keyDown(screen.getByTestId("tg-edge-g2"), { key: "Enter" });
    expect(within(screen.getByRole("complementary")).getByText("Tra cứu nhóm liên hệ")).toBeTruthy();
  });
});

describe("TrustGraphView — one arrow per pair", () => {
  const edge = (id: string, provider: string, consumer: string, state: "active" | "expired", title: string) => ({
    grantId: id, providerAppId: provider, consumerAppId: consumer, capabilityId: id, version: "1.0.0", title,
    operations: ["invoke" as const], revision: 1, state, createdAt: new Date(now).toISOString(),
    activatedAt: new Date(now - day).toISOString(), revokedAt: null, expiresAt: new Date(now + 40 * day).toISOString(),
  });
  const multi: TrustGraph = {
    ...graph,
    nodes: [...graph.nodes, { appId: "d", displayName: "Kho lưu", state: "active", owned: false }],
    edges: [
      edge("m1", "a", "b", "active", "Tra cứu liên hệ"),
      edge("m2", "a", "b", "active", "Tra cứu nhóm"),
      edge("m3", "a", "b", "expired", "Bản cũ"),
    ],
  };
  const open = () => render(<I18nProvider><TrustGraphView graph={multi} now={now} /></I18nProvider>);

  it("draws a single arrow with a count and opens the list on click", () => {
    open();
    expect(screen.queryByTestId("tg-edge-m1")).toBeNull();
    const pair = screen.getByTestId("tg-pair-a>b");
    expect(pair.textContent).toContain("2");
    fireEvent.click(pair);
    const card = screen.getByRole("complementary");
    expect(within(card).getByText("2 quyền")).toBeTruthy();
    expect(within(card).queryByText("Bản cũ")).toBeNull();
    fireEvent.click(within(card).getByText("Tra cứu nhóm"));
    expect(within(screen.getByRole("complementary")).getByText("Quyền dùng năng lực")).toBeTruthy();
  });

  it("shows only active grants first and lists unconnected applications in their own row", () => {
    open();
    expect(screen.getByText("Chưa kết nối (2)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Hết hạn · 1/ }));
    expect(screen.queryByTestId("tg-pair-a>b")).toBeNull();
    expect(screen.getByTestId("tg-edge-m3")).toBeTruthy();
  });
});

describe("Tree view — the directory as the Core returns it", () => {
  it("shows the platform with a flat list of applications and no invented level", async () => {
    const { installApiFetch, json } = await import("./apiMock");
    installApiFetch([
      (url) =>
        url.includes("/v1/directory/organizations")
          ? json(200, {
              truncated: false,
              relations: [{ from: "a", to: "b", label: "Tra cứu liên hệ" }],
              root: {
                id: "junctura",
                name: "junctura",
                kind: "platform",
                children: [
                  { id: "a", name: "Danh bạ", kind: "application", children: [] },
                  { id: "b", name: "Văn bản", kind: "application", children: [] },
                ],
              },
            })
          : undefined,
    ]);
    const { DirectoryTreeView } = await import("../components/explainers/DirectoryTreeView");
    render(<I18nProvider><DirectoryTreeView /></I18nProvider>);
    expect(await screen.findByText("Danh bạ")).toBeTruthy();
    expect(screen.getByText("Văn bản")).toBeTruthy();
    expect(screen.getByText("junctura")).toBeTruthy();
    expect(screen.queryByText("Tổ chức")).toBeNull();
    expect(screen.getByText(/Lõi không có tầng tổ chức hay đơn vị ở giữa/)).toBeTruthy();
    expect(screen.getByText("Tra cứu liên hệ")).toBeTruthy();
  });
});
