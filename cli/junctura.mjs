#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// Junctura CLI: a small remote control for a Junctura DX-OS gateway. No dependencies.
import { chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

const DEFAULT_BASE = "https://junctura.studio";
const CLIENT_ID = "junctura-console";
const SESSION_FILE = process.env.JUNCTURA_SESSION_FILE ?? join(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "junctura", "session.json");

const HELP = `Dùng: junctura <lệnh> [tùy chọn]

Lệnh:
  login      Đăng nhập. Không có tùy chọn thì dùng tài khoản demo (chỉ xem) của máy chủ.
  signup     Tạo tenant riêng và đăng nhập
  logout     Xóa phiên đã lưu
  whoami     Xem danh tính và quyền của phiên hiện tại
  health     Kiểm tra máy chủ có sẵn sàng không
  apps       Danh sách ứng dụng đã đăng ký
  caps       Danh sách năng lực đã công bố
  audit      Nhật ký kiểm toán gần nhất
  verify     Xác minh chuỗi băm của nhật ký kiểm toán

Tùy chọn:
  --base <url>       Địa chỉ máy chủ (mặc định ${DEFAULT_BASE}, hoặc JUNCTURA_URL)
  --tenant <tên>     Tên tenant mới (signup)
  --user <tên>       Tên đăng nhập (login, signup)
  --password <mk>    Mật khẩu (login, signup hoặc đặt JUNCTURA_PASSWORD)
  --limit <n>        Số dòng tối đa (apps, caps, audit), mặc định 10
  --json             In JSON thô
  -h, --help         Hiện trợ giúp
`;

class CliError extends Error {}

export function parseArgs(argv) {
  const out = { _: [], flags: {} };
  const valued = new Set(["base", "tenant", "user", "password", "limit"]);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") out.flags.help = true;
    else if (arg.startsWith("--")) {
      const name = arg.slice(2);
      if (valued.has(name)) {
        const value = argv[++i];
        if (value === undefined) throw new CliError(`Thiếu giá trị cho --${name}`);
        out.flags[name] = value;
      } else if (name === "json") out.flags.json = true;
      else throw new CliError(`Không có tùy chọn --${name}. Chạy junctura --help.`);
    } else out._.push(arg);
  }
  return out;
}

const trimBase = base => String(base).replace(/\/+$/, "");
const readSession = () => { try { return JSON.parse(readFileSync(SESSION_FILE, "utf8")); } catch { return null; } };
function writeSession(session) {
  mkdirSync(dirname(SESSION_FILE), { recursive: true, mode: 0o700 });
  writeFileSync(SESSION_FILE, JSON.stringify(session), { mode: 0o600 });
  chmodSync(SESSION_FILE, 0o600);
}

async function getJson(url, init) {
  let response;
  try { response = await fetch(url, init); } catch (error) { throw new CliError(`Không kết nối được tới ${new URL(url).origin}: ${error.cause?.code ?? error.message}`); }
  const text = await response.text();
  let body;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!response.ok) {
    const reason = body?.error_description ?? body?.error ?? response.statusText;
    throw new CliError(`${new URL(url).pathname} trả ${response.status}: ${reason}`);
  }
  return body;
}

async function requestToken(base, username, password) {
  const form = new URLSearchParams({ grant_type: "password", client_id: CLIENT_ID, username, password });
  const body = await getJson(`${base}/identity/realms/junctura/protocol/openid-connect/token`, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form
  }).catch(error => { throw new CliError(`Đăng nhập thất bại: ${error.message}`); });
  return { token: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 300) * 1000 - 5000 };
}

async function demoAccount(base) {
  const hints = await getJson(`${base}/login-hints.json`).catch(() => null);
  const accounts = hints?.accounts ?? [];
  if (accounts.length !== 1) throw new CliError("Máy chủ này không có tài khoản demo. Dùng: junctura login --user <tên> --password <mật khẩu>");
  return accounts[0];
}

const loginBase = flags => trimBase(flags.base ?? process.env.JUNCTURA_URL ?? DEFAULT_BASE);

async function login(flags) {
  const base = loginBase(flags);
  let user = flags.user, password = flags.password ?? process.env.JUNCTURA_PASSWORD, demo = false;
  if (!user) { ({ username: user, password } = await demoAccount(base)); demo = true; }
  if (!password) throw new CliError("Thiếu mật khẩu. Dùng --password hoặc đặt JUNCTURA_PASSWORD.");
  const { token, expiresAt } = await requestToken(base, user, password);
  writeSession({ base, user, token, expiresAt, demo });
  return { base, user, demo };
}

async function session(flags) {
  const saved = readSession();
  if (!saved) throw new CliError("Chưa đăng nhập. Chạy: junctura login");
  if (flags.base && trimBase(flags.base) !== saved.base) throw new CliError(`Phiên hiện tại thuộc ${saved.base}. Chạy lại junctura login --base ${flags.base}`);
  if (Date.now() < saved.expiresAt) return saved;
  if (saved.demo) { await login({ base: saved.base }); return readSession(); }
  throw new CliError("Phiên đã hết hạn (5 phút). Chạy lại: junctura login");
}

