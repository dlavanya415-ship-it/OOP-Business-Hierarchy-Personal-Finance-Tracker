package com.finance.tracker.engine;

import com.finance.tracker.config.AppConfig;
import com.finance.tracker.domain.EntryType;
import com.finance.tracker.domain.ExpenseEntry;
import com.finance.tracker.domain.IncomeEntry;
import com.finance.tracker.domain.LedgerEntry;
import com.finance.tracker.domain.RecurringTransferEntry;
import com.finance.tracker.domain.TaxFeePolicy;
import com.finance.tracker.util.InputHygiene;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.SplittableRandom;
import java.util.TreeMap;

/**
 * Deterministic Personal Finance Ledger engine providing:
 * - reproducible seeding of polymorphic LedgerEntry instances
 * - category, type, and ID indexing
 * - pure polymorphic aggregation without subtype branching for fee/tax/net totals
 * - sanitized filtering and System.nanoTime() seedMs / queryMs measurements
 */
public final class LedgerEngine {

    private static final String[] INCOME_CATEGORIES = {"SALARY", "CONSULTING", "BONUS", "DIVIDEND", "REFUND"};
    private static final String[] EXPENSE_CATEGORIES = {"GROCERIES", "UTILITIES", "HEALTHCARE", "RENT", "DINING", "TRAVEL", "ENTERTAINMENT", "SOFTWARE"};
    private static final String[] TRANSFER_CATEGORIES = {"SAVINGS", "INVESTMENT", "MORTGAGE", "EMERGENCY_FUND", "UTILITIES"};
    private static final String[] PAYMENT_RAILS = {"CARD", "ACH", "CASH", "WIRE", "DEBIT"};
    private static final String[] CADENCES = {"WEEKLY", "BIWEEKLY", "MONTHLY", "QUARTERLY"};
    private static final String[] INCOME_DESCRIPTIONS = {
            "Biweekly Payroll Deposit",
            "Architecture Advisory Retainer",
            "Quarterly Performance Bonus",
            "Index Fund Dividend Payout",
            "Vendor Billing Refund"
    };
    private static final String[] EXPENSE_DESCRIPTIONS = {
            "Neighborhood Market Groceries",
            "Municipal Electric & Water",
            "Outpatient Clinic Copay",
            "Monthly Apartment Lease",
            "Bistro Team Dinner",
            "Regional Airfare Booking",
            "Concert Ticket Purchase",
            "Annual Cloud IDE License"
    };
    private static final String[] TRANSFER_DESTINATIONS = {
            "SAVINGS_VAULT",
            "BROKERAGE_INDEX",
            "ESCROW_MORTGAGE",
            "EMERGENCY_RESERVE",
            "FAMILY_TRUST_EXT"
    };

    private static final LocalDate BASE_DATE = LocalDate.of(2026, 1, 1);

    private final AppConfig config;
    private List<LedgerEntry> entries = List.of();
    private Map<String, List<LedgerEntry>> categoryIndex = Map.of();
    private Map<EntryType, List<LedgerEntry>> typeIndex = Map.of();
    private Map<Long, LedgerEntry> idIndex = Map.of();
    private double lastSeedMs = 0.0;
    private double lastQueryMs = 0.0;

    // Pre-computed full-ledger polymorphic totals for fast query turnaround.
    private AggregateTotals fullLedgerTotals = AggregateTotals.EMPTY;

    public LedgerEngine(AppConfig config) {
        this.config = Objects.requireNonNull(config, "config must not be null");
    }

