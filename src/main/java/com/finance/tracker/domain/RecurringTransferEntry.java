package com.finance.tracker.domain;

import com.finance.tracker.util.InputHygiene;

import java.time.LocalDate;
import java.util.Locale;
import java.util.Set;

/**
 * Polymorphic scheduled outflow entry modeling internal fee-waived transfers
 * and external transfers subject to fixed + percentage fee with a hard cap.
 */
public final class RecurringTransferEntry extends BaseTransaction {

    private static final Set<String> ALLOWED_CADENCES = Set.of("WEEKLY", "BIWEEKLY", "MONTHLY", "QUARTERLY");

    private final String cadence;
    private final String destinationAccount;
    private final boolean internalTransfer;

    public RecurringTransferEntry(
            long id,
            String description,
            String category,
            LocalDate postedDate,
            double grossAmount,
            TaxFeePolicy policy,
            String cadence,
            String destinationAccount,
            boolean internalTransfer
    ) {
        super(id, description, category, postedDate, grossAmount, policy);
        String sanitizedCadence = InputHygiene.sanitizeCategory(cadence, 16);
        this.cadence = ALLOWED_CADENCES.contains(sanitizedCadence) ? sanitizedCadence : "MONTHLY";
        this.destinationAccount = InputHygiene.sanitizeText(destinationAccount, 40, "EXTERNAL_ACCOUNT");
        this.internalTransfer = internalTransfer;
    }

    public String cadence() {
        return cadence;
    }

    public String destinationAccount() {
        return destinationAccount;
    }

    public boolean internalTransfer() {
        return internalTransfer;
    }

    @Override
    public EntryType entryType() {
        return EntryType.RECURRING_TRANSFER;
    }

    @Override
    protected boolean isInflow() {
        return false;
    }

    @Override
    public double calculateFeeOrTax() {
        if (internalTransfer) {
            return 0.0;
        }
        double rawFee = policy().transferFixedFee() + (grossAmount() * policy().transferPercentFee());
        return InputHygiene.roundCurrency(Math.min(rawFee, policy().transferFeeCap()));
    }

    @Override
    public String ruleSummary() {
        if (internalTransfer) {
            return cadence.toLowerCase(Locale.ROOT) + " internal waived";
        }
        double uncapped = policy().transferFixedFee() + (grossAmount() * policy().transferPercentFee());
        boolean capped = uncapped >= policy().transferFeeCap() - 1e-9;
        return String.format(
                Locale.ROOT,
                "%s external %s",
                cadence.toLowerCase(Locale.ROOT),
                capped
                        ? String.format(Locale.ROOT, "capped $%.2f", policy().transferFeeCap())
                        : String.format(Locale.ROOT, "$%.2f + %.2f%%", policy().transferFixedFee(), policy().transferPercentFee() * 100.0)
        );
    }
}
