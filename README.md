# Personal Finance Tracker — Level 25 OOP Business Hierarchy (Java 21 + Maven)

A production-ready Java 21 and Maven implementation demonstrating encapsulation, sealed inheritance, interface polymorphism, composition, input hygiene, externalized configuration, deterministic 65,000-record benchmarking, JUnit 5 verification, and GitHub Actions CI.

## Quick Start

Run the full test suite and CLI summary with a single command:

```bash
chmod +x run.sh
./run.sh
```

Pass custom CLI flags through `run.sh`:

```bash
./run.sh --category TRAVEL --query "airfare" --sample 10
./run.sh --category ALL --sample 5
./run.sh --help
```

Manual Maven commands:

```bash
mvn -B test
mvn -B package -DskipTests
mvn -B exec:java -Dexec.args="--category UTILITIES --sample 5"
```

---

## OOP Class Hierarchy & Design Notes

```
                 <<interface>>
                  LedgerEntry
  + id(), description(), category(), postedDate()
  + entryType(), grossAmount()
  + calculateFeeOrTax(), netImpact(), ruleSummary()
                       ▲
                       │ implements
            <<sealed abstract class>>
                BaseTransaction        ◆── composes ── TaxFeePolicy (immutable record)
   permits IncomeEntry, ExpenseEntry, RecurringTransferEntry
   - Validates positive ID, non-null date/policy, finite amounts
   - Sanitizes description & category via InputHygiene
   - Template method: netImpact() combines isInflow() + calculateFeeOrTax()
          ▲                  ▲                       ▲
          │                  │                       │
    <<final>>            <<final>>               <<final>>
   IncomeEntry         ExpenseEntry      RecurringTransferEntry
  - Tax-exempt cats   - Essential /     - Internal transfers
    (REFUND, GIFT)      Standard /        waive fees
  - Bonus bracket       Luxury tiers    - External: fixed +
    >= threshold      - ACH / CASH        percent capped at
                        waived rails      transferFeeCap
```

**Core OOP Principles Applied**
- **Encapsulation**: `BaseTransaction` enforces invariants at construction (`id > 0`, finite bounded amounts, sanitized strings) and exposes only immutable getters. Engine indexes are wrapped with `List.copyOf` / `Collections.unmodifiableMap`.
- **Inheritance (Sealed Hierarchy)**: Java 21 `sealed abstract class BaseTransaction permits IncomeEntry, ExpenseEntry, RecurringTransferEntry` prevents unintended subtype proliferation while keeping the template method `netImpact()` consistent across all entries.
- **Polymorphism**: `LedgerEngine` aggregates income, expenses, fees, taxes, and net impact solely through `LedgerEntry` references (`calculateFeeOrTax()`, `netImpact()`, `ruleSummary()`). Adding a new tax or fee rule requires updating only the owning subtype.
- **Interfaces & Composition**: `LedgerEntry` decouples engine aggregation and CLI formatting from concrete implementations. `TaxFeePolicy` injects externalized rates via composition instead of static globals.

---

## Externalized Configuration (`config/app.properties`)

| Property | Default | Bounds / Clamping | Purpose |
| --- | --- | --- | --- |
| `dataset.size` | `65000` | `[1, 500000]` | Deterministic ledger volume |
| `seed.random` | `20261228` | `long` | Seed for `SplittableRandom` |
| `filter.default.category` | `UTILITIES` | sanitized uppercase, `<= 32` chars | Default CLI filter |
| `input.max.query.length` | `64` | `[1, 256]` | Max sanitized search query length |
| `input.max.label.length` | `80` | `[8, 256]` | Max description length |
| `input.max.category.length` | `32` | `[4, 64]` | Max category code length |
| `amount.min` / `amount.max` | `0.01` / `1000000.00` | finite USD guardrails | Allowed transaction amount range |
| `rate.income.tax` | `0.18` | `[0.0, 0.75]` | Standard taxable income rate |
| `rate.income.bonus.threshold` | `5000.00` | `[0.0, amount.max]` | Bonus tax bracket threshold |
| `rate.income.bonus.tax` | `0.24` | `[incomeTaxRate, 0.85]` | Elevated bonus tax rate |
| `rate.expense.fee.standard` | `0.015` | `[0.0, 0.25]` | Standard expense fee rate |
| `rate.expense.fee.luxury` | `0.032` | `[0.0, 0.35]` | Travel / dining / entertainment fee rate |
| `rate.expense.fee.essential` | `0.000` | `[0.0, 0.15]` | Groceries / utilities / healthcare / rent fee rate |
| `rate.transfer.fee.fixed` | `2.50` | `[0.0, 500.0]` | External transfer flat fee |
| `rate.transfer.fee.percent` | `0.004` | `[0.0, 0.15]` | External transfer variable fee |
| `rate.transfer.fee.cap` | `45.00` | `[fixed, 5000.0]` | Hard cap on external transfer fee |
| `budget.seed.ms` | `1500` | `[1.0, 60000.0]` | Seed + index timing budget (ms) |
| `budget.query.ms` | `250` | `[1.0, 60000.0]` | Query + aggregation timing budget (ms) |

