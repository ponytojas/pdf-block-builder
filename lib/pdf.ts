import { PDFArray, PDFDocument, PDFName, PDFString, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

type Block = {
  type?: "heading" | "paragraph" | "spacer" | "map";
  size?: "sm" | "md" | "lg";
  editorState?: unknown;
  mapQuery?: string;
  mapLat?: number;
  mapLon?: number;
};

type TextRun = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: { r: number; g: number; b: number };
};

type ParsedLine = {
  kind: "heading" | "paragraph" | "quote" | "listItem";
  orderedIndex?: number;
  runs: TextRun[];
};

function hexToRgb(color?: string): { r: number; g: number; b: number } | undefined {
  if (!color) return undefined;
  const m = color.trim().toLowerCase().match(/^#([0-9a-f]{6})$/i);
  if (!m) return undefined;
  const v = m[1];
  return {
    r: parseInt(v.slice(0, 2), 16) / 255,
    g: parseInt(v.slice(2, 4), 16) / 255,
    b: parseInt(v.slice(4, 6), 16) / 255,
  };
}

function parseInlineStyle(style?: string): { r: number; g: number; b: number } | undefined {
  if (!style) return undefined;
  for (const part of style.split(";")) {
    const [k, v] = part.split(":").map((x) => x?.trim());
    if (k === "color" && v) return hexToRgb(v);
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
      const ordered = node.listType === "number";
      const items = Array.isArray(node.children) ? (node.children as Array<Record<string, unknown>>) : [];
      items.forEach((item, idx) => {
        const itemChildren = Array.isArray(item.children) ? (item.children as Array<Record<string, unknown>>) : [];
        const runs = textRunsFromChildren(itemChildren);
        if (runs.length) lines.push({ kind: "listItem", orderedIndex: ordered ? idx + 1 : undefined, runs });
      });
      continue;
    }

    const nodeChildren = Array.isArray(node.children) ? (node.children as Array<Record<string, unknown>>) : [];
    const runs = textRunsFromChildren(nodeChildren);
    if (!runs.length) continue;

    if (type === "heading") lines.push({ kind: "heading", runs });
    else if (type === "quote") lines.push({ kind: "quote", runs });
    else lines.push({ kind: "paragraph", runs });
  }

  return lines;
}

function sizeToFont(size: Block["size"], heading = false) {
  if (heading) return size === "sm" ? 18 : size === "lg" ? 30 : 24;
  return size === "sm" ? 10 : size === "lg" ? 15 : 12;
}

function spacerHeight(size: Block["size"]) {
  return size === "sm" ? 10 : size === "lg" ? 28 : 18;
}

function mapWidthFactor(size: Block["size"]) {
  // Make differences very visible in exported PDF.
  if (size === "sm") return 0.38;
  if (size === "lg") return 0.9;
  return 0.62;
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
    A: { Type: "Action", S: "URI", URI: PDFString.of(url) },
  });

  const ref = page.doc.context.register(link);
  const annots = page.node.lookupMaybe(PDFName.of("Annots"), PDFArray);

  if (annots) {
    annots.push(ref);
  } else {
    page.node.set(PDFName.of("Annots"), page.doc.context.obj([ref]));
  }
}

function pickFont(run: TextRun, fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont; boldItalic: PDFFont }) {
  if (run.bold && run.italic) return fonts.boldItalic;
  if (run.bold) return fonts.bold;
  if (run.italic) return fonts.italic;
  return fonts.regular;
}

function tokenizeRuns(runs: TextRun[]): TextRun[] {
  const out: TextRun[] = [];
  for (const run of runs) {
    if (run.text === "\n") {
      out.push(run);
      continue;
    }
    const parts = run.text.split(/(\s+)/);
    for (const p of parts) {
      if (!p) continue;
      out.push({ ...run, text: p });
    }
  }
  return out;
}