    /**
     * Deterministically generates config.datasetSize() polymorphic entries and builds all indexes.
     * Returns elapsed wall time in milliseconds measured via System.nanoTime().
     */
    public double seedDeterministic() {
        long startNs = System.nanoTime();
        int count = config.datasetSize();
        TaxFeePolicy policy = config.taxFeePolicy();
        SplittableRandom rng = new SplittableRandom(config.randomSeed());

        List<LedgerEntry> generated = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            long id = i + 1L;
            LocalDate date = BASE_DATE.plusDays(rng.nextInt(365));
            int roll = rng.nextInt(100);

            if (roll < 22) {
                int idx = rng.nextInt(INCOME_CATEGORIES.length);
                String cat = INCOME_CATEGORIES[idx];
                double amount = switch (cat) {
                    case "SALARY" -> 1_800.0 + rng.nextDouble(4_200.0);
                    case "BONUS" -> 3_000.0 + rng.nextDouble(9_500.0);
                    case "CONSULTING" -> 650.0 + rng.nextDouble(4_500.0);
                    case "DIVIDEND" -> 45.0 + rng.nextDouble(900.0);
                    default -> 20.0 + rng.nextDouble(380.0);
                };
                boolean taxable = !"REFUND".equals(cat);
                boolean bonusEligible = "BONUS".equals(cat) || "CONSULTING".equals(cat);
                generated.add(new IncomeEntry(
                        id,
                        INCOME_DESCRIPTIONS[idx] + " #" + (1000 + rng.nextInt(9000)),
                        cat,
                        date,
                        amount,
                        policy,
                        taxable,
                        bonusEligible
                ));
            } else if (roll < 82) {
                int idx = rng.nextInt(EXPENSE_CATEGORIES.length);
                String cat = EXPENSE_CATEGORIES[idx];
                double amount = switch (cat) {
                    case "RENT" -> 950.0 + rng.nextDouble(1_850.0);
                    case "TRAVEL" -> 140.0 + rng.nextDouble(1_400.0);
                    case "UTILITIES" -> 55.0 + rng.nextDouble(280.0);
                    case "HEALTHCARE" -> 25.0 + rng.nextDouble(650.0);
                    default -> 12.0 + rng.nextDouble(320.0);
                };
                boolean essential = "GROCERIES".equals(cat)
                        || "UTILITIES".equals(cat)
                        || "HEALTHCARE".equals(cat)
                        || "RENT".equals(cat);
                String rail = PAYMENT_RAILS[rng.nextInt(PAYMENT_RAILS.length)];
                generated.add(new ExpenseEntry(
                        id,
                        EXPENSE_DESCRIPTIONS[idx] + " #" + (100 + rng.nextInt(900)),
                        cat,
                        date,
                        amount,
                        policy,
                        essential,
                        rail
                ));
            } else {
                int idx = rng.nextInt(TRANSFER_CATEGORIES.length);
                String cat = TRANSFER_CATEGORIES[idx];
                String destination = TRANSFER_DESTINATIONS[idx];
                boolean internal = idx == 0 || idx == 3;
                double amount = 150.0 + rng.nextDouble(4_850.0);
                String cadence = CADENCES[rng.nextInt(CADENCES.length)];
                generated.add(new RecurringTransferEntry(
                        id,
                        "Auto Transfer to " + destination,
                        cat,
                        date,
                        amount,
                        policy,
                        cadence,
                        destination,
                        internal
                ));
            }
        }

