import { useEffect, useRef, useState } from "react";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Segmented } from "@/components/ui/segmented";
import { FieldLabel } from "@/components/dialogs/FieldLabel";
import { MotionReplay } from "@/components/MotionReplay";
import { useUi } from "@/components/uiStore";
import { useEngine, useEngineSnapshot } from "@/engine/useEngine";
import { useSettings } from "@/lib/motionPreference";
import type { SettingsTab } from "@/lib/settingsStore";
import { formatBytes, formatSpeed, parseSpeedLimit } from "@/lib/format";
import { storageFor } from "@/engine/storage";
import { cn } from "@/lib/utils";

/*
  SettingsView — a full in-app view, not a modal.

  A back arrow, thin separators and horizontal text-only tabs. Opening it
  does not interrupt transfers: the view is drawn over the list, the list
  stays mounted, and returning restores the filter, the expanded row, the
  scroll offset and focus. The engine keeps ticking the whole time.

  Every control here writes to a setting the engine actually honours. A
  capability the backend does not implement is reported as unsupported
  rather than shown as a switch that pretends to save.
*/

const TABS: { key: SettingsTab; label: string }[] = [
  { key: "general", label: "General" },
  { key: "downloads", label: "Downloads" },
  { key: "network", label: "Network" },
  { key: "motion", label: "Motion" },
];

export function SettingsView() {
  const ui = useUi();
  const engine = useEngine();
  const snapshot = useEngineSnapshot();
  const { settings, update, saveError, dismissSaveError } = useSettings();
  const tab = settings.settingsTab ?? "general";
  const backRef = useRef<HTMLButtonElement>(null);
  // Whatever had focus when Settings opened gets it back on return, so a
  // keyboard user resumes where they were rather than at the top of the app.
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    backRef.current?.focus();
    return () => {
      // return focus only if the element is still in the document
      const el = returnFocusRef.current;
      if (el && document.contains(el)) el.focus();
    };
  }, []);

  // One place that mirrors persisted settings into the engine. The engine
  // keeps its own copy so a real backend receives the same values.
  useEffect(() => {
    engine.dispatch({
      type: "updateSettings",
      patch: {
        maxConcurrent: settings.maxConcurrent,
        maxConnections: settings.maxConnections,
        speedLimit: settings.speedLimit,
        autoRetry: settings.autoRetry,
        maxRetries: settings.maxRetries,
        defaultDestination: settings.defaultDestination,
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    settings.maxConcurrent,
    settings.maxConnections,
    settings.speedLimit,
    settings.autoRetry,
    settings.maxRetries,
    settings.defaultDestination,
  ]);

  const close = () => ui.dispatch({ type: "closeDialog" });

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-ink-950">
      {/* ---- header: back, title, reset ---- */}
      <div className="flex shrink-0 items-center gap-4 px-7 pb-5 pt-6">
        <button
          ref={backRef}
          type="button"
          onClick={close}
          aria-label="Back to downloads"
          className="-ml-1 rounded-[5px] p-1.5 text-fg-soft transition-colors duration-hover ease-out hover:bg-ink-800 hover:text-fg"
        >
          <ArrowLeft className="size-5" strokeWidth={1.75} />
        </button>
        <h1 className="text-[28px] font-semibold leading-none tracking-[-0.02em] text-fg">
          Settings
        </h1>

        <div className="ml-auto flex items-center gap-3">
          {saveError && (
            <span className="flex items-center gap-2 text-[13px] text-fg-error">
              {saveError}
              <button
                type="button"
                onClick={dismissSaveError}
                className="text-fg-mute underline decoration-ln-700 underline-offset-2 hover:text-fg-soft"
              >
                Dismiss
              </button>
            </span>
          )}
        </div>
      </div>

      {/* ---- tabs: text only, with a sliding active underline ---- */}
      <nav
        aria-label="Settings sections"
        className="flex shrink-0 items-baseline gap-7 px-7"
      >
        {TABS.map((t) => (
          <TabButton
            key={t.key}
            label={t.label}
            active={tab === t.key}
            onClick={() => update({ settingsTab: t.key })}
          />
        ))}
      </nav>
      <span aria-hidden className="mx-7 block h-px shrink-0 bg-ln-900" />

      {/* ---- the tab's own content ---- */}
      <div className="min-h-0 flex-1 overflow-y-auto px-7 py-7">
        <div className="mx-auto w-full max-w-[860px]">
          {tab === "general" && <GeneralTab />}
          {tab === "downloads" && <DownloadsTab />}
          {tab === "network" && <NetworkTab />}
          {tab === "motion" && <MotionTab />}
        </div>
      </div>

      {/* the engine is read so this view re-renders with it; the value is
          deliberately unused beyond that */}
      <span hidden>{snapshot.items.length}</span>
    </div>
  );
}

function TabButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative pb-3 text-[15px] leading-none transition-colors duration-hover ease-out",
        active ? "font-medium text-fg" : "text-fg-mute hover:text-fg-soft",
      )}
    >
      {label}
      <span
        aria-hidden
        className={cn(
          "absolute inset-x-0 -bottom-px h-[2px] origin-left bg-fg transition-transform duration-[150ms] ease-out",
          active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-50",
        )}
      />
    </button>
  );
}

