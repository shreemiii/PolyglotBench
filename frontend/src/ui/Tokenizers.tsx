import { TOKENIZERS } from "../data/languages";

type TokenizersProps = { value: number; onChange: (tokenizer: number) => void; only?: number[] };

export default function Tokenizers({ value, onChange, only }: TokenizersProps) {
  return (
    <div className="segments" role="group" aria-label="Tokenizer">
      {TOKENIZERS.map((tokenizer, index) =>
        only && !only.includes(index) ? null : (
          <button key={tokenizer.id} type="button" aria-pressed={value === index} title={tokenizer.about} onClick={() => onChange(index)}>
            {tokenizer.name}
          </button>
        ),
      )}
    </div>
  );
}
