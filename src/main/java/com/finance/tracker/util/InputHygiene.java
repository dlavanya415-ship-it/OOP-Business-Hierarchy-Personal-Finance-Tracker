package com.finance.tracker.util;

import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Centralized input hygiene, clamping, numeric finiteness checks, and safe path validation.
 * Stateless utility class designed for zero-allocation fast paths on clean strings.
 */
public final class InputHygiene {

    // Strips ASCII/Unicode control chars (Cc) and invisible format chars (Cf) such as zero-width/BiDi overrides.
    private static final Pattern CONTROL_AND_FORMAT_CHARS = Pattern.compile("[\\p{Cc}\\p{Cf}]+");
    private static final Pattern WHITESPACE_RUNS = Pattern.compile("\\s+");
    private static final Pattern DISALLOWED_CATEGORY_CHARS = Pattern.compile("[^A-Z0-9_\\-]+");

    private InputHygiene() {
        throw new AssertionError("Utility class must not be instantiated");
    }

    /**
     * Strips control and format characters, collapses repeated whitespace, trims, and clamps length.
     */
    public static String sanitizeText(String raw, int maxLength, String fallback) {
        if (maxLength <= 0) {
            throw new IllegalArgumentException("maxLength must be positive, got: " + maxLength);
        }
        String safeFallback = fallback == null ? "" : fallback;
        if (raw == null || raw.isEmpty()) {
            return clampLength(safeFallback, maxLength);
        }
        String cleaned = CONTROL_AND_FORMAT_CHARS.matcher(raw).replaceAll(" ");
        cleaned = WHITESPACE_RUNS.matcher(cleaned).replaceAll(" ").trim();
        if (cleaned.isEmpty()) {
            return clampLength(safeFallback, maxLength);
        }
        return clampLength(cleaned, maxLength);
    }

    /**
     * Sanitizes a search query string (may return empty string when blank).
     */
    public static String sanitizeQuery(String raw, int maxQueryLength) {
        return sanitizeText(raw, maxQueryLength, "");
    }

    /**
     * Normalizes a ledger category code to uppercase [A-Z0-9_-], clamped to maxLength.
     */
    public static String sanitizeCategory(String raw, int maxLength) {
        String text = sanitizeText(raw, maxLength, "GENERAL").toUpperCase(Locale.ROOT);
        String normalized = DISALLOWED_CATEGORY_CHARS.matcher(text).replaceAll("_");
        normalized = normalized.replaceAll("^_+|_+$", "");
        if (normalized.isEmpty()) {
            return "GENERAL";
        }
        return clampLength(normalized, maxLength);
    }

    /**
     * Clamps a string to maxLength without splitting a surrogate pair.
     */
    public static String clampLength(String value, int maxLength) {
        if (value == null) {
            return "";
        }
        if (value.length() <= maxLength) {
            return value;
        }
        int end = maxLength;
        if (end > 0 && Character.isHighSurrogate(value.charAt(end - 1))) {
            end -= 1;
        }
        return value.substring(0, end);
    }

    /**
     * Validates that a monetary value is finite (not NaN/Infinity) and within [min, max].
     */
    public static double requireFiniteAmount(double value, double min, double max, String fieldName) {
        if (!Double.isFinite(value)) {
            throw new IllegalArgumentException(fieldName + " must be finite, got: " + value);
        }
        if (value < min || value > max) {
            throw new IllegalArgumentException(
                    String.format(Locale.ROOT, "%s must be between %.2f and %.2f, got: %.4f",
                            fieldName, min, max, value)
            );
        }
        return value;
    }

    /**
     * Validates finiteness strictly while clamping out-of-range finite values to [min, max].
     */
    public static double clampFiniteAmount(double value, double min, double max, String fieldName) {
        if (!Double.isFinite(value)) {
            throw new IllegalArgumentException(fieldName + " must be finite, got: " + value);
        }
        if (value < min) {
            return min;
        }
        return Math.min(value, max);
    }

    /**
     * Validates finiteness for a non-negative rate in [0.0, maxRate] and clamps to bounds.
     */
    public static double clampRate(double value, double minRate, double maxRate, String fieldName) {
        return clampFiniteAmount(value, minRate, maxRate, fieldName);
    }

    /**
     * Safely resolves a relative config/resource path and guarantees it stays inside baseDir.
     */
    public static Path resolveSafePath(Path baseDir, String rawRelativePath) {
        if (rawRelativePath == null || rawRelativePath.isBlank()) {
            throw new IllegalArgumentException("Path must not be null or blank");
        }
        if (rawRelativePath.indexOf('\0') >= 0 || CONTROL_AND_FORMAT_CHARS.matcher(rawRelativePath).find()) {
            throw new IllegalArgumentException("Path contains forbidden control characters");
        }
        try {
            Path normalizedBase = baseDir.toAbsolutePath().normalize();
            Path candidate = Path.of(rawRelativePath.trim());
            Path resolved = candidate.isAbsolute()
                    ? candidate.normalize()
                    : normalizedBase.resolve(candidate).normalize();
            if (!resolved.startsWith(normalizedBase)) {
                throw new SecurityException("Path traversal rejected: " + rawRelativePath);
            }
            return resolved;
        } catch (InvalidPathException ex) {
            throw new IllegalArgumentException("Malformed path: " + rawRelativePath, ex);
        }
    }

    /**
     * Rounds a monetary amount to 2 decimal places using standard half-up rounding via arithmetic scale.
     */
    public static double roundCurrency(double amount) {
        if (!Double.isFinite(amount)) {
            return 0.0;
        }
        return Math.rint(amount * 100.0) / 100.0;
    }
}
