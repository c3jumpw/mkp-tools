// Loads one of the app's TypeScript modules in Node, with its "@/" imports.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "pingpath-test-"));
process.on("exit", () => fs.rmSync(out, { recursive: true, force: true }));

function compile(file) {
  const target = path.join(out, path.relative(root, file).replace(/[\\/]/g, "_").replace(/\.ts$/, ".mjs"));
  if (fs.existsSync(target)) return target;
  fs.writeFileSync(target, "");
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  fs.writeFileSync(target, js.replace(/from "(@\/[^"]+)"/g, (_, id) => `from "./${path.basename(compile(path.join(root, "src", id.slice(2) + ".ts")))}"`));
  return target;
}
export const load = (file) => import(pathToFileURL(compile(path.join(root, file))).href);