async function api(flags, path, init = {}) {
  const s = await session(flags);
  return getJson(`${s.base}${path}`, { ...init, headers: { authorization: `Bearer ${s.token}`, ...init.headers } });
}

function limitOf(flags) {
  const n = Number(flags.limit ?? 10);
  if (!Number.isInteger(n) || n < 1 || n > 100) throw new CliError("--limit phải là số nguyên từ 1 đến 100");
  return n;
}

const pad = (value, width) => String(value ?? "").padEnd(width).slice(0, width);
function table(rows, columns) {
  if (rows.length === 0) return "(không có dữ liệu)";
  const widths = columns.map(([title, , w]) => Math.max(w ?? 12, title.length));
  const line = cells => cells.map((c, i) => pad(c, widths[i])).join("  ").trimEnd();
  return [line(columns.map(c => c[0])), ...rows.map(r => line(columns.map(([, get]) => get(r))))].join("\n");
}

export async function run(argv, out = console.log) {
  const { _: [command], flags } = parseArgs(argv);
  if (flags.help || !command || command === "help") return out(HELP);
  const show = (data, text) => out(flags.json ? JSON.stringify(data, null, 2) : text);
  switch (command) {
    case "login": {
      const info = await login(flags);
      return out(`Đã đăng nhập ${info.user} tại ${info.base}${info.demo ? " (tài khoản demo, chỉ xem)" : ""}.`);
    }
    case "signup": {
      const base = loginBase(flags);
      const { tenant: tenantName, user: username } = flags;
      const password = flags.password ?? process.env.JUNCTURA_PASSWORD;
      if (!tenantName || !username || !password) {
        throw new CliError("Dùng junctura signup --tenant <tên tenant> --user <tên đăng nhập> --password <mật khẩu>.");
      }
      const { tenant, accounts, console } = await getJson(`${base}/v1/signup`, {
        method: "POST", redirect: "error", headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenant: tenantName, username, password }),
      });
      try { await login({ base, user: username, password }); }
      catch (error) {
        throw new CliError(`Đã tạo tenant ${tenant} và hai tài khoản ${accounts.join(", ")}. ${error.message}. Hãy chạy lại login.`);
      }
      return show({ tenant, accounts, console },
        `Đã tạo tenant ${tenant} và đăng nhập ${username}.\nTài khoản duyệt: ${accounts[1]}\nConsole: ${console}`);
    }
    case "logout": rmSync(SESSION_FILE, { force: true }); return out("Đã xóa phiên.");
    case "whoami": {
      const me = await api(flags, "/v1/identity");
      return show(me, `Tài khoản: ${readSession().user}\nTổ chức:  ${me.tenantId}\nVai trò:  ${(me.roles ?? []).join(", ") || "(không có)"}\nConsole:  ${me.consoleRole ?? "(không có)"}`);
    }
    case "health": {
      const s = readSession(), base = trimBase(flags.base ?? s?.base ?? process.env.JUNCTURA_URL ?? DEFAULT_BASE);
      const result = await getJson(`${base}/ready`);
      return show(result, `${base} sẵn sàng.`);
    }
    case "apps": {
      const data = await api(flags, `/v1/applications?limit=${limitOf(flags)}`);
      return show(data, table(data.items ?? [], [["TÊN", a => a.displayName || a.oauthClientId, 28], ["TRẠNG THÁI", a => a.state, 10], ["MÃ ỨNG DỤNG", a => a.appId, 36]]));
    }
    case "caps": {
      const data = await api(flags, `/v1/capabilities?limit=${limitOf(flags)}`);
      return show(data, table(data.items ?? [], [["NĂNG LỰC", c => c.manifest?.title ?? c.id, 30], ["PHIÊN BẢN", c => c.version, 9], ["TRẠNG THÁI", c => c.state, 10]]));
    }
    case "audit": {
      const data = await api(flags, `/v1/audit-events?limit=${limitOf(flags)}`);
      return show(data, table(data.items ?? [], [["THỜI GIAN", e => e.occurredAt ?? e.createdAt, 24], ["SỰ KIỆN", e => e.event, 28], ["KẾT QUẢ", e => e.outcome, 8]]));
    }
    case "verify": {
      const data = await api(flags, "/v1/audit-events/verify", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      return show(data, data.verified ? `Chuỗi băm hợp lệ (${data.entries} sự kiện).` : `Chuỗi băm bị đứt tại: ${JSON.stringify(data.firstBreak)}`);
    }
    default: throw new CliError(`Không có lệnh "${command}". Chạy junctura --help.`);
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("junctura.mjs")) {
  run(process.argv.slice(2)).catch(error => {
    console.error(error instanceof CliError ? `Lỗi: ${error.message}` : error);
    process.exit(1);
  });
}
