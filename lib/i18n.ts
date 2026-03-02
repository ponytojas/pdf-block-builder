export type Lang = "en" | "es";

export function getLang(input?: string): Lang {
  return input === "es" ? "es" : "en";
}

export const copy = {
  en: {
    appTitle: "PDF Block Builder",
    appSubtitle: "Start a document and edit its title + block payload.",
    createDocument: "Create document",
    newDocumentTitle: "New document title",
    documents: "Documents",
    searchByTitle: "Search by title",
    search: "Search",
    noDocuments: "No documents yet. Create your first one above.",
    noMatches: "No documents match",
    updated: "Updated",
    editor: "Editor",
    backToDocuments: "← Back to documents",
    language: "Language",
    deleteDocument: "Delete document",
    confirmDelete: "This will permanently delete this document. Continue?",
    deleting: "Deleting...",
    generatePdf: "Generate PDF",
    generatingPdf: "Generating PDF...",
  },
  es: {
    appTitle: "Constructor de PDF por bloques",
    appSubtitle: "Crea un documento y edita su título + bloques.",
    createDocument: "Crear documento",
    newDocumentTitle: "Título del nuevo documento",
    documents: "Documentos",
    searchByTitle: "Buscar por título",
    search: "Buscar",
    noDocuments: "Aún no hay documentos. Crea el primero arriba.",
    noMatches: "No hay documentos que coincidan con",
    updated: "Actualizado",
    editor: "Editor",
    backToDocuments: "← Volver a documentos",
    language: "Idioma",
    deleteDocument: "Borrar documento",
    confirmDelete: "Esto borrará el documento de forma permanente. ¿Continuar?",
    deleting: "Borrando...",
    generatePdf: "Generar PDF",
    generatingPdf: "Generando PDF...",
  },
} as const;
