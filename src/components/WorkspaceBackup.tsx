"use client";

import { useRef, useState } from "react";

import { Button, Card, CardHeader } from "@/components/ui";

const BACKUP_FORMAT = "nl-automate-workspace";
const BACKUP_VERSION = 1;
const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
const STORAGE_KEYS = [
  "nl-automate:newsletter-automation:settings:v1",
  "nl-automate:newsletter-automation:history:v1",
  "nl-automate:newsletter-automation:seen-pairs:v1",
  "nl-automate.custom-banner-templates.v1",
  "nl-automate:editor:v1",
] as const;

type StorageKey = (typeof STORAGE_KEYS)[number];
type BackupPayload = {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  storage: Record<StorageKey, string | null>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isValidSettings(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    ["xlsx", "pdf", "docx"].includes(String(value.exportFormat)) &&
    isString(value.internationalUrl) &&
    isString(value.localUrl) &&
    isString(value.theme) &&
    isString(value.categories) &&
    isString(value.thresholdUsd) &&
    isString(value.quantity) &&
    isString(value.excludeCategories) &&
    typeof value.discountedOnly === "boolean" &&
    isString(value.newsletterDate) &&
    typeof value.scheduleEnabled === "boolean" &&
    isString(value.scheduleDay) &&
    isString(value.scheduleTime) &&
    isString(value.lastScheduledDate)
  );
}

function isValidHistory(value: unknown): boolean {
  if (!Array.isArray(value) || value.length > 30) return false;
  const isPair = (pair: unknown) => isRecord(pair) && isString(pair.id) &&
    isRecord(pair.international) && isString(pair.international.title) && typeof pair.international.price === "number" &&
    isRecord(pair.local) && isString(pair.local.title) && typeof pair.local.price === "number";
  return value.every((entry) =>
    isRecord(entry) &&
    isString(entry.id) &&
    isString(entry.createdAt) &&
    isString(entry.newsletterDate) &&
    isString(entry.theme) &&
    typeof entry.thresholdUsd === "number" &&
    Array.isArray(entry.high) && entry.high.length <= 100 && entry.high.every(isPair) &&
    Array.isArray(entry.low) && entry.low.length <= 100 && entry.low.every(isPair) &&
    isString(entry.exportName) &&
    (entry.exportFormat === undefined || ["xlsx", "pdf", "docx"].includes(String(entry.exportFormat)))
  );
}

function isValidTemplates(value: unknown): boolean {
  return Array.isArray(value) && value.length <= 8 && value.every((template) =>
    isRecord(template) && isString(template.id) && isString(template.name) &&
    isString(template.baseThemeId) && isRecord(template.themeOverrides) &&
    isString(template.designImage) && template.designImage.startsWith("data:image/")
  );
}

function isValidEditorDraft(value: unknown): boolean {
  const allowedBlockTypes = new Set(["header", "heading", "text", "image", "button", "divider", "spacer", "columns", "footer"]);
  return isRecord(value) && Array.isArray(value.blocks) && value.blocks.length > 0 && value.blocks.length <= 200 &&
    isRecord(value.meta) && isString(value.meta.subject) && isString(value.meta.preheader) && isString(value.meta.fromName) &&
    value.blocks.every((block) => isRecord(block) && isString(block.id) && allowedBlockTypes.has(String(block.type)) && isRecord(block.props));
}

function validateStoredJson(key: StorageKey, raw: string): boolean {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return false;
  }
  switch (key) {
    case "nl-automate:newsletter-automation:settings:v1": return isValidSettings(value);
    case "nl-automate:newsletter-automation:history:v1": return isValidHistory(value);
    case "nl-automate:newsletter-automation:seen-pairs:v1": return Array.isArray(value) && value.length <= 50_000 && value.every(isString);
    case "nl-automate.custom-banner-templates.v1": return isValidTemplates(value);
    case "nl-automate:editor:v1": return isValidEditorDraft(value);
  }
}

function validateBackup(value: unknown): value is BackupPayload {
  if (!isRecord(value) || value.format !== BACKUP_FORMAT || value.version !== BACKUP_VERSION || !isString(value.exportedAt) || !isRecord(value.storage)) return false;
  const storage = value.storage;
  return STORAGE_KEYS.every((key) => {
    if (!Object.hasOwn(storage, key)) return false;
    const raw = storage[key];
    return raw === null || (isString(raw) && validateStoredJson(key, raw));
  });
}

function downloadBackup(payload: BackupPayload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `nl-automate-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function WorkspaceBackup() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const exportWorkspace = () => {
    try {
      const storage = Object.fromEntries(STORAGE_KEYS.map((key) => [key, window.localStorage.getItem(key)])) as Record<StorageKey, string | null>;
      for (const key of STORAGE_KEYS) {
        const raw = storage[key];
        if (raw !== null && !validateStoredJson(key, raw)) throw new Error(`Saved ${key} data is invalid. Repair or clear it before exporting.`);
      }
      const payload: BackupPayload = { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), storage };
      downloadBackup(payload);
      setStatus({ type: "success", message: "Workspace backup downloaded." });
    } catch (error) {
      setStatus({ type: "error", message: error instanceof Error ? error.message : "Could not read browser storage. Check browser permissions and available storage." });
    }
  };

  const importWorkspace = async (file: File | undefined) => {
    if (!file) return;
    setStatus(null);
    if (file.size > MAX_BACKUP_BYTES) {
      setStatus({ type: "error", message: "Backup file exceeds the 20 MB limit." });
      return;
    }
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!validateBackup(parsed)) throw new Error("This is not a valid NL-Automate workspace backup.");
      if (!window.confirm("Restore this backup? It will replace the workspace data saved in this browser.")) return;

      const previous = Object.fromEntries(STORAGE_KEYS.map((key) => [key, window.localStorage.getItem(key)])) as Record<StorageKey, string | null>;
      try {
        for (const key of STORAGE_KEYS) {
          const raw = parsed.storage[key];
          if (raw === null) window.localStorage.removeItem(key);
          else window.localStorage.setItem(key, raw);
        }
      } catch (error) {
        for (const key of STORAGE_KEYS) {
          const raw = previous[key];
          if (raw === null) window.localStorage.removeItem(key);
          else window.localStorage.setItem(key, raw);
        }
        throw error;
      }
      setStatus({ type: "success", message: "Backup restored. Reloading your workspace…" });
      window.setTimeout(() => window.location.reload(), 500);
    } catch (error) {
      setStatus({ type: "error", message: error instanceof Error ? error.message : "Could not restore this backup." });
    }
  };

  return (
    <Card>
      <CardHeader
        title="Workspace backup"
        description="Move your local settings, newsletter history, custom templates, and email draft between browsers."
      />
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <Button type="button" variant="secondary" onClick={exportWorkspace}>Download backup</Button>
        <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()}>Restore backup</Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            void importWorkspace(file);
          }}
        />
        <p className="text-xs text-slate-500">Backups contain your browser-saved workspace data. Keep the file somewhere safe.</p>
      </div>
      {status ? <p role={status.type === "error" ? "alert" : "status"} className={`mx-5 mb-4 rounded-lg px-3 py-2 text-sm ${status.type === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>{status.message}</p> : null}
    </Card>
  );
}
