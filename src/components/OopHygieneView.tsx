import { useState } from 'react';
import {
  type AppConfigValues,
} from '../ledger/domain';
import {
  checkSafeRelativePath,
  countStrippedControlChars,
  requireFiniteAmount,
  sanitizeCategory,
  sanitizeQuery,
  visualizeControlChars,
} from '../ledger/hygiene';

interface OopHygieneViewProps {
  config: AppConfigValues;
  onInspectFile: (path: string) => void;
}

interface HierarchyNode {
  id: string;
  stereotype: string;
  name: string;
  file: string;
  role: string;
  pillars: string[];
  methods: string[];
  invariants: string[];
}

const HIERARCHY_NODES: HierarchyNode[] = [
  {
    id: 'LedgerEntry',
    stereotype: 'interface',
    name: 'LedgerEntry',
    file: 'src/main/java/com/finance/tracker/domain/LedgerEntry.java',
    role: 'Defines the polymorphic ledger contract consumed by LedgerEngine and FinanceTrackerMain without subtype coupling.',
    pillars: ['Interface Abstraction', 'Polymorphism'],
    methods: [
      'long id()',
      'String description()',
      'String category()',
      'LocalDate postedDate()',
      'EntryType entryType()',
      'double grossAmount()',
      'double calculateFeeOrTax()',
      'double netImpact()',
      'String ruleSummary()',
    ],
    invariants: ['calculateFeeOrTax() is finite and non-negative', 'netImpact() encodes inflow/outflow sign consistently'],
  },
  {
    id: 'BaseTransaction',
    stereotype: 'sealed abstract class',
    name: 'BaseTransaction',
    file: 'src/main/java/com/finance/tracker/domain/BaseTransaction.java',
    role: 'Permits only IncomeEntry, ExpenseEntry, and RecurringTransferEntry. Centralizes validation, hygiene, immutability, and the template netImpact() method.',
    pillars: ['Encapsulation', 'Sealed Inheritance', 'Template Method'],
    methods: [
      'public final long id()',
      'public final String description()',
      'public final String category()',
      'public final double netImpact()',
      'protected abstract boolean isInflow()',
      'protected final TaxFeePolicy policy()',
    ],
    invariants: ['Rejects id <= 0, null date/policy, NaN/Infinity, out-of-range amount', 'Sanitizes description & category on construction'],
  },
  {
    id: 'TaxFeePolicy',
    stereotype: 'record',
    name: 'TaxFeePolicy',
    file: 'src/main/java/com/finance/tracker/domain/TaxFeePolicy.java',
    role: 'Immutable configuration value object injected via composition so tax and fee rules remain externalized in config/app.properties.',
    pillars: ['Composition', 'Immutability'],
    methods: [
      'double incomeTaxRate()',
      'double bonusThreshold()',
      'double bonusTaxRate()',
      'double expenseStandardFeeRate()',
      'double expenseLuxuryFeeRate()',
      'double transferFeeCap()',
    ],
    invariants: ['Clamps rates to safe finite intervals', 'Enforces bonusTaxRate >= incomeTaxRate and transferFeeCap >= fixedFee'],
  },
  {
    id: 'IncomeEntry',
    stereotype: 'final class',
    name: 'IncomeEntry',
    file: 'src/main/java/com/finance/tracker/domain/IncomeEntry.java',
    role: 'Models positive inflows with category tax exemptions (REFUND, GIFT, REIMBURSEMENT) and elevated bonus-bracket tax above bonusThreshold.',
    pillars: ['Inheritance', 'Polymorphism'],
    methods: [
      'boolean taxable()',
      'boolean bonusEligible()',
      'double effectiveTaxRate()',
      'double calculateFeeOrTax()',
      'String ruleSummary()',
    ],
    invariants: ['isInflow() == true', 'netImpact = grossAmount - tax'],
  },
  {
    id: 'ExpenseEntry',
    stereotype: 'final class',
    name: 'ExpenseEntry',
    file: 'src/main/java/com/finance/tracker/domain/ExpenseEntry.java',
    role: 'Models outflows with essential, standard, and luxury category fee tiers plus ACH/CASH rail fee waivers.',
    pillars: ['Inheritance', 'Polymorphism'],
    methods: [
      'boolean essential()',
      'String paymentRail()',
      'double effectiveFeeRate()',
      'double calculateFeeOrTax()',
      'String ruleSummary()',
    ],
    invariants: ['isInflow() == false', 'netImpact = -(grossAmount + fee)'],
  },
  {
    id: 'RecurringTransferEntry',
    stereotype: 'final class',
    name: 'RecurringTransferEntry',
    file: 'src/main/java/com/finance/tracker/domain/RecurringTransferEntry.java',
    role: 'Models scheduled transfers. Internal transfers waive fees; external transfers apply fixed + percentage fee capped at transferFeeCap.',
    pillars: ['Inheritance', 'Polymorphism'],
    methods: [
      'String cadence()',
      'String destinationAccount()',
      'boolean internalTransfer()',
      'double calculateFeeOrTax()',
      'String ruleSummary()',
    ],
    invariants: ['isInflow() == false', 'Allowed cadences: WEEKLY, BIWEEKLY, MONTHLY, QUARTERLY'],
  },
];

