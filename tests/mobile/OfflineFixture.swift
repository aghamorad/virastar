import Foundation
@main struct OfflineFixture {
    static func main() {
        let cases = [
            "« ك : ي »", "«ي «ك» ي»", "« ناتمام ك : ي",
            "`ك : ي`", "`` ك ` ي ``", "```fa\nك : ي\n```", "~~~\nك : ي\n~~~",
            "```\nك : ي", "`ناتمام ك : ي",
            "https://example.test/كي?q=ك:ي", "HTTP://example.test/ي", "mailto:كي@example.test", "www.example.test/كي",
            "«كي» `ك : ي` https://example.test/كي"
        ]
        for (i,span) in cases.enumerated() {
            let actual=OfflinePersianNormalizer.normalize("كي "+span)
            precondition(actual.utf8.elementsEqual(("کی "+span).utf8),"case \(i)")
        }
        precondition(OfflinePersianNormalizer.normalize("كي «ك : ي» كي").utf8.elementsEqual("کی «ك : ي» کی".utf8))
        precondition(OfflinePersianNormalizer.normalize("🙂 كي").utf8.elementsEqual("🙂 کی".utf8))
        let prose = String(repeating: "  hmWWW كي `ك ي` «كي» نمونه ؟\n", count: 1200)
        let expected = String(repeating: "  hmWWW کی `ك ي` «كي» نمونه؟\n", count: 1200)
        for _ in 0..<4 {
            precondition(OfflinePersianNormalizer.normalize(prose).utf8.elementsEqual(expected.utf8))
        }
        print("\(cases.count+6) Swift verbatim offline assertions passed")
    }
}
