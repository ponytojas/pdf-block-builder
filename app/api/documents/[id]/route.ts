import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

type Params = {
  params: Promise<{ id: string }>;
};

function isValidJson(value: string): boolean {
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}

export async function GET(_: Request, { params }: Params) {
  try {
    const { id } = await params;
    const document = await prisma.document.findUnique({ where: { id } });

    if (!document) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    return NextResponse.json(document);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch document" }, { status: 500 });
  }
}

export async function DELETE(_: Request, { params }: Params) {
  try {
    const { id } = await params;
    await prisma.document.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to delete document" }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { title?: string; blocksJson?: string };

    const data: { title?: string; blocksJson?: string } = {};

    if (typeof body.title === "string") {
      const normalizedTitle = body.title.trim();
      if (!normalizedTitle) {
        return NextResponse.json({ error: "Invalid title", details: "Title cannot be empty." }, { status: 400 });
      }
      data.title = normalizedTitle;
    }

    if (typeof body.blocksJson === "string") {
      if (!isValidJson(body.blocksJson)) {
        return NextResponse.json(
          { error: "Invalid blocks JSON", details: "blocksJson must be valid JSON." },
          { status: 400 }
        );
      }

      data.blocksJson = body.blocksJson;
    }

    const document = await prisma.document.update({
      where: { id },
      data,
    });

    return NextResponse.json(document);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to update document" }, { status: 500 });
  }
}
