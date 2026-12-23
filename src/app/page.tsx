import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginButton } from "@/components/login-button";

async function RedirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user) redirect("/courses");
  return null;
}

async function LoginError({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  if (!error) return null;
  return <p className="text-sm text-bad">登入沒有完成，請再試一次。</p>;
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-8 px-6 py-16 text-center">
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <div className="text-6xl" aria-hidden>
        🏝️
      </div>
      <div className="space-y-3">
        <h1 className="heading text-4xl sm:text-5xl">AI 評分冒險公會</h1>
        <p className="text-lg text-ink-soft">繳交作業就是出任務。AI 導師即時評分回饋，幫你累積經驗值、能力值和徽章。</p>
      </div>
      <LoginButton />
      <Suspense>
        <LoginError searchParams={searchParams as Promise<{ error?: string }>} />
      </Suspense>
      <ul className="grid w-full gap-3 text-left sm:grid-cols-3">
        {[
          ["📜", "上傳作業", "PDF、圖片、程式碼都可以交，也能直接寫在文字框。"],
          ["🤖", "AI 評分", "依教師的評分標準給分，附上理由與改進建議。"],
          ["⭐", "升級冒險", "每門課各自累積 XP、等級與徽章，還有班級排行榜。"],
        ].map(([icon, t, d]) => (
          <li key={t} className="card p-4">
            <div className="text-2xl" aria-hidden>
              {icon}
            </div>
            <p className="heading mt-1 text-lg">{t}</p>
            <p className="text-sm text-ink-soft">{d}</p>
          </li>
        ))}
      </ul>
      <Link href="/privacy" className="text-sm text-ink-soft underline hover:text-ink">
        隱私權政策
      </Link>
    </main>
  );
}
