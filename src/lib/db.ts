import { PrismaClient } from "@prisma/client";

/**
 * Vercel Marketplace databases (Neon / Supabase) inject prefixed variables
 * (e.g. STORAGE_URL, STORAGE_PRISMA_URL, POSTGRES_URL) instead of the plain
 * DATABASE_URL that prisma reads. Fall back to them, preferring the
 * Prisma-tuned pooled URL (pgbouncer flag) when present.
 */
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL =
    process.env.STORAGE_PRISMA_URL ??
    process.env.STORAGE_URL ??
    process.env.POSTGRES_PRISMA_URL ??
    process.env.POSTGRES_URL ??
    process.env.POSTGRES_URL_NON_POOLING ??
    process.env.STORAGE_URL_NON_POOLING ??
    "file:./dev.db";
}

/** Which candidate DB variables did the platform actually inject? (names only) */
export function dbEnvStatus(): { name: string; set: boolean }[] {
  return [
    "DATABASE_URL",
    "POSTGRES_PRISMA_URL",
    "POSTGRES_URL",
    "POSTGRES_URL_NON_POOLING",
    "STORAGE_PRISMA_URL",
    "STORAGE_URL",
  ].map((name) => ({ name, set: Boolean(process.env[name]) }));
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

let prismaInstance: PrismaClient;
try {
  prismaInstance = globalForPrisma.prisma ?? new PrismaClient();
} catch (err) {
  console.warn("[AI Studio] Database not connected — using mock", err);
  const noOp = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    findUniqueOrThrow: async () => ({}),
    create: async (d: { data?: unknown }) => d?.data ?? {},
    update: async (d: { data?: unknown }) => d?.data ?? {},
    updateMany: async () => ({ count: 0 }),
    upsert: async (d: { create?: unknown }) => d?.create ?? {},
    delete: async () => ({}),
    deleteMany: async () => ({ count: 0 }),
    count: async () => 0,
    groupBy: async () => [],
  };
  prismaInstance = new Proxy({} as PrismaClient, {
    get: (_, prop) => (prop === "$queryRaw" ? async () => [1] : noOp),
  });
}

export const db = prismaInstance;

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
