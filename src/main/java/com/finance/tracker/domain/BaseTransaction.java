package com.finance.tracker.domain;

import com.finance.tracker.util.InputHygiene;

import java.time.LocalDate;
import java.util.Objects;

/**
 * Sealed abstract base class enforcing encapsulation, input hygiene, finite-amount validation,
 * and immutable getters across the entire Level 25 transaction hierarchy.
 */
public abstract sealed class BaseTransaction implements LedgerEntry
        permits IncomeEntry, ExpenseEntry, RecurringTransferEntry {

    private final long id;
    private final String description;
    private final String category;
    private final LocalDate postedDate;
    private final double grossAmount;
    private final TaxFeePolicy policy;

    protected BaseTransaction(
            long id,
            String description,
            String category,
            LocalDate postedDate,
            double grossAmount,
            TaxFeePolicy policy
    ) {
        if (id <= 0) {
            throw new IllegalArgumentException("Transaction id must be positive, got: " + id);
        }
        this.policy = Objects.requireNonNull(policy, "policy must not be null");
        this.postedDate = Objects.requireNonNull(postedDate, "postedDate must not be null");
        this.id = id;
        this.description = InputHygiene.sanitizeText(description, policy.maxLabelLength(), "Unnamed Transaction");
        this.category = InputHygiene.sanitizeCategory(category, policy.maxCategoryLength());
        this.grossAmount = InputHygiene.roundCurrency(
                InputHygiene.requireFiniteAmount(grossAmount, policy.minAmount(), policy.maxAmount(), "grossAmount")
        );
    }

    @Override
    public final long id() {
        return id;
    }

    @Override
    public final String description() {
        return description;
    }

    @Override
    public final String category() {
        return category;
    }

    @Override
    public final LocalDate postedDate() {
        return postedDate;
    }

    @Override
    public final double grossAmount() {
        return grossAmount;
    }

    protected final TaxFeePolicy policy() {
        return policy;
    }

    /**
     * Template method combining subtype direction (inflow vs outflow) with polymorphic fee/tax calculation.
     */
    @Override
    public final double netImpact() {
        double feeOrTax = calculateFeeOrTax();
        double raw = isInflow() ? (grossAmount - feeOrTax) : -(grossAmount + feeOrTax);
        return InputHygiene.roundCurrency(raw);
    }

    protected abstract boolean isInflow();

    @Override
    public boolean equals(Object other) {
        if (this == other) {
            return true;
        }
        if (!(other instanceof BaseTransaction that)) {
            return false;
        }
        return id == that.id
                && Double.compare(grossAmount, that.grossAmount) == 0
                && description.equals(that.description)
                && category.equals(that.category)
                && postedDate.equals(that.postedDate)
                && entryType() == that.entryType();
    }

    @Override
    public int hashCode() {
        return Objects.hash(id, description, category, postedDate, grossAmount, entryType());
    }

    @Override
    public String toString() {
        return toSummaryLine();
    }
}
