import type { Group } from "../data/languages";

const LIMIT = 700;

type PiecesProps = { text: string; groups: Group[]; rtl?: boolean; tag?: string };

/** Text cut where the tokenizer cuts it. A small number marks characters that need several tokens. */
export default function Pieces({ text, groups, rtl, tag }: PiecesProps) {
  const characters = Array.from(text);
  let at = 0;
  return (
    <p className="pieces" dir={rtl === undefined ? "auto" : rtl ? "rtl" : "ltr"} lang={tag}>
      {groups.slice(0, LIMIT).map(([size, tokens], index) => {
        const piece = characters.slice(at, at + size).join("");
        at += size;
        return (
          <span key={index} className={tokens > 1 ? "piece heavy" : "piece"} title={tokens > 1 ? `${tokens} tokens` : "1 token"}>
            {piece}
            {tokens > 1 && <sup>{tokens}</sup>}
          </span>
        );
      })}
      {groups.length > LIMIT && <span> … {(groups.length - LIMIT).toLocaleString()} more pieces</span>}
    </p>
  );
}
