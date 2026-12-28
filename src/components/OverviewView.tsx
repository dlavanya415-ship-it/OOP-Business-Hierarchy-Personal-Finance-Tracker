import { useState } from 'react';
import { RotateCcw, Copy, Check, ArrowRight } from 'lucide-react';
import { type AppConfigValues, DEFAULT_CONFIG } from '../ledger/domain';
import { type LedgerSummarySnapshot, formatCliReport } from '../ledger/engine';

interface OverviewViewProps {
  config: AppConfigValues;
  summary: LedgerSummarySnapshot;
  onApplyConfig: (next: AppConfigValues) => void;
  onOpenExplorer: (category: string) => void;
  onOpenFiles: () => void;
}

function money(val: number): string {
  const sign = val < 0 ? '-' : '';
  return `${sign}$${Math.abs(val).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function OverviewView({
  config,
  summary,
  onApplyConfig,
  onOpenExplorer,
  onOpenFiles,
}: OverviewViewProps) {
  const [draft, setDraft] = useState<AppConfigValues>(config);
  const [copiedCli, setCopiedCli] = useState(false);

  const seedPct = Math.min(100, (summary.seedMs / Math.max(1, summary.seedBudgetMs)) * 100);
  const queryPct = Math.min(100, (summary.queryMs / Math.max(1, summary.queryBudgetMs)) * 100);
  const seedPass = summary.seedMs <= summary.seedBudgetMs;
  const queryPass = summary.queryMs <= summary.queryBudgetMs;

  const maxAbsCat = Math.max(
    1,
    ...summary.categories.map((c) => Math.abs(c.net)),
  );

  const cliText = formatCliReport(summary);

  const handleCopyCli = async () => {
    try {
      await navigator.clipboard.writeText(cliText);
      setCopiedCli(true);
      setTimeout(() => setCopiedCli(false), 1600);
    } catch {
      // Clipboard blocked in some headless iframes
    }
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    onApplyConfig({
      ...draft,
      datasetSize: Math.max(100, Math.min(150000, Math.round(draft.datasetSize || 65000))),
      maxQueryLength: Math.max(4, Math.min(256, Math.round(draft.maxQueryLength || 64))),
      seedBudgetMs: Math.max(10, Math.min(60000, draft.seedBudgetMs || 1500)),
      queryBudgetMs: Math.max(5, Math.min(60000, draft.queryBudgetMs || 250)),
    });
  };

  const handleReset = () => {
    setDraft(DEFAULT_CONFIG);
    onApplyConfig(DEFAULT_CONFIG);
  };

  return (
    <div className="space-y-8">
      {/* Intro Heading + Honest Sandbox Note */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111827] text-balance">
            Personal Finance Tracker
          </h1>
          <p className="text-sm leading-relaxed text-[#4B5563]">
            Level 25 Java 21 and Maven OOP business hierarchy with deterministic seeding, input hygiene,
            polymorphic tax and fee dispatch, JUnit 5 verification, and GitHub Actions CI.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B7280] shrink-0">
          <span>Java 21</span>
          <span aria-hidden="true">·</span>
          <span>Maven</span>
          <span aria-hidden="true">·</span>
          <span>JUnit 5</span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onOpenFiles}
            className="text-[#0F6A52] font-medium hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Inspect repository files
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4-Column Financial KPI Strip (single-level surface, hairline dividers) */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E6EC]">
        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-[#6B7280]">Ledger Net Balance</div>
          <div
            className={`font-mono text-2xl font-semibold tabular-nums tracking-tight ${
              summary.netBalance >= 0 ? 'text-[#0F6A52]' : 'text-[#991B1B]'
            }`}
          >
            {money(summary.netBalance)}
          </div>
          <div className="text-xs text-[#6B7280] font-mono tabular-nums">
            {summary.totalEntries.toLocaleString()} entries · Tax &amp; fees {money(summary.totalFeesAndTax)}
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-[#6B7280]">Gross Income</div>
          <div className="font-mono text-2xl font-semibold tabular-nums tracking-tight text-[#111827]">
            {money(summary.totalGrossIncome)}
          </div>
          <div className="text-xs text-[#6B7280] font-mono tabular-nums">
            {summary.typeCounts.INCOME.toLocaleString()} entries · Tax {money(summary.totalIncomeTax)}
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-[#6B7280]">Gross Expenses</div>
          <div className="font-mono text-2xl font-semibold tabular-nums tracking-tight text-[#111827]">
            {money(summary.totalGrossExpense)}
          </div>
          <div className="text-xs text-[#6B7280] font-mono tabular-nums">
            {summary.typeCounts.EXPENSE.toLocaleString()} entries · Fees {money(summary.totalExpenseFees)}
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-[#6B7280]">Recurring Transfers</div>
          <div className="font-mono text-2xl font-semibold tabular-nums tracking-tight text-[#111827]">
            {money(summary.totalTransferPrincipal)}
          </div>
          <div className="text-xs text-[#6B7280] font-mono tabular-nums">
            {summary.typeCounts.RECURRING_TRANSFER.toLocaleString()} entries · Fees {money(summary.totalTransferFees)}
          </div>
        </div>
      </section>

      {/* Timing Budgets + Category Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Category Net Totals */}
        <section className="lg:col-span-7 bg-white border border-[#E2E6EC] rounded-lg p-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">Category Net Impact</h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Polymorphic totals across {summary.categories.length} indexed categories. Click any row to filter.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenExplorer('ALL')}
              className="text-xs font-medium text-[#0F6A52] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open full ledger
            </button>
          </div>

          <div className="divide-y divide-[#F0F2F5]">
            {summary.categories.map((cat) => {
              const widthPct = Math.max(2, (Math.abs(cat.net) / maxAbsCat) * 100);
              const positive = cat.net >= 0;
              return (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() => onOpenExplorer(cat.category)}
                  className="w-full py-2.5 grid grid-cols-12 items-center gap-3 text-left hover:bg-[#F8FAFB] transition-colors cursor-pointer rounded px-1 -mx-1"
                >
                  <div className="col-span-4 sm:col-span-3 flex flex-col min-w-0">
                    <span className="text-xs font-medium text-[#111827] truncate font-mono">
                      {cat.category}
                    </span>
                    <span className="text-[11px] text-[#6B7280] tabular-nums">
                      {cat.count.toLocaleString()} rows
                    </span>
                  </div>
                  <div className="col-span-4 sm:col-span-6 h-2 bg-[#EEF1F4] rounded-sm overflow-hidden">
                    <div
                      className={`h-full rounded-sm transition-transform origin-left ${
                        positive ? 'bg-[#0F6A52]' : 'bg-[#64748B]'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <div
                    className={`col-span-4 sm:col-span-3 text-right font-mono text-xs font-medium tabular-nums ${
                      positive ? 'text-[#0F6A52]' : 'text-[#374151]'
                    }`}
                  >
                    {money(cat.net)}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Timing Budgets & Config Tuning */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-[#E2E6EC] rounded-lg p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#111827]">Timing Budgets</h2>
              <p className="text-xs text-[#6B7280]">
                Live readings below come from the browser JavaScript mirror engine using{' '}
                <span className="font-mono">performance.now()</span>. Verified JVM timings are pending a local{' '}
                <span className="font-mono">./run.sh</span> or GitHub Actions CI run.
              </p>
            </div>

            <div className="space-y-4 pt-1">
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[#111827]">Seed &amp; Index (Browser JS)</span>
                  <span className={`font-mono tabular-nums font-medium ${seedPass ? 'text-[#0F6A52]' : 'text-[#991B1B]'}`}>
                    {summary.seedMs.toFixed(2)} ms / {summary.seedBudgetMs.toFixed(0)} ms · {seedPass ? 'Within budget' : 'Exceeded'}
                  </span>
                </div>
                <div className="h-2 bg-[#EEF1F4] rounded-sm overflow-hidden">
                  <div
                    className={`h-full rounded-sm ${seedPass ? 'bg-[#0F6A52]' : 'bg-[#B91C1C]'}`}
                    style={{ width: `${Math.max(2, seedPct)}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[#111827]">Filter &amp; Aggregate (Browser JS)</span>
                  <span className={`font-mono tabular-nums font-medium ${queryPass ? 'text-[#0F6A52]' : 'text-[#991B1B]'}`}>
                    {summary.queryMs.toFixed(2)} ms / {summary.queryBudgetMs.toFixed(0)} ms · {queryPass ? 'Within budget' : 'Exceeded'}
                  </span>
                </div>
                <div className="h-2 bg-[#EEF1F4] rounded-sm overflow-hidden">
                  <div
                    className={`h-full rounded-sm ${queryPass ? 'bg-[#0F6A52]' : 'bg-[#B91C1C]'}`}
                    style={{ width: `${Math.max(2, queryPct)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#E2E6EC] text-xs text-[#4B5563] flex items-center justify-between gap-2">
              <span>JVM Status (System.nanoTime)</span>
              <span className="font-mono text-[#92400E]">Pending ./run.sh or CI</span>
            </div>
          </section>

          <section className="bg-white border border-[#E2E6EC] rounded-lg p-6">
            <form onSubmit={handleApply} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#111827]">Config Parameters</h2>
                  <p className="text-xs text-[#6B7280] font-mono mt-0.5">config/app.properties</p>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs text-[#4B5563] hover:text-[#111827] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="text-[#4B5563]">Dataset Size</span>
                  <input
                    type="number"
                    min={100}
                    max={150000}
                    step={500}
                    value={draft.datasetSize}
                    onChange={(e) => setDraft({ ...draft, datasetSize: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 font-mono tabular-nums text-xs border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6A52]/25 focus:border-[#0F6A52]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="text-[#4B5563]">Default Category</span>
                  <select
                    value={draft.defaultFilterCategory}
                    onChange={(e) => setDraft({ ...draft, defaultFilterCategory: e.target.value })}
                    className="w-full px-2.5 py-1.5 font-mono text-xs border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6A52]/25 focus:border-[#0F6A52]"
                  >
                    <option value="ALL">ALL</option>
                    {summary.allCategoryNames.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="text-[#4B5563]">Income Tax Rate (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={75}
                    step={0.5}
                    value={Number((draft.policy.incomeTaxRate * 100).toFixed(2))}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        policy: { ...draft.policy, incomeTaxRate: Math.max(0, Math.min(0.75, Number(e.target.value) / 100)) },
                      })
                    }
                    className="w-full px-2.5 py-1.5 font-mono tabular-nums text-xs border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6A52]/25 focus:border-[#0F6A52]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="text-[#4B5563]">Luxury Fee Rate (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={35}
                    step={0.2}
                    value={Number((draft.policy.expenseLuxuryFeeRate * 100).toFixed(2))}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        policy: {
                          ...draft.policy,
                          expenseLuxuryFeeRate: Math.max(0, Math.min(0.35, Number(e.target.value) / 100)),
                        },
                      })
                    }
                    className="w-full px-2.5 py-1.5 font-mono tabular-nums text-xs border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6A52]/25 focus:border-[#0F6A52]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="text-[#4B5563]">Transfer Cap ($)</span>
                  <input
                    type="number"
                    min={2.5}
                    max={500}
                    step={2.5}
                    value={draft.policy.transferFeeCap}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        policy: { ...draft.policy, transferFeeCap: Math.max(2.5, Math.min(500, Number(e.target.value))) },
                      })
                    }
                    className="w-full px-2.5 py-1.5 font-mono tabular-nums text-xs border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6A52]/25 focus:border-[#0F6A52]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="text-[#4B5563]">Max Query Length</span>
                  <input
                    type="number"
                    min={4}
                    max={256}
                    step={1}
                    value={draft.maxQueryLength}
                    onChange={(e) => setDraft({ ...draft, maxQueryLength: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 font-mono tabular-nums text-xs border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6A52]/25 focus:border-[#0F6A52]"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="w-full py-2 px-4 text-xs font-medium text-white bg-[#111827] hover:bg-[#1F2937] rounded-md transition-colors cursor-pointer"
              >
                Apply &amp; Re-Seed Ledger
              </button>
            </form>
          </section>
        </div>
      </div>

      {/* CLI Summary Preview */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E6EC] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#111827]">CLI Summary Output Preview</h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Formatted mirror of <span className="font-mono">FinanceTrackerMain</span> stdout for category{' '}
              <span className="font-mono">{summary.filterCategory}</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyCli}
            className="px-3 py-1.5 text-xs font-medium text-[#111827] border border-[#D1D5DB] hover:bg-[#F8FAFB] rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedCli ? <Check className="w-3.5 h-3.5 text-[#0F6A52]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCli ? 'Copied' : 'Copy Output'}
          </button>
        </div>
        <pre className="p-6 text-xs leading-relaxed font-mono text-[#E5E7EB] bg-[#111827] overflow-x-auto tabular-nums">
          {cliText}
        </pre>
      </section>
    </div>
  );
}
