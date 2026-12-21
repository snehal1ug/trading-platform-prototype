#!/usr/bin/env node
/**
 * Local secret scanner for the public prototype repo.
 * Scans tracked files (or all files when --all) for common credential patterns.
 * Exits non-zero when a finding is detected.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const ROOT = process.cwd();
const SELF = "scripts/secret-scan.mjs";
const SKIP_DIRS = new Set([".git", "node_modules", "dist", ".project-memory"]);
const SKIP_EXT = new Set([".zip", ".png", ".jpg", ".jpeg", ".webp", ".ico", ".woff", ".woff2", ".lock"]);

const RULES = [
  { name: "GitHub token", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b/ },
  { name: "GitHub fine-grained token", re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
  { name: "OpenAI-style key", re: /\bsk-(?:proj-|or-v1-)?[A-Za-z0-9_-]{24,}\b/ },
  { name: "AWS access key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: "Private key block", re: /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/ },
  {
    name: "Hardcoded secret assignment",
    re: /\b(?:api[_-]?key|api[_-]?secret|client[_-]?secret|access[_-]?token|refresh[_-]?token|totp[_-]?secret|password|passwd|pin)\b\s*[:=]\s*["'][^"'\s]{8,}["']/i,
  },
];

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const rel = relative(ROOT, full).split(sep).join("/");
    if (rel === SELF) continue;
    if (entry.includes(".bak-")) continue;
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (SKIP_DIRS.has(entry)) continue;
      walk(full, files);
      continue;
    }
    if (SKIP_EXT.has(entry.slice(entry.lastIndexOf(".")))) continue;
    if (entry === ".env" || (entry.startsWith(".env.") && entry !== ".env.example")) {
      files.push({ rel, envFile: true });
      continue;
    }
    if (stat.size > 1_000_000) continue;
    files.push({ rel });
  }
  return files;
}

function trackedFiles() {
  try {
    return execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
      .split("\n")
      .filter(Boolean)
      .map((rel) => ({ rel }))
      .filter(({ rel }) => rel !== SELF && !rel.includes(".bak-") && !SKIP_EXT.has(rel.slice(rel.lastIndexOf("."))));
  } catch {
    return walk(ROOT);
  }
}

const useAll = process.argv.includes("--all");
const files = useAll ? walk(ROOT) : trackedFiles();
const findings = [];

for (const file of files) {
  if (file.envFile) {
    findings.push({ file: file.rel, line: 1, rule: "Committed .env file", preview: "[redacted]" });
    continue;
  }
  let text;
  try {
    text = readFileSync(join(ROOT, file.rel), "utf8");
  } catch {
    continue;
  }
  if (text.includes("\u0000")) continue;
  const lines = text.split("\n");
  lines.forEach((line, idx) => {
    for (const rule of RULES) {
      if (rule.re.test(line)) {
        findings.push({ file: file.rel, line: idx + 1, rule: rule.name, preview: "[redacted]" });
      }
    }
  });
}

if (findings.length) {
  console.error(`Secret scan FAILED — ${findings.length} finding(s):`);
  for (const finding of findings) {
    console.error(`  ${finding.file}:${finding.line}  ${finding.rule}  ${finding.preview}`);
  }
  process.exit(1);
}

console.log(`Secret scan passed — ${files.length} file(s) scanned, 0 findings.`);
