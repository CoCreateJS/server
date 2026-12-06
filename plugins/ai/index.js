import * as __WEBPACK_EXTERNAL_MODULE_node_fs_75ed2103__ from "node:fs";
import * as __WEBPACK_EXTERNAL_MODULE_node_path_02319fef__ from "node:path";
import * as __WEBPACK_EXTERNAL_MODULE_node_url_da953c0c__ from "node:url";
/******/ var __webpack_modules__ = ({

/***/ 121
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   O: () => (/* binding */ dotNotationToObject)
/* harmony export */ });
const numericIndex = /^\d+$/;
const groupSelector = /^\w$/;
const bracketSegments = /* @__PURE__ */ new Map();
const bracketSegmentLimit = 128;
function parseBracketSegment(segment) {
  const cached = bracketSegments.get(segment);
  if (cached) return cached;
  const bracket = segment.indexOf("[");
  if (bracket < 0) return;
  const selector = segment.slice(bracket + 1, -1);
  const indexed = selector !== "" && numericIndex.test(selector);
  const prepend = selector === "-";
  if (selector && !indexed && !prepend && !groupSelector.test(selector)) return;
  const key = segment.slice(0, bracket);
  if (key === "__proto__") throw new TypeError("Invalid object path");
  const parsed = { key, selector, indexed, prepend };
  if (bracketSegments.size === bracketSegmentLimit)
    bracketSegments.delete(bracketSegments.keys().next().value);
  bracketSegments.set(segment, parsed);
  return parsed;
}
function ownValue(object, key) {
  return Object.hasOwn(object, key) ? object[key] : void 0;
}
function writeLeaf(object, key, value) {
  if (key === "__proto__") throw new TypeError("Invalid object path");
  if (value === void 0) delete object[key];
  else object[key] = value;
}
function dotNotationToObject(data = {}, obj = {}) {
  try {
    obj ??= {};
    let groupsByArray;
    for (const path of Object.keys(data ?? {})) {
      const value = data[path];
      if (!path.includes(".") && !path.endsWith("]")) {
        writeLeaf(obj, path, value);
        continue;
      }
      const segments = path.split(".");
      const last = segments.length - 1;
      let parent = obj;
      for (let i = 0; i <= last; i++) {
        const segment = segments[i];
        if (!segment.endsWith("]")) {
          if (i === last) {
            writeLeaf(parent, segment, value);
          } else {
            if (segment === "__proto__") throw new TypeError("Invalid object path");
            parent = ownValue(parent, segment) || (parent[segment] = {});
          }
          continue;
        }
        const parsed = parseBracketSegment(segment);
        if (!parsed) continue;
        const { key, selector, indexed, prepend } = parsed;
        let array = ownValue(parent, key);
        if (!Array.isArray(array)) array = parent[key] = [];
        if (prepend) {
          if (i === last) {
            const previousLength = array.length;
            if (Array.isArray(value)) array.unshift(...value);
            else array.unshift(value);
            const added = array.length - previousLength;
            const groups = groupsByArray?.get(array);
            if (added && groups) {
              for (const [group, index] of groups) {
                groups.set(group, index + added);
              }
            }
          }
        } else if (!selector) {
          if (i === last) {
            if (Array.isArray(value)) array.push(...value);
            else array.push(value);
          }
        } else if (indexed) {
          if (i === last) {
            if (value === void 0) {
              const removed = Number(selector);
              const previousLength = array.length;
              array.splice(removed, 1);
              const groups = groupsByArray?.get(array);
              if (array.length < previousLength && groups) {
                for (const [group, index] of groups) {
                  if (index === removed) groups.delete(group);
                  else if (index > removed) groups.set(group, index - 1);
                }
              }
            } else array[selector] = value;
          } else {
            parent = ownValue(array, selector) || (array[selector] = {});
          }
        } else {
          groupsByArray ??= /* @__PURE__ */ new WeakMap();
          let groups = groupsByArray.get(array);
          if (!groups) groupsByArray.set(array, groups = /* @__PURE__ */ new Map());
          const group = segments.slice(0, i + 1).join(".");
          let index = groups.get(group);
          if (index === void 0) {
            index = array.length;
            groups.set(group, index);
            array[index] = {};
          }
          if (i === last) array[index] = value;
          else parent = array[index];
        }
      }
    }
    return obj;
  } catch (error) {
    console.log("Error converting dot notation to object", error);
    return false;
  }
}


