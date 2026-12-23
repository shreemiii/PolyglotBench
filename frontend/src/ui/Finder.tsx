import { useId, useMemo, useState } from "react";

import type { Language } from "../data/languages";

type FinderProps = { languages: Language[]; onPick: (language: Language) => void; label: string };

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function match(languages: Language[], query: string): Language[] {
  const wanted = plain(query.trim());
  if (!wanted) {
    return languages.filter((language) => language.common);
  }
  const score = (language: Language) => {
    const name = plain(language.name);
    if (language.tag.toLowerCase() === wanted) return 0;
    if (name.startsWith(wanted)) return 1;
    if (name.includes(wanted)) return 2;
    return plain(language.script).startsWith(wanted) ? 3 : 9;
  };
  return languages
    .map((language) => ({ language, rank: score(language) - (language.common ? 0.5 : 0) }))
    .filter((entry) => entry.rank < 8)
    .sort((a, b) => a.rank - b.rank || a.language.name.localeCompare(b.language.name))
    .map((entry) => entry.language);
}

export default function Finder({ languages, onPick, label }: FinderProps) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const found = useMemo(() => match(languages, query).slice(0, 40), [languages, query]);

  function pick(language: Language | undefined) {
    if (language) {
      onPick(language);
      setQuery("");
      setOpen(false);
    }
  }

  return (
    <div className="finder" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}>
      <input
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && found[active] ? `${id}-${active}` : undefined}
        autoComplete="off"
        placeholder={label}
        value={query}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            const next = active + (event.key === "ArrowDown" ? 1 : -1);
            const bounded = Math.max(0, Math.min(found.length - 1, next));
            setActive(bounded);
            document.getElementById(`${id}-${bounded}`)?.scrollIntoView({ block: "nearest" });
          } else if (event.key === "Enter") {
            event.preventDefault();
            pick(found[active]);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {open && (
        <ul id={`${id}-list`} role="listbox" aria-label={label}>
          {found.map((language, index) => (
            <li
              key={language.id}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === active}
              onPointerMove={() => setActive(index)}
              onMouseDown={(event) => {
                event.preventDefault();
                pick(language);
              }}
            >
              {language.name} <span>{language.script}</span>
            </li>
          ))}
          {found.length === 0 && <li className="none">No language matches "{query}"</li>}
        </ul>
      )}
    </div>
  );
}
