// Runs the menu's own applyEdits() on the cases given on stdin, for test_backend.py to compare with.
import { readFileSync } from "node:fs";
const source = readFileSync(new URL("../../js/services/mock/menu.js", import.meta.url), "utf8")
  .replace(/^import .*$/gm, "").replace(/^export const \{.*$/m, "");
const { applyEdits } = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
const { base, cases } = JSON.parse(readFileSync(0, "utf8"));
console.log(JSON.stringify(cases.map((e) => applyEdits(base, e))));
