import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const tracked = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0").filter(Boolean);
const routes = tracked.filter((file) => /^app\/(?:.*\/)?page\.tsx$/.test(file));
const required = ["out/404.html", "out/favicon.ico", ...routes.map((file) =>
  file === "app/page.tsx" ? "out/index.html" : `out/${file.slice(4, -9)}.html`,
)];
for (const file of required) {
  if (!existsSync(file) || !statSync(file).size) throw new Error(`Missing build output: ${file}`);
}

const exported = readdirSync("out", { recursive: true })
  .map((file) => join("out", file)).filter((file) => statSync(file).isFile());
const secret = /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{30,}\b|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\bAIza[A-Za-z0-9_-]{35}\b/;
const failures = new Set();
for (const file of new Set([...tracked, ...required, ...exported])) {
  if (!/\.(?:[cm]?js|tsx?|json|html|css|ya?ml|txt|md|svg)$/.test(file)) continue;
  const content = readFileSync(file, "utf8");
  if (secret.test(content)) failures.add(`Possible credential in ${file}`);
  if (!file.endsWith(".html")) continue;
  for (const match of content.matchAll(/(?:src|href)="(\/_next\/[^"?#]+)"/g)) {
    if (!existsSync(join("out", decodeURIComponent(match[1])))) {
      failures.add(`Missing asset ${match[1]} referenced by ${file}`);
    }
  }
}
if (failures.size) throw new Error([...failures].join("\n"));
console.log(`Verified ${routes.length} routes and scanned ${exported.length} output files.`);
