/********************************************************************************
 * Copyright (C) 2026 CoCreate and Contributors.
 *
 * Licensed under GNU AGPLv3.
 ********************************************************************************/

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import webpack from "webpack";

const __dirname = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
class RuntimeAssetsPlugin {
    apply(compiler) {
        compiler.hooks.afterEmit.tap("RuntimeAssetsPlugin", () => {
            // Ship optional host setup as a standalone helper, outside the runtime bundle.
            fs.mkdirSync(path.join(compiler.options.output.path, "install"), { recursive: true });
            fs.copyFileSync(path.join(__dirname, "install/startup.js"), path.join(compiler.options.output.path, "install/startup.js"));
            fs.writeFileSync(
                path.join(compiler.options.output.path, "package.json"),
                `${JSON.stringify({ private: true, type: "module" }, null, 2)}\n`
            );

        });
    }
}

export default {
    mode: "production",
    target: "node26",
    context: __dirname,
    entry: "./src/index.js",
    experiments: {
        outputModule: true
    },
    resolve: {
        extensions: [".js", ".mjs", ".cjs", ".json"],
        fullySpecified: false
    },
    output: {
        path: path.resolve(__dirname, "dist/server"),
        filename: "index.js",
        library: { type: "module" },
        clean: true,
        globalObject: "this"
    },
    optimization: {
        minimize: false,
        concatenateModules: false,
        splitChunks: false,
        runtimeChunk: false
    },
    plugins: [
        new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }),
        new RuntimeAssetsPlugin()
    ],
    performance: {
        hints: false
    },
    devtool: false
};
