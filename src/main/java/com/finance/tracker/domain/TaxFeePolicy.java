package com.finance.tracker.domain;

import com.finance.tracker.util.InputHygiene;

/**
 * Immutable tax, fee, and boundary policy injected into transactions via composition.
 * Rates are externalized in config/app.properties and clamped on construction.
 */
public record TaxFeePolicy(
        double minAmount,
        double maxAmount,
        int maxLabelLength,
        int maxCategoryLength,
        double incomeTaxRate,
        double bonusThreshold,
        double bonusTaxRate,
        double expenseStandardFeeRate,
        double expenseLuxuryFeeRate,
        double expenseEssentialFeeRate,
        double transferFixedFee,
        double transferPercentFee,
        double transferFeeCap
) {
    public TaxFeePolicy {
        minAmount = InputHygiene.clampFiniteAmount(minAmount, 0.01, 1000.0, "minAmount");
        maxAmount = InputHygiene.clampFiniteAmount(maxAmount, minAmount, 100_000_000.0, "maxAmount");
        maxLabelLength = Math.max(8, Math.min(maxLabelLength, 256));
        maxCategoryLength = Math.max(4, Math.min(maxCategoryLength, 64));
        incomeTaxRate = InputHygiene.clampRate(incomeTaxRate, 0.0, 0.75, "incomeTaxRate");
        bonusThreshold = InputHygiene.clampFiniteAmount(bonusThreshold, 0.0, maxAmount, "bonusThreshold");
        bonusTaxRate = InputHygiene.clampRate(bonusTaxRate, incomeTaxRate, 0.85, "bonusTaxRate");
        expenseStandardFeeRate = InputHygiene.clampRate(expenseStandardFeeRate, 0.0, 0.25, "expenseStandardFeeRate");
        expenseLuxuryFeeRate = InputHygiene.clampRate(expenseLuxuryFeeRate, 0.0, 0.35, "expenseLuxuryFeeRate");
        expenseEssentialFeeRate = InputHygiene.clampRate(expenseEssentialFeeRate, 0.0, 0.15, "expenseEssentialFeeRate");
        transferFixedFee = InputHygiene.clampFiniteAmount(transferFixedFee, 0.0, 500.0, "transferFixedFee");
        transferPercentFee = InputHygiene.clampRate(transferPercentFee, 0.0, 0.15, "transferPercentFee");
        transferFeeCap = InputHygiene.clampFiniteAmount(transferFeeCap, transferFixedFee, 5000.0, "transferFeeCap");
    }

    public static TaxFeePolicy defaults() {
        return new TaxFeePolicy(
                0.01,
                1_000_000.00,
                80,
                32,
                0.18,
                5_000.00,
                0.24,
                0.015,
                0.032,
                0.0,
                2.50,
                0.004,
                45.00
        );
    }
}
