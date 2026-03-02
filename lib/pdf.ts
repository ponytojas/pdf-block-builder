import { PDFDocument, PDFName, PDFString, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

type Block = {
  type?: "heading" | "paragraph" | "spacer" | "map";
  size?: "sm" | "md" | "lg";
  editorState?: unknown;
  mapQuery?: string;
};

type TextRun = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  code?: boolean;
  color?: { r: number; g: number; b: number };
};

type ParsedLine = {
  kind: "heading" | "paragraph" | "quote" | "listItem";
  orderedIndex?: number;
  runs: TextRun[];
};

function hexToRgb(color?: string): { r: number; g: number; b: number } | undefined {
  if (!color) return undefined;
  const value = color.trim().toLowerCase();
  const match = value.match(/^#([0-9a-f]{6})$/i);
  if (!match) return undefined;
  const n = match[1];
  const r = parseInt(n.slice(0, 2), 16) / 255;
  const g = parseInt(n.slice(2, 4), 16) / 255;
  const b = parseInt(n.slice(4, 6), 16) / 255;
  return { r, g, b };
}

function parseInlineStyle(style?: string): { r: number; g: number; b: number } | undefined {
  if (!style) return undefined;
  const entries = style.split(";").map((p) => p.trim());
  for (const item of entries) {
    const [k, v] = item.split(":").map((x) => x?.trim());
    if (k === "color" && v) {
      return hexToRgb(v);
    }
  }
  return undefined;
}

function textRunsFromChildren(children: Array<Record<string, unknown>>): TextRun[] {
  const out: TextRun[] = [];

  for (const child of children) {
    const type = typeof child.type === "string" ? child.type : "text";
    if (type === "linebreak") {
      out.push({ text: "\n" });
      continue;
    }

    const text = typeof child.text === "string" ? child.text : "";
    if (!text) continue;

    const format = typeof child.format === "number" ? child.format : 0;
    out.push({
      text,
      bold: Boolean(format & 1),
      italic: Boolean(format & 2),
      strike: Boolean(format & 4),
      underline: Boolean(format & 8),
      code: Boolean(format & 16),
      color: parseInlineStyle(typeof child.style === "string" ? child.style : undefined),
    });
  }

  return out;
}

function parseLexicalLines(editorState: unknown): ParsedLine[] {
  if (!editorState || typeof editorState !== "object") return [];
  const root = (editorState as { root?: { children?: Array<Record<string, unknown>> } }).root;
  const children = root?.children;
  if (!Array.isArray(children)) return [];

  const lines: ParsedLine[] = [];

  for (const node of children) {
    const type = typeof node.type === "string" ? node.type : "paragraph";

    if (type === "list") {
      const listType = node.listType === "number" ? "number" : "bullet";
      const items = Array.isArray(node.children) ? (node.children as Array<Record<string, unknown>>) : [];
      items.forEach((item, idx) => {
        const itemChildren = Array.isArray(item.children) ? (item.children as Array<Record<string, unknown>>) : [];
        const runs = textRunsFromChildren(itemChildren);
        if (runs.length) {
          lines.push({ kind: "listItem", orderedIndex: listType === "number" ? idx + 1 : undefined, runs });
        }
      });
      continue;
    }

    const nodeChildren = Array.isArray(node.children) ? (node.children as Array<Record<string, unknown>>) : [];
    const runs = textRunsFromChildren(nodeChildren);
    if (!runs.length) continue;

    if (type === "heading") {
      lines.push({ kind: "heading", runs });
    } else if (type === "quote") {
      lines.push({ kind: "quote", runs });
    } else {
      lines.push({ kind: "paragraph", runs });
    }
  }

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

function ensurePage(pdf: PDFDocument, page: PDFPage, y: number) {
  if (y >= 72) return { page, y };
  const next = pdf.addPage([595.28, 841.89]);
  return { page: next, y: next.getHeight() - 48 };
}

function addLinkAnnotation(page: PDFPage, x: number, y: number, width: number, height: number, url: string) {
  const link = page.doc.context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: [x, y, x + width, y + height],
    Border: [0, 0, 0],
    A: {
      Type: "Action",
      S: "URI",
      URI: PDFString.of(url),
    },
  });

  const linkRef = page.doc.context.register(link);
  const annots = page.node.lookup(PDFName.of("Annots"));

  if (annots) {
    (annots as any).push(linkRef);
  } else {
    page.node.set(PDFName.of("Annots"), page.doc.context.obj([linkRef]));
  }
}

