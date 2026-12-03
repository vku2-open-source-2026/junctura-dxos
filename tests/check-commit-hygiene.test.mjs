// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import test from "node:test";
import { findTraces } from "../scripts/check-commit-hygiene.mjs";

const person = { name: "NHMNguyen", email: "117963485+NHMNDaizoken@users.noreply.github.com" };
const webFlow = { name: "GitHub", email: "noreply@github.com" };
const traces = ({ text = "", author = person, committer = person } = {}) => findTraces([{
  label: "m",
  text,
  identities: [{ role: "author", ...author }, { role: "committer", ...committer }],
}]).map(found => found.trace);

test("a person, the web-flow committer and ordinary text pass", () => {
  assert.deepEqual(traces({ text: "feat(server): add a request limiter\n\nBounded and per session." }), []);
  assert.deepEqual(traces({ committer: webFlow }), []);
  assert.deepEqual(traces({ text: "fix: handle code review feedback" }), []);
  assert.deepEqual(traces({ text: "Co-authored-by: Duc Trien <12345+someone@users.noreply.github.com>" }), [], "a human co-author is allowed");
});

test("a bot or AI author or committer is refused", () => {
  const bot = { name: "dependabot[bot]", email: "49699333+dependabot[bot]@users.noreply.github.com" };
  assert.equal(traces({ author: bot }).length, 1);
  assert.equal(traces({ committer: { name: "github-actions[bot]", email: "41898282+github-actions[bot]@users.noreply.github.com" } }).length, 1);
  assert.equal(traces({ author: { name: "Claude", email: "noreply@anthropic.com" } }).length, 1);
  assert.equal(traces({ author: { name: "Copilot", email: "copilot@example.com" } }).length, 1);
});

test("a co-author trailer naming a bot or AI is refused", () => {
  assert.equal(traces({ text: "fix\n\nCo-authored-by: dependabot[bot] <49699333+dependabot[bot]@users.noreply.github.com>" }).length, 1);
  assert.equal(traces({ text: "fix\n\nCo-Authored-By: Claude Sonnet <noreply@anthropic.com>" }).length >= 1, true);
});

test("attribution text is refused, whatever its case", () => {
  assert.deepEqual(traces({ text: "Implementation by OpenCode" }), ["Implementation by", "OpenCode"]);
  assert.deepEqual(traces({ text: "written with Claude" }), ["Claude"]);
  assert.deepEqual(traces({ text: "Generated with a tool" }), ["Generated with"]);
});

test("a word that merely contains a trace is not a match", () => {
  assert.deepEqual(traces({ text: "the claudette module and the opencodes list" }), []);
});
