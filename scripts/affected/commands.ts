import { execFileSync } from "node:child_process";

export const sh = (cmd: string, args: string[]) =>
  execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
export const tryRun = (cmd: string, args: string[]) => {
  try {
    return sh(cmd, args);
  } catch {
    return null;
  }
};
export const git = (...args: string[]) => tryRun("git", args);
// On Windows pnpm is a .cmd shim, which only a shell starts. Quotes keep the globs and brackets away from the shell.
export const pnpm = (args: string[]) =>
  execFileSync(`pnpm ${args.map((a) => `"${a}"`).join(" ")}`, { encoding: "utf8", shell: true });
