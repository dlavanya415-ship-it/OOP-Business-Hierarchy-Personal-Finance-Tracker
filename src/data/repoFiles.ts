import pomXml from '../../pom.xml?raw';
import appProperties from '../../config/app.properties?raw';
import entryTypeJava from '../main/java/com/finance/tracker/domain/EntryType.java?raw';
import taxFeePolicyJava from '../main/java/com/finance/tracker/domain/TaxFeePolicy.java?raw';
import ledgerEntryJava from '../main/java/com/finance/tracker/domain/LedgerEntry.java?raw';
import baseTransactionJava from '../main/java/com/finance/tracker/domain/BaseTransaction.java?raw';
import incomeEntryJava from '../main/java/com/finance/tracker/domain/IncomeEntry.java?raw';
import expenseEntryJava from '../main/java/com/finance/tracker/domain/ExpenseEntry.java?raw';
import recurringTransferJava from '../main/java/com/finance/tracker/domain/RecurringTransferEntry.java?raw';
import inputHygieneJava from '../main/java/com/finance/tracker/util/InputHygiene.java?raw';
import appConfigJava from '../main/java/com/finance/tracker/config/AppConfig.java?raw';
import ledgerSummaryJava from '../main/java/com/finance/tracker/engine/LedgerSummary.java?raw';
import ledgerEngineJava from '../main/java/com/finance/tracker/engine/LedgerEngine.java?raw';
import mainJava from '../main/java/com/finance/tracker/FinanceTrackerMain.java?raw';
import testJava from '../test/java/com/finance/tracker/LedgerEngineTest.java?raw';
import ciYml from '../../.github/workflows/ci.yml?raw';
import runSh from '../../run.sh?raw';
import gitignore from '../../.gitignore?raw';
import readmeMd from '../../README.md?raw';

export interface RepoFile {
  path: string;
  group: 'Build & Config' | 'Domain Hierarchy' | 'Engine & CLI' | 'Tests & CI' | 'Documentation';
  language: string;
  summary: string;
  content: string;
}

export const REPO_FILES: RepoFile[] = [
  {
    path: 'pom.xml',
    group: 'Build & Config',
    language: 'xml',
    summary: 'Maven build configured for Java 21, -Xlint:all, JUnit 5.10.2, jar manifest, and exec plugin.',
    content: pomXml,
  },
  {
    path: 'config/app.properties',
    group: 'Build & Config',
    language: 'properties',
    summary: 'Externalized dataset size (65,000), filter category, query bounds, tax/fee rates, and timing budgets.',
    content: appProperties,
  },
  {
    path: 'run.sh',
    group: 'Build & Config',
    language: 'bash',
    summary: 'One-command script validating Java 21 + Maven, running JUnit 5 tests, and launching the CLI.',
    content: runSh,
  },
  {
    path: '.gitignore',
    group: 'Build & Config',
    language: 'text',
    summary: 'Excludes Maven target/, compiled classes, IDE files, and Node/Vite artifacts.',
    content: gitignore,
  },
  {
    path: 'src/main/java/com/finance/tracker/domain/LedgerEntry.java',
    group: 'Domain Hierarchy',
    language: 'java',
    summary: 'Core polymorphic interface exposing immutable getters, calculateFeeOrTax(), netImpact(), and ruleSummary().',
    content: ledgerEntryJava,
  },
  {
    path: 'src/main/java/com/finance/tracker/domain/BaseTransaction.java',
    group: 'Domain Hierarchy',
    language: 'java',
    summary: 'Sealed abstract base class enforcing input hygiene, finite amounts, and template method netImpact().',
    content: baseTransactionJava,
  },
  {
    path: 'src/main/java/com/finance/tracker/domain/IncomeEntry.java',
    group: 'Domain Hierarchy',
    language: 'java',
    summary: 'Final inflow subtype applying exempt categories, standard tax, and bonus-bracket threshold rules.',
    content: incomeEntryJava,
  },
  {
    path: 'src/main/java/com/finance/tracker/domain/ExpenseEntry.java',
    group: 'Domain Hierarchy',
    language: 'java',
    summary: 'Final outflow subtype applying essential, standard, luxury fee tiers, and ACH/CASH waivers.',
    content: expenseEntryJava,
  },
  {
    path: 'src/main/java/com/finance/tracker/domain/RecurringTransferEntry.java',
    group: 'Domain Hierarchy',
    language: 'java',
    summary: 'Final scheduled outflow subtype waiving internal transfers and capping external transfer fees.',
    content: recurringTransferJava,
  },
  {
    path: 'src/main/java/com/finance/tracker/domain/EntryType.java',
    group: 'Domain Hierarchy',
    language: 'java',
    summary: 'Enum classifying INCOME, EXPENSE, and RECURRING_TRANSFER entries.',
    content: entryTypeJava,
  },
  {
    path: 'src/main/java/com/finance/tracker/domain/TaxFeePolicy.java',
    group: 'Domain Hierarchy',
    language: 'java',
    summary: 'Immutable record carrying externalized tax/fee rates injected into transactions via composition.',
    content: taxFeePolicyJava,
  },
  {
    path: 'src/main/java/com/finance/tracker/util/InputHygiene.java',
    group: 'Engine & CLI',
    language: 'java',
    summary: 'Control/format-character stripping, length clamping, finiteness checks, and safe path traversal guard.',
    content: inputHygieneJava,
  },
  {
    path: 'src/main/java/com/finance/tracker/config/AppConfig.java',
    group: 'Engine & CLI',
    language: 'java',
    summary: 'Immutable loader for config/app.properties with defensive clamping and safe path resolution.',
    content: appConfigJava,
  },
  {
    path: 'src/main/java/com/finance/tracker/engine/LedgerSummary.java',
    group: 'Engine & CLI',
    language: 'java',
    summary: 'Immutable summary record holding aggregates, timings, budget checks, and CLI report formatter.',
    content: ledgerSummaryJava,
  },
  {
    path: 'src/main/java/com/finance/tracker/engine/LedgerEngine.java',
    group: 'Engine & CLI',
    language: 'java',
    summary: 'Deterministic 65,000-entry seeder, multi-index store, polymorphic aggregator, and nanoTime profiler.',
    content: ledgerEngineJava,
  },
  {
    path: 'src/main/java/com/finance/tracker/FinanceTrackerMain.java',
    group: 'Engine & CLI',
    language: 'java',
    summary: 'Structured CLI entry point supporting --config, --category, --query, --sample, and exit codes 0/2/3/4.',
    content: mainJava,
  },
  {
    path: 'src/test/java/com/finance/tracker/LedgerEngineTest.java',
    group: 'Tests & CI',
    language: 'java',
    summary: 'JUnit 5 suite testing polymorphism, encapsulation, hygiene, config clamping, determinism, edge cases, and timing budgets.',
    content: testJava,
  },
  {
    path: '.github/workflows/ci.yml',
    group: 'Tests & CI',
    language: 'yaml',
    summary: 'GitHub Actions workflow running Maven test & CLI check on every push with Temurin JDK 21 and Maven caching.',
    content: ciYml,
  },
  {
    path: 'README.md',
    group: 'Documentation',
    language: 'markdown',
    summary: 'OOP class hierarchy notes, config table, honest timing status, security check, and trade-offs report.',
    content: readmeMd,
  },
];
