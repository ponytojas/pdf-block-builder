import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

type Params = {
  params: Promise<{ id: string }>;
};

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

export async function PATCH(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { title?: string; blocksJson?: string };

    const data: { title?: string; blocksJson?: string } = {};

    if (typeof body.title === "string") {
      data.title = body.title.trim() || "Untitled document";
    }

    if (typeof body.blocksJson === "string") {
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
