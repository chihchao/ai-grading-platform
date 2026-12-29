import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";

export const metadata: Metadata = {
  title: "隱私權政策",
  description: "AI 評分冒險公會收集哪些個人資料、如何使用與保存，以及你可以行使的權利。",
};

// 草稿：正式公開前要由營運者填妥並確認，再把 IS_DRAFT 改成 false
const IS_DRAFT = true;
const OPERATOR = "許智超";
const CONTACT = "imchihchao@gmail.com";
const EFFECTIVE_DATE = "【待填：生效日期】";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="heading text-xl">{title}</h2>
      {children}
    </section>
  );
}

function List({ items }: { items: [string, string][] }) {
  return (
    <ul className="list-disc space-y-2 pl-5">
      {items.map(([term, text]) => (
        <li key={term}>
          <strong>{term}</strong>：{text}
        </li>
      ))}
    </ul>
  );
}

function ContactLink() {
  return (
    <a href={`mailto:${CONTACT}`} className="text-accent hover:underline">
      {CONTACT}
    </a>
  );
}

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <Link href="/" className="text-sm text-accent hover:underline">
        ← 回首頁
      </Link>
      <article className="card mt-4 space-y-8 p-6 leading-relaxed sm:p-10">
        <header className="space-y-3">
          <h1 className="heading text-3xl">隱私權政策</h1>
          <p className="text-sm text-ink-soft">生效日期：{EFFECTIVE_DATE}</p>
          {IS_DRAFT && <p className="rounded-xl bg-bad-soft p-3 text-sm text-bad">這是尚未生效的草稿，內容仍待營運者確認。</p>}
          <p>
            「AI 評分冒險公會」（以下稱本網站）由{OPERATOR}以個人名義營運，提供課程作業繳交與 AI 評分回饋。這份政策說明我們收集哪些個人資料、如何使用，以及你有哪些權利。
          </p>
        </header>

        <Section title="一、我們收集的資料">
          <List
            items={[
              ["Google 帳號資料", "你用 Google 登入時，我們會取得姓名、email、大頭貼網址與 Google 帳號識別碼。我們不會取得你的 Google 密碼，也不會讀取你的 Gmail 或雲端硬碟。"],
              ["課程資料", "你加入的課程、身分、加入時間，以及你在各課程的暱稱。"],
              ["作業與評分", "你送出的文字、上傳的檔案與檔名、繳交時間，AI 產生的分數、評分理由、回饋與能力評價，以及教師改過的分數與說明。"],
              ["公會交流", "你發表的文章與回覆，以及公告和文章的已讀時間。"],
              ["技術資料", "維持網站運作與安全所需的連線紀錄，例如 IP 位址、瀏覽器類型與登入時間。"],
            ]}
          />
          <p>作業檔案可能帶有你沒注意到的個人資料。請不要在作業中放入與作業無關的敏感資料，例如身分證字號、病歷或他人的個人資料。</p>
        </Section>

        <Section title="二、使用目的">
          <p>我們只把資料用於以下目的，不會出售資料，也不會用於廣告：</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>確認你的身分，讓你加入課程與繳交作業。</li>
            <li>評分並提供回饋，計算經驗值、等級、徽章與排行榜。</li>
            <li>讓教師了解學習狀況、管理課程與公會交流。</li>
            <li>維護網站安全、排除故障。</li>
          </ul>
        </Section>

        <Section title="三、AI 評分">
          <p>
            作業由 Google 的 Gemini API 評分。送出作業後，我們會把任務說明、評分標準、你的作答文字，以及檔案內容與檔名傳給 Google。我們不會另外附上你的姓名、email 或暱稱，但如果作業內容或檔名裡有這些資料，也會一併傳送。如果任務會執行程式，你繳交的 Python 程式會在 Google 提供的隔離環境中執行，執行結果會保存下來，供課程教師查看。
          </p>
          <p>
            我們使用 Gemini API 的付費服務。依 Google 的條款，付費服務的內容不會用來改善 Google 的產品，但 Google 會在有限期間內保留紀錄，用於偵測違規使用與遵守法令。
          </p>
          <p>AI 的評分與回饋可能有誤。對結果有疑問時，請向課程教師反映。</p>
        </Section>

        <Section title="四、誰看得到你的資料">
          <List
            items={[
              ["同課程的同學", "看得到你的暱稱、你在公會發表的內容，以及排行榜上的等級與經驗值等資料。同學看不到你的作業、AI 評語、真實姓名與 email。預設暱稱可能取自你 email 的前三個字元，你可以在課程中修改。"],
              ["該課程的教師", "看得到你的 email、作業、評分結果與學習進度，以及你在公會發言時的真實姓名。"],
              ["平台管理者", "為了維護系統或處理你的請求，在必要時可以存取平台上的資料。"],
              ["服務供應商", "Google（登入與 AI 評分）、Supabase（登入管理、資料庫與檔案儲存）、Vercel（網站主機）。他們為了提供服務而處理資料。"],
            ]}
          />
          <p>除此之外，只有在法令要求或取得你的同意時，我們才會提供資料給第三方。</p>
        </Section>

        <Section title="五、存放地點與保存期間">
          <ul className="list-disc space-y-2 pl-5">
            <li>資料庫與作業檔案存放在日本東京的資料中心。</li>
            <li>送交 AI 評分的內容，可能在 Google 或其代理商設有設施的其他國家處理或暫存。其他供應商也可能在日本以外處理連線紀錄等技術資料。</li>
            <li>上傳的作業檔案在評分結束後就會刪除，不論評分成功或失敗，只保留檔名與檔案大小。AI 的評語可能會引用作業內容。</li>
            <li>作答文字、分數、評語與公會內容，保留到課程結束後 3 年，期滿後刪除。課程封存或你被移出課程，不會讓這些紀錄提前刪除。</li>
            <li>帳號資料保留到你參加的最後一門課程結束後 3 年，期滿後刪除。</li>
            <li>你可以依第八節的方式，請求提前刪除。</li>
          </ul>
        </Section>

        <Section title="六、Cookie">
          <p>我們只使用必要的 cookie：維持登入狀態，以及記住你選擇的 2D 或 3D 畫面。我們不使用廣告或跨網站追蹤的 cookie。</p>
        </Section>

        <Section title="七、資料安全">
          <p>資料以加密連線傳輸，作業檔案不公開，並依課程與身分限制存取權限。沒有任何系統能保證絕對安全；如果發生影響你權益的個人資料外洩，我們會依法通知你。</p>
        </Section>

        <Section title="八、你的權利">
          <p>依《個人資料保護法》，你可以就自己的個人資料，向我們請求：</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>查詢或閱覽。</li>
            <li>製給複製本。</li>
            <li>補充或更正。</li>
            <li>停止收集、處理或利用。</li>
            <li>刪除。</li>
          </ul>
          <p>
            請用你登入本網站的 email 寫信到 <ContactLink />，我們會確認身分後依法定期限處理。依法令或執行業務必須保留的資料，例如成績紀錄，可能無法立即刪除，我們會說明原因。
          </p>
          <p>你可以選擇不提供資料，但沒有 Google 帳號資料就無法登入，不繳交作業就無法取得評分與回饋。如果不希望作業由 AI 處理，請在繳交前與課程教師討論其他方式。</p>
        </Section>

        <Section title="九、使用年齡">
          <p>本網站只供年滿 18 歲的使用者使用。如果發現未滿 18 歲者的資料，請與我們聯絡，我們會協助處理。</p>
        </Section>

        <Section title="十、政策更新與聯絡方式">
          <p>政策內容有變更時，我們會更新本頁與生效日期；重大變更會在網站上另行公告。</p>
          <p>
            營運者：{OPERATOR}
            <br />
            聯絡信箱：<ContactLink />
          </p>
        </Section>
      </article>
    </main>
  );
}
