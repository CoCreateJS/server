import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
if (args.some(arg => arg !== "--plugins")) {
    throw new Error("Usage: yarn build [--plugins]");
}
function run(command, args) {
    execFileSync(command, args, { cwd, stdio: "inherit" });
}
if (args.includes("--plugins")) {
    run(process.execPath, ["build/plugins.js"]);
}
rmSync(new URL("../dist/", import.meta.url), { recursive: true, force: true });
run(process.execPath, ["node_modules/webpack/bin/webpack.js", "--config", "build/webpack.config.js"]);
run(process.execPath, ["build/verify.js"]);
run(process.execPath, ["build/verify-artifact.js"]);
run("bash", ["build/package.sh"]);
