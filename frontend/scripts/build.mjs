import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const isCapacitor = process.env.CAPACITOR_BUILD === "1";
const apiDir = path.join(root, "src", "app", "api");
const backupApiDir = path.join(root, ".capacitor_api_backup");
const nextDir = path.join(root, ".next");

let movedApi = false;

try {
  if (isCapacitor && fs.existsSync(apiDir)) {
    if (fs.existsSync(backupApiDir)) {
      fs.rmSync(backupApiDir, { recursive: true, force: true });
    }
    fs.renameSync(apiDir, backupApiDir);
    movedApi = true;
    if (fs.existsSync(nextDir)) {
      fs.rmSync(nextDir, { recursive: true, force: true });
    }
  }

  execSync("npx next build", { stdio: "inherit", env: process.env });
} finally {
  if (movedApi && fs.existsSync(backupApiDir)) {
    if (fs.existsSync(apiDir)) {
      fs.rmSync(apiDir, { recursive: true, force: true });
    }
    fs.renameSync(backupApiDir, apiDir);
  }
}
