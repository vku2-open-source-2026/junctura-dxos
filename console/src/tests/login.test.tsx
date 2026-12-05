// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import ReactDOM from "react-dom/client";
import App from "../App";
import { api } from "../services/apiClient";
import { vi as viStrings } from "../locales/vi";
import { LOGIN_HINTS_URL } from "../services/loginHints";
import { OIDC_SESSION_KEY } from "../services/oidc";
import { TEST_IDENTITY } from "./apiMock";

const ACCOUNTS = [
  { username: "admin1", password: "fixture-secret-1", label: "Admin 1" },
  { username: "admin2", password: "fixture-secret-2", label: "Admin 2" },
];
const DOCS_DEEP_LINK = "#/docs/api?op=listExceptionalAccesses";

interface FetchStubOptions {
  hints?: unknown;
  tokenStatus?: number;
  tokenBody?: unknown;
  tokenReject?: boolean;
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function stubFetch(options: FetchStubOptions = {}) {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes(LOGIN_HINTS_URL)) {
        return jsonResponse(200, options.hints ?? { accounts: ACCOUNTS });
      }
      if (url.includes("/protocol/openid-connect/token")) {
        if (options.tokenReject) throw new TypeError("network down");
        if (typeof options.tokenBody === "string") {
          return new Response(options.tokenBody, { status: options.tokenStatus, headers: { "Content-Type": "text/html" } });
        }
        return jsonResponse(
          options.tokenStatus ?? 200,
          options.tokenBody ?? { access_token: "fixture-token" }
        );
      }
      if (url.includes("/v1/identity")) {
        return jsonResponse(200, TEST_IDENTITY);
      }
      return jsonResponse(404, {});
    }
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderLogin() {
  window.history.replaceState(null, "", "/#/login");
  return render(<App />);
}

async function findLoginHeading() {
  return screen.findByRole("heading", { name: viStrings.login.title });
}

