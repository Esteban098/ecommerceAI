import test from "node:test";
import assert from "node:assert/strict";
import {
  listFiles,
  removeFiles,
} from "../supabase/functions/ecommerce-control/deletion.ts";
test("storage cleanup recursively lists every page before deleting", async () => {
  const calls: Array<{ path: string; offset: number }> = [];
  const bucket = {
    list: async (path: string, { offset }: { offset: number }) => {
      calls.push({ path, offset });
      return {
        error: null,
        data:
          path === "owner/product"
            ? offset === 0
              ? [
                  ...Array.from({ length: 999 }, (_, i) => ({
                    name: `file-${i}`,
                    id: String(i),
                  })),
                  { name: "nested", id: null },
                ]
              : [{ name: "last.png", id: "last" }]
            : [{ name: "hidden.png", id: "nested-file" }],
      };
    },
    remove: async () => ({ error: null }),
  };
  const files = await listFiles(bucket, "owner/product");
  assert.equal(files.length, 1001);
  assert.ok(files.includes("owner/product/nested/hidden.png"));
  assert.ok(files.includes("owner/product/last.png"));
  assert.ok(calls.some((c) => c.path === "owner/product" && c.offset === 1000));
});
test("file removal deduplicates and splits batches; storage failure stops removal", async () => {
  const calls: string[][] = [];
  await removeFiles(
    {
      remove: async (paths) => {
        calls.push(paths);
        return { error: null };
      },
    },
    [...Array.from({ length: 205 }, (_, i) => String(i)), "0"],
  );
  assert.deepEqual(
    calls.map((c) => c.length),
    [100, 100, 5],
  );
  let attempts = 0;
  await assert.rejects(
    removeFiles(
      {
        remove: async () => {
          attempts++;
          return { error: new Error("storage unavailable") };
        },
      },
      Array.from({ length: 201 }, (_, i) => String(i)),
    ),
    /storage unavailable/,
  );
  assert.equal(attempts, 1);
});
