const PAGE = 1000; // Supabase API 單次最多回傳 1000 列（config.jsonc 的 max_rows）

/** 分頁讀完所有列。查詢必須有固定且唯一的排序，否則分頁間可能漏列或重複。 */
export async function selectAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
}
