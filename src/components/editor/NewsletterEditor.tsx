"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";

import Link from "next/link";

import { NewsletterPreview } from "@/components/NewsletterPreview";
import { Badge, Button } from "@/components/ui";
import { useSupabaseAuth } from "@/components/auth/SupabaseGate";
import { getSupabaseClient } from "@/lib/supabase/client";
import { BLOCK_DEFINITIONS, createBlock, INSPECTOR_FIELDS, nextBlockId } from "@/lib/blocks";
import { TEMPLATES } from "@/lib/templates";
import type { Block, BlockProps, BlockType, NewsletterMeta } from "@/lib/types";

const STORAGE_KEY = "nl-automate:editor:v1";

type FieldKind = "text" | "textarea" | "color" | "select" | "number";

interface EditorState {
  blocks: Block[];
  meta: NewsletterMeta;
}

function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function readDraft(): EditorState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EditorState;
    if (!Array.isArray(parsed?.blocks) || parsed.blocks.length === 0) return null;
    return { blocks: parsed.blocks, meta: parsed.meta };
  } catch {
    return null;
  }
}

/**
 * Resolves to "draft" once a restorable draft is found.
 *
 * Reading localStorage through useSyncExternalStore keeps hydration safe (the
 * server snapshot is empty) and lets the restored state be applied through a
 * remount instead of a setState call inside an effect.
 */
function useDraftFlag(hasTemplate: boolean): "draft" | "" {
  return useSyncExternalStore(
    subscribeToStorage,
    () => (hasTemplate ? "" : readDraft() ? "draft" : ""),
    () => ""
  );
}

export function NewsletterEditor(props: {
  initialBlocks: Block[];
  initialMeta: NewsletterMeta;
  initialTemplateId: string | null;
}) {
  const draftFlag = useDraftFlag(Boolean(props.initialTemplateId));
  return (
    <EditorInner key={draftFlag} {...props} restoreDraft={draftFlag === "draft"} />
  );
}

