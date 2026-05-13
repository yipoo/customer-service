import type { PrismaClient } from '@cs/shared-db';
import type { AIGateway } from './gateway';

const CHUNK_SIZE = 500;
const CHUNK_OVERLAP = 50;

export function chunkText(text: string, size = CHUNK_SIZE, overlap = CHUNK_OVERLAP): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    out.push(text.slice(i, i + size));
    i += size - overlap;
  }
  return out;
}

/**
 * Embed an article into pgvector chunks.
 * Uses raw SQL for the vector column since Prisma doesn't natively support it.
 */
export async function ingestArticle(
  prisma: PrismaClient,
  gateway: AIGateway,
  organizationId: string,
  articleId: string,
  content: string,
): Promise<number> {
  // wipe old
  await prisma.kBChunk.deleteMany({ where: { articleId } });
  const chunks = chunkText(content);
  let saved = 0;
  for (let i = 0; i < chunks.length; i++) {
    const text = chunks[i]!;
    const emb = await gateway.embed(organizationId, text);
    const vecLiteral = `[${emb.join(',')}]`;
    await prisma.$executeRawUnsafe(
      `INSERT INTO kb_chunks (id, "organizationId", "articleId", "chunkIndex", text, embedding, metadata, "createdAt")
       VALUES (gen_random_uuid(), $1::uuid, $2::uuid, $3, $4, $5::vector, '{}'::jsonb, now())`,
      organizationId,
      articleId,
      i,
      text,
      vecLiteral,
    );
    saved++;
  }
  return saved;
}

export interface KbHit {
  articleId: string;
  chunkIndex: number;
  text: string;
  score: number;
  title?: string;
}

/**
 * Hybrid retrieval: vector cosine + simple BM25-like (trigram similarity).
 */
export async function searchKb(
  prisma: PrismaClient,
  gateway: AIGateway,
  organizationId: string,
  query: string,
  topK = 5,
): Promise<KbHit[]> {
  const emb = await gateway.embed(organizationId, query);
  const vec = `[${emb.join(',')}]`;
  const rows = (await prisma.$queryRawUnsafe(
    `SELECT c.id, c."articleId" as article_id, c."chunkIndex" as chunk_index, c.text,
            1 - (c.embedding <=> $1::vector) as cos,
            similarity(c.text, $2) as trig,
            a.title as title
     FROM kb_chunks c
     LEFT JOIN kb_articles a ON a.id = c."articleId"
     WHERE c."organizationId" = $3::uuid
     ORDER BY (1 - (c.embedding <=> $1::vector)) * 0.7 + similarity(c.text, $2) * 0.3 DESC
     LIMIT $4`,
    vec,
    query,
    organizationId,
    topK,
  )) as { article_id: string; chunk_index: number; text: string; cos: number; trig: number; title: string | null }[];
  return rows.map((r) => ({
    articleId: r.article_id,
    chunkIndex: r.chunk_index,
    text: r.text,
    score: 0.7 * Number(r.cos) + 0.3 * Number(r.trig),
    title: r.title ?? undefined,
  }));
}

/** Compose KB context block for RAG. */
export function composeKbContext(hits: KbHit[], maxChars = 2000): string {
  const out: string[] = [];
  let used = 0;
  for (const h of hits) {
    const block = `- [${h.title ?? '文档'}]: ${h.text}`;
    if (used + block.length > maxChars) break;
    out.push(block);
    used += block.length;
  }
  return out.join('\n');
}
