import Foundation

/// Deterministic offline Persian normalizer (half-space, Arabic chars, digits, punctuation).
/// Mirrors domain/persian.ts while keeping quoted and literal spans unchanged.
enum PersianNormalizer {
    static let zwnj = "\u{200C}"

    private static let protected = try! NSRegularExpression(pattern: #"(?s)`{3}.*?(?:`{3}|$)|~~~.*?(?:~~~|$)|`[^`\n]*`|(?:https?://|mailto:)\S+|«"#)
    private static let words = try! NSRegularExpression(pattern: #"[\p{L}\p{N}][\p{L}\p{N}\p{M}\u200C]*"#)

    // These ICU programs depend only on the built-in rules, never on a document.
    // Preserve pass order: a later spacing rule may consume an earlier substitution.
    private static let proseRules: [(NSRegularExpression, String)] = [
        (try! NSRegularExpression(pattern: #"\.{3,}"#), "…"),
        (try! NSRegularExpression(pattern: #"([؀-ۿ])[ ]*\?"#), "$1؟"),
        (try! NSRegularExpression(pattern: #"([؀-ۿ])[ ]*;"#), "$1؛"),
        (try! NSRegularExpression(pattern: #"([؀-ۿ]),"#), "$1،"),
        (try! NSRegularExpression(pattern: #"\u200C{2,}"#), zwnj),
        (try! NSRegularExpression(pattern: #"(?<![\p{L}\p{M}\u200C])(نمی|می) +(?=(?:خواست|خواه|کن|کرد|شد|شو|رفت|رو|آی|آمد|گفت|گوی|دان|بین|دید|نویس|خوان|توان|فهم|مان|دار|داشت|گیر|گرفت|خور|شنو|رس)(?:م|یم|ی|ید|د|ند|ه)?(?![\p{L}\p{M}]))"#), "$1\(zwnj)"),
        (try! NSRegularExpression(pattern: #"([؀-ۿ]+) (ها|های|تر|ترین)(?=[\s.،؛؟!…]|$)"#), "$1\(zwnj)$2"),
        (try! NSRegularExpression(pattern: #" *([،؛؟!…])"#), "$1"),
        (try! NSRegularExpression(pattern: #"(?<=[\p{L}\p{N}]) +\."#), "."),
    ]

    static func normalize(_ input: String) -> String {
        // Preserve verbatim code spans/fences and links when polishing pasted
        // Markdown, and preserve archival quotations. Apply prose rules
        // only to gaps between those spans.
        let ns = input as NSString
        let hits = protected.matches(in: input, range: NSRange(location: 0, length: ns.length))
        var result = "", cursor = 0
        for match in hits {
            guard match.range.location >= cursor else { continue }
            var span = match.range
            if span.length == 1, ns.character(at: span.location) == 0x00AB {
                // A nested quotation is one verbatim span. If incomplete, keep
                // the open quotation untouched rather than editing its source.
                var depth = 1, end = NSMaxRange(span)
                while end < ns.length && depth > 0 {
                    switch ns.character(at: end) {
                    case 0x00AB: depth += 1
                    case 0x00BB: depth -= 1
                    default: break
                    }
                    end += 1
                }
                span.length = end - span.location
            }
            result += normalizeProse(ns.substring(with: NSRange(location: cursor, length: span.location - cursor)))
            result += ns.substring(with: span)
            cursor = NSMaxRange(span)
        }
        return result + normalizeProse(ns.substring(from:cursor))
    }

    private static func normalizeProse(_ input: String) -> String {
        guard !input.isEmpty else { return input }
        // Work at Unicode scalar level. Foundation string replacement can
        // miss a variant adjacent to ZWNJ or a combining vowel mark.
        var out = ""
        out.reserveCapacity(input.utf8.count)
        for scalar in input.unicodeScalars {
            switch scalar.value {
            case 0x064A: out.unicodeScalars.append("\u{06CC}")  // Arabic yeh
            case 0x0643: out.unicodeScalars.append("\u{06A9}")  // Arabic kaf
            case 0x0629: out.unicodeScalars.append("\u{0647}")  // ta marbuta
            case 0x0640: continue                              // tatweel
            case 0x0660...0x0669:
                out.unicodeScalars.append(UnicodeScalar(scalar.value - 0x0660 + 0x06F0)!)
            default: out.unicodeScalars.append(scalar)
            }
        }

        for (regex, template) in proseRules {
            out = regex.stringByReplacingMatches(in: out, range: NSRange(out.startIndex..., in: out), withTemplate: template)
        }
        return out
    }

    static func countWords(_ text: String) -> Int {
        let range = NSRange(text.startIndex..., in: text)
        return words.numberOfMatches(in: text, range: range)
    }
}
