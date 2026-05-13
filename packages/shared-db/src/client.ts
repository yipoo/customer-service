import { PrismaClient } from '@prisma/client';

declare global {
  // eslint-disable-next-line no-var
  var __prismaClient: PrismaClient | undefined;
}

export function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? ['warn', 'error']
        : ['error'],
  });
}

// Singleton in every mode. In serverless production this avoids exhausting DB
// connections on hot reload, and in Next.js dev/start it ensures a single
// instance shares the tenant-isolation middleware across all imported chunks.
export const prisma: PrismaClient =
  globalThis.__prismaClient ?? createPrismaClient();

globalThis.__prismaClient = prisma;