function drawRuns(
  page: PDFPage,
  runs: TextRun[],
  x: number,
  y: number,
  size: number,
  fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont; boldItalic: PDFFont }
) {
  let cursorX = x;

  for (const run of runs) {
    if (run.text === "\n") {
      continue;
    }

    const font = run.bold && run.italic ? fonts.boldItalic : run.bold ? fonts.bold : run.italic ? fonts.italic : fonts.regular;
    const color = run.color ?? { r: 0.07, g: 0.1, b: 0.16 };

    page.drawText(run.text, {
      x: cursorX,
      y,
      size,
      font,
      color: rgb(color.r, color.g, color.b),
    });

    const width = font.widthOfTextAtSize(run.text, size);

    if (run.underline) {
      page.drawLine({
        start: { x: cursorX, y: y - 1.5 },
        end: { x: cursorX + width, y: y - 1.5 },
        thickness: 0.8,
        color: rgb(color.r, color.g, color.b),
      });
    }

    if (run.strike) {
      page.drawLine({
        start: { x: cursorX, y: y + size * 0.32 },
        end: { x: cursorX + width, y: y + size * 0.32 },
        thickness: 0.8,
        color: rgb(color.r, color.g, color.b),
      });
    }

    cursorX += width;
  }
}

export async function buildPdfFromBlocks(title: string, rawBlocksJson: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  let page = pdf.addPage([595.28, 841.89]); // A4

  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    italic: await pdf.embedFont(StandardFonts.HelveticaOblique),
    boldItalic: await pdf.embedFont(StandardFonts.HelveticaBoldOblique),
  };

  let y = page.getHeight() - 48;
  const left = 48;

  const safeTitle = title?.trim() || "Untitled";
  page.drawText(safeTitle, { x: left, y, size: 24, font: fonts.bold, color: rgb(0.07, 0.1, 0.16) });
  y -= 34;

  let blocks: Block[] = [];
  try {
    const parsed = JSON.parse(rawBlocksJson);
    blocks = Array.isArray(parsed) ? parsed : [];
  } catch {
    blocks = [];
  }

  for (const block of blocks) {
    ({ page, y } = ensurePage(pdf, page, y));

    if (block.type === "spacer") {
      y -= spacerHeight(block.size);
      continue;
    }

    if (block.type === "map") {
      const query = block.mapQuery?.trim() || "Madrid";
      const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

      page.drawText(`Map: ${query}`, {
        x: left,
        y,
        size: 12,
        font: fonts.bold,
        color: rgb(0.1, 0.12, 0.2),
      });
      y -= 18;

      page.drawRectangle({
        x: left,
        y: y - 100,
        width: 500,
        height: 100,
        borderColor: rgb(0.7, 0.7, 0.7),
        borderWidth: 1,
      });
      page.drawText("Open in Google Maps:", {
        x: left + 10,
        y: y - 24,
        size: 11,
        font: fonts.regular,
        color: rgb(0.3, 0.3, 0.3),
      });

      const linkX = left + 10;
      const linkY = y - 42;
      const linkSize = 10;

      page.drawText(mapUrl, {
        x: linkX,
        y: linkY,
        size: linkSize,
        font: fonts.regular,
        color: rgb(0.12, 0.35, 0.85),
      });

      const linkWidth = fonts.regular.widthOfTextAtSize(mapUrl, linkSize);
      addLinkAnnotation(page, linkX, linkY - 2, linkWidth, linkSize + 4, mapUrl);

      y -= 118;
      continue;
    }

    const parsedLines = parseLexicalLines(block.editorState);
    if (!parsedLines.length) {
      parsedLines.push({
        kind: block.type === "heading" ? "heading" : "paragraph",
        runs: [{ text: block.type === "heading" ? "Heading" : "Paragraph" }],
      });
    }

    for (const line of parsedLines) {
      ({ page, y } = ensurePage(pdf, page, y));

      const isHeading = line.kind === "heading";
      const fontSize = sizeToFont(block.size, isHeading);

      let prefixRuns: TextRun[] = [];
      if (line.kind === "quote") prefixRuns = [{ text: "> ", color: { r: 0.35, g: 0.35, b: 0.35 } }];
      if (line.kind === "listItem") {
        prefixRuns = [{ text: line.orderedIndex ? `${line.orderedIndex}. ` : "• " }];
      }

      drawRuns(page, [...prefixRuns, ...line.runs], left, y, fontSize, fonts);
      y -= isHeading ? fontSize + 8 : fontSize + 6;
    }

    y -= 6;
  }

  return pdf.save();
}
