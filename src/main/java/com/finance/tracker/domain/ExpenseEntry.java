package com.finance.tracker.domain;

import com.finance.tracker.util.InputHygiene;

import java.time.LocalDate;
import java.util.Locale;
import java.util.Set;

/**
 * Polymorphic outflow entry applying category-tier (essential, standard, luxury)
 * and payment-rail fee waivers.
 */
public final class ExpenseEntry extends BaseTransaction {

    private static final Set<String> ESSENTIAL_CATEGORIES = Set.of("GROCERIES", "UTILITIES", "HEALTHCARE", "RENT");
    private static final Set<String> LUXURY_CATEGORIES = Set.of("TRAVEL", "DINING", "ENTERTAINMENT");
    private static final Set<String> ZERO_FEE_RAILS = Set.of("CASH", "ACH");

    private final boolean essential;
    private final String paymentRail;

    public ExpenseEntry(
            long id,
            String description,
            String category,
            LocalDate postedDate,
            double grossAmount,
            TaxFeePolicy policy,
            boolean essential,
            String paymentRail
    ) {
        super(id, description, category, postedDate, grossAmount, policy);
        this.essential = essential;
        this.paymentRail = InputHygiene.sanitizeCategory(paymentRail, 16);
    }

    public boolean essential() {
        return essential || ESSENTIAL_CATEGORIES.contains(category());
    }

    public String paymentRail() {
        return paymentRail;
    }

    @Override
    public EntryType entryType() {
        return EntryType.EXPENSE;
    }

    @Override
    protected boolean isInflow() {
        return false;
    }

    @Override
    public double calculateFeeOrTax() {
        double rate = effectiveFeeRate();
        return InputHygiene.roundCurrency(grossAmount() * rate);
    }

    public double effectiveFeeRate() {
        if (ZERO_FEE_RAILS.contains(paymentRail)) {
            return 0.0;
        }
        if (essential || ESSENTIAL_CATEGORIES.contains(category())) {
            return policy().expenseEssentialFeeRate();
        }
        if (LUXURY_CATEGORIES.contains(category())) {
            return policy().expenseLuxuryFeeRate();
        }
        return policy().expenseStandardFeeRate();
    }

    @Override
    public String ruleSummary() {
        if (ZERO_FEE_RAILS.contains(paymentRail)) {
            return "rail waived (" + paymentRail + ")";
        }
        if (essential || ESSENTIAL_CATEGORIES.contains(category())) {
            return String.format(Locale.ROOT, "essential fee %.1f%%", policy().expenseEssentialFeeRate() * 100.0);
        }
        if (LUXURY_CATEGORIES.contains(category())) {
            return String.format(Locale.ROOT, "luxury fee %.1f%% (%s)", policy().expenseLuxuryFeeRate() * 100.0, paymentRail);
        }
        return String.format(Locale.ROOT, "standard fee %.1f%% (%s)", policy().expenseStandardFeeRate() * 100.0, paymentRail);
    }
}
