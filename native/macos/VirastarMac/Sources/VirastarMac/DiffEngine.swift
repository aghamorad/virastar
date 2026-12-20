import Foundation

struct DiffHunk: Identifiable, Equatable, Sendable {
    let id: Int
    let isChange: Bool
    let before: String
    let after: String
}

/// Word-level LCS diff engine for Persian prose, mirroring domain/diff.ts.
enum DiffEngine {
    static func tokenize(_ text: String) -> [String] {
        guard !text.isEmpty,
              let regex = try? NSRegularExpression(pattern: #"(\s+|[\u0600-\u06FF\u200C]+|[A-Za-z0-9]+|[^\s\u0600-\u06FF\u200CA-Za-z0-9])"#) else {
            return text.isEmpty ? [] : [text]
        }
        let range = NSRange(text.startIndex..., in: text)
        return regex.matches(in: text, range: range).compactMap { match in
            Range(match.range, in: text).map { String(text[$0]) }
        }
    }

    static func buildHunks(before: String, after: String) -> [DiffHunk] {
        if before == after {
            return before.isEmpty ? [] : [DiffHunk(id: 1, isChange: false, before: before, after: after)]
        }

        let a = tokenize(before)
        let b = tokenize(after)
        if a.count * b.count > 120_000 {
            return [DiffHunk(id: 1, isChange: true, before: before, after: after)]
        }

        var start = 0
        while start < a.count && start < b.count && a[start] == b[start] { start += 1 }
        var endA = a.count
        var endB = b.count
        while endA > start && endB > start && a[endA - 1] == b[endB - 1] {
            endA -= 1
            endB -= 1
        }

        let midA = Array(a[start..<endA])
        let midB = Array(b[start..<endB])
        let m = midA.count
        let n = midB.count

        var dp = Array(repeating: Array(repeating: 0, count: n + 1), count: m + 1)
        if m > 0 && n > 0 {
            for i in stride(from: m - 1, through: 0, by: -1) {
                for j in stride(from: n - 1, through: 0, by: -1) {
                    if midA[i] == midB[j] {
                        dp[i][j] = dp[i + 1][j + 1] + 1
                    } else {
                        dp[i][j] = max(dp[i + 1][j], dp[i][j + 1])
                    }
                }
            }
        }

        var spans: [(isChange: Bool, before: String, after: String)] = []
        func append(_ isChange: Bool, _ bef: String, _ aft: String) {
            if bef.isEmpty && aft.isEmpty { return }
            if let last = spans.last, last.isChange == isChange {
                spans[spans.count - 1] = (isChange, last.before + bef, last.after + aft)
            } else {
                spans.append((isChange, bef, aft))
            }
        }

        for k in 0..<start { append(false, a[k], a[k]) }
        var i = 0
        var j = 0
        while i < m && j < n {
            if midA[i] == midB[j] {
                append(false, midA[i], midB[j])
                i += 1
                j += 1
            } else if dp[i + 1][j] >= dp[i][j + 1] {
                append(true, midA[i], "")
                i += 1
            } else {
                append(true, "", midB[j])
                j += 1
            }
        }
        while i < m { append(true, midA[i], ""); i += 1 }
        while j < n { append(true, "", midB[j]); j += 1 }
        for k in endA..<a.count { append(false, a[k], a[k]) }

        return spans.enumerated().map { idx, span in
            DiffHunk(id: idx + 1, isChange: span.isChange, before: span.before, after: span.after)
        }
    }

    static func countChanges(_ hunks: [DiffHunk]) -> Int {
        hunks.filter(\.isChange).count
    }
}
