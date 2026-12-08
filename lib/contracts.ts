import { z } from "zod";
export const productSchema = z.object({
  title: z.string().trim().min(3).max(180),
  sku: z.string().trim().max(80).default(""),
  code: z.string().trim().max(80),
  description: z.string().trim().max(5000),
  notes: z.string().trim().max(3000),
  stock: z.number().int().min(0).max(1000000),
  category: z.string().trim().max(80).default(""),
});
export const generationSchema = z.object({
  productId: z.uuid(),
  styleId: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/),
});
export const callbackSchema = z.discriminatedUnion("status", [
  z.object({ jobId: z.uuid(), status: z.literal("completed") }),
  z.object({
    jobId: z.uuid(),
    status: z.literal("failed"),
    error: z.string().min(1).max(500),
  }),
]);
export const deletionSchema = z.object({
  kind: z.enum(["products", "images"]),
  ids: z
    .array(z.uuid())
    .min(1)
    .max(100)
    .transform((ids) => [...new Set(ids)]),
});

export const bulkDownloadSchema = z.object({
  jobIds: z
    .array(z.uuid())
    .min(1)
    .max(100)
    .transform((ids) => [...new Set(ids)]),
});
