import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const rootDir = process.cwd();

/** Registers a lightweight Node module hook so tests can import `@/` TypeScript files directly. */
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server") {
      return nextResolve("next/server.js", context);
    }
    if (specifier.startsWith("@/")) {
      const target = path.join(rootDir, "src", specifier.slice(2));
      const resolved = existsSync(`${target}.ts`)
        ? `${target}.ts`
        : existsSync(path.join(target, "index.ts"))
          ? path.join(target, "index.ts")
          : target;
      return nextResolve(pathToFileURL(resolved).href, context);
    }
    if (
      specifier.startsWith(".") &&
      !path.extname(specifier) &&
      context.parentURL?.startsWith("file:")
    ) {
      const parentDir = path.dirname(
        new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, "$1")
      );
      const candidate = path.join(parentDir, `${specifier}.ts`);
      if (existsSync(candidate)) {
        return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

export function srcUrl(relPath) {
  return pathToFileURL(path.join(rootDir, relPath)).href;
}