function EditorInner({
  initialBlocks,
  initialMeta,
  initialTemplateId,
  restoreDraft,
}: {
  initialBlocks: Block[];
  initialMeta: NewsletterMeta;
  initialTemplateId: string | null;
  restoreDraft: boolean;
}) {
  const auth = useSupabaseAuth();
  const supabase = useMemo(() => getSupabaseClient(), []);
  const [cloudDraftReady, setCloudDraftReady] = useState(false);
  const [cloudDraftId, setCloudDraftId] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<Block[]>(() =>
    restoreDraft ? (readDraft()?.blocks ?? initialBlocks) : initialBlocks
  );
  const [meta, setMeta] = useState<NewsletterMeta>(() =>
    restoreDraft ? (readDraft()?.meta ?? initialMeta) : initialMeta
  );
  const [templateId, setTemplateId] = useState<string | null>(initialTemplateId);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => blocks[0]?.id ?? null
  );
  const [status, setStatus] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Persist the working document. This writes to an external system and never
  // calls setState, so it is safe to run on every change.
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ blocks, meta }));
    } catch {
      /* storage full or unavailable — non-fatal */
    }
  }, [blocks, meta]);

  useEffect(() => {
    if (!supabase || !auth?.user.id) return;
    let cancelled = false;
    const loadCloudDraft = async () => {
      try {
        const { data, error } = await supabase.from("editor_drafts")
          .select("id,document")
          .eq("owner_id", auth.user.id)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        if (data) {
          const document = data.document as EditorState;
          if (Array.isArray(document?.blocks) && document.blocks.length) {
            if (!cancelled) {
              setCloudDraftId(data.id);
              setBlocks(document.blocks);
              setMeta(document.meta ?? initialMeta);
            }
          }
        }
      } catch (error) {
        if (!cancelled) setStatus({ kind: "err", text: error instanceof Error ? `Could not load Supabase draft: ${error.message}` : "Could not load Supabase draft." });
      } finally {
        if (!cancelled) setCloudDraftReady(true);
      }
    };
    void loadCloudDraft();
    return () => { cancelled = true; };
  }, [supabase, auth?.user.id, initialMeta]);

  useEffect(() => {
    if (!cloudDraftReady || !supabase || !auth?.user.id) return;
    const timeoutId = window.setTimeout(() => {
      void (async () => {
        try {
          const row = { owner_id: auth.user.id, name: "Current editor", document: { blocks, meta } };
          if (cloudDraftId) {
            const { error } = await supabase.from("editor_drafts").update(row).eq("id", cloudDraftId).eq("owner_id", auth.user.id);
            if (error) throw error;
          } else {
            const { data, error } = await supabase.from("editor_drafts").insert(row).select("id").single();
            if (error) throw error;
            setCloudDraftId(data.id);
          }
        } catch (error) {
          setStatus({ kind: "err", text: error instanceof Error ? `Could not save Supabase draft: ${error.message}` : "Could not save Supabase draft." });
        }
      })();
    }, 800);
    return () => window.clearTimeout(timeoutId);
  }, [cloudDraftReady, supabase, auth?.user.id, cloudDraftId, blocks, meta]);

  const selected = useMemo(
    () => blocks.find((b) => b.id === selectedId) ?? null,
    [blocks, selectedId]
  );

  const flash = useCallback((kind: "ok" | "err", text: string) => {
    setStatus({ kind, text });
    window.setTimeout(() => setStatus(null), 3200);
  }, []);

  const addBlock = useCallback((type: BlockType) => {
    const block = createBlock(type);
    setBlocks((prev) => {
      if (!selectedId) return [...prev, block];
      const index = prev.findIndex((b) => b.id === selectedId);
      const next = [...prev];
      next.splice(index === -1 ? next.length : index + 1, 0, block);
      return next;
    });
    setSelectedId(block.id);
  }, [selectedId]);

  const removeBlock = useCallback(
    (id: string) => {
      setBlocks((prev) => {
        const index = prev.findIndex((b) => b.id === id);
        const next = prev.filter((b) => b.id !== id);
        const fallback = next[Math.min(index, next.length - 1)];
        setSelectedId(fallback?.id ?? null);
        return next;
      });
    },
    []
  );

  const moveBlock = useCallback((id: string, direction: -1 | 1) => {
    setBlocks((prev) => {
      const index = prev.findIndex((b) => b.id === id);
      const target = index + direction;
      if (index === -1 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }, []);

  const duplicateBlock = useCallback((id: string) => {
    setBlocks((prev) => {
      const index = prev.findIndex((b) => b.id === id);
      if (index === -1) return prev;
      const source = prev[index];
      const copy: Block = { ...source, id: nextBlockId(), props: { ...source.props } };
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      setSelectedId(copy.id);
      return next;
    });
  }, []);

  const updateProp = useCallback((id: string, key: keyof BlockProps, value: string) => {
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === id ? { ...b, props: { ...b.props, [key]: value } } : b
      )
    );
  }, []);

  const loadTemplate = useCallback((id: string) => {
    const template = TEMPLATES.find((t) => t.id === id);
    if (!template) return;
    const fresh: Block[] = template.blocks.map((b, i) => ({
      ...b,
      id: `${template.id}-${i}-${Date.now().toString(36)}`,
      props: { ...b.props },
    }));
    setBlocks(fresh);
    setTemplateId(id);
    setSelectedId(fresh[0]?.id ?? null);
    flash("ok", `Loaded “${template.name}”`);
  }, [flash]);

  const exportHtml = useCallback(
    async (mode: "download" | "copy") => {
      if (blocks.length === 0) {
        flash("err", "Add at least one block first");
        return;
      }
      setBusy(true);
      try {
        const response = await fetch("/api/render", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ meta, blocks }),
        });

        if (!response.ok) {
          const detail = (await response.json().catch(() => null)) as
            | { error?: string }
            | null;
          throw new Error(detail?.error ?? `Request failed (${response.status})`);
        }

        const payload = (await response.json()) as { html: string; sizeKb: number };

        if (mode === "copy") {
          await navigator.clipboard.writeText(payload.html);
          flash("ok", `Copied ${payload.sizeKb} KB of HTML to clipboard`);
        } else {
          const blob = new Blob([payload.html], { type: "text/html;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement("a");
          anchor.href = url;
          anchor.download = `${(meta.subject || "newsletter")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "")}.html`;
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          URL.revokeObjectURL(url);
          flash("ok", `Downloaded ${payload.sizeKb} KB`);
        }
      } catch (error) {
        flash("err", error instanceof Error ? error.message : "Export failed");
      } finally {
        setBusy(false);
      }
    },
    [blocks, meta, flash]
  );

  return (
    <div className="flex h-screen flex-col bg-slate-100">
      {/* Toolbar */}
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-5 py-3">
        <Link
          href="/templates"
          className="text-sm font-medium text-slate-500 hover:text-slate-900"
        >
          ← Templates
        </Link>

        <div className="h-5 w-px bg-slate-200" />

        <select
          value={templateId ?? ""}
          onChange={(e) => e.target.value && loadTemplate(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 focus:border-brand-500 focus:outline-none"
          aria-label="Load a template"
        >
          <option value="">Load template…</option>
          {TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>

        <div className="ml-auto flex items-center gap-2">
          {status ? (
            <span
              className={`text-xs font-medium ${
                status.kind === "ok" ? "text-emerald-600" : "text-rose-600"
              }`}
              role="status"
            >
              {status.text}
            </span>
          ) : null}
          <Button
            variant="secondary"
            onClick={() => exportHtml("copy")}
            disabled={busy}
          >
            Copy HTML
          </Button>
          <Button onClick={() => exportHtml("download")} disabled={busy}>
            {busy ? "Rendering…" : "Export .html"}
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Left rail: palette + structure */}
        <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Add block
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              {BLOCK_DEFINITIONS.map((def) => (
                <button
                  key={def.type}
                  type="button"
                  title={def.description}
                  onClick={() => addBlock(def.type)}
                  className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 px-1 py-2 text-[11px] font-medium text-slate-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                >
                  <span className="text-sm leading-none text-slate-400" aria-hidden>
                    {def.icon}
                  </span>
                  {def.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <div className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Structure
              <span className="ml-1.5 font-normal normal-case text-slate-400">
                {blocks.length}
              </span>
            </div>
            <ul className="scroll-slim min-h-0 flex-1 space-y-1 overflow-y-auto px-2.5 pb-3">
              {blocks.map((b, index) => {
                const active = b.id === selectedId;
                const label =
                  BLOCK_DEFINITIONS.find((d) => d.type === b.type)?.label ?? b.type;
                return (
                  <li key={b.id}>
                    <div
                      className={`group flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs ${
                        active
                          ? "border-brand-300 bg-brand-50 text-brand-800"
                          : "border-transparent text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedId(b.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span className="w-4 shrink-0 text-right text-[10px] tabular-nums text-slate-400">
                          {index + 1}
                        </span>
                        <span className="truncate font-medium">{label}</span>
                      </button>
                      <span className="flex shrink-0 items-center opacity-0 transition group-hover:opacity-100">
                        <button
                          type="button"
                          aria-label="Move up"
                          onClick={() => moveBlock(b.id, -1)}
                          className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          aria-label="Move down"
                          onClick={() => moveBlock(b.id, 1)}
                          className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          aria-label="Duplicate block"
                          onClick={() => duplicateBlock(b.id)}
                          className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                        >
                          ⧉
                        </button>
                        <button
                          type="button"
                          aria-label="Delete block"
                          onClick={() => removeBlock(b.id)}
                          className="rounded p-1 text-slate-400 hover:bg-white hover:text-rose-600"
                        >
                          ✕
                        </button>
                      </span>
                    </div>
                  </li>
                );
              })}
              {blocks.length === 0 ? (
                <li className="px-2 py-6 text-center text-xs text-slate-400">
                  No blocks yet — add one above.
                </li>
              ) : null}
            </ul>
          </div>
        </aside>

        {/* Canvas */}
        <section className="scroll-slim min-w-0 flex-1 overflow-y-auto px-6 py-8">
          <div className="mx-auto w-full max-w-[600px]">
            {blocks.length > 0 ? (
              <NewsletterPreview
                blocks={blocks}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                <div className="text-2xl" aria-hidden>
                  ✉️
                </div>
                <h2 className="mt-3 text-sm font-semibold text-slate-900">
                  Start from a block
                </h2>
                <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">
                  Pick a block from the left rail, or load a template from the
                  toolbar.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Right rail: meta + inspector */}
        <aside className="flex w-80 shrink-0 flex-col border-l border-slate-200 bg-white">
          <div className="scroll-slim min-h-0 flex-1 overflow-y-auto">
            <div className="border-b border-slate-200 px-4 py-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Send settings
              </div>
              <div className="mt-2.5 space-y-2.5">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-600">
                    Subject line
                  </span>
                  <input
                    value={meta.subject}
                    onChange={(e) =>
                      setMeta((m) => ({ ...m, subject: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                    placeholder="What's this email about?"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-600">
                    Preheader
                  </span>
                  <input
                    value={meta.preheader}
                    onChange={(e) =>
                      setMeta((m) => ({ ...m, preheader: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                    placeholder="Shown after the subject in the inbox"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-600">
                    From name
                  </span>
                  <input
                    value={meta.fromName}
                    onChange={(e) =>
                      setMeta((m) => ({ ...m, fromName: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  />
                </label>
              </div>
            </div>

            <div className="px-4 py-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Block settings
              </div>

              {selected ? (
                <div className="mt-2.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <Badge tone="blue">
                      {BLOCK_DEFINITIONS.find((d) => d.type === selected.type)
                        ?.label ?? selected.type}
                    </Badge>
                    <button
                      type="button"
                      onClick={() => removeBlock(selected.id)}
                      className="text-xs font-medium text-rose-600 hover:text-rose-700"
                    >
                      Delete
                    </button>
                  </div>

                  {INSPECTOR_FIELDS[selected.type].map((field) => {
                    const value =
                      ((selected.props[field.key] as string | undefined) ?? "");
                    return (
                      <label key={String(field.key)} className="block">
                        <span className="mb-1 block text-xs font-medium text-slate-600">
                          {field.label}
                        </span>
                        <InspectorInput
                          kind={field.kind as FieldKind}
                          options={field.options}
                          value={value}
                          onChange={(v) => updateProp(selected.id, field.key, v)}
                        />
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-2.5 text-xs text-slate-400">
                  Select a block in the preview or the structure list to edit it.
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function InspectorInput({
  kind,
  options,
  value,
  onChange,
}: {
  kind: FieldKind;
  options?: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  const base =
    "w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";

  if (kind === "textarea") {
    return (
      <textarea
        rows={4}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${base} resize-y leading-relaxed`}
      />
    );
  }

  if (kind === "select") {
    return (
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={base}
      >
        {(options ?? []).map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  }

  if (kind === "color") {
    return (
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-10 shrink-0 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
          aria-label="Pick colour"
        />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#406eec"
          className={base}
        />
      </div>
    );
  }

  return (
    <input
      type={kind === "number" ? "number" : "text"}
      value={value}
      min={kind === "number" ? 0 : undefined}
      onChange={(e) => onChange(e.target.value)}
      className={base}
    />
  );
}