function drawWrappedRuns(
  pdf: PDFDocument,
  page: PDFPage,
  y: number,
  x: number,
  maxWidth: number,
  size: number,
  runs: TextRun[],
  fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont; boldItalic: PDFFont }
) {
  let currentPage = page;
  let currentY = y;
  let cursorX = x;
  const lineHeight = size + 6;

  const tokens = tokenizeRuns(runs);

  for (const token of tokens) {
    if (token.text === "\n") {
      currentY -= lineHeight;
      ({ page: currentPage, y: currentY } = ensurePage(pdf, currentPage, currentY));
      cursorX = x;
      continue;
    }

    const font = pickFont(token, fonts);
    const width = font.widthOfTextAtSize(token.text, size);

    if (cursorX + width > x + maxWidth && cursorX > x) {
      currentY -= lineHeight;
      ({ page: currentPage, y: currentY } = ensurePage(pdf, currentPage, currentY));
      cursorX = x;
    }

    const color = token.color ?? { r: 0.07, g: 0.1, b: 0.16 };
    currentPage.drawText(token.text, { x: cursorX, y: currentY, size, font, color: rgb(color.r, color.g, color.b) });

    if (token.underline) {
      currentPage.drawLine({
        start: { x: cursorX, y: currentY - 1.5 },
        end: { x: cursorX + width, y: currentY - 1.5 },
        thickness: 0.8,
        color: rgb(color.r, color.g, color.b),
      });
    }

    if (token.strike) {
      currentPage.drawLine({
        start: { x: cursorX, y: currentY + size * 0.32 },
        end: { x: cursorX + width, y: currentY + size * 0.32 },
        thickness: 0.8,
        color: rgb(color.r, color.g, color.b),
      });
    }

    cursorX += width;
  }

  return { page: currentPage, y: currentY - lineHeight };
}

