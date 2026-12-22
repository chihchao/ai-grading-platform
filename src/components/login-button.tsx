"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function LoginButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setPending(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setError("無法開啟 Google 登入，請稍後再試");
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <button onClick={signIn} disabled={pending} className="btn-primary px-6 py-3 text-base">
        <svg aria-hidden viewBox="0 0 24 24" className="size-5">
          <path fill="#fff" d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.64 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.84 0 3.07.78 3.77 1.45l2.57-2.48C16.7 3.7 14.56 2.75 12 2.75 6.9 2.75 2.75 6.9 2.75 12S6.9 21.25 12 21.25c5.34 0 8.88-3.75 8.88-9.03 0-.6-.07-1.06-.15-1.52z" />
        </svg>
        {pending ? "前往 Google…" : "使用 Google 帳號登入"}
      </button>
      {error && <p className="text-sm text-bad">{error}</p>}
    </div>
  );
}
