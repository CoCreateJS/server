import { execFileSync } from "node:child_process";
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
    run(process.execPath, ["scripts/build-plugins.js"]);
    run(process.execPath, ["scripts/verify-plugins.js"]);
}
run(process.execPath, ["node_modules/webpack/bin/webpack.js", "--config", "webpack.config.js"]);
run(process.execPath, ["scripts/verify-application.js"]);
run(process.execPath, ["scripts/verify-application-artifact.js"]);
run("bash", ["scripts/package-application-archive.sh"]);
