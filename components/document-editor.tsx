"use client";

import { useMemo, useState } from "react";
import type { SerializedEditorState } from "lexical";

import { Editor } from "@/components/blocks/editor-00/editor";
import { Button } from "@/components/ui/button";

type DocumentEditorProps = {
  id: string;
  initialTitle: string;
  initialBlocksJson: string;
};

type BlockType = "heading" | "paragraph" | "spacer" | "map";
type BlockSize = "sm" | "md" | "lg";

type Block = {
  id: string;
  type: BlockType;
  size?: BlockSize;
  editorState?: SerializedEditorState;
  mapQuery?: string;
};

const emptyEditorState = {
  root: {
    children: [
      {
        children: [],
        direction: "ltr",
        format: "",
        indent: 0,
        type: "paragraph",
        version: 1,
      },
    ],
    direction: "ltr",
    format: "",
    indent: 0,
    type: "root",
    version: 1,
  },
} as unknown as SerializedEditorState;

function makeId() {
  return Math.random().toString(36).slice(2, 10);
}

function normalizeEditorState(value: unknown): SerializedEditorState {
  if (value && typeof value === "object") {
    return value as SerializedEditorState;
  }
  return emptyEditorState;
}

function parseInitialBlocks(raw: string): Block[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map((item): Block | null => {
        if (!item || typeof item !== "object") return null;
        const obj = item as Record<string, unknown>;
        const type = obj.type;
        if (type !== "heading" && type !== "paragraph" && type !== "spacer" && type !== "map") return null;

        const legacyContent = typeof obj.content === "string" ? obj.content : "";
        const legacyState = legacyContent
          ? ({
              root: {
                children: [
                  {
                    children: [
                      {
                        detail: 0,
                        format: 0,
                        mode: "normal",
                        style: "",
                        text: legacyContent,
                        type: "text",
                        version: 1,
                      },
                    ],
                    direction: "ltr",
                    format: "",
                    indent: 0,
                    type: "paragraph",
                    version: 1,
                  },
                ],
                direction: "ltr",
                format: "",
                indent: 0,
                type: "root",
                version: 1,
              },
            } as unknown as SerializedEditorState)
          : emptyEditorState;

        return {
          id: typeof obj.id === "string" && obj.id ? obj.id : makeId(),
          type,
          size: obj.size === "sm" || obj.size === "md" || obj.size === "lg" ? obj.size : "md",
          editorState: type === "heading" || type === "paragraph" ? normalizeEditorState(obj.editorState ?? legacyState) : undefined,
          mapQuery: typeof obj.mapQuery === "string" ? obj.mapQuery : type === "map" ? "Madrid" : undefined,
        };
      })
      .filter((b): b is Block => b !== null);
  } catch {
    return [];
  }
}

function sizeClass(type: BlockType, size: BlockSize = "md") {
  if (type === "heading") return size === "sm" ? "text-xl" : size === "lg" ? "text-4xl" : "text-3xl";
  if (type === "paragraph") return size === "sm" ? "text-sm" : size === "lg" ? "text-lg" : "text-base";
  return "";
}

function spacerHeight(size: BlockSize = "md") {
  return size === "sm" ? "h-4" : size === "lg" ? "h-12" : "h-8";
}

