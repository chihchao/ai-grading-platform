import { splitLinks } from "@/lib/announcements";

/** 純文字內文，網址變成連結 */
export function LinkedText({ text }: { text: string }) {
  return splitLinks(text).map((part, i) =>
    part.href ? (
      <a key={i} href={part.href} target="_blank" rel="noopener noreferrer" className="break-all text-info underline">
        {part.text}
      </a>
    ) : (
      part.text
    ),
  );
}
