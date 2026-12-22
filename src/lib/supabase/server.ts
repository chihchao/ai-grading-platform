import "server-only";

import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { supabasePublishableKey, supabaseUrl } from "./public-env";

/** 以目前登入者身分連線，所有查詢都受 RLS 限制 */
export async function createClient() {
  const cookieStore = await cookies();
  // Supabase 檢查 session 到期時會讀 Date.now()，要先排除在預先渲染之外
  await io();
  return createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Component 內不能寫 cookie；session 由 proxy 負責更新
        }
      },
    },
  });
}
