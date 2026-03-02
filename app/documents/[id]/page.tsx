import Link from "next/link";
import { notFound } from "next/navigation";

import { DocumentEditor } from "@/components/document-editor";
import { copy, getLang } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string }>;
};

export default async function DocumentPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { lang: rawLang } = await searchParams;
  const lang = getLang(rawLang);
  const t = copy[lang];

  const document = await prisma.document.findUnique({ where: { id } });
  if (!document) notFound();

  return (
    <main className="flex min-h-screen w-full flex-col gap-6 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{t.editor}</h1>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-500">{t.language}</span>
            <Link href={`/documents/${id}?lang=es`} className={lang === "es" ? "font-semibold" : "text-slate-600"}>ES</Link>
            <span className="text-slate-400">/</span>
            <Link href={`/documents/${id}?lang=en`} className={lang === "en" ? "font-semibold" : "text-slate-600"}>EN</Link>
          </div>
          <Link href={`/?lang=${lang}`} className="text-sm text-slate-600 hover:text-slate-900">{t.backToDocuments}</Link>
        </div>
      </div>

      <DocumentEditor id={document.id} initialTitle={document.title} initialBlocksJson={document.blocksJson} lang={lang} />
    </main>
  );
}
