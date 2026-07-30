import { spawnSync } from "node:child_process";

export function runNode(arguments_, options = {}) {
  const result = spawnSync(process.execPath, arguments_, {
    cwd: options.cwd || process.cwd(),
    encoding: "utf8",
    maxBuffer: options.maxBuffer || 50 * 1024 * 1024,
    env: { ...process.env, ...(options.env || {}) }
  });
  if (result.stdout) {
    process.stdout.write(result.stdout);
  }
  if (result.stderr) {
    process.stderr.write(result.stderr);
  }
  if (result.error) {
    throw result.error;
  }
  if (!options.allowFailure && result.status !== 0) {
    throw new Error(
      `${process.execPath} ${arguments_.join(" ")} exited with ${result.status}.`
    );
  }
  return result;
}

export function runCommand(command, arguments_, options = {}) {
  const result = spawnSync(command, arguments_, {
    cwd: options.cwd || process.cwd(),
    encoding: "utf8",
    maxBuffer: options.maxBuffer || 50 * 1024 * 1024,
    env: { ...process.env, ...(options.env || {}) }
  });
  if (result.error) {
    throw result.error;
  }
  if (!options.allowFailure && result.status !== 0) {
    throw new Error(
      `${command} ${arguments_.join(" ")} exited with ${result.status}: ${result.stderr}`
    );
  }
  return result;
}
