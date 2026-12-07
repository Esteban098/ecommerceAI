type Bucket = {
  list: (
    path: string,
    options: {
      limit: number;
      offset: number;
      sortBy: { column: string; order: string };
    },
  ) => Promise<{
    data: Array<{ name: string; id: string | null }> | null;
    error: unknown;
  }>;
  remove: (paths: string[]) => Promise<{ error: unknown }>;
};
export async function listFiles(
  bucket: Bucket,
  prefix: string,
): Promise<string[]> {
  const files: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await bucket.list(prefix, {
      limit: 1000,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw error;
    for (const item of data || []) {
      const path = `${prefix}/${item.name}`;
      if (item.id) files.push(path);
      else files.push(...(await listFiles(bucket, path)));
    }
    if (!data || data.length < 1000) break;
  }
  return files;
}
export async function removeFiles(
  bucket: Pick<Bucket, "remove">,
  paths: string[],
) {
  const unique = [...new Set(paths)];
  for (let offset = 0; offset < unique.length; offset += 100) {
    const { error } = await bucket.remove(unique.slice(offset, offset + 100));
    if (error) throw error;
  }
}
