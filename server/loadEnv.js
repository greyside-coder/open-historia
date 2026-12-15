// Reads a `.env` file into process.env before anything else in the server
// reads it (server.js imports this module first, and ES modules run in import
// order). A variable already set in the environment wins over the file, so
// `OH_AI_TARGET=cloud node server/server.js` overrides a file that says local.
//
// Where the file is looked for, first found wins: OH_ENV_FILE, the current
// directory, the repository root (one level above this file).
import fs from "fs";
import path from "path";
import url from "url";

const here = path.dirname(url.fileURLToPath(import.meta.url));

export const envFileCandidates = (env = process.env, cwd = process.cwd()) => [
  env.OH_ENV_FILE ? path.resolve(cwd, env.OH_ENV_FILE) : "",
  path.join(cwd, ".env"),
  path.join(here, "..", ".env"),
].filter(Boolean);

export const loadedEnvFile = (() => {
  for (const candidate of envFileCandidates()) {
    try {
      if (!fs.statSync(candidate).isFile()) continue;
    } catch {
      continue;
    }
    try {
      // Node's own reader (20.12+): never overrides what is already set.
      process.loadEnvFile(candidate);
      return candidate;
    } catch (error) {
      console.warn(`[env] ${candidate} could not be read: ${error?.message || error}`);
      return "";
    }
  }
  return "";
})();
