import Link from "next/link";
import { notFound } from "next/navigation";

import { DocumentEditor } from "@/components/document-editor";
import { prisma } from "@/lib/prisma";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function DocumentPage({ params }: Props) {
  const { id } = await params;

  const document = await prisma.document.findUnique({
    where: { id },
  });

  if (!document) {
    notFound();
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col gap-6 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Editor</h1>
        <Link href="/" className="text-sm text-slate-600 hover:text-slate-900">
          ← Back to documents
        </Link>
      </div>

      <DocumentEditor id={document.id} initialTitle={document.title} initialBlocksJson={document.blocksJson} />
    </main>
  );
}
