interface ChipGroupProps<T extends string> {
  label: string;
  labelId: string;
  items: readonly T[];
  active: T | null;
  onToggle: (next: T | null) => void;
  swatch?: (item: T) => string;
}

/** 라벨 + 토글 칩 묶음. 같은 항목을 다시 누르면 필터가 해제된다. */
export function ChipGroup<T extends string>({ label, labelId, items, active, onToggle, swatch }: ChipGroupProps<T>) {
  return (
    <>
      <p className="filter-label" id={labelId}>{label}</p>
      <div className="chips" role="group" aria-labelledby={labelId}>
        {items.map((item) => (
          <button
            key={item}
            className="chip"
            aria-pressed={active === item}
            onClick={() => onToggle(active === item ? null : item)}
          >
            {swatch && <span className="swatch" style={{ background: swatch(item) }} />}
            {item}
          </button>
        ))}
      </div>
    </>
  );
}
