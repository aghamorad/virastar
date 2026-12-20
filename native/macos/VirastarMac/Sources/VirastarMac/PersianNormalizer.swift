import Foundation

/// Deterministic offline Persian normalizer (half-space, Arabic chars, digits, punctuation).
/// Mirrors domain/persian.ts so offline edits work instantaneously with zero latency.
enum PersianNormalizer {
    static let zwnj = "\u{200C}"

    static func normalize(_ input: String) -> String {
        var out = input

        // Arabic characters -> standard Persian forms
        out = out.replacingOccurrences(of: "ي", with: "ی")
        out = out.replacingOccurrences(of: "ك", with: "ک")
        out = out.replacingOccurrences(of: "ة", with: "ه")
        out = out.replacingOccurrences(of: "أ", with: "ا")
        out = out.replacingOccurrences(of: "إ", with: "ا")
        out = out.replacingOccurrences(of: "ـ", with: "")

        // Arabic-Indic digits (U+0660..U+0669) -> Persian digits (U+06F0..U+06F9)
        var digitsConverted = ""
        digitsConverted.reserveCapacity(out.count)
        for scalar in out.unicodeScalars {
            if scalar.value >= 0x0660 && scalar.value <= 0x0669,
               let fa = UnicodeScalar(scalar.value - 0x0660 + 0x06F0) {
                digitsConverted.unicodeScalars.append(fa)
            } else {
                digitsConverted.unicodeScalars.append(scalar)
            }
        }
        out = digitsConverted

        // Punctuation cleanup
        out = replace(out, pattern: #"\.{3,}"#, with: "…")
        out = replace(out, pattern: #"([؀-ۿ])\s*\?"#, with: "$1؟")
        out = replace(out, pattern: #"([؀-ۿ])\s*;"#, with: "$1؛")
        out = replace(out, pattern: #"([؀-ۿ]),"#, with: "$1،")

        // Half-space (ZWNJ) for می/نمی prefixes and ها/های/تر/ترین suffixes
        out = replace(out, pattern: #"\u200C{2,}"#, with: zwnj)
        out = replace(out, pattern: #"(می|نمی)( +)(?![وکه])(?=\p{L})"#, with: "$1\(zwnj)")
        out = replace(out, pattern: #"([؀-ۿ]+) (ها|های|تر|ترین)(?=[\s.،؛؟!…]|$)"#, with: "$1\(zwnj)$2")

        // Tidy spacing around Persian punctuation
        out = replace(out, pattern: #" *([،؛؟!…])"#, with: "$1")
        out = replace(out, pattern: #" *\."#, with: ".")
        out = replace(out, pattern: #"[ \t]{2,}"#, with: " ")

        return out.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static func countWords(_ text: String) -> Int {
        guard let regex = try? NSRegularExpression(pattern: #"[\u0600-\u06FF][\u0600-\u06FF\u200C]*"#) else {
            return text.split(whereSeparator: \.isWhitespace).count
        }
        let range = NSRange(text.startIndex..., in: text)
        return regex.numberOfMatches(in: text, range: range)
    }

    private static func replace(_ text: String, pattern: String, with template: String) -> String {
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return text }
        let range = NSRange(text.startIndex..., in: text)
        return regex.stringByReplacingMatches(in: text, range: range, withTemplate: template)
    }
}
