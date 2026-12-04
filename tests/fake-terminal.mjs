// Loaded with `node --import` before the built command, so that its piped
// output and input look like a terminal. `setRawMode` reports to stderr.
import process from "node:process";

process.stdout.isTTY = true;
process.stdout.columns = 120;
process.stdout.rows = Number(process.env.FAKE_ROWS ?? 24);
process.stdin.isTTY = true;
process.stdin.setRawMode = (on) => process.stderr.write(`raw=${on};`);
