"use client";

import { type CSSProperties, type ReactNode, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { SerializedEditorState } from "lexical";

import { Editor } from "@/components/blocks/editor-00/editor";
import { Button } from "@/components/ui/button";
import { copy, type Lang } from "@/lib/i18n";

type DocumentEditorProps = {
  id: string;
  initialTitle: string;
  initialBlocksJson: string;
  lang: Lang;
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

function parseInlineStyle(style?: string): CSSProperties {
  if (!style) return {};
  const out: CSSProperties = {};
  for (const entry of style.split(";")) {
    const [k, v] = entry.split(":").map((s) => s?.trim());
    if (!k || !v) continue;
    if (k === "color") out.color = v;
    if (k === "background-color") out.backgroundColor = v;
  }
  return out;
}

function applyFormat(text: string, format: number, style?: string, key?: string) {
  let node: ReactNode = text;
  if (format & 1) node = <strong key={`${key}-b`}>{node}</strong>;
  if (format & 2) node = <em key={`${key}-i`}>{node}</em>;
  if (format & 8) node = <u key={`${key}-u`}>{node}</u>;
  if (format & 4) node = <s key={`${key}-s`}>{node}</s>;
  if (format & 16) node = <code key={`${key}-c`} className="rounded bg-slate-200 px-1 py-0.5">{node}</code>;

  const inlineStyle = parseInlineStyle(style);
  if (Object.keys(inlineStyle).length > 0) {
    node = <span key={`${key}-style`} style={inlineStyle}>{node}</span>;
  }

  return node;
}

function renderInlineChildren(children: Array<Record<string, unknown>>, baseKey: string) {
  return children.map((child, idx) => {
    const childType = typeof child.type === "string" ? child.type : "text";

    if (childType === "linebreak") {
      return <br key={`${baseKey}-br-${idx}`} />;
    }

    const text = typeof child.text === "string" ? child.text : "";
    const format = typeof child.format === "number" ? child.format : 0;
    const style = typeof child.style === "string" ? child.style : undefined;

    return <span key={`${baseKey}-t-${idx}`}>{applyFormat(text, format, style, `${baseKey}-t-${idx}`)}</span>;
  });
}

function renderLexicalNode(node: Record<string, unknown>, key: string): ReactNode {
  const type = typeof node.type === "string" ? node.type : "paragraph";
  const children = Array.isArray(node.children) ? (node.children as Array<Record<string, unknown>>) : [];

  if (type === "list") {
    const listType = node.listType === "number" ? "number" : "bullet";
    const listItems = children.map((child, idx) => renderLexicalNode(child, `${key}-li-${idx}`));

    return listType === "number" ? (
      <ol key={key} className="list-decimal space-y-1 pl-6 text-slate-700 marker:text-slate-500">{listItems}</ol>
    ) : (
      <ul key={key} className="list-disc space-y-1 pl-6 text-slate-700 marker:text-slate-500">{listItems}</ul>
    );
  }

  if (type === "listitem") {
    if (children.length === 0) {
      return <li key={key} className="leading-relaxed text-slate-700" />;
    }

    const hasBlockChildren = children.some((child) => typeof child.type === "string" && child.type !== "text" && child.type !== "linebreak");

    if (hasBlockChildren) {
      return <li key={key} className="space-y-2">{children.map((child, idx) => renderLexicalNode(child, `${key}-c-${idx}`))}</li>;
    }

    return <li key={key} className="leading-relaxed text-slate-700">{renderInlineChildren(children, `${key}-inline`)}</li>;
  }

  if (type === "heading") {
    const tag = node.tag === "h1" ? "h1" : "h2";
    const content = renderInlineChildren(children, `${key}-inline`);
    return tag === "h1" ? (
      <h1 key={key} className="text-3xl font-bold text-slate-900">{content}</h1>
    ) : (
      <h2 key={key} className="text-2xl font-semibold text-slate-900">{content}</h2>
    );
  }

  if (type === "quote") {
    return <blockquote key={key} className="border-l-4 border-slate-300 pl-3 italic text-slate-700">{renderInlineChildren(children, `${key}-inline`)}</blockquote>;
  }

  return <p key={key} className="leading-relaxed text-slate-700">{renderInlineChildren(children, `${key}-inline`)}</p>;
}

function renderLexicalNodes(value?: SerializedEditorState): ReactNode[] {
  if (!value || !("root" in value)) return [];
  const blocks = (value as { root?: { children?: Array<Record<string, unknown>> } }).root?.children;
  if (!Array.isArray(blocks)) return [];

  return blocks.map((block, idx) => renderLexicalNode(block, `b-${idx}`));
}

export function DocumentEditor({ id, initialTitle, initialBlocksJson, lang }: DocumentEditorProps) {
  const router = useRouter();
  const t = copy[lang];
  const [title, setTitle] = useState(initialTitle);
  const [blocks, setBlocks] = useState<Block[]>(() => parseInitialBlocks(initialBlocksJson));
  const [status, setStatus] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const trimmedTitle = title.trim();
  const titleError = trimmedTitle.length === 0 ? (lang === "es" ? "El título no puede estar vacío." : "Title cannot be empty.") : "";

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

  async function onDelete() {
    if (!confirm(t.confirmDelete)) return;
    setStatus(t.deleting);

    const response = await fetch(`/api/documents/${id}`, { method: "DELETE" });
    if (!response.ok) {
      setStatus(lang === "es" ? "No se pudo borrar el documento." : "Could not delete document.");
      return;
    }

    router.push(`/?lang=${lang}`);
    router.refresh();
  }

  async function onGeneratePdf() {
    setIsGeneratingPdf(true);
    setStatus(t.generatingPdf);

    try {
      const response = await fetch(`/api/documents/${id}/pdf`, { method: "POST" });
      if (!response.ok) {
        setStatus(lang === "es" ? "No se pudo generar el PDF." : "Failed to generate PDF.");
        return;
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${trimmedTitle || "document"}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatus(lang === "es" ? "PDF generado" : "PDF generated");
    } catch {
      setStatus(lang === "es" ? "Error al generar PDF." : "Error generating PDF.");
    } finally {
      setIsGeneratingPdf(false);
    }
  }

  async function onSave() {
    if (!isValid) {
      setStatus(lang === "es" ? "Corrige los errores antes de guardar." : "Please fix validation errors before saving.");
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
        setStatus(payload?.details || payload?.error || (lang === "es" ? "No se pudo guardar el documento." : "Could not save document."));
        return;
      }

      setStatus(lang === "es" ? "Guardado" : "Saved");
    } catch {
      setStatus(lang === "es" ? "Error de red al guardar." : "Network error while saving.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
      <div className="space-y-2">
        <label htmlFor="title" className="text-sm font-medium">{lang === "es" ? "Título" : "Title"}</label>
        <input id="title" value={title} onChange={(event) => setTitle(event.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-sm outline-none ring-offset-white focus-visible:ring-2" />
        {titleError ? <p className="text-xs text-red-600">{titleError}</p> : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-md border border-slate-200 p-3">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => addBlock("heading")}>{lang === "es" ? "+ Encabezado" : "+ Heading"}</Button>
            <Button type="button" variant="outline" onClick={() => addBlock("paragraph")}>{lang === "es" ? "+ Párrafo" : "+ Paragraph"}</Button>
            <Button type="button" variant="outline" onClick={() => addBlock("spacer")}>{lang === "es" ? "+ Espaciador" : "+ Spacer"}</Button>
            <Button type="button" variant="outline" onClick={() => addBlock("map")}>{lang === "es" ? "+ Mapa" : "+ Map"}</Button>
          </div>

          {blocks.length === 0 ? (
            <p className="rounded-md border border-dashed border-slate-300 p-3 text-sm text-slate-500">{lang === "es" ? "Aún no hay bloques. Añade el primero." : "No blocks yet. Add your first block."}</p>
          ) : (
            <ul className="space-y-3">
              {blocks.map((block, index) => (
                <li key={block.id} className="space-y-2 rounded-md border border-slate-200 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">#{index + 1} · {block.type === "heading" ? (lang === "es" ? "encabezado" : "heading") : block.type === "paragraph" ? (lang === "es" ? "párrafo" : "paragraph") : block.type === "spacer" ? (lang === "es" ? "espaciador" : "spacer") : (lang === "es" ? "mapa" : "map")}</span>
                    <div className="flex gap-1">
                      <Button type="button" variant="outline" onClick={() => moveBlock(block.id, -1)} disabled={index === 0}>↑</Button>
                      <Button type="button" variant="outline" onClick={() => moveBlock(block.id, 1)} disabled={index === blocks.length - 1}>↓</Button>
                      <Button type="button" variant="outline" onClick={() => removeBlock(block.id)}>{lang === "es" ? "Eliminar" : "Remove"}</Button>
                    </div>
                  </div>

                  {(block.type === "heading" || block.type === "paragraph") && block.editorState ? (
                    <Editor
                      lang={lang}
                      editorSerializedState={block.editorState}
                      onSerializedChange={(value) => updateBlock(block.id, { editorState: value })}
                    />
                  ) : null}

                  {block.type === "map" ? (
                    <div className="space-y-2">
                      <label className="text-sm">{lang === "es" ? "Consulta del mapa (dirección o coordenadas)" : "Map query (address or coordinates)"}</label>
                      <input
                        value={block.mapQuery ?? ""}
                        onChange={(event) => updateBlock(block.id, { mapQuery: event.target.value })}
                        placeholder={lang === "es" ? "p. ej. 40.4168,-3.7038 o Gran Vía, Madrid" : "e.g. 40.4168,-3.7038 or Gran Vía, Madrid"}
                        className="h-9 w-full rounded-md border border-slate-300 px-3 text-sm outline-none ring-offset-white focus-visible:ring-2"
                      />
                    </div>
                  ) : null}

                  {block.type === "spacer" || block.type === "map" ? (
                    <div className="flex items-center gap-2 text-sm">
                      <label>{lang === "es" ? "Tamaño" : "Size"}</label>
                      <select value={block.size ?? "md"} onChange={(event) => updateBlock(block.id, { size: event.target.value as BlockSize })} className="h-8 rounded-md border border-slate-300 px-2">
                        <option value="sm">{lang === "es" ? "Pequeño" : "Small"}</option>
                        <option value="md">{lang === "es" ? "Medio" : "Medium"}</option>
                        <option value="lg">{lang === "es" ? "Grande" : "Large"}</option>
                      </select>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-3 rounded-md border border-slate-200 p-3">
          <h3 className="text-sm font-semibold text-slate-700">{lang === "es" ? "Vista previa" : "Live preview"}</h3>
          <div className="min-h-72 rounded-md border border-slate-200 bg-slate-50 p-5">
            {blocks.length === 0 ? (
              <p className="text-sm text-slate-500">{lang === "es" ? "Añade bloques para ver la vista previa." : "Add blocks to see the preview."}</p>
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
                        <div className="text-xs text-slate-500">{lang === "es" ? "Mapa" : "Map"}: {query}</div>
                        <iframe title={`map-${block.id}`} src={getMapEmbedUrl(query)} className="h-64 w-full rounded-md border border-slate-200" loading="lazy" />
                      </div>
                    );
                  }

                  const richNodes = renderLexicalNodes(block.editorState);

                  if (richNodes.length === 0) {
                    const fallback = block.type === "heading" ? (lang === "es" ? "Encabezado" : "Heading") : (lang === "es" ? "Texto de párrafo" : "Paragraph text");
                    return block.type === "heading" ? (
                      <h4 key={block.id} className={`font-semibold text-slate-900 ${sizeClass(block.type, block.size)}`}>{fallback}</h4>
                    ) : (
                      <p key={block.id} className={`leading-relaxed text-slate-700 ${sizeClass(block.type, block.size)}`}>{fallback}</p>
                    );
                  }

                  return <div key={block.id} className="space-y-2">{richNodes}</div>;
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <details className="rounded-md border border-slate-200 p-3">
        <summary className="cursor-pointer text-sm font-medium">{lang === "es" ? "Salida JSON (solo lectura)" : "JSON output (read-only)"}</summary>
        <pre className="mt-3 overflow-auto rounded bg-slate-50 p-3 text-xs">{blocksJson}</pre>
      </details>

      <div className="flex items-center gap-3">
        <Button type="button" variant="outline" onClick={onDelete}>{t.deleteDocument}</Button>
        <Button type="button" variant="outline" onClick={onGeneratePdf} disabled={isGeneratingPdf}>{isGeneratingPdf ? t.generatingPdf : t.generatePdf}</Button>
        <Button onClick={onSave} disabled={isSaving || !isDirty || !isValid}>{isSaving ? (lang === "es" ? "Guardando..." : "Saving...") : (lang === "es" ? "Guardar" : "Save")}</Button>
        {status ? <span className={`text-sm ${status === "Saved" || status === "Guardado" || status === "PDF generated" || status === "PDF generado" ? "text-emerald-700" : "text-slate-600"}`}>{status}</span> : isDirty ? <span className="text-sm text-amber-700">{lang === "es" ? "Cambios sin guardar" : "Unsaved changes"}</span> : <span className="text-sm text-slate-500">{lang === "es" ? "Sin cambios" : "No changes"}</span>}
      </div>
    </div>
  );
}
