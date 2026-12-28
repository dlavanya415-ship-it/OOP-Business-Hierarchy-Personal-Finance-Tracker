package com.finance.tracker.engine;

import com.finance.tracker.domain.EntryType;
import com.finance.tracker.domain.LedgerEntry;

import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Immutable snapshot summarizing polymorphic aggregation, filtered results, and measured timings.
 */
public record LedgerSummary(
        int totalEntries,
        int matchedEntries,
        String filterCategory,
        String searchQuery,
        double totalGrossIncome,
        double totalIncomeTax,
        double totalGrossExpense,
        double totalExpenseFees,
        double totalTransferPrincipal,
        double totalTransferFees,
        double totalFeesAndTax,
        double netBalance,
        double filteredGross,
        double filteredFeesAndTax,
        double filteredNetImpact,
        Map<EntryType, Integer> typeCounts,
        Map<String, Double> categoryNetTotals,
        double seedMs,
        double queryMs,
        double seedBudgetMs,
        double queryBudgetMs,
        List<LedgerEntry> sampleMatches
) {
    public boolean withinSeedBudget() {
        return seedMs <= seedBudgetMs;
    }

    public boolean withinQueryBudget() {
        return queryMs <= queryBudgetMs;
    }

    public String formatReport() {
        StringBuilder sb = new StringBuilder(1024);
        sb.append("=== Personal Finance Tracker — Ledger Summary ===\n");
        sb.append(String.format(Locale.ROOT, "Dataset Size       : %,d entries\n", totalEntries));
        sb.append(String.format(Locale.ROOT, "Filter Category    : %s | Query: \"%s\"\n", filterCategory, searchQuery));
        sb.append(String.format(Locale.ROOT, "Matched Entries    : %,d\n", matchedEntries));
        sb.append(String.format(
                Locale.ROOT,
                "Entry Breakdown    : Income=%,d | Expense=%,d | Recurring Transfer=%,d\n",
                typeCounts.getOrDefault(EntryType.INCOME, 0),
                typeCounts.getOrDefault(EntryType.EXPENSE, 0),
                typeCounts.getOrDefault(EntryType.RECURRING_TRANSFER, 0)
        ));
        sb.append("-------------------------------------------------\n");
        sb.append(String.format(Locale.ROOT, "Gross Income       : $%,14.2f (Tax: $%,10.2f)\n", totalGrossIncome, totalIncomeTax));
        sb.append(String.format(Locale.ROOT, "Gross Expense      : $%,14.2f (Fees: $%,9.2f)\n", totalGrossExpense, totalExpenseFees));
        sb.append(String.format(Locale.ROOT, "Recurring Transfers: $%,14.2f (Fees: $%,9.2f)\n", totalTransferPrincipal, totalTransferFees));
        sb.append(String.format(Locale.ROOT, "Total Tax & Fees   : $%,14.2f\n", totalFeesAndTax));
        sb.append(String.format(Locale.ROOT, "Ledger Net Balance : $%,14.2f\n", netBalance));
        sb.append("-------------------------------------------------\n");
        sb.append(String.format(Locale.ROOT, "Filtered Gross     : $%,14.2f\n", filteredGross));
        sb.append(String.format(Locale.ROOT, "Filtered Tax/Fees  : $%,14.2f\n", filteredFeesAndTax));
        sb.append(String.format(Locale.ROOT, "Filtered Net Impact: $%,14.2f\n", filteredNetImpact));
        sb.append("-------------------------------------------------\n");
        sb.append(String.format(
                Locale.ROOT,
                "Seed Timing        : %.3f ms (budget: %.0f ms) [%s]\n",
                seedMs, seedBudgetMs, withinSeedBudget() ? "PASS" : "EXCEEDED"
        ));
        sb.append(String.format(
                Locale.ROOT,
                "Query Timing       : %.3f ms (budget: %.0f ms) [%s]\n",
                queryMs, queryBudgetMs, withinQueryBudget() ? "PASS" : "EXCEEDED"
        ));
        if (!sampleMatches.isEmpty()) {
            sb.append("-------------------------------------------------\n");
            sb.append("Sample Matched Entries:\n");
            for (LedgerEntry entry : sampleMatches) {
                sb.append("  ").append(entry.toSummaryLine()).append('\n');
            }
        }
        return sb.toString();
    }
}
