import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runNode } from "./process.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const packageScript = path.join(root, "scripts", "package-release.js");
const checksumFile = path.join(root, "dist", "SHA256SUMS.txt");

runNode([packageScript], { cwd: root });
const first = await readFile(checksumFile, "utf8");
await new Promise((resolve) => setTimeout(resolve, 1300));
runNode([packageScript], { cwd: root });
const second = await readFile(checksumFile, "utf8");

if (first !== second) {
  process.stderr.write("Release artifacts changed across time-separated package runs.\n");
  process.stderr.write(`First:\n${first}\nSecond:\n${second}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write("Deterministic packaging passed across two runs separated by 1.3 seconds.\n");
}
