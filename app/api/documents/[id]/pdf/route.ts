import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { buildPdfFromBlocks } from "@/lib/pdf";

type Params = {
  params: Promise<{ id: string }>;
};

export async function POST(_: Request, { params }: Params) {
  try {
    const { id } = await params;

    const document = await prisma.document.findUnique({
      where: { id },
      select: { id: true, title: true, blocksJson: true },
    });

    if (!document) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const bytes = await buildPdfFromBlocks(document.title, document.blocksJson);

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${document.title.replace(/[^a-zA-Z0-9-_ ]/g, "").trim() || "document"}.pdf"`,
      },
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 });
  }
}
