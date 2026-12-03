// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
// CI guard `check:hygiene`: no AI tool or bot may leave a trace in the history.
// It reads the commits of `--range <a>..<b>` (git log) and the optional PR_TITLE /
// PR_BODY environment variables, and refuses
//   - an author or committer that is a bot or AI tool (name or e-mail),
//   - a co-author trailer naming such an identity,
//   - tool-attribution text in a commit message or in the PR title/body.
// File contents are out of scope. The GitHub web-flow committer ("GitHub",
// noreply@github.com) is the merge button, not a bot, and is allowed.
// Exit 1 lists every offending item.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** Names and e-mails of bots and AI tools, matched case-insensitively. */
const IDENTITY = /\[bot\]|-bot@|dependabot|renovate|github-actions|copilot|claude|anthropic|openai|chatgpt|\bcodex\b|gemini|open\s*code\b|\bcursor\b|\bdevin\b|\baider\b/iu;

/** Tool-attribution text refused in commit messages and PR text. */
export const forbiddenText = [
  { name: "Implementation by", pattern: /implementation\s+by/iu },
  { name: "OpenCode", pattern: /open\s*code\b/iu },
  { name: "Claude", pattern: /\bclaude\b/iu },
  { name: "Generated with", pattern: /generated\s+(?:with|by)\b/iu },
];

const COAUTHOR = /^\s*co-authored-by\s*:(.*)$/gimu;
const isWebFlow = (name, email) => name.trim() === "GitHub" && /^(?:\d+\+)?noreply@github\.com$/iu.test(email.trim());

/**
 * @param {{ label: string, text?: string, identities?: { role: string, name: string, email: string }[] }[]} entries
 * @returns {{ label: string, trace: string }[]}
 */
export function findTraces(entries) {
  const found = [];
  for (const { label, text = "", identities = [] } of entries) {
    for (const { role, name, email } of identities) {
      if (isWebFlow(name, email)) continue;
      if (IDENTITY.test(name) || IDENTITY.test(email)) found.push({ label, trace: `${role} ${name} <${email}>` });
    }
    for (const match of text.matchAll(COAUTHOR)) {
      if (IDENTITY.test(match[1])) found.push({ label, trace: `co-author${match[1].trimEnd()}` });
    }
    for (const { name, pattern } of forbiddenText) {
      if (pattern.test(text)) found.push({ label, trace: name });
    }
  }
  return found;
}

function commitsIn(range) {
  const run = spawnSync("git", ["log", "--format=%H%x00%an%x00%ae%x00%cn%x00%ce%x00%B%x01", range], { encoding: "utf8" });
  if (run.status !== 0) throw new Error(`git log ${range} failed: ${run.stderr.trim()}`);
  return run.stdout.split("\x01").map(chunk => chunk.replace(/^\n/u, "")).filter(Boolean).map(chunk => {
    const [sha, authorName, authorEmail, committerName, committerEmail, ...message] = chunk.split("\0");
    return {
      label: `commit ${sha.slice(0, 12)}`,
      text: message.join("\0"),
      identities: [
        { role: "author", name: authorName, email: authorEmail },
        { role: "committer", name: committerName, email: committerEmail },
      ],
    };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const flag = process.argv.indexOf("--range");
  const entries = flag > -1 ? commitsIn(process.argv[flag + 1]) : [];
  if (process.env.PR_TITLE) entries.push({ label: "pull request title", text: process.env.PR_TITLE });
  if (process.env.PR_BODY) entries.push({ label: "pull request body", text: process.env.PR_BODY });
  const found = findTraces(entries);
  for (const { label, trace } of found) console.error(`${label}: contains "${trace}"`);
  if (found.length > 0) process.exit(1);
  console.log(`Commit hygiene check passed: ${entries.length} item(s) scanned`);
}