function parseInlineCoordinates(query: string): { lat: number; lon: number } | null {
  const m = query.trim().match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

async function resolveCoordinates(query: string, cached?: { lat?: number; lon?: number }): Promise<{ lat: number; lon: number } | null> {
  if (cached?.lat != null && cached?.lon != null) {
    return { lat: cached.lat, lon: cached.lon };
  }

  const inline = parseInlineCoordinates(query);
  if (inline) return inline;

  const googleKey = process.env.GOOGLE_MAPS_API_KEY;

  if (googleKey) {
    try {
      const geocode = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${googleKey}`
      );
      if (geocode.ok) {
        const data = (await geocode.json()) as {
          results?: Array<{ geometry?: { location?: { lat?: number; lng?: number } } }>;
        };
        const loc = data.results?.[0]?.geometry?.location;
        if (loc?.lat != null && loc?.lng != null) {
          return { lat: loc.lat, lon: loc.lng };
        }
      }
    } catch {
      // fallback below
    }
  }

  try {
    const geocode = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`,
      { headers: { "User-Agent": "pdf-builder/1.0" } }
    );
    if (!geocode.ok) return null;
    const data = (await geocode.json()) as Array<{ lat?: string; lon?: string }>;
    const point = data[0];
    if (!point?.lat || !point?.lon) return null;

    const lat = Number(point.lat);
    const lon = Number(point.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return { lat, lon };
  } catch {
    return null;
  }
}

function latLonToTile(lat: number, lon: number, zoom: number) {
  const latRad = (lat * Math.PI) / 180;
  const n = 2 ** zoom;
  const x = ((lon + 180) / 360) * n;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

async function resolveMapImage(lat: number, lon: number): Promise<{ png: Uint8Array; markerX: number; markerY: number; width: number; height: number } | null> {
  const googleKey = process.env.GOOGLE_MAPS_API_KEY;

  if (googleKey) {
    try {
      const googleStatic = `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lon}&zoom=16&size=1280x720&scale=2&maptype=roadmap&markers=color:red|${lat},${lon}&key=${googleKey}`;
      const gResp = await fetch(googleStatic);
      if (gResp.ok) {
        return {
          png: new Uint8Array(await gResp.arrayBuffer()),
          markerX: 640,
          markerY: 360,
          width: 1280,
          height: 720,
        };
      }
    } catch {
      // fallback below
    }
  }

  try {
    const zoom = 14;
    const tile = latLonToTile(lat, lon, zoom);
    const tileX = Math.floor(tile.x);
    const tileY = Math.floor(tile.y);
    const markerX = (tile.x - tileX) * 256;
    const markerY = (tile.y - tileY) * 256;

    const tileUrl = `https://tile.openstreetmap.org/${zoom}/${tileX}/${tileY}.png`;
    const imgResp = await fetch(tileUrl, { headers: { "User-Agent": "pdf-builder/1.0" } });
    if (!imgResp.ok) return null;

    return {
      png: new Uint8Array(await imgResp.arrayBuffer()),
      markerX,
      markerY,
      width: 256,
      height: 256,
    };
  } catch {
    return null;
  }
}

export async function buildPdfFromBlocks(title: string, rawBlocksJson: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  let page = pdf.addPage([595.28, 841.89]);

  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    italic: await pdf.embedFont(StandardFonts.HelveticaOblique),
    boldItalic: await pdf.embedFont(StandardFonts.HelveticaBoldOblique),
  };

  let y = page.getHeight() - 48;
  const left = 48;
  const contentWidth = 500;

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
      const coords = await resolveCoordinates(query, { lat: block.mapLat, lon: block.mapLon });
      const mapUrl = coords
        ? `https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lon}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

      page.drawText(`Map: ${query}`, { x: left, y, size: 12, font: fonts.bold, color: rgb(0.1, 0.12, 0.2) });
      y -= 18;

      const mapData = coords ? await resolveMapImage(coords.lat, coords.lon) : null;
      if (mapData) {
        const image = await pdf.embedPng(mapData.png);

        // Preserve aspect ratio to avoid flattening/distortion.
        const mapSize = block.size ?? "md";
        const imgW = contentWidth * mapWidthFactor(mapSize);
        const imgH = (image.height / image.width) * imgW;

        if (y - imgH < 72) {
          page = pdf.addPage([595.28, 841.89]);
          y = page.getHeight() - 48;
        }

        const imgY = y - imgH;
        page.drawImage(image, { x: left, y: imgY, width: imgW, height: imgH });

        addLinkAnnotation(page, left, imgY, imgW, imgH, mapUrl);
        y -= imgH + 10;
      } else {
        page.drawRectangle({ x: left, y: y - 100, width: contentWidth, height: 100, borderColor: rgb(0.7, 0.7, 0.7), borderWidth: 1 });
        page.drawText("[Map screenshot unavailable]", { x: left + 10, y: y - 48, size: 11, font: fonts.regular, color: rgb(0.45, 0.45, 0.45) });
        const linkSize = 10;
        page.drawText(mapUrl, { x: left, y: y - 118, size: linkSize, font: fonts.regular, color: rgb(0.12, 0.35, 0.85) });
        addLinkAnnotation(page, left, y - 120, fonts.regular.widthOfTextAtSize(mapUrl, linkSize), linkSize + 4, mapUrl);
        y -= 132;
      }

      continue;
    }

    const parsedLines = parseLexicalLines(block.editorState);
    if (!parsedLines.length) {
      parsedLines.push({ kind: block.type === "heading" ? "heading" : "paragraph", runs: [{ text: block.type === "heading" ? "Heading" : "Paragraph" }] });
    }

    for (const line of parsedLines) {
      ({ page, y } = ensurePage(pdf, page, y));
      const isHeading = line.kind === "heading";
      const fontSize = sizeToFont(block.size, isHeading);

      let prefix: TextRun[] = [];
      if (line.kind === "quote") prefix = [{ text: "> ", color: { r: 0.35, g: 0.35, b: 0.35 } }];
      if (line.kind === "listItem") prefix = [{ text: line.orderedIndex ? `${line.orderedIndex}. ` : "• " }];

      const drawn = drawWrappedRuns(pdf, page, y, left, contentWidth, fontSize, [...prefix, ...line.runs], fonts);
      page = drawn.page;
      y = drawn.y;
    }

    y -= 4;
  }

  return pdf.save();
}
