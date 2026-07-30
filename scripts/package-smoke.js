import { access, mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runCommand, runNode } from "./process.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const packageJson = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const workspace = path.resolve(root, "artifacts", "package-smoke");
if (!workspace.startsWith(`${root}${path.sep}artifacts${path.sep}`)) {
  throw new Error(`Refusing to reset unexpected package smoke directory: ${workspace}`);
}
await rm(workspace, { recursive: true, force: true });
await mkdir(workspace, { recursive: true });

const npmCliCandidates = [
  process.env.npm_execpath,
  path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js")
].filter(Boolean);
let npmCli;
for (const candidate of npmCliCandidates) {
  try {
    await access(candidate);
    npmCli = candidate;
    break;
  } catch {
    // Try the next canonical npm CLI location.
  }
}
if (!npmCli) {
  throw new Error("Cannot locate npm-cli.js. Run smoke testing through `npm run package:smoke`.");
}

const archive = path.join(root, "dist", `${packageJson.name}-${packageJson.version}.tgz`);
await access(archive);
runCommand(
  process.execPath,
  [
    npmCli,
    "install",
    "--prefix",
    workspace,
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    archive
  ],
  {
    cwd: root,
    env: {
      npm_config_cache: path.join(root, "artifacts", "npm-cache"),
      npm_config_update_notifier: "false"
    }
  }
);

const installed = path.join(workspace, "node_modules", packageJson.name);
const cli = path.join(installed, "bin", "caption-contract.js");
const version = runNode([cli, "--version"], { cwd: workspace });
if (version.stdout.trim() !== packageJson.version) {
  throw new Error(`Installed CLI reported ${version.stdout.trim()}, expected ${packageJson.version}.`);
}
runNode(
  [cli, "lint", "examples/healthy", "--fail-on", "warning", "--no-color"],
  { cwd: installed }
);
process.stdout.write("Packaged-artifact smoke passed in an isolated install prefix.\n");
