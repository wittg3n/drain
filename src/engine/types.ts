/*
  drain — domain types.

  These types are the contract between the UI and the download engine.
  Nothing in this file imports React: a real Tauri backend (Rust side)
  can be adapted to this interface without touching the interface code.
*/

export type DownloadStatus =
  | "downloading"
  | "queued"
  | "paused"
  | "failed"
  | "completed";

export type Priority = "high" | "normal" | "low";

export type FilterKey = "all" | DownloadStatus;

/** A recorded average transfer speed for one fixed portion of the file. */
export interface PortionSample {
  /** Index of the portion (0-based, portions are of equal byte size). */
  index: number;
  /** Average bytes/second recorded while downloading this portion. */
  speed: number;
}

export interface DownloadItem {
  category?: string;
  description?: string;
  closeWhenDone?: boolean;
  notifyWhenDone?: boolean;
  id: string;
  url: string;
  name: string;
  destination: string;
  status: DownloadStatus;
  /**
   * Total size in bytes, or null when the server did not report a
   * content length. An unknown size is never guessed: the interface shows
   * the downloaded bytes and an indeterminate progress state instead.
   */
  size: number | null;
  /** Bytes downloaded so far. */
  downloaded: number;
  /** Current instantaneous transfer speed in bytes/second (0 when idle). */
  speed: number;
  /** Per-item speed limit in bytes/second, or null for unlimited. */
  speedLimit: number | null;
  priority: Priority;
  /** If scheduled, the epoch ms at which the download may start. */
  scheduledAt: number | null;
  /** When added to the queue. */
  addedAt: number;
  /** When the download completed, for history ordering. */
  completedAt: number | null;
  /** Human-readable failure reason (desaturated red state). */
  error: string | null;
  /** Server supports resume. */
  resumable: boolean;
  /** Number of automatic retries already spent on this item. */
  retries: number;
  /** Transient connection loss currently being retried (shows "retrying"). */
  transient: boolean;
  /** Segment connections in use, and the maximum the engine will open. */
  connections: number;
  maxConnections: number;
  /** Average transfer speed per equal portion of the file (for the visualization). */
  portions: number[];
  /** Number of equal portions the file is divided into. */
  portionCount: number;
  /**
   * One transfer-speed sample per engine tick (bytes/second), oldest first,
   * trimmed to HISTORY_LENGTH — the last 60 seconds of transfer. Distinct
   * from `portions`: portions describe progress, this describes speed over
   * time. Zero samples are real (no transfer in that tick).
   */
  speedHistory: number[];
}

/** A 60-second history window is the visualisation's fixed contract. */
export const HISTORY_SECONDS = 60;

/**
 * Storage capacity of a destination volume. The simulator derives these
 * from the destination path so the figures are self-consistent; a real
 * backend reads them from the filesystem.
 */
export interface StorageInfo {
  /** Total capacity in bytes. */
  capacity: number;
  /** Free space in bytes. */
  free: number;
}

export interface Settings {
  maxConcurrent: number;
  /** Maximum segment connections opened per download. */
  maxConnections: number;
  /** Global speed limit in bytes/second, or null. */
  speedLimit: number | null;
  defaultDestination: string;
  /** Most recently used destinations, newest first (for the dialog). */
  recentDestinations: string[];
  autoRetry: boolean;
  maxRetries: number;
  /** History retention toggle is implicit: completed items remain listed until cleared. */
  showCompletedInQueue: boolean;
}

export interface EngineSnapshot {
  items: DownloadItem[];
  settings: Settings;
  now: number;
}

export interface AddDownloadOptions {
  category?: string;
  description?: string;
  conflict?: "rename" | "skip" | "overwrite";
  destination?: string | null;
  speedLimit?: number | null;
  priority?: Priority | null;
  startImmediately?: boolean;
  scheduledAt?: number | null;
  /** Optional custom file name for a single added URL. */
  customName?: string | null;
  /** Maximum segment connections for this item. */
  maxConnections?: number | null;
  /** Reported content length in bytes, or null when the server omits it. */
  sizeHint?: number | null;
}

/*
  Engine actions — the complete vocabulary the UI can say to a backend.
  A simulated engine implements them; a Tauri command bridge would map
  each one to a Rust invocation.
*/
export type EngineAction =
  | { type: "tick"; dtMs: number }
  | { type: "add"; urls: string[]; options: AddDownloadOptions }
  | { type: "completion"; id: string; closeWhenDone: boolean; notifyWhenDone: boolean }
  | { type: "startNow"; id: string }
  | { type: "pause"; id: string }
  | { type: "resume"; id: string }
  | { type: "cancel"; id: string }
  | { type: "retry"; id: string }
  | { type: "pauseAll" }
  | { type: "resumeAll" }
  | { type: "reorderQueue"; id: string; beforeId: string | null }
  | { type: "setPriority"; id: string; priority: Priority }
  | { type: "setSpeedLimit"; id: string; limit: number | null }
  | { type: "rename"; id: string; name: string }
  | { type: "setDestination"; id: string; destination: string }
  | { type: "removeFromHistory"; id: string }
  | { type: "clearCompleted" }
  | { type: "updateSettings"; patch: Partial<Settings> }
  | { type: "simulateConnectionLoss"; id: string };

/*
  The engine contract. The UI never mutates snapshot data; it only
  dispatches actions and reads snapshots.
*/
export interface DownloadEngine {
  getSnapshot(): EngineSnapshot;
  dispatch(action: EngineAction): void;
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

export const PORTION_COUNT = 200;

/** The 60-second history window: 150 samples at the 400ms UI tick. */
export const HISTORY_LENGTH = 150;