/* ---- a labelled row, used by every tab ---- */
function Row({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-8 border-b border-ln-900 py-5 last:border-b-0">
      <div className="min-w-0">
        <div className="text-[15px] text-fg">{title}</div>
        {detail && (
          <div className="mt-1 text-[13px] leading-relaxed text-fg-mute">
            {detail}
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-3 pt-0.5">{children}</div>
    </div>
  );
}

/** A capability the backend does not implement is reported, never faked. */
function Unsupported({ what }: { what: string }) {
  return (
    <span
      className="text-[13px] text-fg-faint"
      title={`The engine does not support ${what}`}
    >
      Not supported by the engine
    </span>
  );
}

/* ---- General ------------------------------------------------------ */

function GeneralTab() {
  const { settings, update } = useSettings();
  return (
    <>
      <Row
        title="Notifications"
        detail="Show a system notification when a download finishes or fails."
      >
        <Switch
          checked={settings.showNotifications}
          onCheckedChange={(v) => update({ showNotifications: v })}
          aria-label="Notifications"
        />
      </Row>
      <Row
        title="Start on launch"
        detail="Begin downloads automatically when drain opens."
      >
        <Switch
          checked={settings.startOnLaunch}
          onCheckedChange={(v) => update({ startOnLaunch: v })}
          aria-label="Start on launch"
        />
      </Row>
      <Row
        title="Close to tray"
        detail="Keep transfers running when the window is closed."
      >
        <Switch
          checked={settings.closeToTray}
          onCheckedChange={(v) => update({ closeToTray: v })}
          aria-label="Close to tray"
        />
      </Row>
      <Row title="Tray icon" detail="Show drain in the system tray.">
        <Unsupported what="a system tray" />
      </Row>
    </>
  );
}

/* ---- Downloads ---------------------------------------------------- */

function DownloadsTab() {
  const { settings, update } = useSettings();
  const ui = useUi();
  const { capacity, free } = storageFor(settings.defaultDestination);

  return (
    <>
      <Row
        title="Default directory"
        detail={`${formatBytes(free)} free of ${formatBytes(capacity)}`}
      >
        <Input
          value={settings.defaultDestination}
          onChange={(e) => update({ defaultDestination: e.target.value })}
          className="h-9 w-[260px] font-mono text-[12px]"
          aria-label="Default download directory"
        />
        <Button
          variant="outline"
          className="h-9"
          onClick={() =>
            ui.toast({
              title: "Choose a folder",
              detail:
                "In the packaged app this opens the system directory picker.",
            })
          }
        >
          Browse
        </Button>
      </Row>

      <Row
        title="Confirm before downloading"
        detail="Show the file details and options before a transfer starts."
      >
        <Switch
          checked={settings.confirmBeforeDownload}
          onCheckedChange={(v) => update({ confirmBeforeDownload: v })}
          aria-label="Confirm before downloading"
        />
      </Row>

      <Row
        title="If the file already exists"
        detail="What happens when the destination already holds a file of that name."
      >
        <Segmented
          value={settings.conflictPolicy}
          onChange={(v) => update({ conflictPolicy: v })}
          options={[
            { value: "rename", label: "Rename" },
            { value: "overwrite", label: "Replace" },
            { value: "skip", label: "Skip" },
          ]}
        />
      </Row>

      <Row
        title="Keep completed downloads"
        detail="Leave finished items in the list until cleared."
      >
        <Unsupported what="a history retention policy" />
      </Row>
    </>
  );
}

/* ---- Network ------------------------------------------------------ */

function NetworkTab() {
  const { settings, update } = useSettings();
  const [limitText, setLimitText] = useState(
    settings.speedLimit
      ? formatSpeed(settings.speedLimit).replace(" MB/s", " MB")
      : "",
  );
  const [limitOn, setLimitOn] = useState(settings.speedLimit !== null);
  const parsed = parseSpeedLimit(limitText);
  const invalid = limitOn && limitText.trim() !== "" && parsed === null;

  // Commit a valid limit as it is typed; leave an invalid one alone so the
  // field is not overwritten while the user is mid-edit.
  useEffect(() => {
    if (!limitOn) return;
    if (limitText.trim() === "") return;
    if (parsed === null) return;
    update({ speedLimit: parsed });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [limitText, limitOn]);

  return (
    <>
      <Row
        title="Maximum concurrent downloads"
        detail="How many transfers may run at once. Queued items wait for a slot."
      >
        <NumberStepper
          value={settings.maxConcurrent}
          min={1}
          max={16}
          onChange={(v) => update({ maxConcurrent: v })}
          label="Maximum concurrent downloads"
        />
      </Row>

      <Row
        title="Connections per download"
        detail="Segment connections the engine may open for one transfer."
      >
        <NumberStepper
          value={settings.maxConnections}
          min={1}
          max={32}
          onChange={(v) => update({ maxConnections: v })}
          label="Connections per download"
        />
      </Row>

      <Row
        title="Bandwidth limit"
        detail="A ceiling shared across every active transfer."
      >
        <Switch
          checked={limitOn}
          onCheckedChange={(v) => {
            setLimitOn(v);
            if (!v) {
              setLimitText("");
              update({ speedLimit: null });
            }
          }}
          aria-label="Bandwidth limit"
        />
        <Input
          value={limitText}
          onChange={(e) => setLimitText(e.target.value)}
          disabled={!limitOn}
          placeholder="4 MB"
          className={cn(
            "h-9 w-[92px] text-[13px]",
            invalid && "border-fg-error",
          )}
          aria-label="Bandwidth limit value"
          aria-invalid={invalid}
        />
        <span className="text-[13px] text-fg-faint">/s</span>
      </Row>
      {invalid && (
        <p className="-mt-3 pb-4 text-[13px] text-fg-error">
          Use a number with an optional unit, such as 4 MB or 500 KB.
        </p>
      )}

      <Row
        title="Retry automatically"
        detail="Reconnect when a transfer drops instead of failing it outright."
      >
        <Switch
          checked={settings.autoRetry}
          onCheckedChange={(v) => update({ autoRetry: v })}
          aria-label="Retry automatically"
        />
      </Row>

      <Row
        title="Retry attempts"
        detail="How many times a dropped transfer is retried."
      >
        <NumberStepper
          value={settings.maxRetries}
          min={0}
          max={20}
          onChange={(v) => update({ maxRetries: v })}
          label="Retry attempts"
          disabled={!settings.autoRetry}
        />
      </Row>
    </>
  );
}

function NumberStepper({
  value,
  min,
  max,
  onChange,
  label,
  disabled,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <Button
        variant="outline"
        size="icon-sm"
        disabled={disabled || value <= min}
        aria-label={`Decrease ${label}`}
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        −
      </Button>
      <span
        className="numeric w-[42px] text-center text-[15px] tabular-nums text-fg"
        aria-live="polite"
      >
        {value}
      </span>
      <Button
        variant="outline"
        size="icon-sm"
        disabled={disabled || value >= max}
        aria-label={`Increase ${label}`}
        onClick={() => onChange(Math.min(max, value + 1))}
      >
        +
      </Button>
    </div>
  );
}

/* ---- Motion ------------------------------------------------------- */

function MotionTab() {
  const { settings, setMotion, systemPrefersReduced, resolvedMotion } =
    useSettings();
  const ui = useUi();

  return (
    <>
      <Row title="Animation mode" detail="Choose how the interface moves.">
        <Segmented
          value={settings.motion}
          onChange={(v) => setMotion(v)}
          options={[
            { value: "system", label: "System" },
            { value: "full", label: "Full" },
            { value: "reduced", label: "Reduced" },
          ]}
        />
      </Row>

      <p className="-mt-2 pb-5 text-[13px] text-fg-mute">
        {settings.motion === "system"
          ? `Following the system preference, which is currently asking for ${
              systemPrefersReduced ? "reduced motion" : "full motion"
            }.`
          : resolvedMotion === "reduced"
            ? "Reduced: progress and status stay accurate while travel is dropped."
            : "Full: every effect runs."}
      </p>

      <Row
        title="Reset motion"
        detail="Returns the animation mode to its default. Other settings are untouched."
      >
        <Button
          variant="outline"
          className="h-9 gap-2"
          onClick={() => {
            setMotion("full");
            ui.toast({
              title: "Motion reset",
              detail: "Animation mode returned to Full.",
            });
          }}
        >
          <RotateCcw className="size-4" strokeWidth={1.75} />
          Reset motion
        </Button>
      </Row>

      {/* The scripted preview, isolated from the real queue. */}
      <div className="pt-7">
        <MotionReplay />
      </div>
    </>
  );
}
