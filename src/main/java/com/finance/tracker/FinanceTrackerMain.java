package com.finance.tracker;

import com.finance.tracker.config.AppConfig;
import com.finance.tracker.engine.LedgerEngine;
import com.finance.tracker.engine.LedgerSummary;

import java.io.IOException;
import java.nio.file.Path;

/**
 * Clean CLI entry point for the Personal Finance Tracker.
 * Supports structured option parsing, safe configuration loading, and predictable exit codes:
 *   0 - success
 *   2 - invalid CLI arguments
 *   3 - configuration or path-security failure
 *   4 - unexpected domain/runtime failure
 */
public final class FinanceTrackerMain {

    private static final int EXIT_OK = 0;
    private static final int EXIT_BAD_ARGS = 2;
    private static final int EXIT_CONFIG_ERROR = 3;
    private static final int EXIT_RUNTIME_ERROR = 4;

    private FinanceTrackerMain() {
    }

    public static void main(String[] args) {
        int code = run(args);
        if (code != EXIT_OK) {
            System.exit(code);
        }
    }

    public static int run(String[] args) {
        CliOptions options;
        try {
            options = parseArgs(args);
        } catch (IllegalArgumentException ex) {
            System.err.println("[ERROR] Invalid argument: " + ex.getMessage());
            printUsage();
            return EXIT_BAD_ARGS;
        }

        if (options.showHelp) {
            printUsage();
            return EXIT_OK;
        }

        AppConfig config;
        try {
            Path baseDir = Path.of("").toAbsolutePath().normalize();
            String configPath = options.configPath != null ? options.configPath : AppConfig.DEFAULT_CONFIG_PATH;
            config = AppConfig.loadFromPath(baseDir, configPath);
        } catch (IOException | SecurityException | IllegalArgumentException ex) {
            System.err.println("[ERROR] Failed to load configuration: " + ex.getMessage());
            return EXIT_CONFIG_ERROR;
        }

        try {
            LedgerEngine engine = new LedgerEngine(config);
            engine.seedDeterministic();

            String category = options.category != null ? options.category : config.defaultFilterCategory();
            String query = options.query != null ? options.query : "";
            LedgerSummary summary = engine.query(category, query, options.sampleLimit);

            System.out.print(summary.formatReport());
            return EXIT_OK;
        } catch (IllegalArgumentException | SecurityException ex) {
            System.err.println("[ERROR] Ledger execution failed: " + ex.getMessage());
            return EXIT_RUNTIME_ERROR;
        }
    }

    private static CliOptions parseArgs(String[] args) {
        String configPath = null;
        String category = null;
        String query = null;
        int sampleLimit = 5;
        boolean showHelp = false;

        if (args == null) {
            return new CliOptions(null, null, null, sampleLimit, false);
        }

        for (int i = 0; i < args.length; i++) {
            String token = args[i];
            switch (token) {
                case "--help", "-h" -> showHelp = true;
                case "--config" -> configPath = requireValue(args, ++i, "--config");
                case "--category" -> category = requireValue(args, ++i, "--category");
                case "--query" -> query = requireValue(args, ++i, "--query");
                case "--sample" -> {
                    String raw = requireValue(args, ++i, "--sample");
                    try {
                        sampleLimit = Integer.parseInt(raw.trim());
                    } catch (NumberFormatException ex) {
                        throw new IllegalArgumentException("--sample must be an integer, got: " + raw);
                    }
                    if (sampleLimit < 0 || sampleLimit > 50) {
                        throw new IllegalArgumentException("--sample must be between 0 and 50");
                    }
                }
                default -> throw new IllegalArgumentException("Unknown option: " + token);
            }
        }
        return new CliOptions(configPath, category, query, sampleLimit, showHelp);
    }

    private static String requireValue(String[] args, int index, String flag) {
        if (index >= args.length || args[index] == null) {
            throw new IllegalArgumentException("Missing value for " + flag);
        }
        return args[index];
    }

    private static void printUsage() {
        System.out.println("""
                Usage: FinanceTrackerMain [options]
                  --config <relative-path>   Path to properties file (default: config/app.properties)
                  --category <name|ALL>      Filter category (defaults to filter.default.category)
                  --query <text>             Case-insensitive search query (sanitized & clamped)
                  --sample <0..50>           Number of sample matched entries to print (default: 5)
                  --help, -h                 Display this help message
                """);
    }

    private record CliOptions(
            String configPath,
            String category,
            String query,
            int sampleLimit,
            boolean showHelp
    ) {
    }
}