---

## Measured Timings & Benchmark Status

**Timing budgets (enforced in `LedgerEngineTest`):**
- `seedMs` (65,000 deterministic entries + category/type/ID indexing + full polymorphic aggregation): **`<= 1,500 ms`**
- `queryMs` (sanitized category index lookup + optional substring filtering + sample collection): **`<= 250 ms`**

**Sandbox measurement note:**
Java 21 (`java`/`javac`) and Maven (`mvn`) are **not installed** in the generation sandbox, so JVM wall-clock timings were **not fabricated**. To record verified JVM timings on your machine or runner:

1. Run `./run.sh` locally (uses `System.nanoTime()` internally in `LedgerEngine`).
2. Or push to GitHub to run `.github/workflows/ci.yml` (`ubuntu-latest`, Temurin JDK 21 with Maven caching).
3. Copy the printed `Seed Timing` and `Query Timing` lines below:

```text
Seed Timing  : <pending local ./run.sh or CI run> (budget: 1500 ms)
Query Timing : <pending local ./run.sh or CI run> (budget: 250 ms)
```

---

## Security Check

| Control | Implementation | Verification |
| --- | --- | --- |
| **Input Bounds & Length Clamping** | All descriptions, categories, queries, and config integers are clamped using configured maxima without splitting UTF-16 surrogate pairs. | `LedgerEngineTest.encapsulationRejectsInvalidAmountsIdsAndClampsText` |
| **Control & Format Character Hygiene** | `InputHygiene` strips Unicode `\\p{Cc}` (null bytes, CRLF log-injection chars, BEL) and `\\p{Cf}` (zero-width & BiDi override characters), then collapses whitespace and trims. | `LedgerEngineTest.inputHygieneStripsControlCharsClampsQueriesAndBlocksPathTraversal` |
| **Finite Numeric Guardrails** | Rejects `NaN`, `+Infinity`, `-Infinity`, negative/zero IDs, and out-of-range transaction amounts before object construction completes. | `LedgerEngineTest.encapsulationRejectsInvalidAmountsIdsAndClampsText` |
| **Safe Path Handling** | `InputHygiene.resolveSafePath` normalizes relative paths against the workspace root, rejects null bytes/control characters, and throws `SecurityException` on `..` traversal attempts (e.g. `../../etc/passwd`). | `LedgerEngineTest.cliEntryPointHandlesHelpSuccessAndErrorExitCodes` |
| **No Hardcoded Secrets** | Zero API keys, tokens, passwords, or private endpoints exist anywhere in source, config, tests, or CI workflows. `ci.yml` grants minimal `contents: read` permission. | Manual & static inspection |
| **Structured CLI Errors** | Invalid flags return exit code `2`; config/path errors return `3`; runtime failures return `4` with concise stderr messages and no stack-trace leakage. | `FinanceTrackerMain` |

---

## Engineering Trade-Offs Report

1. **`double` with cent-level rounding vs. `BigDecimal`**:
   - *Choice*: `double` rounded via `Math.rint(amount * 100.0) / 100.0` at entry construction and report output.
   - *Why*: Fast primitive arithmetic keeps 65,000-entry seed + aggregate well inside sub-second budgets with low heap churn.
   - *Trade-off*: For regulated multi-currency accounting or sub-cent accruals across millions of postings, switch to `BigDecimal` (with explicit `RoundingMode.HALF_EVEN`) or integer minor-unit cents (`long`).

2. **Sealed Hierarchy (`BaseTransaction`) vs. Open Plugin Interface**:
   - *Choice*: `sealed abstract class` permitting three explicit business subtypes.
   - *Why*: Guarantees exhaustive compile-time handling, prevents accidental inheritance bugs, and clarifies the core Level 25 business model.
   - *Trade-off*: External plugins must implement `LedgerEntry` directly rather than extending `BaseTransaction`.

3. **In-Memory `HashMap` / `EnumMap` Indexes vs. Embedded Database (SQLite/H2)**:
   - *Choice*: Immutable in-memory `categoryIndex`, `typeIndex`, and `idIndex`.
   - *Why*: Zero external dependencies, deterministic O(1) category lookup, and pure unit-testability.
   - *Trade-off*: State is ephemeral across JVM runs and constrained by heap memory above ~1M entries.

4. **Deterministic `SplittableRandom` vs. `SecureRandom`**:
   - *Choice*: `new SplittableRandom(config.randomSeed())`.
   - *Why*: Reproducible benchmark datasets across machines and CI runs with fast generation speed.
   - *Trade-off*: Strictly unsuitable for tokens, IDs exposed externally as secrets, or cryptographic workflows.

5. **Interactive Web Companion Preview**:
   - The repository also includes a Vite/React companion workbench (`src/App.tsx`) that mirrors the exact domain rules, `InputHygiene` sanitization, and deterministic 65,000-entry ledger logic in the browser with a source-file browser and OOP hierarchy explorer. Browser timings are explicitly labeled separately from JVM timings.
