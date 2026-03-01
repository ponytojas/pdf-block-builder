import Link from "next/link";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/prisma";

export default async function HomePage() {
  const documents = await prisma.document.findMany({
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, updatedAt: true },
  });

  async function createDocument(formData: FormData) {
    "use server";

    const rawTitle = formData.get("title");
    const title = typeof rawTitle === "string" && rawTitle.trim().length > 0 ? rawTitle.trim() : "Untitled document";

    const doc = await prisma.document.create({
      data: {
        title,
        blocksJson: "[]",
      },
      select: { id: true },
    });

    redirect(`/documents/${doc.id}`);
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-8 p-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold">PDF Block Builder</h1>
        <p className="text-sm text-slate-600">Start a document and edit its title + JSON block payload.</p>
      </header>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <form action={createDocument} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            name="title"
            placeholder="New document title"
            className="h-9 flex-1 rounded-md border border-slate-300 px-3 text-sm outline-none ring-offset-white focus-visible:ring-2"
          />
          <Button type="submit">Create document</Button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Documents</h2>
        {documents.length === 0 ? (
          <p className="rounded-md border border-dashed border-slate-300 p-4 text-sm text-slate-500">No documents yet.</p>
        ) : (
          <ul className="space-y-2">
            {documents.map((doc) => (
              <li key={doc.id}>
                <Link
                  href={`/documents/${doc.id}`}
                  className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-4 py-3 hover:bg-slate-50"
                >
                  <span className="font-medium">{doc.title}</span>
                  <span className="text-xs text-slate-500">Updated {doc.updatedAt.toLocaleString()}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
