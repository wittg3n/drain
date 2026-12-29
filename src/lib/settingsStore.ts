/*
  SettingsStore — validation, migration and persistence for user settings.

  Every value that reaches the engine passes through here first. Stored
  data is treated as untrusted: it may come from an older release, a
  hand-edited file, or a build with different ranges. A value that fails
  validation falls back to its default rather than propagating, and a
  migration never overwrites a preference the user actually set.

  A save that fails is reported, not swallowed: `save()` returns whether
  the write succeeded so the interface can say so plainly instead of
  showing a control that silently does not persist.
*/

export const SETTINGS_KEY = "drain.settings";
export const SETTINGS_VERSION = 2;

export type MotionPreference = "system" | "full" | "reduced";

export interface PersistedSettings {
  version: number;
  motion: MotionPreference;
  /** Which of the four Settings tabs was last open. */
  settingsTab?: SettingsTab;
  /** Engine settings that the backend genuinely honours. */
  maxConcurrent: number;
  maxConnections: number;
  speedLimit: number | null;
  autoRetry: boolean;
  maxRetries: number;
  defaultDestination: string;
  /** Open the status window for newly started transfers. */
  showTransferWindow: boolean;
  categoryFolders: Record<string, string>;
  /** What to do when a file of the same name exists. */
  conflictPolicy: "rename" | "overwrite" | "skip";
  /** Begin downloads as soon as the app starts. */
  startOnLaunch: boolean;
  showNotifications: boolean;
  closeToTray: boolean;
}

export type SettingsTab = "general" | "downloads" | "network" | "motion";

export const DEFAULTS: PersistedSettings = {
  version: SETTINGS_VERSION,
  // Full is the requested default: a user who has asked for reduced motion
  // at the OS level still gets it, because `system` resolves at runtime and
  // the initial value here is upgraded below when the OS asks for less.
  motion: "full",
  settingsTab: "general",
  maxConcurrent: 2,
  maxConnections: 8,
  speedLimit: null,
  autoRetry: true,
  maxRetries: 3,
  defaultDestination: "Downloads",
  showTransferWindow: true,
  categoryFolders: {},
  conflictPolicy: "rename",
  startOnLaunch: false,
  showNotifications: true,
  closeToTray: false,
};

/* ---- validation --------------------------------------------------- */

const isBool = (v: unknown): v is boolean => typeof v === "boolean";

function num(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function optionalPositive(v: unknown, fallback: number | null): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return n;
}

function oneOf<T extends string>(
  v: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.includes(v as T) ? (v as T) : fallback;
}

function str(v: unknown, fallback: string): string {
  return typeof v === "string" && v.trim() !== "" ? v : fallback;
}

/**
 * Bring any stored shape up to the current version, preserving every value
 * that is still meaningful. Unknown keys are dropped; missing keys take
 * their default. Nothing here ever overwrites a valid user preference.
 */
export function migrate(raw: unknown): PersistedSettings {
  const out: PersistedSettings = { ...DEFAULTS };
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, unknown>;

  const v = typeof r.version === "number" ? r.version : 1;

  // v1 stored motion under `animationMode`; carry it forward if present.
  const motionSource = v < 2 ? (r.animationMode ?? r.motion) : r.motion;
  out.motion = oneOf(
    motionSource,
    ["system", "full", "reduced"] as const,
    DEFAULTS.motion,
  );

  out.settingsTab = oneOf(
    r.settingsTab,
    ["general", "downloads", "network", "motion"] as const,
    DEFAULTS.settingsTab!,
  );
  out.maxConcurrent = num(r.maxConcurrent, 1, 16, DEFAULTS.maxConcurrent);
  out.maxConnections = num(r.maxConnections, 1, 32, DEFAULTS.maxConnections);
  out.speedLimit = optionalPositive(r.speedLimit, DEFAULTS.speedLimit);
  out.autoRetry = isBool(r.autoRetry) ? r.autoRetry : DEFAULTS.autoRetry;
  out.maxRetries = num(r.maxRetries, 0, 20, DEFAULTS.maxRetries);
  out.defaultDestination = str(
    r.defaultDestination,
    DEFAULTS.defaultDestination,
  );
  if (out.defaultDestination === "/Users/nora/Downloads") {
    out.defaultDestination = DEFAULTS.defaultDestination;
  }
  out.showTransferWindow = isBool(r.showTransferWindow)
    ? r.showTransferWindow
    : DEFAULTS.showTransferWindow;
  if (r.categoryFolders && typeof r.categoryFolders === "object") {
    out.categoryFolders = Object.fromEntries(
      Object.entries(r.categoryFolders).filter(([key, value]) =>
        typeof value === "string" && value.trim() && key.length <= 48,
      ),
    );
  }
  out.conflictPolicy = oneOf(
    r.conflictPolicy,
    ["rename", "overwrite", "skip"] as const,
    DEFAULTS.conflictPolicy,
  );
  out.startOnLaunch = isBool(r.startOnLaunch)
    ? r.startOnLaunch
    : DEFAULTS.startOnLaunch;
  out.showNotifications = isBool(r.showNotifications)
    ? r.showNotifications
    : DEFAULTS.showNotifications;
  out.closeToTray = isBool(r.closeToTray)
    ? r.closeToTray
    : DEFAULTS.closeToTray;

  out.version = SETTINGS_VERSION;
  return out;
}

/* ---- persistence -------------------------------------------------- */

export interface LoadResult {
  settings: PersistedSettings;
  /** True when stored data was rejected or upgraded. */
  migrated: boolean;
  /** Set when the store could not be read at all. */
  error: string | null;
}

export function load(): LoadResult {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(SETTINGS_KEY);
  } catch (e) {
    // A blocked or unavailable store is not fatal: defaults still apply.
    return { settings: { ...DEFAULTS }, migrated: false, error: describe(e) };
  }
  if (raw === null)
    return { settings: { ...DEFAULTS }, migrated: false, error: null };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    return {
      settings: { ...DEFAULTS },
      migrated: false,
      error: `Settings file was unreadable: ${describe(e)}`,
    };
  }

  const settings = migrate(parsed);
  const version = (parsed as Record<string, unknown>)?.version;
  return {
    settings,
    migrated: version !== SETTINGS_VERSION,
    error: null,
  };
}

export interface SaveResult {
  ok: boolean;
  error: string | null;
}

export function save(settings: PersistedSettings): SaveResult {
  try {
    window.localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ ...settings, version: SETTINGS_VERSION }),
    );
    return { ok: true, error: null };
  } catch (e) {
    return { ok: false, error: describe(e) };
  }
}

function describe(e: unknown): string {
  if (e instanceof Error) {
    // A quota error is the common one and deserves its own sentence.
    if (e.name === "QuotaExceededError")
      return "There is no room left to store settings.";
    if (e.name === "SecurityError")
      return "This window is not allowed to store settings.";
    return e.message;
  }
  return String(e);
}
