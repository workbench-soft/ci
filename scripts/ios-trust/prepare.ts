import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { approvedRoots } from "./certificates.ts";

type Command = (file: string, args: string[]) => string;
type Options = {
  certificates: string;
  fingerprints: string;
  simulator: string;
  temporaryDirectory: string;
  platform?: NodeJS.Platform;
  command?: Command;
};
const run: Command = (file, args) =>
  execFileSync(file, args, { encoding: "utf8", timeout: 30_000, maxBuffer: 4 * 1024 * 1024 });

/** Append approved roots only to a temporary curl bundle and the selected simulator. */
export function prepareTrust(options: Options) {
  const roots = approvedRoots(options.certificates, options.fingerprints);
  if (!roots.length) return undefined;
  if ((options.platform ?? process.platform) !== "darwin")
    throw new Error("Approved iOS roots require a macOS runner");
  if (options.simulator && !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(options.simulator))
    throw new Error("Select an explicit simulator UUID before configuring trust");
  if (!options.temporaryDirectory) throw new Error("The runner temporary directory is missing");
  const command = options.command ?? run;
  let publicRoots: string;
  try {
    publicRoots = command("/usr/bin/security", [
      "find-certificate",
      "-a",
      "-p",
      "/System/Library/Keychains/SystemRootCertificates.keychain",
    ]);
  } catch {
    throw new Error("Could not read the Mac's built-in public roots");
  }
  if (!publicRoots.includes("-----BEGIN CERTIFICATE-----"))
    throw new Error("The public-root store was empty");
  const directory = mkdtempSync(join(options.temporaryDirectory, "ios-trust-"));
  chmodSync(directory, 0o700);
  try {
    const bundle = join(directory, "ca-bundle.pem");
    writeFileSync(bundle, `${publicRoots.trim()}\n${roots.join("\n")}\n`, { mode: 0o600 });
    for (const [index, root] of roots.entries()) {
      const file = join(directory, `root-${index}.pem`);
      writeFileSync(file, root, { mode: 0o600 });
      if (options.simulator) {
        try {
          command("/usr/bin/xcrun", [
            "simctl",
            "keychain",
            options.simulator,
            "add-root-cert",
            file,
          ]);
        } catch {
          throw new Error("Could not install the approved roots into the selected simulator");
        }
      }
    }
    return { directory, bundle, count: roots.length };
  } catch (error) {
    rmSync(directory, { recursive: true, force: true });
    throw error;
  }
}

export function cleanupTrust(directory: string, temporaryDirectory: string) {
  if (!directory) return;
  if (
    !temporaryDirectory ||
    dirname(resolve(directory)) !== resolve(temporaryDirectory) ||
    !/^ios-trust-[a-z\d]{6,}$/i.test(basename(directory))
  )
    throw new Error("Refusing to remove an unexpected trust directory");
  rmSync(directory, { recursive: true, force: true });
}
