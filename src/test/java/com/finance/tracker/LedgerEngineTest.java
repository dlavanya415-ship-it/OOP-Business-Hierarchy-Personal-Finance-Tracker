package com.finance.tracker;

import com.finance.tracker.config.AppConfig;
import com.finance.tracker.domain.EntryType;
import com.finance.tracker.domain.ExpenseEntry;
import com.finance.tracker.domain.IncomeEntry;
import com.finance.tracker.domain.LedgerEntry;
import com.finance.tracker.domain.RecurringTransferEntry;
import com.finance.tracker.domain.TaxFeePolicy;
import com.finance.tracker.engine.LedgerEngine;
import com.finance.tracker.engine.LedgerSummary;
import com.finance.tracker.util.InputHygiene;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Comprehensive JUnit 5 verification covering encapsulation, polymorphism, input hygiene,
 * externalized config loading, determinism, edge cases, CLI exit codes, and timing budgets.
 */
class LedgerEngineTest {

    private static final LocalDate SAMPLE_DATE = LocalDate.of(2026, 6, 15);
    private static final TaxFeePolicy POLICY = TaxFeePolicy.defaults();

    @Test
    void polymorphismDispatchesDistinctTaxAndFeeRulesThroughInterface() {
        List<LedgerEntry> entries = List.of(
                new IncomeEntry(1L, "Regular Salary", "SALARY", SAMPLE_DATE, 4_000.00, POLICY, true, false),
                new IncomeEntry(2L, "Annual Bonus", "BONUS", SAMPLE_DATE, 6_000.00, POLICY, true, true),
                new IncomeEntry(3L, "Merchant Refund", "REFUND", SAMPLE_DATE, 200.00, POLICY, true, false),
                new ExpenseEntry(4L, "Electric Bill", "UTILITIES", SAMPLE_DATE, 100.00, POLICY, true, "CARD"),
                new ExpenseEntry(5L, "Airport Lounge", "TRAVEL", SAMPLE_DATE, 500.00, POLICY, false, "CARD"),
                new ExpenseEntry(6L, "Coffee Shop", "DINING", SAMPLE_DATE, 50.00, POLICY, false, "ACH"),
                new ExpenseEntry(7L, "IDE Renewal", "SOFTWARE", SAMPLE_DATE, 200.00, POLICY, false, "CARD"),
                new RecurringTransferEntry(8L, "Vault Save", "SAVINGS", SAMPLE_DATE, 1_000.00, POLICY, "MONTHLY", "SAVINGS_VAULT", true),
                new RecurringTransferEntry(9L, "External Trust", "INVESTMENT", SAMPLE_DATE, 1_000.00, POLICY, "MONTHLY", "TRUST_EXT", false),
                new RecurringTransferEntry(10L, "Large Wire", "INVESTMENT", SAMPLE_DATE, 20_000.00, POLICY, "QUARTERLY", "TRUST_EXT", false)
        );

        // Income rules
        assertEquals(720.00, entries.get(0).calculateFeeOrTax(), 0.001);
        assertEquals(3_280.00, entries.get(0).netImpact(), 0.001);

        assertEquals(1_440.00, entries.get(1).calculateFeeOrTax(), 0.001);
        assertEquals(4_560.00, entries.get(1).netImpact(), 0.001);

        assertEquals(0.00, entries.get(2).calculateFeeOrTax(), 0.001);
        assertEquals(200.00, entries.get(2).netImpact(), 0.001);

        // Expense rules
        assertEquals(0.00, entries.get(3).calculateFeeOrTax(), 0.001); // essential
        assertEquals(16.00, entries.get(4).calculateFeeOrTax(), 0.001); // luxury 3.2%
        assertEquals(0.00, entries.get(5).calculateFeeOrTax(), 0.001); // ACH waived
        assertEquals(3.00, entries.get(6).calculateFeeOrTax(), 0.001); // standard 1.5%
        assertEquals(-203.00, entries.get(6).netImpact(), 0.001);

        // Transfer rules
        assertEquals(0.00, entries.get(7).calculateFeeOrTax(), 0.001); // internal waived
        assertEquals(6.50, entries.get(8).calculateFeeOrTax(), 0.001); // $2.50 + 0.4% of $1,000
        assertEquals(45.00, entries.get(9).calculateFeeOrTax(), 0.001); // capped at $45.00
    }

