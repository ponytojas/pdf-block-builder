"use client";

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";

type DocumentEditorProps = {
  id: string;
  initialTitle: string;
  initialBlocksJson: string;
};

type BlockType = "heading" | "paragraph" | "spacer";
type BlockSize = "sm" | "md" | "lg";

type Block = {
  id: string;
  type: BlockType;
  content?: string;
  size?: BlockSize;
};

function makeId() {
  return Math.random().toString(36).slice(2, 10);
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
        if (type !== "heading" && type !== "paragraph" && type !== "spacer") return null;

        return {
          id: typeof obj.id === "string" && obj.id ? obj.id : makeId(),
          type,
          content: typeof obj.content === "string" ? obj.content : "",
          size: obj.size === "sm" || obj.size === "md" || obj.size === "lg" ? obj.size : "md",
        };
      })
      .filter((b): b is Block => b !== null);
  } catch {
    return [];
  }
}

function sizeClass(type: BlockType, size: BlockSize = "md") {
  if (type === "heading") {
    if (size === "sm") return "text-xl";
    if (size === "lg") return "text-4xl";
    return "text-3xl";
  }

  if (type === "paragraph") {
    if (size === "sm") return "text-sm";
    if (size === "lg") return "text-lg";
    return "text-base";
  }

  return "";
}

function spacerHeight(size: BlockSize = "md") {
  if (size === "sm") return "h-4";
  if (size === "lg") return "h-12";
  return "h-8";
}

export function DocumentEditor({ id, initialTitle, initialBlocksJson }: DocumentEditorProps) {
  const [title, setTitle] = useState(initialTitle);
  const [blocks, setBlocks] = useState<Block[]>(() => parseInitialBlocks(initialBlocksJson));
  const [status, setStatus] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);

  const trimmedTitle = title.trim();
  const titleError = trimmedTitle.length === 0 ? "Title cannot be empty." : "";

  const blocksJson = useMemo(() => JSON.stringify(blocks, null, 2), [blocks]);
  const initialBlocksNormalized = useMemo(() => {
    const parsed = parseInitialBlocks(initialBlocksJson);
    return JSON.stringify(parsed, null, 2);
  }, [initialBlocksJson]);

  const isDirty = title !== initialTitle || blocksJson !== initialBlocksNormalized;
  const isValid = !titleError;

  function addBlock(type: BlockType) {
    const base: Block = {
      id: makeId(),
      type,
      content: type === "spacer" ? "" : type === "heading" ? "Heading" : "Paragraph text",
      size: "md",
    };
    setBlocks((prev) => [...prev, base]);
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
        <label htmlFor="title" className="text-sm font-medium">
          Title
        </label>
        <input
          id="title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className="h-9 w-full rounded-md border border-slate-300 px-3 text-sm outline-none ring-offset-white focus-visible:ring-2"
        />
        {titleError ? <p className="text-xs text-red-600">{titleError}</p> : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-md border border-slate-200 p-3">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => addBlock("heading")}>
              + Heading
            </Button>
            <Button type="button" variant="outline" onClick={() => addBlock("paragraph")}>
              + Paragraph
            </Button>
            <Button type="button" variant="outline" onClick={() => addBlock("spacer")}>
              + Spacer
            </Button>
          </div>

          {blocks.length === 0 ? (
            <p className="rounded-md border border-dashed border-slate-300 p-3 text-sm text-slate-500">
              No blocks yet. Add your first block.
            </p>
          ) : (
            <ul className="space-y-3">
              {blocks.map((block, index) => (
                <li key={block.id} className="space-y-2 rounded-md border border-slate-200 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">
                      #{index + 1} · {block.type}
                    </span>
                    <div className="flex gap-1">
                      <Button type="button" variant="outline" onClick={() => moveBlock(block.id, -1)} disabled={index === 0}>
                        ↑
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => moveBlock(block.id, 1)}
                        disabled={index === blocks.length - 1}
                      >
                        ↓
                      </Button>
                      <Button type="button" variant="outline" onClick={() => removeBlock(block.id)}>
                        Remove
                      </Button>
                    </div>
                  </div>

                  {block.type !== "spacer" ? (
                    <textarea
                      value={block.content ?? ""}
                      onChange={(event) => updateBlock(block.id, { content: event.target.value })}
                      className="min-h-20 w-full rounded-md border border-slate-300 p-2 text-sm outline-none ring-offset-white focus-visible:ring-2"
                    />
                  ) : null}

                  <div className="flex items-center gap-2 text-sm">
                    <label>Size</label>
                    <select
                      value={block.size ?? "md"}
                      onChange={(event) => updateBlock(block.id, { size: event.target.value as BlockSize })}
                      className="h-8 rounded-md border border-slate-300 px-2"
                    >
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
              <div className="space-y-2">
                {blocks.map((block) => {
                  if (block.type === "spacer") {
                    return <div key={block.id} className={`${spacerHeight(block.size)} border-b border-dashed border-slate-200`} />;
                  }

                  if (block.type === "heading") {
                    return (
                      <h4 key={block.id} className={`font-semibold text-slate-900 ${sizeClass(block.type, block.size)}`}>
                        {block.content || "Heading"}
                      </h4>
                    );
                  }

                  return (
                    <p key={block.id} className={`leading-relaxed text-slate-700 ${sizeClass(block.type, block.size)}`}>
                      {block.content || "Paragraph text"}
                    </p>
                  );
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
        <Button onClick={onSave} disabled={isSaving || !isDirty || !isValid}>
          {isSaving ? "Saving..." : "Save"}
        </Button>
        {status ? (
          <span className={`text-sm ${status === "Saved" ? "text-emerald-700" : "text-slate-600"}`}>{status}</span>
        ) : isDirty ? (
          <span className="text-sm text-amber-700">Unsaved changes</span>
        ) : (
          <span className="text-sm text-slate-500">No changes</span>
        )}
      </div>
    </div>
  );
}
