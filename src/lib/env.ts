import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`缺少環境變數 ${name}，請參考 .env.example 設定`);
  return value;
}

export const serverEnv = {
  get supabaseSecretKey() {
    return required("SUPABASE_SECRET_KEY");
  },
  get firstTeacherEmail() {
    return (process.env.FIRST_TEACHER_EMAIL ?? "").trim().toLowerCase();
  },
  get geminiApiKey() {
    return required("GEMINI_API_KEY");
  },
  get geminiModel() {
    return (process.env.GEMINI_MODEL ?? "gemini-3.8-flash").trim();
  },
  get gradingConcurrency() {
    const n = Number(process.env.GRADING_CONCURRENCY ?? 3);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 3;
  },
};