    @Test
    void encapsulationRejectsInvalidAmountsIdsAndClampsText() {
        assertThrows(IllegalArgumentException.class, () ->
                new IncomeEntry(0L, "Bad Id", "SALARY", SAMPLE_DATE, 100.0, POLICY, true, false));
        assertThrows(IllegalArgumentException.class, () ->
                new IncomeEntry(1L, "NaN Amount", "SALARY", SAMPLE_DATE, Double.NaN, POLICY, true, false));
        assertThrows(IllegalArgumentException.class, () ->
                new ExpenseEntry(2L, "Inf Amount", "UTILITIES", SAMPLE_DATE, Double.POSITIVE_INFINITY, POLICY, true, "CARD"));
        assertThrows(IllegalArgumentException.class, () ->
                new ExpenseEntry(3L, "Negative Amount", "UTILITIES", SAMPLE_DATE, -50.0, POLICY, true, "CARD"));

        String dirty = "\u0000\u0007  Monthly\r\n\tInvoice\u200B  " + "X".repeat(120);
        ExpenseEntry sanitized = new ExpenseEntry(10L, dirty, "  ut!li ties\n ", SAMPLE_DATE, 42.50, POLICY, true, "card");

        assertFalse(sanitized.description().contains("\u0000"));
        assertFalse(sanitized.description().contains("\u200B"));
        assertFalse(sanitized.description().contains("\n"));
        assertTrue(sanitized.description().length() <= POLICY.maxLabelLength());
        assertEquals("UT_LI_TIES", sanitized.category());

        LedgerEngine engine = new LedgerEngine(AppConfig.builtInDefaults());
        engine.seedFrom(List.of(sanitized));
        assertThrows(UnsupportedOperationException.class, () -> engine.entries().add(sanitized));
    }

    @Test
    void inputHygieneStripsControlCharsClampsQueriesAndBlocksPathTraversal() {
        assertEquals("hello world", InputHygiene.sanitizeQuery("\u0000  hello\t\n\u200Bworld \u0007", 64));
        assertEquals(12, InputHygiene.sanitizeQuery("a".repeat(80), 12).length());
        assertEquals("GENERAL", InputHygiene.sanitizeCategory("\u0000\u0001   ", 32));
        assertThrows(IllegalArgumentException.class, () ->
                InputHygiene.requireFiniteAmount(Double.NEGATIVE_INFINITY, 0.01, 100.0, "amount"));

        Path base = Path.of("").toAbsolutePath().normalize();
        assertThrows(SecurityException.class, () -> InputHygiene.resolveSafePath(base, "../../etc/passwd"));
        assertThrows(IllegalArgumentException.class, () -> InputHygiene.resolveSafePath(base, "config/app.properties\0.txt"));
        assertTrue(InputHygiene.resolveSafePath(base, "config/app.properties").startsWith(base));
    }

    @Test
    void appConfigLoadsPropertiesAndClampsOutOfRangeValues(@TempDir Path tempDir) throws IOException {
        Path cfgFile = tempDir.resolve("custom.properties");
        Files.writeString(cfgFile, """
                dataset.size=9999999
                filter.default.category=dining!!
                input.max.query.length=512
                rate.income.tax=0.99
                budget.seed.ms=1200
                budget.query.ms=200
                """);

        AppConfig cfg = AppConfig.loadFromPath(tempDir, "custom.properties");
        assertEquals(500_000, cfg.datasetSize());
        assertEquals("DINING", cfg.defaultFilterCategory());
        assertEquals(256, cfg.maxQueryLength());
        assertEquals(0.75, cfg.taxFeePolicy().incomeTaxRate(), 0.001);
        assertEquals(1200.0, cfg.seedBudgetMs(), 0.001);
        assertEquals(200.0, cfg.queryBudgetMs(), 0.001);
    }

