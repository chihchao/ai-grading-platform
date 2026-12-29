import ReactMarkdown, { type Components } from "react-markdown";
import { isTooComplex, remarkPlugins } from "@/lib/markdown";

const link = "break-words text-info underline";

const components: Components = {
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className={link}>
      {children}
    </a>
  ),
  // 不直接載入外部圖片，避免對方藉此得知誰看過；改成可以點開的連結
  img: ({ src, alt }) => (
    <a href={typeof src === "string" ? src : undefined} target="_blank" rel="noopener noreferrer" className={link}>
      🖼️ {alt || "圖片"}
    </a>
  ),
  // 頁面自己有標題，內文的標題從下一層開始
  h1: "h3",
  h2: "h4",
  h3: "h5",
  h4: "h6",
  h5: "h6",
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
};

/** 使用者或 AI 寫的 Markdown。HTML 不會執行，只會照原樣顯示成文字 */
export function Markdown({ text, className = "" }: { text: string; className?: string }) {
  if (isTooComplex(text)) return <div className={`break-words whitespace-pre-wrap ${className}`}>{text}</div>;
  return (
    <div className={`markdown ${className}`}>
      <ReactMarkdown remarkPlugins={remarkPlugins} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
