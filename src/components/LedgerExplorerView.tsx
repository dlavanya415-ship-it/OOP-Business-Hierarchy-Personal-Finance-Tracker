import { useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { ENTRY_TYPE_LABELS, type EntryType, type LedgerEntry } from '../ledger/domain';
import { type LedgerSummarySnapshot } from '../ledger/engine';
import { countStrippedControlChars, sanitizeQuery } from '../ledger/hygiene';

interface LedgerExplorerViewProps {
  category: string;
  entryType: 'ALL' | EntryType;
  rawQuery: string;
  maxQueryLength: number;
  page: number;
  totalPages: number;
  rows: LedgerEntry[];
  summary: LedgerSummarySnapshot;
  onCategoryChange: (cat: string) => void;
  onTypeChange: (t: 'ALL' | EntryType) => void;
  onQueryChange: (q: string) => void;
  onPageChange: (p: number) => void;
}

function money(val: number): string {
  const sign = val < 0 ? '-' : '';
  return `${sign}$${Math.abs(val).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function LedgerExplorerView({
  category,
  entryType,
  rawQuery,
  maxQueryLength,
  page,
  totalPages,
  rows,
  summary,
  onCategoryChange,
  onTypeChange,
  onQueryChange,
  onPageChange,
}: LedgerExplorerViewProps) {
  const [selected, setSelected] = useState<LedgerEntry | null>(null);

  const sanitized = sanitizeQuery(rawQuery, maxQueryLength);
  const strippedCount = countStrippedControlChars(rawQuery);
  const wasClamped = rawQuery.trim().length > maxQueryLength;
  const hygieneChanged = strippedCount > 0 || wasClamped;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">Ledger Explorer</h1>
          <p className="text-sm text-[#4B5563] mt-1">
            Inspect indexed entries, live query sanitization, and polymorphic fee or tax dispatch traces.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-[#4B5563]">
          {summary.matchedEntries.toLocaleString()} matched · {summary.queryMs.toFixed(2)} ms (JS)
        </div>
      </div>

      {/* Filter Toolbar */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Segmented Entry Type Filter */}
          <div className="flex items-center gap-1 p-1 bg-[#F1F3F6] rounded-md shrink-0 overflow-x-auto">
            {(['ALL', 'INCOME', 'EXPENSE', 'RECURRING_TRANSFER'] as const).map((t) => {
              const active = entryType === t;
              const label = t === 'ALL' ? 'All Types' : ENTRY_TYPE_LABELS[t];
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => onTypeChange(t)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="px-3 py-2 text-xs font-mono border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6A52]/25 focus:border-[#0F6A52] shrink-0"
          >
            <option value="ALL">ALL CATEGORIES</option>
            {summary.allCategoryNames.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>

          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={rawQuery}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder={`Search description, category, or rule (max ${maxQueryLength} chars)`}
              className="w-full pl-9 pr-8 py-2 text-xs border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6A52]/25 focus:border-[#0F6A52]"
            />
            {rawQuery && (
              <button
                type="button"
                aria-label="Clear search query"
                onClick={() => onQueryChange('')}
                className="p-1 text-[#6B7280] hover:text-[#111827] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Live Query Summary & Hygiene Notice */}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 pt-2 border-t border-[#F0F2F5] text-xs text-[#4B5563]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
            <span>Filtered gross {money(summary.filteredGross)}</span>
            <span aria-hidden="true">·</span>
            <span>Tax/fees {money(summary.filteredFeesAndTax)}</span>
            <span aria-hidden="true">·</span>
            <span className={summary.filteredNetImpact >= 0 ? 'text-[#0F6A52] font-medium' : 'text-[#111827] font-medium'}>
              Net impact {money(summary.filteredNetImpact)}
            </span>
          </div>
          {hygieneChanged && (
            <div className="text-[#92400E] font-mono">
              Sanitized to &quot;{sanitized}&quot;
              {strippedCount > 0 ? ` (${strippedCount} control chars stripped)` : ''}
              {wasClamped ? ` (clamped to ${maxQueryLength} chars)` : ''}
            </div>
          )}
        </div>
      </section>

      {/* Main Table + Polymorphic Dispatch Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section
          className={`bg-white border border-[#E2E6EC] rounded-lg overflow-hidden ${
            selected ? 'xl:col-span-8' : 'xl:col-span-12'
          }`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E6EC] bg-[#F8FAFB] text-[11px] font-semibold text-[#4B5563]">
                  <th className="py-2.5 px-4 whitespace-nowrap">ID</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Type / Category</th>
                  <th className="py-2.5 px-3">Description</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Date</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Gross</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Fee / Tax</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Net Impact</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Rule Applied</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F5] text-xs">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 px-4 text-center text-[#6B7280]">
                      <div className="space-y-2">
                        <p>No ledger entries matched category &quot;{category}&quot; and query &quot;{sanitized}&quot;.</p>
                        <button
                          type="button"
                          onClick={() => {
                            onCategoryChange('ALL');
                            onTypeChange('ALL');
                            onQueryChange('');
                          }}
                          className="text-xs font-medium text-[#0F6A52] hover:underline cursor-pointer"
                        >
                          Clear all filters
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  rows.map((entry) => {
                    const isSelected = selected?.id === entry.id;
                    const net = entry.netImpact();
                    const fee = entry.calculateFeeOrTax();
                    return (
                      <tr
                        key={entry.id}
                        onClick={() => setSelected(entry)}
                        className={`transition-colors cursor-pointer ${
                          isSelected ? 'bg-[#ECFDF5]/60' : 'hover:bg-[#F8FAFB]'
                        }`}
                      >
                        <td className="py-2.5 px-4 font-mono tabular-nums text-[#6B7280] whitespace-nowrap">
                          #{String(entry.id).padStart(5, '0')}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-medium text-[#111827]">{ENTRY_TYPE_LABELS[entry.entryType]}</span>
                          <span className="text-[#9CA3AF] mx-1.5">·</span>
                          <span className="font-mono text-[11px] text-[#4B5563]">{entry.category}</span>
                        </td>
                        <td className="py-2.5 px-3 text-[#111827] max-w-[260px] truncate">
                          {entry.description}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-[#6B7280] whitespace-nowrap">
                          {entry.postedDate}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right text-[#111827] whitespace-nowrap">
                          {money(entry.grossAmount)}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right text-[#92400E] whitespace-nowrap">
                          {money(fee)}
                        </td>
                        <td
                          className={`py-2.5 px-3 font-mono tabular-nums text-right font-medium whitespace-nowrap ${
                            net >= 0 ? 'text-[#0F6A52]' : 'text-[#374151]'
                          }`}
                        >
                          {money(net)}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-[#4B5563] whitespace-nowrap">
                          {entry.ruleSummary()}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="px-4 py-3 border-t border-[#E2E6EC] flex items-center justify-between gap-4 text-xs text-[#4B5563]">
            <span className="font-mono tabular-nums">
              Page {page} of {totalPages.toLocaleString()}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => onPageChange(page - 1)}
                className="px-2.5 py-1.5 border border-[#D1D5DB] rounded-md inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#F8FAFB] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => onPageChange(page + 1)}
                className="px-2.5 py-1.5 border border-[#D1D5DB] rounded-md inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#F8FAFB] cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Polymorphic Dispatch Detail Panel */}
        {selected && (
          <aside className="xl:col-span-4 bg-white border border-[#E2E6EC] rounded-lg p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono text-[#6B7280]">
                  Entry #{String(selected.id).padStart(5, '0')} · {selected.className()}
                </div>
                <h2 className="text-base font-semibold text-[#111827] mt-0.5">{selected.description}</h2>
              </div>
              <button
                type="button"
                aria-label="Close entry detail"
                onClick={() => setSelected(null)}
                className="p-1 text-[#6B7280] hover:text-[#111827] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="divide-y divide-[#F0F2F5] text-xs">
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#6B7280]">Contract Type</dt>
                <dd className="font-mono text-[#111827]">LedgerEntry</dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#6B7280]">Concrete Subtype</dt>
                <dd className="font-mono text-[#0F6A52] font-medium">{selected.className()}</dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#6B7280]">Category</dt>
                <dd className="font-mono text-[#111827]">{selected.category}</dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#6B7280]">Posted Date</dt>
                <dd className="font-mono tabular-nums text-[#111827]">{selected.postedDate}</dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#6B7280]">Gross Amount</dt>
                <dd className="font-mono tabular-nums text-[#111827]">{money(selected.grossAmount)}</dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#6B7280]">Tax / Fee</dt>
                <dd className="font-mono tabular-nums text-[#92400E]">{money(selected.calculateFeeOrTax())}</dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#6B7280]">Net Impact</dt>
                <dd className={`font-mono tabular-nums font-semibold ${selected.netImpact() >= 0 ? 'text-[#0F6A52]' : 'text-[#111827]'}`}>
                  {money(selected.netImpact())}
                </dd>
              </div>
            </dl>

            <div className="space-y-2 pt-2 border-t border-[#E2E6EC]">
              <div className="text-xs font-semibold text-[#111827]">Polymorphic Dispatch Trace</div>
              <div className="bg-[#F8FAFB] border border-[#E2E6EC] rounded-md p-3 space-y-1.5 font-mono text-[11px] leading-relaxed text-[#374151]">
                {selected.ruleTrace().map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
