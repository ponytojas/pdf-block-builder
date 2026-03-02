"use client";

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";

type DocumentEditorProps = {
  id: string;
  initialTitle: string;
  initialBlocksJson: string;
};

export function DocumentEditor({ id, initialTitle, initialBlocksJson }: DocumentEditorProps) {
  const [title, setTitle] = useState(initialTitle);
  const [blocksJson, setBlocksJson] = useState(initialBlocksJson);
  const [status, setStatus] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);

  const trimmedTitle = title.trim();
  const titleError = trimmedTitle.length === 0 ? "Title cannot be empty." : "";

  const blocksJsonError = useMemo(() => {
    try {
      JSON.parse(blocksJson);
      return "";
    } catch {
      return "Blocks JSON is invalid. Please fix it before saving.";
    }
  }, [blocksJson]);

  const isDirty = title !== initialTitle || blocksJson !== initialBlocksJson;
  const isValid = !titleError && !blocksJsonError;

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
        body: JSON.stringify({ title, blocksJson }),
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

      <div className="space-y-2">
        <label htmlFor="blocks" className="text-sm font-medium">
          Blocks JSON
        </label>
        <textarea
          id="blocks"
          value={blocksJson}
          onChange={(event) => setBlocksJson(event.target.value)}
          className="min-h-72 w-full rounded-md border border-slate-300 p-3 font-mono text-xs outline-none ring-offset-white focus-visible:ring-2"
        />
        {blocksJsonError ? <p className="text-xs text-red-600">{blocksJsonError}</p> : null}
      </div>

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