describe("LoginScreen", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, "", "/");
    api.setToken(null);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    sessionStorage.clear();
    api.setToken(null);
  });

  it("prefills the username and password from the optional hints file", async () => {
    stubFetch();
    renderLogin();
    await findLoginHeading();

    expect(await screen.findByDisplayValue("admin1")).toBeInTheDocument();
    expect(screen.getByLabelText(viStrings.login.passwordLabel)).toHaveValue(
      "fixture-secret-1"
    );
    expect(screen.queryByLabelText(/Tài khoản có sẵn/)).not.toBeInTheDocument();
  });

  it.each([
    [401, { error: "not_assigned_to_app" }],
    [401, '<p role="alert" data-error-code="not_assigned_to_app">Your account has not been assigned access to this application.</p>'],
    [403, { error: "invalid_grant", error_description: "not_assigned_to_app" }],
    [400, { error: "invalid_grant", error_description: "Your account has not been assigned access to this application." }],
    [401, { error: "invalid_grant", error_description: "Tài khoản của bạn chưa được cấp quyền vào ứng dụng này." }],
  ])("shows the localized reason for an unassigned Console account (HTTP %i)", async (tokenStatus, tokenBody) => {
    stubFetch({ tokenStatus, tokenBody });
    renderLogin();
    await screen.findByDisplayValue("admin1");
    fireEvent.click(screen.getByRole("button", { name: viStrings.login.submit }));
    expect(await screen.findByText(viStrings.appAccess.signInDenied)).toBeInTheDocument();
    expect(api.getToken()).toBeNull();
  });

  it("exchanges the form credentials and authenticator code at the Keycloak token endpoint", async () => {
    const fetchMock = stubFetch();
    renderLogin();
    await findLoginHeading();
    await screen.findByDisplayValue("admin1");
    fireEvent.change(screen.getByLabelText(viStrings.login.otpLabel), { target: { value: "012345" } });

    fireEvent.click(
      screen.getByRole("button", { name: viStrings.login.submit })
    );

    await waitFor(() => expect(api.getToken()).toBe("fixture-token"));

    const tokenCall = fetchMock.mock.calls.find(([input]) =>
      String(input).includes("/protocol/openid-connect/token")
    );
    if (!tokenCall) throw new Error("token endpoint was not called");
    const [url, init] = tokenCall;

    expect(String(url)).toBe(
      `${window.location.origin}/identity/realms/junctura/protocol/openid-connect/token`
    );
    const body = new URLSearchParams(String(init?.body));
    expect(body.get("grant_type")).toBe("password");
    expect(body.get("client_id")).toBe("junctura-console");
    expect(body.get("scope")).toBe("openid");
    expect(body.get("username")).toBe("admin1");
    expect(body.get("password")).toBe("fixture-secret-1");
    expect(body.get("otp")).toBe("012345");
  });

  it("restores the full deep link after sign-in and a reload clears only the in-memory session", async () => {
    stubFetch();
    window.history.replaceState(null, "", `/${DOCS_DEEP_LINK}`);
    const initial = render(<App />);
    await findLoginHeading();
    await waitFor(() => expect(window.location.hash).toBe("#/login"));
    initial.unmount();

    const login = render(<App />);
    await screen.findByDisplayValue("admin1");
    fireEvent.click(screen.getByRole("button", { name: viStrings.login.submit }));
    expect(await screen.findByText(viStrings.docs.apiDocs.baseUrlTitle)).toBeInTheDocument();
    expect(window.location.hash).toBe(DOCS_DEEP_LINK);
    expect(sessionStorage).toHaveLength(0);
    expect(Object.values(localStorage)).not.toContain("fixture-token");

    login.unmount();
    api.setToken(null);
    render(<App />);
    await screen.findByDisplayValue("admin1");
    fireEvent.click(screen.getByRole("button", { name: viStrings.login.submit }));
    expect(await screen.findByText(viStrings.docs.apiDocs.baseUrlTitle)).toBeInTheDocument();
    expect(window.location.hash).toBe(DOCS_DEEP_LINK);
  });

  it("restores the deep link through the OIDC callback bootstrap", async () => {
    const fetchMock = stubFetch();
    window.history.replaceState(null, "", `/${DOCS_DEEP_LINK}`);
    const login = render(<App />);
    await waitFor(() => expect(window.location.hash).toBe("#/login"));
    login.unmount();

    sessionStorage.setItem(OIDC_SESSION_KEY, JSON.stringify({
      verifier: "v".repeat(43),
      state: "test-state",
      nonce: "test-nonce",
      redirectUri: `${window.location.origin}/`,
    }));
    window.history.replaceState(null, "", "/?code=fixture-code&state=test-state");
    const rootElement = document.createElement("div");
    rootElement.id = "root";
    document.body.append(rootElement);
    const createRoot = vi.spyOn(ReactDOM, "createRoot");
    try {
      await import("../main");
      expect(await screen.findByText(viStrings.docs.apiDocs.baseUrlTitle)).toBeInTheDocument();
      expect(window.location.hash).toBe(DOCS_DEEP_LINK);
      expect(window.location.search).toBe("");
      expect(sessionStorage).toHaveLength(0);
      expect(fetchMock.mock.calls.some(([, init]) =>
        new URLSearchParams(String(init?.body)).get("grant_type") === "authorization_code"
      )).toBe(true);
    } finally {
      act(() => createRoot.mock.results[0]?.value?.unmount());
      createRoot.mockRestore();
      rootElement.remove();
    }
  });

  it("explains invalid credentials on a 401 response", async () => {
    stubFetch({ tokenStatus: 401, tokenBody: { error: "invalid_grant", error_description: "Invalid user credentials" } });
    renderLogin();
    await findLoginHeading();
    await screen.findByDisplayValue("admin1");

    fireEvent.click(
      screen.getByRole("button", { name: viStrings.login.submit })
    );

    expect(
      await screen.findByText(viStrings.login.invalidCredentials)
    ).toBeInTheDocument();
    expect(api.getToken()).toBeNull();
  });

  it("shows a plain network failure message when the token request fails", async () => {
    stubFetch({ tokenReject: true });
    renderLogin();
    await findLoginHeading();
    await screen.findByDisplayValue("admin1");

    fireEvent.click(
      screen.getByRole("button", { name: viStrings.login.submit })
    );

    expect(
      await screen.findByText(viStrings.login.loginFailed)
    ).toBeInTheDocument();
    expect(api.getToken()).toBeNull();
  });

  it("keeps the fields empty when the hints file is unavailable", async () => {
    stubFetch({ hints: { accounts: [] } });
    renderLogin();
    await findLoginHeading();

    expect(screen.queryByLabelText(/Tài khoản có sẵn/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(viStrings.login.usernameLabel)).toHaveValue(
      ""
    );
    expect(screen.getByLabelText(viStrings.login.passwordLabel)).toHaveValue(
      ""
    );
  });

  it("toggles password visibility", async () => {
    stubFetch();
    renderLogin();
    await findLoginHeading();
    await screen.findByDisplayValue("admin1");

    const passwordInput = screen.getByLabelText(viStrings.login.passwordLabel);
    expect(passwordInput).toHaveAttribute("type", "password");

    fireEvent.click(
      screen.getByRole("button", { name: viStrings.login.showPassword })
    );
    expect(passwordInput).toHaveAttribute("type", "text");

    fireEvent.click(
      screen.getByRole("button", { name: viStrings.login.hidePassword })
    );
    expect(passwordInput).toHaveAttribute("type", "password");
  });

  it("keeps SSO as a secondary action", async () => {
    stubFetch();
    renderLogin();
    await findLoginHeading();

    expect(
      screen.getByRole("button", { name: viStrings.login.sso })
    ).toBeInTheDocument();
    expect(
      screen.getByText(viStrings.login.or)
    ).toBeInTheDocument();
  });

  it("requires a username before submitting", async () => {
    stubFetch();
    renderLogin();
    await findLoginHeading();
    await screen.findByDisplayValue("admin1");

    fireEvent.change(screen.getByLabelText(viStrings.login.usernameLabel), {
      target: { value: "  " },
    });
    fireEvent.click(
      screen.getByRole("button", { name: viStrings.login.submit })
    );

    expect(
      await screen.findByText(viStrings.login.usernameRequired)
    ).toBeInTheDocument();
    expect(api.getToken()).toBeNull();
  });
});