    @Test
    void deterministicSeedingProducesIdenticalLedgerAcrossRuns() {
        Properties props = new Properties();
        props.setProperty("dataset.size", "2000");
        props.setProperty("seed.random", "424242");
        AppConfig cfg = AppConfig.fromProperties(props, null);

        LedgerEngine a = new LedgerEngine(cfg);
        LedgerEngine b = new LedgerEngine(cfg);
        a.seedDeterministic();
        b.seedDeterministic();

        LedgerSummary sumA = a.query("ALL", "", 5);
        LedgerSummary sumB = b.query("ALL", "", 5);

        assertEquals(sumA.totalEntries(), sumB.totalEntries());
        assertEquals(sumA.netBalance(), sumB.netBalance(), 0.001);
        assertEquals(sumA.totalFeesAndTax(), sumB.totalFeesAndTax(), 0.001);
        assertEquals(sumA.typeCounts(), sumB.typeCounts());
    }

    @Test
    void edgeCasesEmptyLedgerUnknownCategoryAndDuplicateIds() {
        LedgerEngine engine = new LedgerEngine(AppConfig.builtInDefaults());
        engine.seedFrom(List.of());

        LedgerSummary emptySummary = engine.query("UTILITIES", "electric", 5);
        assertEquals(0, emptySummary.totalEntries());
        assertEquals(0, emptySummary.matchedEntries());
        assertEquals(0.0, emptySummary.netBalance(), 0.001);

        LedgerEntry e1 = new ExpenseEntry(1L, "Rent Payment", "RENT", SAMPLE_DATE, 1_500.0, POLICY, true, "ACH");
        LedgerEntry e2 = new ExpenseEntry(1L, "Duplicate Id", "RENT", SAMPLE_DATE, 50.0, POLICY, true, "ACH");
        assertThrows(IllegalArgumentException.class, () -> engine.seedFrom(List.of(e1, e2)));

        engine.seedFrom(List.of(e1));
        assertEquals(0, engine.query("NONEXISTENT_CATEGORY", "", 5).matchedEntries());
        assertEquals(1, engine.query("all", "rent", 5).matchedEntries());
        assertEquals(1, engine.entriesForType(EntryType.EXPENSE).size());
    }

    @Test
    void sixtyFiveThousandDatasetMeetsConfiguredTimingBudgets() throws IOException {
        AppConfig cfg = AppConfig.loadDefault();
        assertEquals(65_000, cfg.datasetSize());

        LedgerEngine engine = new LedgerEngine(cfg);
        double seedMs = engine.seedDeterministic();
        LedgerSummary summary = engine.query(cfg.defaultFilterCategory(), "", 5);

        assertEquals(65_000, summary.totalEntries());
        assertTrue(summary.matchedEntries() > 0, "Expected matches for default category " + cfg.defaultFilterCategory());
        assertTrue(Double.isFinite(summary.netBalance()));
        assertTrue(Double.isFinite(summary.totalFeesAndTax()));
        assertTrue(seedMs <= cfg.seedBudgetMs(),
                () -> String.format("seedMs=%.3f exceeded budget=%.1f", seedMs, cfg.seedBudgetMs()));
        assertTrue(summary.queryMs() <= cfg.queryBudgetMs(),
                () -> String.format("queryMs=%.3f exceeded budget=%.1f", summary.queryMs(), cfg.queryBudgetMs()));
    }

    @Test
    void cliEntryPointHandlesHelpSuccessAndErrorExitCodes() {
        assertEquals(0, FinanceTrackerMain.run(new String[]{"--help"}));
        assertEquals(2, FinanceTrackerMain.run(new String[]{"--unknown-flag"}));
        assertEquals(2, FinanceTrackerMain.run(new String[]{"--sample", "999"}));
        assertEquals(3, FinanceTrackerMain.run(new String[]{"--config", "../../etc/passwd"}));
        assertEquals(0, FinanceTrackerMain.run(new String[]{"--category", "UTILITIES", "--sample", "3"}));
    }
}
