export const SORT_OPTIONS = [
  { value: '', label: 'Varsayılan (Önerilen)' },
  { value: 'price-asc', label: 'Fiyat: Düşükten Yükseğe' },
  { value: 'price-desc', label: 'Fiyat: Yüksekten Düşüğe' },
  { value: 'rating-desc', label: 'En Yüksek Puanlılar' },
]

function SortSelect({ value, onChange }) {
  return (
    <div className="flex items-center gap-2">
      <label
        htmlFor="sort"
        className="shrink-0 text-sm font-medium text-gray-600"
      >
        Sırala:
      </label>
      <select
        id="sort"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 shadow-sm outline-none transition focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/20"
      >
        {SORT_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  )
}

export default SortSelect