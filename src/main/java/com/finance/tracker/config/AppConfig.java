package com.finance.tracker.config;

import com.finance.tracker.domain.TaxFeePolicy;
import com.finance.tracker.util.InputHygiene;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

/**
 * Immutable externalized application configuration loaded from config/app.properties.
 * Enforces safe path resolution, finite numeric parsing, and defensive range clamping.
 */
public final class AppConfig {

    public static final String DEFAULT_CONFIG_PATH = "config/app.properties";

    private static final int MIN_DATASET_SIZE = 1;
    private static final int MAX_DATASET_SIZE = 500_000;
    private static final int MIN_QUERY_LENGTH = 1;
    private static final int MAX_QUERY_LENGTH = 256;
    private static final double MIN_BUDGET_MS = 1.0;
    private static final double MAX_BUDGET_MS = 60_000.0;

    private final int datasetSize;
    private final long randomSeed;
    private final String defaultFilterCategory;
    private final int maxQueryLength;
    private final double seedBudgetMs;
    private final double queryBudgetMs;
    private final TaxFeePolicy taxFeePolicy;
    private final Path sourcePath;

    private AppConfig(
            int datasetSize,
            long randomSeed,
            String defaultFilterCategory,
            int maxQueryLength,
            double seedBudgetMs,
            double queryBudgetMs,
            TaxFeePolicy taxFeePolicy,
            Path sourcePath
    ) {
        this.datasetSize = datasetSize;
        this.randomSeed = randomSeed;
        this.defaultFilterCategory = defaultFilterCategory;
        this.maxQueryLength = maxQueryLength;
        this.seedBudgetMs = seedBudgetMs;
        this.queryBudgetMs = queryBudgetMs;
        this.taxFeePolicy = taxFeePolicy;
        this.sourcePath = sourcePath;
    }

    public static AppConfig loadDefault() throws IOException {
        Path baseDir = Path.of("").toAbsolutePath().normalize();
        return loadFromPath(baseDir, DEFAULT_CONFIG_PATH);
    }

    public static AppConfig loadFromPath(Path baseDir, String relativePath) throws IOException {
        Path safePath = InputHygiene.resolveSafePath(baseDir, relativePath);
        if (!Files.isRegularFile(safePath)) {
            throw new IOException("Configuration file not found: " + safePath);
        }
        Properties props = new Properties();
        try (InputStream in = Files.newInputStream(safePath)) {
            props.load(in);
        }
        return fromProperties(props, safePath);
    }

    public static AppConfig fromProperties(Properties props, Path sourcePath) {
        int maxLabelLen = parseInt(props, "input.max.label.length", 80, 8, 256);
        int maxCatLen = parseInt(props, "input.max.category.length", 32, 4, 64);
        int maxQueryLen = parseInt(props, "input.max.query.length", 64, MIN_QUERY_LENGTH, MAX_QUERY_LENGTH);

        int datasetSize = parseInt(props, "dataset.size", 65_000, MIN_DATASET_SIZE, MAX_DATASET_SIZE);
        long seed = parseLong(props, "seed.random", 20261228L);
        String defaultCategory = InputHygiene.sanitizeCategory(
                props.getProperty("filter.default.category", "UTILITIES"),
                maxCatLen
        );

        double minAmount = parseDouble(props, "amount.min", 0.01, 0.01, 1000.0);
        double maxAmount = parseDouble(props, "amount.max", 1_000_000.00, minAmount, 100_000_000.0);

        TaxFeePolicy policy = new TaxFeePolicy(
                minAmount,
                maxAmount,
                maxLabelLen,
                maxCatLen,
                parseDouble(props, "rate.income.tax", 0.18, 0.0, 0.75),
                parseDouble(props, "rate.income.bonus.threshold", 5_000.00, 0.0, maxAmount),
                parseDouble(props, "rate.income.bonus.tax", 0.24, 0.0, 0.85),
                parseDouble(props, "rate.expense.fee.standard", 0.015, 0.0, 0.25),
                parseDouble(props, "rate.expense.fee.luxury", 0.032, 0.0, 0.35),
                parseDouble(props, "rate.expense.fee.essential", 0.0, 0.0, 0.15),
                parseDouble(props, "rate.transfer.fee.fixed", 2.50, 0.0, 500.0),
                parseDouble(props, "rate.transfer.fee.percent", 0.004, 0.0, 0.15),
                parseDouble(props, "rate.transfer.fee.cap", 45.00, 0.0, 5000.0)
        );

        double seedBudgetMs = parseDouble(props, "budget.seed.ms", 1500.0, MIN_BUDGET_MS, MAX_BUDGET_MS);
        double queryBudgetMs = parseDouble(props, "budget.query.ms", 250.0, MIN_BUDGET_MS, MAX_BUDGET_MS);

        return new AppConfig(
                datasetSize,
                seed,
                defaultCategory,
                maxQueryLen,
                seedBudgetMs,
                queryBudgetMs,
                policy,
                sourcePath
        );
    }

    public static AppConfig builtInDefaults() {
        return fromProperties(new Properties(), null);
    }

    private static int parseInt(Properties props, String key, int fallback, int min, int max) {
        String raw = props.getProperty(key);
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        try {
            int parsed = Integer.parseInt(raw.trim());
            return Math.max(min, Math.min(max, parsed));
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Invalid integer for property '" + key + "': " + raw, ex);
        }
    }

    private static long parseLong(Properties props, String key, long fallback) {
        String raw = props.getProperty(key);
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        try {
            return Long.parseLong(raw.trim());
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Invalid long for property '" + key + "': " + raw, ex);
        }
    }

    private static double parseDouble(Properties props, String key, double fallback, double min, double max) {
        String raw = props.getProperty(key);
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        try {
            double parsed = Double.parseDouble(raw.trim());
            return InputHygiene.clampFiniteAmount(parsed, min, max, key);
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Invalid decimal for property '" + key + "': " + raw, ex);
        }
    }

    public int datasetSize() { return datasetSize; }
    public long randomSeed() { return randomSeed; }
    public String defaultFilterCategory() { return defaultFilterCategory; }
    public int maxQueryLength() { return maxQueryLength; }
    public double seedBudgetMs() { return seedBudgetMs; }
    public double queryBudgetMs() { return queryBudgetMs; }
    public TaxFeePolicy taxFeePolicy() { return taxFeePolicy; }
    public Path sourcePath() { return sourcePath; }
}
