// Runs the Next.js CLI from a working directory whose Windows drive letter is upper case.
//
// When a terminal starts in `c:\...` (VS Code does this when the folder was opened that way), webpack sees the same
// file as both `c:\...` and `C:\...` and loads two copies of it. In `next dev` that shows up as random runtime errors,
// e.g. "Cannot read properties of undefined (reading 'find')" or "invariant expected layout router to be mounted".
// Usage: node scripts/next.mjs dev   (same arguments as `next`)
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const upperDrive = (p) => p.replace(/^[a-z]:/, (d) => d.toUpperCase());
const cwd = upperDrive(process.cwd());

// The resolved path inherits this script's (possibly lower-case) drive letter, so fix it too.
const nextBin = upperDrive(createRequire(import.meta.url).resolve("next/dist/bin/next"));
const child = spawn(process.execPath, [nextBin, ...process.argv.slice(2)], { cwd, stdio: "inherit" });
child.on("exit", (code, signal) => (signal ? process.kill(process.pid, signal) : process.exit(code ?? 0)));
