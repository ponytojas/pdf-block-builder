import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

type Block = {
  type?: "heading" | "paragraph" | "spacer" | "map";
  size?: "sm" | "md" | "lg";
  editorState?: unknown;
  mapQuery?: string;
};

function extractLinesFromLexical(editorState: unknown): string[] {
  if (!editorState || typeof editorState !== "object") return [];
  const root = (editorState as { root?: { children?: Array<Record<string, unknown>> } }).root;
  if (!root?.children || !Array.isArray(root.children)) return [];

  const lines: string[] = [];

  function walk(node: Record<string, unknown>) {
    const type = typeof node.type === "string" ? node.type : "";

    if (type === "list") {
      const ordered = node.listType === "number";
      const items = Array.isArray(node.children) ? (node.children as Array<Record<string, unknown>>) : [];
      items.forEach((item, idx) => {
        const text = collectInlineText(item).trim();
        if (text) lines.push(ordered ? `${idx + 1}. ${text}` : `• ${text}`);
      });
      return;
    }

    const text = collectInlineText(node).trim();
    if (text) lines.push(text);
  }

  function collectInlineText(node: Record<string, unknown>): string {
    const children = Array.isArray(node.children) ? (node.children as Array<Record<string, unknown>>) : [];
    if (!children.length) {
      return typeof node.text === "string" ? node.text : "";
    }

    return children
      .map((child) => {
        const childType = typeof child.type === "string" ? child.type : "";
        if (childType === "linebreak") return "\n";
        return collectInlineText(child);
      })
      .join("");
  }

  root.children.forEach((n) => walk(n));
  return lines;
}

function sizeToFont(size: Block["size"], heading = false) {
  if (heading) {
    if (size === "sm") return 18;
    if (size === "lg") return 30;
    return 24;
  }
  if (size === "sm") return 10;
  if (size === "lg") return 15;
  return 12;
}

function spacerHeight(size: Block["size"]) {
  if (size === "sm") return 10;
  if (size === "lg") return 28;
  return 18;
}

function wrapLine(text: string, maxChars = 95): string[] {
  if (text.length <= maxChars) return [text];
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars) {
      if (current) lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function buildPdfFromBlocks(title: string, rawBlocksJson: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  let page = pdf.addPage([595.28, 841.89]); // A4

  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  let y = page.getHeight() - 48;
  const left = 48;

  const safeTitle = title?.trim() || "Untitled";
  page.drawText(safeTitle, { x: left, y, size: 24, font: fontBold, color: rgb(0.07, 0.1, 0.16) });
  y -= 34;

  let blocks: Block[] = [];
  try {
    const parsed = JSON.parse(rawBlocksJson);
    blocks = Array.isArray(parsed) ? parsed : [];
  } catch {
    blocks = [];
  }

  for (const block of blocks) {
    if (y < 72) {
      page = pdf.addPage([595.28, 841.89]);
      y = page.getHeight() - 48;
    }

    if (block.type === "spacer") {
      y -= spacerHeight(block.size);
      continue;
    }

    if (block.type === "map") {
      const txt = `Map: ${block.mapQuery?.trim() || "(no query)"}`;
      page.drawText(txt, { x: left, y, size: 11, font: fontRegular, color: rgb(0.2, 0.2, 0.2) });
      y -= 22;
      page.drawRectangle({ x: left, y: y - 120, width: 500, height: 120, borderColor: rgb(0.7, 0.7, 0.7), borderWidth: 1 });
      page.drawText("[Map preview placeholder]", { x: left + 12, y: y - 60, size: 12, font: fontRegular, color: rgb(0.5, 0.5, 0.5) });
      y -= 136;
      continue;
    }

    const heading = block.type === "heading";
    const size = sizeToFont(block.size, heading);
    const lines = extractLinesFromLexical(block.editorState);
    const rendered = lines.length ? lines : [heading ? "Heading" : "Paragraph"];

    for (const l of rendered) {
      for (const segment of wrapLine(l, 95)) {
        page.drawText(segment, {
          x: left,
          y,
          size,
          font: heading ? fontBold : fontRegular,
          color: rgb(0.07, 0.1, 0.16),
        });
        y -= heading ? size + 8 : size + 6;
      }
    }

    y -= 6;
  }

  return pdf.save();
}
