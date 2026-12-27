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
        // Work on extended grapheme clusters. Regex matches may end inside an
        // emoji or combining sequence, making Range(...) nil and losing text.
        var out: [String] = [], run = "", category = 0
        for c in text {
            let kind = c.isWhitespace ? 1 : (c.isLetter || c.isNumber || c == "\u{200C}") ? 2 : 3
            if !run.isEmpty && (kind != category || kind == 3) { out.append(run); run = "" }
            run.append(c)
            category = kind
        }
        if !run.isEmpty { out.append(run) }
        return out
    }

    static func buildHunks(before: String, after: String) -> [DiffHunk] {
        if before.utf8.elementsEqual(after.utf8) {
            return before.isEmpty ? [] : [DiffHunk(id: 1, isChange: false, before: before, after: after)]
        }

        let a = tokenize(before)
        let b = tokenize(after)


        var start = 0
        while start < a.count && start < b.count && a[start].utf8.elementsEqual(b[start].utf8) { start += 1 }
        var endA = a.count
        var endB = b.count
        while endA > start && endB > start && a[endA - 1].utf8.elementsEqual(b[endB - 1].utf8) {
            endA -= 1
            endB -= 1
        }

        let midA = Array(a[start..<endA])
        let midB = Array(b[start..<endB])
        let m = midA.count
        let n = midB.count

        // Cap only the unresolved middle; common prefix/suffix must stay reviewable.
        if m == 0 || n == 0 || m > 120_000 / max(1,n) {
            let parts = [(false, a.prefix(start).joined(), b.prefix(start).joined()),
                         (true, midA.joined(), midB.joined()),
                         (false, a.suffix(from: endA).joined(), b.suffix(from: endB).joined())]
            return parts.enumerated().compactMap { i, p in
                p.1.isEmpty && p.2.isEmpty ? nil : DiffHunk(id: i+1, isChange: p.0, before: p.1, after: p.2)
            }
        }
        var dp = Array(repeating: Array(repeating: 0, count: n + 1), count: m + 1)
        if m > 0 && n > 0 {
            for i in stride(from: m - 1, through: 0, by: -1) {
                for j in stride(from: n - 1, through: 0, by: -1) {
                    if midA[i].utf8.elementsEqual(midB[j].utf8) {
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

        append(false, a.prefix(start).joined(), b.prefix(start).joined())
        var i = 0
        var j = 0
        while i < m && j < n {
            if midA[i].utf8.elementsEqual(midB[j].utf8) {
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
        append(false, a.suffix(from: endA).joined(), b.suffix(from: endB).joined())

        return spans.enumerated().map { idx, span in
            DiffHunk(id: idx + 1, isChange: span.isChange, before: span.before, after: span.after)
        }
    }

    static func render(_ hunks: [DiffHunk], rejecting ids: Set<Int>) -> String {
        hunks.map { $0.isChange && ids.contains($0.id) ? $0.before : $0.after }.joined()
    }

    static func countChanges(_ hunks: [DiffHunk]) -> Int {
        hunks.filter(\.isChange).count
    }
}