        indexEntries(generated);
        this.lastSeedMs = (System.nanoTime() - startNs) / 1_000_000.0;
        return this.lastSeedMs;
    }

    /**
     * Indexes a caller-supplied list of LedgerEntry instances (used by unit and edge-case tests).
     */
    public double seedFrom(List<LedgerEntry> customEntries) {
        Objects.requireNonNull(customEntries, "customEntries must not be null");
        long startNs = System.nanoTime();
        indexEntries(new ArrayList<>(customEntries));
        this.lastSeedMs = (System.nanoTime() - startNs) / 1_000_000.0;
        return this.lastSeedMs;
    }

    private void indexEntries(List<LedgerEntry> source) {
        Map<String, List<LedgerEntry>> byCategoryMutable = new HashMap<>();
        EnumMap<EntryType, List<LedgerEntry>> byTypeMutable = new EnumMap<>(EntryType.class);
        Map<Long, LedgerEntry> byIdMutable = new HashMap<>(Math.max(16, (int) (source.size() / 0.75f) + 1));

        for (EntryType type : EntryType.values()) {
            byTypeMutable.put(type, new ArrayList<>());
        }

        for (LedgerEntry entry : source) {
            Objects.requireNonNull(entry, "Ledger entry must not be null");
            if (byIdMutable.putIfAbsent(entry.id(), entry) != null) {
                throw new IllegalArgumentException("Duplicate transaction id detected: " + entry.id());
            }
            byCategoryMutable.computeIfAbsent(entry.category(), k -> new ArrayList<>()).add(entry);
            byTypeMutable.get(entry.entryType()).add(entry);
        }

        Map<String, List<LedgerEntry>> immutableCategoryIndex = new LinkedHashMap<>();
        for (Map.Entry<String, List<LedgerEntry>> e : byCategoryMutable.entrySet()) {
            immutableCategoryIndex.put(e.getKey(), List.copyOf(e.getValue()));
        }

        EnumMap<EntryType, List<LedgerEntry>> immutableTypeIndex = new EnumMap<>(EntryType.class);
        for (Map.Entry<EntryType, List<LedgerEntry>> e : byTypeMutable.entrySet()) {
            immutableTypeIndex.put(e.getKey(), List.copyOf(e.getValue()));
        }

        this.entries = List.copyOf(source);
        this.categoryIndex = Collections.unmodifiableMap(immutableCategoryIndex);
        this.typeIndex = Collections.unmodifiableMap(immutableTypeIndex);
        this.idIndex = Collections.unmodifiableMap(byIdMutable);
        this.fullLedgerTotals = aggregatePolymorphic(this.entries);
    }

    /**
     * Filters entries by sanitized category (or "ALL") and sanitized case-insensitive search query,
     * computing polymorphic totals and recording queryMs via System.nanoTime().
     */
    public LedgerSummary query(String rawCategory, String rawSearchQuery, int sampleLimit) {
        long startNs = System.nanoTime();
        int clampedSampleLimit = Math.max(0, Math.min(sampleLimit, 50));

        String rawCatNormalized = rawCategory == null || rawCategory.isBlank()
                ? config.defaultFilterCategory()
                : rawCategory;
        String categoryFilter = InputHygiene.sanitizeCategory(rawCatNormalized, config.taxFeePolicy().maxCategoryLength());
        String sanitizedQuery = InputHygiene.sanitizeQuery(rawSearchQuery, config.maxQueryLength());
        String needle = sanitizedQuery.toLowerCase(Locale.ROOT);

        List<LedgerEntry> candidatePool = "ALL".equals(categoryFilter)
                ? entries
                : categoryIndex.getOrDefault(categoryFilter, List.of());

        double filteredGross = 0.0;
        double filteredFeesAndTax = 0.0;
        double filteredNetImpact = 0.0;
        int matchedCount = 0;
        List<LedgerEntry> samples = new ArrayList<>(Math.min(clampedSampleLimit, candidatePool.size()));

        for (LedgerEntry entry : candidatePool) {
            if (!needle.isEmpty()) {
                boolean matchDesc = entry.description().toLowerCase(Locale.ROOT).contains(needle);
                boolean matchCat = entry.category().toLowerCase(Locale.ROOT).contains(needle);
                boolean matchRule = entry.ruleSummary().toLowerCase(Locale.ROOT).contains(needle);
                if (!matchDesc && !matchCat && !matchRule) {
                    continue;
                }
            }
            matchedCount++;
            filteredGross += entry.grossAmount();
            filteredFeesAndTax += entry.calculateFeeOrTax();
            filteredNetImpact += entry.netImpact();
            if (samples.size() < clampedSampleLimit) {
                samples.add(entry);
            }
        }

        double elapsedMs = (System.nanoTime() - startNs) / 1_000_000.0;
        this.lastQueryMs = elapsedMs;

        return new LedgerSummary(
                entries.size(),
                matchedCount,
                categoryFilter,
                sanitizedQuery,
                InputHygiene.roundCurrency(fullLedgerTotals.grossIncome),
                InputHygiene.roundCurrency(fullLedgerTotals.incomeTax),
                InputHygiene.roundCurrency(fullLedgerTotals.grossExpense),
                InputHygiene.roundCurrency(fullLedgerTotals.expenseFees),
                InputHygiene.roundCurrency(fullLedgerTotals.transferPrincipal),
                InputHygiene.roundCurrency(fullLedgerTotals.transferFees),
                InputHygiene.roundCurrency(fullLedgerTotals.totalFeesAndTax),
                InputHygiene.roundCurrency(fullLedgerTotals.netBalance),
                InputHygiene.roundCurrency(filteredGross),
                InputHygiene.roundCurrency(filteredFeesAndTax),
                InputHygiene.roundCurrency(filteredNetImpact),
                fullLedgerTotals.typeCounts,
                fullLedgerTotals.categoryNetTotals,
                lastSeedMs,
                elapsedMs,
                config.seedBudgetMs(),
                config.queryBudgetMs(),
                List.copyOf(samples)
        );
    }

    public LedgerSummary query(String rawCategory, String rawSearchQuery) {
        return query(rawCategory, rawSearchQuery, 5);
    }

    private AggregateTotals aggregatePolymorphic(List<LedgerEntry> list) {
        double grossIncome = 0.0;
        double incomeTax = 0.0;
        double grossExpense = 0.0;
        double expenseFees = 0.0;
        double transferPrincipal = 0.0;
        double transferFees = 0.0;
        double totalFeesAndTax = 0.0;
        double netBalance = 0.0;

        EnumMap<EntryType, Integer> counts = new EnumMap<>(EntryType.class);
        for (EntryType t : EntryType.values()) {
            counts.put(t, 0);
        }
        Map<String, Double> categoryNets = new TreeMap<>();

        // Core tax/fee/net calculations dispatch polymorphically through the LedgerEntry interface.
        for (LedgerEntry entry : list) {
            double gross = entry.grossAmount();
            double feeOrTax = entry.calculateFeeOrTax();
            double net = entry.netImpact();

            totalFeesAndTax += feeOrTax;
            netBalance += net;
            categoryNets.merge(entry.category(), net, Double::sum);

            EntryType type = entry.entryType();
            counts.put(type, counts.get(type) + 1);
            switch (type) {
                case INCOME -> {
                    grossIncome += gross;
                    incomeTax += feeOrTax;
                }
                case EXPENSE -> {
                    grossExpense += gross;
                    expenseFees += feeOrTax;
                }
                case RECURRING_TRANSFER -> {
                    transferPrincipal += gross;
                    transferFees += feeOrTax;
                }
            }
        }

        Map<String, Double> roundedCategories = new LinkedHashMap<>();
        for (Map.Entry<String, Double> e : categoryNets.entrySet()) {
            roundedCategories.put(e.getKey(), InputHygiene.roundCurrency(e.getValue()));
        }

        return new AggregateTotals(
                grossIncome,
                incomeTax,
                grossExpense,
                expenseFees,
                transferPrincipal,
                transferFees,
                totalFeesAndTax,
                netBalance,
                Collections.unmodifiableMap(counts),
                Collections.unmodifiableMap(roundedCategories)
        );
    }

    public AppConfig config() {
        return config;
    }

    public List<LedgerEntry> entries() {
        return entries;
    }

    public Optional<LedgerEntry> findById(long id) {
        return Optional.ofNullable(idIndex.get(id));
    }

    public List<LedgerEntry> entriesForCategory(String rawCategory) {
        String sanitized = InputHygiene.sanitizeCategory(rawCategory, config.taxFeePolicy().maxCategoryLength());
        return categoryIndex.getOrDefault(sanitized, List.of());
    }

    public List<LedgerEntry> entriesForType(EntryType type) {
        return typeIndex.getOrDefault(type, List.of());
    }

    public double lastSeedMs() {
        return lastSeedMs;
    }

    public double lastQueryMs() {
        return lastQueryMs;
    }

    private record AggregateTotals(
            double grossIncome,
            double incomeTax,
            double grossExpense,
            double expenseFees,
            double transferPrincipal,
            double transferFees,
            double totalFeesAndTax,
            double netBalance,
            Map<EntryType, Integer> typeCounts,
            Map<String, Double> categoryNetTotals
    ) {
        static final AggregateTotals EMPTY = new AggregateTotals(
                0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0,
                Map.of(
                        EntryType.INCOME, 0,
                        EntryType.EXPENSE, 0,
                        EntryType.RECURRING_TRANSFER, 0
                ),
                Map.of()
        );
    }
}
