import Link from "next/link";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/prisma";

type HomePageProps = {
  searchParams: Promise<{ q?: string }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const { q } = await searchParams;
  const query = (q ?? "").trim();

  const documents = await prisma.document.findMany({
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, updatedAt: true },
  });

  const filteredDocuments = query
    ? documents.filter((doc) => doc.title.toLowerCase().includes(query.toLowerCase()))
    : documents;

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
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-medium">Documents</h2>
          <form className="flex gap-2" method="GET">
            <input
              name="q"
              defaultValue={query}
              placeholder="Search by title"
              className="h-9 w-full rounded-md border border-slate-300 px-3 text-sm outline-none ring-offset-white focus-visible:ring-2 sm:w-64"
            />
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>
        </div>

        {documents.length === 0 ? (
          <p className="rounded-md border border-dashed border-slate-300 p-4 text-sm text-slate-500">
            No documents yet. Create your first one above.
          </p>
        ) : filteredDocuments.length === 0 ? (
          <p className="rounded-md border border-dashed border-slate-300 p-4 text-sm text-slate-500">
            No documents match <span className="font-medium">“{query}”</span>.
          </p>
        ) : (
          <ul className="space-y-2">
            {filteredDocuments.map((doc) => (
              <li key={doc.id}>
                <Link
                  href={`/documents/${doc.id}`}
                  className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-4 py-3 hover:bg-slate-50"
                >
                  <span className="font-medium">{doc.title}</span>
                  <span className="text-xs text-slate-500">
                    Updated{" "}
                    {new Intl.DateTimeFormat("es-ES", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(doc.updatedAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
