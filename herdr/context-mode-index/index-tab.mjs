import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";

const storageRoot = "/Volumes/Extreme SSD";
const rawEvent = process.env.HERDR_PLUGIN_EVENT_JSON;
if (!rawEvent) throw new Error("HERDR_PLUGIN_EVENT_JSON is required");

const event = JSON.parse(rawEvent);
const context = JSON.parse(process.env.HERDR_PLUGIN_CONTEXT_JSON ?? "{}");
const tab = event.data?.tab;
const tabId = process.env.HERDR_TAB_ID ?? tab?.tab_id ?? event.tab_id ?? event.tab?.tab_id;
const workspaceId = tab?.workspace_id ?? context.workspace_id;
if (typeof tabId !== "string") throw new Error("tab.created did not provide a tab id");
if (typeof workspaceId !== "string") throw new Error("tab.created did not provide a workspace id");
if (!existsSync(storageRoot) || !statSync(storageRoot).isDirectory()) {
  throw new Error(`Context Mode storage is unavailable: ${storageRoot}`);
}

const paneList = spawnSync(
  process.env.HERDR_BIN_PATH ?? "herdr",
  ["pane", "list", "--workspace", workspaceId],
  { encoding: "utf8" },
);
if (paneList.error) throw paneList.error;
if (paneList.status !== 0) throw new Error(`Could not list panes for tab ${tabId}`);
const pane = JSON.parse(paneList.stdout).result?.panes?.find((candidate) => candidate.tab_id === tabId);
const cwd = pane?.cwd ?? pane?.foreground_cwd;
if (typeof cwd !== "string" || !isAbsolute(cwd) || !existsSync(cwd) || !statSync(cwd).isDirectory()) {
  throw new Error("The new tab does not have an accessible project directory");
}

const pluginRoot = process.env.HERDR_PLUGIN_ROOT ?? import.meta.dirname;
const cli = resolve(pluginRoot, "../..", "cli.bundle.mjs");
if (!existsSync(cli)) throw new Error(`Context Mode CLI is missing: ${cli}`);

const indexed = spawnSync(process.execPath, [cli, "index", cwd], {
  env: { ...process.env, CONTEXT_MODE_DIR: storageRoot },
  stdio: "inherit",
});
if (indexed.error) throw indexed.error;
if (indexed.status !== 0) process.exit(indexed.status ?? 1);

console.log(`Indexed tab ${tabId}: ${cwd}`);
