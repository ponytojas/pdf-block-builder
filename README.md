# PDF Builder (MVP - Chunk 1)

Self-hosted PDF block builder scaffold built with **Next.js 15**, **TypeScript**, **Tailwind CSS**, **shadcn-ui foundation**, **Prisma**, and **SQLite**.

## What is included

- Next.js 15 app router project
- Tailwind setup + shadcn-style base utilities (`components.json`, `lib/utils.ts`, `components/ui/button.tsx`)
- Prisma + SQLite with `Document` model
- Prisma singleton server utility (`lib/prisma.ts`)
- Minimal pages:
  - `/` document list + create form
  - `/documents/[id]` editor shell (title + JSON blocks textarea + Save)
- API route handlers:
  - `POST /api/documents`
  - `GET /api/documents/[id]`
  - `PATCH /api/documents/[id]`
  - `POST /api/documents/[id]/pdf` (returns `501` TODO)

## Document model

```prisma
model Document {
  id         String   @id @default(cuid())
  title      String
  blocksJson String   @default("[]")
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
}
```

## Run locally

```bash
cd /home/openclaw/.openclaw/workspace/30_Projects/pdf-builder
npm install
npx prisma generate
npx prisma db push
npm run dev
```

Open `http://localhost:3000`.

## Build

```bash
npm run build
```

## API quick test examples

Create:
```bash
curl -X POST http://localhost:3000/api/documents \
  -H 'content-type: application/json' \
  -d '{"title":"My Doc","blocksJson":"[]"}'
```

Update:
```bash
curl -X PATCH http://localhost:3000/api/documents/<id> \
  -H 'content-type: application/json' \
  -d '{"title":"Updated title","blocksJson":"[{""type"":""paragraph""}]"}'
```

PDF placeholder:
```bash
curl -X POST http://localhost:3000/api/documents/<id>/pdf
```

## Next steps

1. Replace raw JSON textarea with real block editor UI.
2. Add schema validation (e.g. Zod) for API payloads.
3. Add optimistic autosave and editor dirty-state UX.
4. Implement HTML-to-PDF rendering pipeline.
5. Add authentication and per-user document ownership.
