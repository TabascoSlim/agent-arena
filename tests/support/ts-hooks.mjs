// Module hooks for the test runner (no extra packages needed):
//  - resolve: lets imports like "./cards" and "@/app/..." find the .ts file, the way Next.js does
//  - load: compiles each .ts/.tsx file to JavaScript with the project's own TypeScript package
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const KNOWN_EXTENSIONS = [".ts", ".tsx", ".js", ".mjs", ".cjs", ".json"];
const CANDIDATES = [".ts", ".tsx", "/index.ts", "/index.tsx"];

export async function resolve(specifier, context, nextResolve) {
  let target = null;
  if (specifier.startsWith("@/")) {
    target = path.join(projectRoot, specifier.slice(2));
  } else if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) {
    target = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
  }
  if (target && !KNOWN_EXTENSIONS.includes(path.extname(target))) {
    for (const ending of CANDIDATES) {
      if (existsSync(target + ending)) {
        return nextResolve(pathToFileURL(target + ending).href, context);
      }
    }
  }
  if (target && specifier.startsWith("@/")) {
    return nextResolve(pathToFileURL(target).href, context);
  }
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    // Packages without an "exports" map (like next/server) need the .js ending under ES modules
    if (error?.code === "ERR_MODULE_NOT_FOUND" && !specifier.startsWith(".") && !path.extname(specifier)) {
      return nextResolve(specifier + ".js", context);
    }
    throw error;
  }
}

export async function load(url, context, nextLoad) {
  if (url.startsWith("file:") && /\.tsx?$/.test(url)) {
    const filename = fileURLToPath(url);
    const source = await readFile(filename, "utf8");
    const { outputText } = ts.transpileModule(source, {
      fileName: filename,
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  }
  return nextLoad(url, context);
}
