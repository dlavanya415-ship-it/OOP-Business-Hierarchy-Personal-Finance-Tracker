package com.finance.tracker.domain;

import java.time.LocalDate;
import java.util.Locale;

/**
 * Core polymorphic contract for every financial record in the Personal Finance Tracker.
 * Callers aggregate, filter, and render entries solely through this interface without
 * coupling to concrete transaction subtypes.
 */
public interface LedgerEntry {

    long id();

    String description();

    String category();

    LocalDate postedDate();

    EntryType entryType();

    double grossAmount();

    /**
     * Computes subtype-specific tax or processing fee using the active TaxFeePolicy.
     * Guaranteed finite and non-negative.
     */
    double calculateFeeOrTax();

    /**
     * Returns signed ledger impact: positive for net inflows, negative for net outflows.
     */
    double netImpact();

    /**
     * Explains the exact polymorphic tax or fee rule applied to this entry.
     */
    String ruleSummary();

    default String toSummaryLine() {
        return String.format(
                Locale.ROOT,
                "#%05d | %-18s | %-13s | %-30s | gross=%10.2f | fee/tax=%8.2f | net=%11.2f | %s",
                id(),
                entryType().displayName(),
                category(),
                description().length() > 30 ? description().substring(0, 27) + "..." : description(),
                grossAmount(),
                calculateFeeOrTax(),
                netImpact(),
                ruleSummary()
        );
    }
}
