// Injected by Vite. `true` only when the dev harness (index.html + src/dev/sandbox.ts) is served:
// the dev server and the static PR preview build. Production userscript/extension builds get `false`.
declare const __DEV_HARNESS__: boolean;

// The `typeof` guard keeps builds that never define the flag (extension, tauri, tests) working.
export const isDevHarness: boolean = typeof __DEV_HARNESS__ !== "undefined" && __DEV_HARNESS__;
