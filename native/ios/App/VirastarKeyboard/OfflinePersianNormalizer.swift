import Foundation

/// Apply deterministic mechanical fixes only outside verbatim source material.
enum OfflinePersianNormalizer {
    private static let urlPrefix = try! NSRegularExpression(pattern: #"(?i)(?:https?://|mailto:|www\.)[^\s<>«»`]+"#)

    static func normalize(_ input: String) -> String {
        let ns = input as NSString
        let n = ns.length
        var output = "", cursor = 0, i = 0
        func run(_ start: Int, _ ch: unichar) -> Int {
            var end = start
            while end < n && ns.character(at: end) == ch { end += 1 }
            return end
        }
        while i < n {
            let ch = ns.character(at: i)
            var end = i
            if ch == 0x00AB {
                // Nested and unclosed quotations are also verbatim; fail conservatively.
                var depth = 1
                end = i + 1
                while end < n && depth > 0 {
                    let c = ns.character(at: end)
                    if c == 0x00AB { depth += 1 }
                    if c == 0x00BB { depth -= 1 }
                    end += 1
                }
            } else if ch == 0x60 || (ch == 0x7E && run(i, ch) - i >= 3) {
                let openingEnd = run(i, ch), count = openingEnd - i
                end = openingEnd
                while end < n {
                    if ns.character(at: end) == ch {
                        let closingEnd = run(end, ch)
                        let closes = count >= 3 ? closingEnd - end >= count : closingEnd - end == count
                        end = closingEnd
                        if closes { break }
                    } else { end += 1 }
                }
            } else if [0x68, 0x48, 0x6D, 0x4D, 0x77, 0x57].contains(Int(ch)),
                      let match = urlPrefix.firstMatch(in: input, options: [.anchored],
                                                        range: NSRange(location: i, length: n - i)) {
                end = NSMaxRange(match.range)
            }
            if end > i {
                output += normalizeProse(ns.substring(with: NSRange(location: cursor, length: i - cursor)))
                output += ns.substring(with: NSRange(location: i, length: end - i))
                cursor = end
                i = end
            } else { i += 1 }
        }
        return output + normalizeProse(ns.substring(from: cursor))
    }

    // Compile the ordered, immutable prose rules once for the keyboard.
    // Replacements still run sequentially and never span a protected literal.
    private static let rules: [(NSRegularExpression, String)] = [
        (try! NSRegularExpression(pattern: "\\bمی "), "می\u{200C}"),
        (try! NSRegularExpression(pattern: "\\bنمی "), "نمی\u{200C}"),
        (try! NSRegularExpression(pattern: " ها\\b"), "\u{200C}ها"),
        (try! NSRegularExpression(pattern: " های\\b"), "\u{200C}های"),
        (try! NSRegularExpression(pattern: " تر\\b"), "\u{200C}تر"),
        (try! NSRegularExpression(pattern: " ترین\\b"), "\u{200C}ترین"),
        (try! NSRegularExpression(pattern: " +([،؛:!؟\\.])"), "$1"),
        (try! NSRegularExpression(pattern: "([،؛:!؟])([^ \\n])"), "$1 $2"),
    ]

    private static func normalizeProse(_ input: String) -> String {
        var text = input
        text = text.replacingOccurrences(of: "ي", with: "ی")
        text = text.replacingOccurrences(of: "ك", with: "ک")
        text = text.replacingOccurrences(of: "ۀ", with: "ه‌ی")
        for (pattern, replacement) in rules {
            let range = NSRange(text.startIndex..., in: text)
            text = pattern.stringByReplacingMatches(in: text, range: range, withTemplate: replacement)
        }
        return text
    }
}
