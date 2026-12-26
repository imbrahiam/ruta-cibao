import path from "node:path";

// Windows may resolve "bash" to the WSL launcher even without a distribution.
export const bash =
  process.platform === "win32"
    ? (Bun.which(
        path.resolve(
          Bun.spawnSync(["git", "--exec-path"]).stdout.toString().trim(),
          "../../../bin/bash.exe",
        ),
      ) ?? "bash")
    : "bash";
