import { type Input, decide } from "./decide.ts";

export const memories: Input["config"] = {
  products: {
    mobile: { packages: ["memories-mobile"], paths: [".github/workflows/release.yml"] },
    desktop: {
      packages: ["memories-desktop"],
      paths: ["crates/**", ".github/workflows/desktop-*"],
    },
    shuttrix: { packages: ["shuttrix"], paths: ["crates/photo-develop*/**"] },
  },
};
export const workspace = [
  { name: "memories-mobile", dir: "apps/mobile" },
  { name: "memories-desktop", dir: "apps/desktop" },
  { name: "shuttrix", dir: "apps/shuttrix" },
  { name: "photo-viewer", dir: "packages/photo-viewer" },
];

export function run(
  product: string,
  files: string[],
  changed: string[] = [],
  extra: Partial<Input> = {},
) {
  const input: Input = {
    config: memories,
    product,
    base: "abc",
    why: "",
    files,
    workflowFile: ".github/workflows/checks.yml",
    workspace,
    changed,
    closures: {
      mobile: ["memories-mobile", "photo-viewer"],
      desktop: ["memories-desktop"],
      shuttrix: ["shuttrix", "photo-viewer"],
    },
    ...extra,
  };
  return decide(input);
}
