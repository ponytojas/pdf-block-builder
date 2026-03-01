import { NextResponse } from "next/server";

type Params = {
  params: Promise<{ id: string }>;
};

export async function POST(_: Request, { params }: Params) {
  const { id } = await params;

  return NextResponse.json(
    {
      error: "Not implemented",
      message: `TODO: implement PDF export for document ${id}`,
    },
    { status: 501 }
  );
}