/***/ },

/***/ 99
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   Pw: () => (/* binding */ resolveAIConfig)
/* harmony export */ });
/* unused harmony export defaults */
/* harmony import */ var _cocreate_utils__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(121);

const defaults = {
  enabled: true,
  platformCredentialFallback: false,
  defaultStorageTarget: "virtual",
  allowLocalFileSystem: false,
  allowUnconfirmedLocalWrite: false,
  allowPlatformCommands: false,
  platformCommandTimeout: 6e5,
  platformCommandMaxOutputBytes: 1048576,
  cliPath: void 0,
  cliDirectory: void 0,
  requestTimeout: 6e5,
  systemInstructions: ""
};
async function resolveAIConfig(server, options = {}) {
  const aiConfig = { ...defaults };
  const localConfig = server.config.get("ai");
  if (localConfig) (0,_cocreate_utils__WEBPACK_IMPORTED_MODULE_0__/* .dotNotationToObject */ .O)(localConfig, aiConfig);
  const databaseConfig = await server.config.query("ai");
  (0,_cocreate_utils__WEBPACK_IMPORTED_MODULE_0__/* .dotNotationToObject */ .O)(databaseConfig, aiConfig);
  (0,_cocreate_utils__WEBPACK_IMPORTED_MODULE_0__/* .dotNotationToObject */ .O)(options, aiConfig);
  delete aiConfig.localFsRoot;
  return aiConfig;
}
/* unused harmony default export */ var __WEBPACK_DEFAULT_EXPORT__ = ((/* unused pure expression or super */ null && (resolveAIConfig)));


/***/ },

/***/ 627
(module, __unused_webpack_exports, __webpack_require__) {

const x = (y) => {
	const x = {}; __webpack_require__.d(x, y); return x
} 
const y = (x) => (() => (x))
module.exports = x({ ["existsSync"]: () => (__WEBPACK_EXTERNAL_MODULE_node_fs_75ed2103__.existsSync) });

/***/ },

/***/ 663
(module, __unused_webpack_exports, __webpack_require__) {

const x = (y) => {
	const x = {}; __webpack_require__.d(x, y); return x
} 
const y = (x) => (() => (x))
module.exports = x({ ["default"]: () => (__WEBPACK_EXTERNAL_MODULE_node_path_02319fef__["default"]) });

/***/ },

/***/ 61
(module, __unused_webpack_exports, __webpack_require__) {

const x = (y) => {
	const x = {}; __webpack_require__.d(x, y); return x
} 
const y = (x) => (() => (x))
module.exports = x({ ["fileURLToPath"]: () => (__WEBPACK_EXTERNAL_MODULE_node_url_da953c0c__.fileURLToPath), ["pathToFileURL"]: () => (__WEBPACK_EXTERNAL_MODULE_node_url_da953c0c__.pathToFileURL) });

/***/ }

