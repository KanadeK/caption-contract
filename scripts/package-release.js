import { createHash } from "node:crypto";
import {
  access,
  mkdir,
  readFile,
  readdir,
  rm,
  stat,
  writeFile
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runCommand } from "./process.js";
import { createZip } from "./zip.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dist = path.resolve(root, "dist");
if (dist !== path.join(root, "dist") || !dist.startsWith(`${root}${path.sep}`)) {
  throw new Error(`Refusing to reset unexpected release directory: ${dist}`);
}
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

const packageJson = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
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
  throw new Error("Cannot locate npm-cli.js. Run packaging through `npm run package`.");
}

const packed = runCommand(
  process.execPath,
  [npmCli, "pack", "--json", "--pack-destination", dist],
  {
    cwd: root,
    env: {
      npm_config_cache: path.join(root, "artifacts", "npm-cache"),
      npm_config_update_notifier: "false"
    }
  }
);
let packResult;
try {
  packResult = JSON.parse(packed.stdout)[0];
} catch (error) {
  throw new Error(`Cannot parse npm pack output: ${error.message}\n${packed.stdout}`);
}
if (!packResult?.filename || packResult.files.length === 0) {
  throw new Error("npm pack did not report a populated package.");
}

async function collect(entry, output) {
  const absolute = path.join(root, entry);
  const metadata = await stat(absolute);
  if (metadata.isDirectory()) {
    const children = await readdir(absolute);
    children.sort();
    for (const child of children) {
      await collect(path.join(entry, child), output);
    }
  } else if (metadata.isFile()) {
    output.push(entry.replaceAll("\\", "/"));
  }
}

const packageFiles = ["package.json"];
for (const entry of packageJson.files) {
  await collect(entry, packageFiles);
}
const uniqueFiles = [...new Set(packageFiles)].sort();
const archiveRoot = `${packageJson.name}-v${packageJson.version}`;
const zipEntries = [];
for (const relative of uniqueFiles) {
  zipEntries.push({
    name: `${archiveRoot}/${relative}`,
    data: await readFile(path.join(root, relative)),
    executable: relative === "bin/caption-contract.js"
  });
}

const zipName = `${packageJson.name}-v${packageJson.version}.zip`;
await writeFile(path.join(dist, zipName), createZip(zipEntries));

async function artifact(file) {
  const data = await readFile(path.join(dist, file));
  return {
    file,
    size: data.length,
    sha256: createHash("sha256").update(data).digest("hex")
  };
}

const primaryArtifacts = [
  await artifact(packResult.filename),
  await artifact(zipName)
].sort((left, right) => left.file.localeCompare(right.file));
const manifest = {
  schemaVersion: 1,
  name: packageJson.name,
  version: packageJson.version,
  engines: packageJson.engines,
  artifacts: primaryArtifacts,
  packageFiles: uniqueFiles
};
await writeFile(
  path.join(dist, "release-manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
  "utf8"
);
const manifestArtifact = await artifact("release-manifest.json");
const checksummed = [...primaryArtifacts, manifestArtifact]
  .sort((left, right) => left.file.localeCompare(right.file));
await writeFile(
  path.join(dist, "SHA256SUMS.txt"),
  `${checksummed.map((item) => `${item.sha256}  ${item.file}`).join("\n")}\n`,
  "utf8"
);

process.stdout.write(
  `Packaged ${primaryArtifacts.length} installable artifact(s), ${uniqueFiles.length} files, ` +
    `and SHA-256 checksums in dist/.\n`
);