const SECURITY_CHECKS = [
  {
    control: 'Input Bounds & Length Clamping',
    detail: 'All queries, labels, categories, and numeric config properties are clamped to configured ceilings without splitting UTF-16 surrogate pairs.',
    test: 'encapsulationRejectsInvalidAmountsIdsAndClampsText',
  },
  {
    control: 'Control & Format Character Stripping',
    detail: 'Removes Unicode Cc (null bytes, CRLF, BEL) and Cf (zero-width, BiDi overrides), collapses whitespace runs, and trims.',
    test: 'inputHygieneStripsControlCharsClampsQueriesAndBlocksPathTraversal',
  },
  {
    control: 'Finite Numeric Guardrails',
    detail: 'Blocks NaN, +Infinity, -Infinity, non-positive IDs, and out-of-range monetary amounts before transaction instantiation.',
    test: 'encapsulationRejectsInvalidAmountsIdsAndClampsText',
  },
  {
    control: 'Path Traversal Defense',
    detail: 'Normalizes relative paths against workspace root and throws SecurityException on .. escapes or null bytes.',
    test: 'cliEntryPointHandlesHelpSuccessAndErrorExitCodes',
  },
  {
    control: 'No Hardcoded Secrets',
    detail: 'Zero tokens, API keys, passwords, or private endpoints exist in source, config, tests, or CI workflows.',
    test: 'Static review + minimal CI contents:read',
  },
];

const TRADE_OFFS = [
  {
    topic: 'double (rounded) vs BigDecimal',
    choice: 'Primitive double with cent rounding at boundaries',
    tradeOff: 'Sub-second 65k-entry performance with low GC pressure; multi-currency or regulated ledgers should adopt BigDecimal or integer minor units.',
  },
  {
    topic: 'Sealed BaseTransaction vs Open Plugins',
    choice: 'Java 21 sealed abstract class permitting 3 subtypes',
    tradeOff: 'Compile-time exhaustiveness and clear Level 25 hierarchy; third-party plugins must implement LedgerEntry directly.',
  },
  {
    topic: 'In-Memory Indexes vs Embedded DB',
    choice: 'Immutable HashMap / EnumMap indexes',
    tradeOff: 'Zero runtime dependencies and deterministic O(1) category lookup; state is ephemeral and heap-bounded past ~1M rows.',
  },
  {
    topic: 'SplittableRandom vs SecureRandom',
    choice: 'Deterministic SplittableRandom seeded from app.properties',
    tradeOff: 'Bit-for-bit reproducible benchmarks across local runs and CI; never intended for cryptographic tokens or secrets.',
  },
];

