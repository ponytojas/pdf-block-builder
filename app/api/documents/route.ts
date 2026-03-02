import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

function isValidJson(value: string): boolean {
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { title?: string; blocksJson?: string };

    const title = body.title?.trim() || "Untitled document";
    const blocksJson = typeof body.blocksJson === "string" ? body.blocksJson : "[]";

    if (!isValidJson(blocksJson)) {
      return NextResponse.json({ error: "Invalid blocks JSON", details: "blocksJson must be valid JSON." }, { status: 400 });
    }

    const document = await prisma.document.create({
      data: {
        title,
        blocksJson,
      },
    });

    return NextResponse.json(document, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to create document" }, { status: 500 });
  }
}
