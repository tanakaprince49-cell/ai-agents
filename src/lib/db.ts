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
    "";
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