function getMapEmbedUrl(query: string) {
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=14&output=embed`;
}

function textFromSerialized(value?: SerializedEditorState) {
  if (!value || !("root" in value)) return "";
  const nodes = (value as { root?: { children?: unknown[] } }).root?.children;
  if (!Array.isArray(nodes)) return "";

  const lines: string[] = [];
  for (const node of nodes) {
    const children = (node as { children?: unknown[] })?.children;
    if (!Array.isArray(children)) continue;
    const text = children
      .map((child) => ((child as { text?: unknown }).text && typeof (child as { text?: unknown }).text === "string" ? (child as { text: string }).text : ""))
      .join("");
    if (text.trim()) lines.push(text);
  }

  return lines.join("\n");
}

export function DocumentEditor({ id, initialTitle, initialBlocksJson }: DocumentEditorProps) {
  const [title, setTitle] = useState(initialTitle);
  const [blocks, setBlocks] = useState<Block[]>(() => parseInitialBlocks(initialBlocksJson));
  const [status, setStatus] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const trimmedTitle = title.trim();
  const titleError = trimmedTitle.length === 0 ? "Title cannot be empty." : "";

  const blocksJson = useMemo(() => JSON.stringify(blocks, null, 2), [blocks]);
  const initialBlocksNormalized = useMemo(() => JSON.stringify(parseInitialBlocks(initialBlocksJson), null, 2), [initialBlocksJson]);

  const isDirty = title !== initialTitle || blocksJson !== initialBlocksNormalized;
  const isValid = !titleError;

  function addBlock(type: BlockType) {
    setBlocks((prev) => [
      ...prev,
      {
        id: makeId(),
        type,
        size: "md",
        editorState: type === "heading" || type === "paragraph" ? emptyEditorState : undefined,
        mapQuery: type === "map" ? "Madrid" : undefined,
      },
    ]);
  }

  function updateBlock(id: string, patch: Partial<Block>) {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }

  function removeBlock(id: string) {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
  }

  function moveBlock(id: string, direction: -1 | 1) {
    setBlocks((prev) => {
      const index = prev.findIndex((b) => b.id === id);
      if (index === -1) return prev;
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function onSave() {
    if (!isValid) {
      setStatus("Please fix validation errors before saving.");
      return;
    }

    setIsSaving(true);
    setStatus("");

    try {
      const response = await fetch(`/api/documents/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmedTitle, blocksJson }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string; details?: string } | null;
        setStatus(payload?.details || payload?.error || "Could not save document.");
        return;
      }

      setStatus("Saved");
    } catch {
      setStatus("Network error while saving.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
      <div className="space-y-2">
        <label htmlFor="title" className="text-sm font-medium">Title</label>
        <input id="title" value={title} onChange={(event) => setTitle(event.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-sm outline-none ring-offset-white focus-visible:ring-2" />
        {titleError ? <p className="text-xs text-red-600">{titleError}</p> : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-md border border-slate-200 p-3">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => addBlock("heading")}>+ Heading</Button>
            <Button type="button" variant="outline" onClick={() => addBlock("paragraph")}>+ Paragraph</Button>
            <Button type="button" variant="outline" onClick={() => addBlock("spacer")}>+ Spacer</Button>
            <Button type="button" variant="outline" onClick={() => addBlock("map")}>+ Map</Button>
          </div>

          {blocks.length === 0 ? (
            <p className="rounded-md border border-dashed border-slate-300 p-3 text-sm text-slate-500">No blocks yet. Add your first block.</p>
          ) : (
            <ul className="space-y-3">
              {blocks.map((block, index) => (
                <li key={block.id} className="space-y-2 rounded-md border border-slate-200 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">#{index + 1} · {block.type}</span>
                    <div className="flex gap-1">
                      <Button type="button" variant="outline" onClick={() => moveBlock(block.id, -1)} disabled={index === 0}>↑</Button>
                      <Button type="button" variant="outline" onClick={() => moveBlock(block.id, 1)} disabled={index === blocks.length - 1}>↓</Button>
                      <Button type="button" variant="outline" onClick={() => removeBlock(block.id)}>Remove</Button>
                    </div>
                  </div>

                  {(block.type === "heading" || block.type === "paragraph") && block.editorState ? (
                    <Editor
                      editorSerializedState={block.editorState}
                      onSerializedChange={(value) => updateBlock(block.id, { editorState: value })}
                    />
                  ) : null}

                  {block.type === "map" ? (
                    <div className="space-y-2">
                      <label className="text-sm">Map query (address or coordinates)</label>
                      <input
                        value={block.mapQuery ?? ""}
                        onChange={(event) => updateBlock(block.id, { mapQuery: event.target.value })}
                        placeholder="e.g. 40.4168,-3.7038 or Gran Vía, Madrid"
                        className="h-9 w-full rounded-md border border-slate-300 px-3 text-sm outline-none ring-offset-white focus-visible:ring-2"
                      />
                    </div>
                  ) : null}

                  <div className="flex items-center gap-2 text-sm">
                    <label>Size</label>
                    <select value={block.size ?? "md"} onChange={(event) => updateBlock(block.id, { size: event.target.value as BlockSize })} className="h-8 rounded-md border border-slate-300 px-2">
                      <option value="sm">Small</option>
                      <option value="md">Medium</option>
                      <option value="lg">Large</option>
                    </select>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-3 rounded-md border border-slate-200 p-3">
          <h3 className="text-sm font-semibold text-slate-700">Live preview</h3>
          <div className="min-h-72 rounded-md border border-slate-200 bg-slate-50 p-5">
            {blocks.length === 0 ? (
              <p className="text-sm text-slate-500">Add blocks to see the preview.</p>
            ) : (
              <div className="space-y-3">
                {blocks.map((block) => {
                  if (block.type === "spacer") {
                    return <div key={block.id} className={`${spacerHeight(block.size)} border-b border-dashed border-slate-200`} />;
                  }

                  if (block.type === "map") {
                    const query = block.mapQuery?.trim() || "Madrid";
                    return (
                      <div key={block.id} className="space-y-2">
                        <div className="text-xs text-slate-500">Map: {query}</div>
                        <iframe title={`map-${block.id}`} src={getMapEmbedUrl(query)} className="h-64 w-full rounded-md border border-slate-200" loading="lazy" />
                      </div>
                    );
                  }

                  const text = textFromSerialized(block.editorState) || (block.type === "heading" ? "Heading" : "Paragraph text");

                  if (block.type === "heading") {
                    return <h4 key={block.id} className={`font-semibold text-slate-900 ${sizeClass(block.type, block.size)}`}>{text}</h4>;
                  }

                  return <p key={block.id} className={`leading-relaxed text-slate-700 ${sizeClass(block.type, block.size)}`}>{text}</p>;
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <details className="rounded-md border border-slate-200 p-3">
        <summary className="cursor-pointer text-sm font-medium">JSON output (read-only)</summary>
        <pre className="mt-3 overflow-auto rounded bg-slate-50 p-3 text-xs">{blocksJson}</pre>
      </details>

      <div className="flex items-center gap-3">
        <Button onClick={onSave} disabled={isSaving || !isDirty || !isValid}>{isSaving ? "Saving..." : "Save"}</Button>
        {status ? <span className={`text-sm ${status === "Saved" ? "text-emerald-700" : "text-slate-600"}`}>{status}</span> : isDirty ? <span className="text-sm text-amber-700">Unsaved changes</span> : <span className="text-sm text-slate-500">No changes</span>}
      </div>
    </div>
  );
}
