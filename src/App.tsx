import { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import { type AppConfigValues, DEFAULT_CONFIG, type EntryType } from './ledger/domain';
import { BrowserLedgerEngine } from './ledger/engine';
import { OverviewView } from './components/OverviewView';
import { LedgerExplorerView } from './components/LedgerExplorerView';
import { OopHygieneView } from './components/OopHygieneView';
import { SourceFilesView } from './components/SourceFilesView';

type ActiveTab = 'overview' | 'explorer' | 'oop' | 'files';

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'explorer', label: 'Ledger Explorer' },
  { id: 'oop', label: 'OOP & Hygiene' },
  { id: 'files', label: 'Source Files' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [config, setConfig] = useState<AppConfigValues>(DEFAULT_CONFIG);
  const [seedNonce, setSeedNonce] = useState<number>(0);

  const [category, setCategory] = useState<string>(DEFAULT_CONFIG.defaultFilterCategory);
  const [entryType, setEntryType] = useState<'ALL' | EntryType>('ALL');
  const [rawQuery, setRawQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [activeFilePath, setActiveFilePath] = useState<string>(
    'src/main/java/com/finance/tracker/domain/LedgerEntry.java',
  );

  // Deterministically seed and index the ledger engine whenever config or Run Benchmark changes.
  const engine = useMemo(() => {
    const next = new BrowserLedgerEngine(config);
    next.seedDeterministic();
    return next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, seedNonce]);

  const queryResult = useMemo(() => {
    return engine.query(category, entryType, rawQuery, page, 25);
  }, [engine, category, entryType, rawQuery, page]);

  const handleRunBenchmark = () => {
    setSeedNonce((n) => n + 1);
    setPage(1);
  };

  const handleApplyConfig = (next: AppConfigValues) => {
    setConfig(next);
    setCategory(next.defaultFilterCategory);
    setPage(1);
  };

  const handleOpenExplorer = (cat: string) => {
    setCategory(cat);
    setEntryType('ALL');
    setRawQuery('');
    setPage(1);
    setActiveTab('explorer');
  };

  const handleInspectFile = (path: string) => {
    setActiveFilePath(path);
    setActiveTab('files');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#111827]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-[#E2E6EC]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="text-base sm:text-lg font-semibold tracking-tight text-[#111827] whitespace-nowrap shrink-0 cursor-pointer"
          >
            LedgerHierarchy
          </button>

          {/* Zone 2: 4 Single-line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#0F6A52] text-[#111827]'
                      : 'border-transparent text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <button
            type="button"
            onClick={handleRunBenchmark}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0F6A52] hover:bg-[#0B5340] rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Run Benchmark
          </button>
        </div>

        {/* Mobile Nav Row */}
        <nav className="md:hidden flex items-center gap-4 px-4 pb-2.5 overflow-x-auto text-xs font-medium border-t border-[#F0F2F5] pt-2">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap shrink-0 pb-0.5 border-b-2 cursor-pointer ${
                  active ? 'border-[#0F6A52] text-[#111827]' : 'border-transparent text-[#6B7280]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-8">
        {activeTab === 'overview' && (
          <OverviewView
            config={config}
            summary={queryResult.summary}
            onApplyConfig={handleApplyConfig}
            onOpenExplorer={handleOpenExplorer}
            onOpenFiles={() => setActiveTab('files')}
          />
        )}

        {activeTab === 'explorer' && (
          <LedgerExplorerView
            category={category}
            entryType={entryType}
            rawQuery={rawQuery}
            maxQueryLength={config.maxQueryLength}
            page={page}
            totalPages={queryResult.totalPages}
            rows={queryResult.pageRows}
            summary={queryResult.summary}
            onCategoryChange={(cat) => {
              setCategory(cat);
              setPage(1);
            }}
            onTypeChange={(t) => {
              setEntryType(t);
              setPage(1);
            }}
            onQueryChange={(q) => {
              setRawQuery(q);
              setPage(1);
            }}
            onPageChange={(p) => setPage(p)}
          />
        )}

        {activeTab === 'oop' && (
          <OopHygieneView config={config} onInspectFile={handleInspectFile} />
        )}

        {activeTab === 'files' && (
          <SourceFilesView activePath={activeFilePath} onSelectPath={setActiveFilePath} />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E2E6EC] bg-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#6B7280]">
          <span>Personal Finance Tracker · Java 21 &amp; Maven OOP Business Hierarchy</span>
          <span>Browser preview mirrors Java logic · JVM timings pending local ./run.sh or CI</span>
        </div>
      </footer>
    </div>
  );
}
