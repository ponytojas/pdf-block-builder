"use client";

import { useState } from "react";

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

  async function onSave() {
    setIsSaving(true);
    setStatus("");

    const response = await fetch(`/api/documents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, blocksJson }),
    });

    if (!response.ok) {
      setStatus("Could not save document.");
      setIsSaving(false);
      return;
    }

    setStatus("Saved");
    setIsSaving(false);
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
      </div>

      <div className="flex items-center gap-3">
        <Button onClick={onSave} disabled={isSaving}>
          {isSaving ? "Saving..." : "Save"}
        </Button>
        {status ? <span className="text-sm text-slate-600">{status}</span> : null}
      </div>
    </div>
  );
}
