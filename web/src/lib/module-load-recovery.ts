const MODULE_LOAD_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Failed to load module script|Unable to preload CSS/i;
const AUTO_RELOAD_KEY = "chenmeridian:module-reload-at";
const AUTO_RELOAD_WINDOW_MS = 10_000;

export function isModuleLoadFailure(error: unknown) {
  return error instanceof Error && MODULE_LOAD_ERROR_PATTERN.test(error.message);
}

export function canAutoReloadModule() {
  try {
    const last = Number(sessionStorage.getItem(AUTO_RELOAD_KEY) ?? 0);
    return Date.now() - last >= AUTO_RELOAD_WINDOW_MS;
  } catch {
    return false;
  }
}

export function markModuleAutoReload() {
  try {
    sessionStorage.setItem(AUTO_RELOAD_KEY, String(Date.now()));
  } catch {
    // 存储不可用时 canAutoReloadModule 已返回 false，写入失败可忽略
  }
}
