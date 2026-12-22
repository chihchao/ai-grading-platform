import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Google 登入完成後回到這裡，以授權碼換取 session */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  // 解析後仍是本站才採用，擋掉 //evil.com、/\evil.com 這類導向外站的寫法
  const target = next?.startsWith("/") && URL.canParse(next, origin) ? new URL(next, origin) : null;
  const safeNext = target?.origin === origin ? target : new URL("/courses", origin);

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(safeNext);
  }
  return NextResponse.redirect(new URL("/?error=login", origin));
}
