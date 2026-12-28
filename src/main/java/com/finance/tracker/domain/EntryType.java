package com.finance.tracker.domain;

/**
 * Classifies concrete polymorphic ledger entries without exposing subtype internals.
 */
public enum EntryType {
    INCOME("Income"),
    EXPENSE("Expense"),
    RECURRING_TRANSFER("Recurring Transfer");

    private final String displayName;

    EntryType(String displayName) {
        this.displayName = displayName;
    }

    public String displayName() {
        return displayName;
    }
}