export function OopHygieneView({ config, onInspectFile }: OopHygieneViewProps) {
  const [selectedId, setSelectedId] = useState<string>('BaseTransaction');
  const [rawInput, setRawInput] = useState<string>('\u0000  Monthly\r\n\tUtilities\u200B  #42 ');
  const [rawAmount, setRawAmount] = useState<string>('245.50');
  const [rawPath, setRawPath] = useState<string>('config/app.properties');

  const selectedNode = HIERARCHY_NODES.find((n) => n.id === selectedId) ?? HIERARCHY_NODES[0];

  const sanitizedQ = sanitizeQuery(rawInput, config.maxQueryLength);
  const sanitizedCat = sanitizeCategory(rawInput, config.policy.maxCategoryLength);
  const stripped = countStrippedControlChars(rawInput);

  let amountVerdict: { ok: boolean; message: string };
  try {
    const parsed = rawAmount.trim() === '' ? NaN : Number(rawAmount);
    const valid = requireFiniteAmount(parsed, config.policy.minAmount, config.policy.maxAmount, 'grossAmount');
    amountVerdict = { ok: true, message: `Accepted finite amount: $${valid.toFixed(2)}` };
  } catch (err) {
    amountVerdict = { ok: false, message: err instanceof Error ? err.message : 'Invalid amount' };
  }

  const pathVerdict = checkSafeRelativePath('/workspace/finance-tracker', rawPath);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">
          OOP Hierarchy &amp; Input Hygiene
        </h1>
        <p className="text-sm text-[#4B5563] mt-1 max-w-3xl">
          Explore the sealed Java 21 class hierarchy, test live sanitization and path-traversal defenses,
          and review the security check and engineering trade-offs documented in <span className="font-mono">README.md</span>.
        </p>
      </div>

      {/* Interactive OOP Class Diagram */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-[#E2E6EC] rounded-lg p-6 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-[#111827]">Class Hierarchy Map</h2>
            <p className="text-xs text-[#6B7280] mt-0.5">Select any type to inspect its invariants, methods, and source file.</p>
          </div>

          <div className="space-y-4">
            {/* Level 1: Interface */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setSelectedId('LedgerEntry')}
                className={`w-full max-w-xs p-3.5 text-left rounded-md border transition-colors cursor-pointer ${
                  selectedId === 'LedgerEntry'
                    ? 'border-[#0F6A52] bg-[#ECFDF5]/60'
                    : 'border-[#D1D5DB] bg-[#F8FAFB] hover:border-[#9CA3AF]'
                }`}
              >
                <div className="text-[11px] font-mono text-[#6B7280]">&laquo;interface&raquo;</div>
                <div className="text-sm font-semibold font-mono text-[#111827] mt-0.5">LedgerEntry</div>
                <div className="text-[11px] text-[#4B5563] mt-1">Polymorphic ledger contract</div>
              </button>
            </div>

            <div className="flex flex-col items-center">
              <div className="w-px h-5 bg-[#94A3B8]" />
              <div className="text-[11px] font-mono text-[#6B7280] -my-0.5 bg-white px-1.5">implements</div>
              <div className="w-px h-4 bg-[#94A3B8]" />
            </div>

            {/* Level 2: Sealed Abstract + Composition */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <div className="sm:col-span-7">
                <button
                  type="button"
                  onClick={() => setSelectedId('BaseTransaction')}
                  className={`w-full p-3.5 text-left rounded-md border transition-colors cursor-pointer ${
                    selectedId === 'BaseTransaction'
                      ? 'border-[#0F6A52] bg-[#ECFDF5]/60'
                      : 'border-[#D1D5DB] bg-[#F8FAFB] hover:border-[#9CA3AF]'
                  }`}
                >
                  <div className="text-[11px] font-mono text-[#6B7280]">&laquo;sealed abstract class&raquo;</div>
                  <div className="text-sm font-semibold font-mono text-[#111827] mt-0.5">BaseTransaction</div>
                  <div className="text-[11px] text-[#4B5563] mt-1">Validated fields · immutable getters · netImpact()</div>
                </button>
              </div>
              <div className="hidden sm:flex sm:col-span-1 justify-center items-center">
                <div className="w-full h-px bg-[#94A3B8]" />
              </div>
              <div className="sm:col-span-4">
                <button
                  type="button"
                  onClick={() => setSelectedId('TaxFeePolicy')}
                  className={`w-full p-3.5 text-left rounded-md border transition-colors cursor-pointer ${
                    selectedId === 'TaxFeePolicy'
                      ? 'border-[#0F6A52] bg-[#ECFDF5]/60'
                      : 'border-[#D1D5DB] bg-white hover:border-[#9CA3AF]'
                  }`}
                >
                  <div className="text-[11px] font-mono text-[#6B7280]">&laquo;record&raquo; composed</div>
                  <div className="text-sm font-semibold font-mono text-[#111827] mt-0.5">TaxFeePolicy</div>
                  <div className="text-[11px] text-[#4B5563] mt-1">Externalized rates</div>
                </button>
              </div>
            </div>

            <div className="flex flex-col items-center">
              <div className="w-px h-4 bg-[#94A3B8]" />
              <div className="text-[11px] font-mono text-[#6B7280] bg-white px-1.5">permits (Java 21 sealed)</div>
              <div className="w-2/3 h-px bg-[#94A3B8] mt-1.5" />
            </div>

            {/* Level 3: Concrete Final Subtypes */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(['IncomeEntry', 'ExpenseEntry', 'RecurringTransferEntry'] as const).map((id) => {
                const label = id === 'IncomeEntry'
                  ? 'Exempt & bonus tax'
                  : id === 'ExpenseEntry'
                    ? 'Tier & rail waivers'
                    : 'Internal free / capped';
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSelectedId(id)}
                    className={`p-3.5 text-left rounded-md border transition-colors cursor-pointer ${
                      selectedId === id
                        ? 'border-[#0F6A52] bg-[#ECFDF5]/60'
                        : 'border-[#D1D5DB] bg-white hover:border-[#9CA3AF]'
                    }`}
                  >
                    <div className="text-[11px] font-mono text-[#6B7280]">&laquo;final class&raquo;</div>
                    <div className="text-xs font-semibold font-mono text-[#111827] mt-0.5 break-words">{id}</div>
                    <div className="text-[11px] text-[#4B5563] mt-1">{label}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Selected Node Details */}
        <aside className="lg:col-span-5 bg-white border border-[#E2E6EC] rounded-lg p-6 space-y-4">
          <div className="space-y-1">
            <div className="text-xs font-mono text-[#6B7280]">&laquo;{selectedNode.stereotype}&raquo;</div>
            <h2 className="text-lg font-semibold font-mono text-[#111827]">{selectedNode.name}</h2>
            <p className="text-xs text-[#4B5563] leading-relaxed">{selectedNode.role}</p>
          </div>

          <div className="text-xs text-[#0F6A52] font-medium">
            {selectedNode.pillars.join(' · ')}
          </div>

          <div className="space-y-2 pt-2 border-t border-[#E2E6EC]">
            <div className="text-xs font-semibold text-[#111827]">Key Contract Members</div>
            <ul className="space-y-1 font-mono text-[11px] text-[#374151] bg-[#F8FAFB] border border-[#E2E6EC] rounded-md p-3">
              {selectedNode.methods.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="text-xs font-semibold text-[#111827]">Encapsulated Invariants</div>
            <ul className="space-y-1 text-xs text-[#4B5563] list-disc pl-4">
              {selectedNode.invariants.map((inv) => (
                <li key={inv}>{inv}</li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={() => onInspectFile(selectedNode.file)}
            className="w-full py-2 px-4 text-xs font-medium text-[#111827] border border-[#D1D5DB] hover:bg-[#F8FAFB] rounded-md transition-colors cursor-pointer"
          >
            Open {selectedNode.name}.java
          </button>
        </aside>
      </section>

      {/* Interactive Input Hygiene Lab */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[#111827]">Interactive Input Hygiene Tester</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Live browser mirror of <span className="font-mono">InputHygiene.java</span>. Test control characters, oversized strings, non-finite numbers, and traversal paths.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Text & Category Sanitizer */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#111827]">1. Text &amp; Category Sanitizer</div>
            <textarea
              rows={2}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              className="w-full p-2.5 text-xs font-mono border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6A52]/25 focus:border-[#0F6A52]"
            />
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setRawInput('\u0000\u0007  Salary\r\n\u200BDeposit  ')}
                className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] rounded hover:bg-[#F8FAFB] cursor-pointer"
              >
                Control chars
              </button>
              <button
                type="button"
                onClick={() => setRawInput('A'.repeat(110))}
                className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] rounded hover:bg-[#F8FAFB] cursor-pointer"
              >
                110-char overflow
              </button>
              <button
                type="button"
                onClick={() => setRawInput('  ut!li ties\n\t ')}
                className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] rounded hover:bg-[#F8FAFB] cursor-pointer"
              >
                Dirty category
              </button>
            </div>
            <div className="p-3 bg-[#F8FAFB] border border-[#E2E6EC] rounded-md text-[11px] font-mono space-y-1">
              <div className="text-[#6B7280] break-all">Raw: {visualizeControlChars(rawInput)}</div>
              <div className="text-[#0F6A52] break-all">Query: &quot;{sanitizedQ}&quot; ({sanitizedQ.length}/{config.maxQueryLength})</div>
              <div className="text-[#111827] break-all">Category: {sanitizedCat}</div>
              <div className="text-[#92400E]">Stripped control/format chars: {stripped}</div>
            </div>
          </div>

          {/* Finite Amount Guard */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#111827]">2. Finite Amount Guard</div>
            <input
              type="text"
              value={rawAmount}
              onChange={(e) => setRawAmount(e.target.value)}
              className="w-full p-2.5 text-xs font-mono border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6A52]/25 focus:border-[#0F6A52]"
            />
            <div className="flex flex-wrap gap-1.5">
              {['245.50', 'NaN', 'Infinity', '-10.00', '9999999'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRawAmount(preset)}
                  className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] rounded hover:bg-[#F8FAFB] font-mono cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
            <div
              className={`p-3 border rounded-md text-[11px] font-mono ${
                amountVerdict.ok
                  ? 'bg-[#ECFDF5]/60 border-[#A7F3D0] text-[#065F46]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              }`}
            >
              {amountVerdict.ok ? 'PASS — ' : 'REJECTED — '}
              {amountVerdict.message}
            </div>
          </div>

          {/* Safe Path Guard */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#111827]">3. Safe Path Traversal Guard</div>
            <input
              type="text"
              value={rawPath}
              onChange={(e) => setRawPath(e.target.value)}
              className="w-full p-2.5 text-xs font-mono border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6A52]/25 focus:border-[#0F6A52]"
            />
            <div className="flex flex-wrap gap-1.5">
              {['config/app.properties', '../../etc/passwd', 'config/app.properties\u0000.txt', '/etc/shadow'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRawPath(preset)}
                  className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] rounded hover:bg-[#F8FAFB] font-mono cursor-pointer"
                >
                  {preset.includes('\u0000') ? 'null-byte' : preset}
                </button>
              ))}
            </div>
            <div
              className={`p-3 border rounded-md text-[11px] font-mono break-all ${
                pathVerdict.allowed
                  ? 'bg-[#ECFDF5]/60 border-[#A7F3D0] text-[#065F46]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              }`}
            >
              {pathVerdict.allowed ? 'ALLOWED — ' : 'BLOCKED — '}
              {pathVerdict.reason}
              {pathVerdict.resolved ? ` (${pathVerdict.resolved})` : ''}
            </div>
          </div>
        </div>
      </section>

      {/* Security Check & Trade-offs Report */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E2E6EC] rounded-lg p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#111827]">Security Check</h2>
          <div className="divide-y divide-[#F0F2F5]">
            {SECURITY_CHECKS.map((item) => (
              <div key={item.control} className="py-3 first:pt-0 last:pb-0 space-y-1">
                <div className="text-xs font-semibold text-[#111827]">{item.control}</div>
                <p className="text-xs text-[#4B5563] leading-relaxed">{item.detail}</p>
                <div className="text-[11px] font-mono text-[#0F6A52]">Verified by: {item.test}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-[#E2E6EC] rounded-lg p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#111827]">Engineering Trade-Offs</h2>
          <div className="divide-y divide-[#F0F2F5]">
            {TRADE_OFFS.map((item) => (
              <div key={item.topic} className="py-3 first:pt-0 last:pb-0 space-y-1">
                <div className="text-xs font-semibold text-[#111827]">{item.topic}</div>
                <div className="text-[11px] font-mono text-[#0F6A52]">Choice: {item.choice}</div>
                <p className="text-xs text-[#4B5563] leading-relaxed">{item.tradeOff}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
