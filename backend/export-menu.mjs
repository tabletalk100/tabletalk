// Writes the menu in js/services/mock/menu-data.js as JSON for `manage add-cafe`:
//   node backend/export-menu.mjs > lorella.json
import { readFileSync } from "node:fs";
const source = readFileSync(new URL("../js/services/mock/menu-data.js", import.meta.url), "utf8");
const { restaurant, categories, items } = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
console.log(JSON.stringify({ restaurant, categories, items }, null, 1));