/******/ });
/************************************************************************/
/******/ // The module cache
/******/ const __webpack_module_cache__ = {};
/******/ 
/******/ // The require function
/******/ function __webpack_require__(moduleId) {
/******/ 	// Check if module is in cache
/******/ 	const cachedModule = __webpack_module_cache__[moduleId];
/******/ 	if (cachedModule !== undefined) {
/******/ 		return cachedModule.exports;
/******/ 	}
/******/ 	// Create a new module (and put it into the cache)
/******/ 	const module = __webpack_module_cache__[moduleId] = {
/******/ 		// no module.id needed
/******/ 		// no module.loaded needed
/******/ 		exports: {}
/******/ 	};
/******/ 
/******/ 	// Execute the module function
/******/ 	__webpack_modules__[moduleId](module, module.exports, __webpack_require__);
/******/ 
/******/ 	// Return the exports of the module
/******/ 	return module.exports;
/******/ }
/******/ 
/************************************************************************/
/******/ /* webpack/runtime/define property getters */
/******/ // define getter/value functions for harmony exports
/******/ __webpack_require__.d = (exports, definition) => {
/******/ 	if(Array.isArray(definition)) {
/******/ 		var i = 0;
/******/ 		while(i < definition.length) {
/******/ 			var key = definition[i++];
/******/ 			var binding = definition[i++];
/******/ 			var descriptor = binding === 0 ? { enumerable: true, value: definition[i++] } : { enumerable: true, get: binding };
/******/ 			if(!__webpack_require__.o(exports, key)) Object.defineProperty(exports, key, descriptor);
/******/ 		}
/******/ 	} else {
/******/ 		for(var key in definition) {
/******/ 			if(__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
/******/ 				Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
/******/ 			}
/******/ 		}
/******/ 	}
/******/ };
/******/ 
/******/ /* webpack/runtime/hasOwnProperty shorthand */
/******/ __webpack_require__.o = (obj, prop) => (Object.prototype.hasOwnProperty.call(obj, prop));
/******/ 
/************************************************************************/
let __webpack_exports__ = {};
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   T: () => (/* binding */ init)
/* harmony export */ });
/* harmony import */ var _config_js__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(99);
/* harmony import */ var node_fs__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(627);
/* harmony import */ var node_path__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(663);
/* harmony import */ var node_url__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(61);




function disabledAI(config) {
  return {
    config,
    async send() {
      throw new Error(
        "[@cocreate/ai] AI is disabled by configuration (ai.enabled=false)."
      );
    },
    async stop() {
    }
  };
}
async function init(server, options = {}) {
  const { pluginDirectory, ...configOptions } = options;
  const aiConfig = await (0,_config_js__WEBPACK_IMPORTED_MODULE_0__/* .resolveAIConfig */ .Pw)(server, configOptions);
  if (!aiConfig.enabled) return disabledAI(aiConfig);
  const pluginDirectories = [
    pluginDirectory,
    node_path__WEBPACK_IMPORTED_MODULE_2__["default"].join(process.cwd(), "plugins", "ai"),
    process.argv[1] ? node_path__WEBPACK_IMPORTED_MODULE_2__["default"].join(
      node_path__WEBPACK_IMPORTED_MODULE_2__["default"].dirname(node_path__WEBPACK_IMPORTED_MODULE_2__["default"].resolve(process.argv[1])),
      "plugins",
      "ai"
    ) : null
  ].filter(Boolean);
  let runtimeUrl;
  let resolvedPluginDirectory;
  for (const directory of pluginDirectories) {
    const directoryPath = directory.startsWith?.("file:") ? (0,node_url__WEBPACK_IMPORTED_MODULE_3__.fileURLToPath)(directory) : directory;
    const runtimePath = node_path__WEBPACK_IMPORTED_MODULE_2__["default"].join(directoryPath, "runtime.js");
    if (!(0,node_fs__WEBPACK_IMPORTED_MODULE_1__.existsSync)(runtimePath)) continue;
    resolvedPluginDirectory = (0,node_url__WEBPACK_IMPORTED_MODULE_3__.pathToFileURL)(
      `${directoryPath}${node_path__WEBPACK_IMPORTED_MODULE_2__["default"].sep}`
    ).href;
    runtimeUrl = (0,node_url__WEBPACK_IMPORTED_MODULE_3__.pathToFileURL)(runtimePath).href;
    break;
  }
  if (!aiConfig.cliPath && !aiConfig.cliDirectory && resolvedPluginDirectory) {
    aiConfig.cliDirectory = resolvedPluginDirectory;
  }
  const runtime = runtimeUrl ? await import(
    /* webpackIgnore: true */
    runtimeUrl
  ) : await import(
    /* webpackIgnore: true */
    "@cocreate/ai/runtime"
  );
  const { init: initRuntime } = runtime;
  return initRuntime(server, {}, aiConfig);
}
/* harmony default export */ const bootstrap = ({ init });

/* harmony export */ __webpack_require__.d(__webpack_exports__, [
/* harmony export */   "A", 0, bootstrap
/* harmony export */ ]);

const __webpack_exports__default = __webpack_exports__.A;
export { __webpack_exports__default as default, init };
