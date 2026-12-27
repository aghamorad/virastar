import Foundation
import XCTest
@testable import VirastarMac

final class FidelityTests: XCTestCase {
    func testExactBytesAcrossMixedGraphemes() {
        let cases = [(" 🧑🏽‍💻، café\nتهران 🇮🇷 ", " 🧑🏽‍💻، cafe\u{301}\nشیراز 🇮🇷 "),
                     ("a\u{301} x 🧑‍🎓", "á y 🧑‍🎓"), ("a\u{301} x", "á x "),
                     ("یک 👨‍👩‍👦\n", "دو 👨‍👩‍👦\n")]
        for (a,b) in cases {
            let hunks = DiffEngine.buildHunks(before: a, after: b)
            XCTAssertEqual(Array(hunks.map(\.before).joined().utf8), Array(a.utf8))
            XCTAssertEqual(Array(hunks.map(\.after).joined().utf8), Array(b.utf8))
        }
    }
    func testLongLocalizedChangeStaysLocalized() {
        let prefix = String(repeating: "سلام ", count: 210)
        let suffix = String(repeating: " امروز", count: 210)
        let hunks = DiffEngine.buildHunks(before: prefix + "الف" + suffix, after: prefix + "سین" + suffix)
        XCTAssertEqual(hunks.filter(\.isChange).map(\.before), ["الف"])
    }
    func testPersianWordsAndDocumentStructure() {
        let text = "\n  مقدمه\n\tمی کنم\n\n"
        XCTAssertEqual(PersianNormalizer.normalize(text), "\n  مقدمه\n\tمی‌کنم\n\n")
        XCTAssertEqual(PersianNormalizer.normalize("علمی تخیلی"), "علمی تخیلی")
        XCTAssertEqual(PersianNormalizer.normalize("می که نوشیدم"), "می که نوشیدم")
        XCTAssertEqual(PersianNormalizer.normalize("تأثیر"), "تأثیر")
        XCTAssertEqual(PersianNormalizer.countWords("سلام،دنیا! Swift 6"), 4)
    }
    func testLiteralMarkupAndLinksSurvive() {
        let spans = ["`مي = ١٢...`", "```\nمي = ١٢...\n```", "https://example.test/مي?x=١٢", "~~~\nي = ١\n~~~"]
        for span in spans {
            let text = "می کنم " + span + "\n"
            XCTAssertEqual(Array(PersianNormalizer.normalize(text).utf8), Array(("می‌کنم " + span + "\n").utf8))
        }
    }
    func testGraphemeBoundariesDoNotHideArabicVariants() {
        let cases = [("مي‌روم", "می‌روم"), ("كِتاب", "کِتاب"),
                     ("يِ ك‌ ي‌ ١٢", "یِ ک‌ ی‌ ۱۲"), ("ـِ", "\u{0650}")]
        for (original, expected) in cases {
            XCTAssertEqual(Array(PersianNormalizer.normalize(original).utf8), Array(expected.utf8))
        }
    }
    func testExistingGuillemetsPreserveArchivalQuoteExactly() {
        let quote = "«كتاب و ي...\n «مي‌روم» كِتاب ١٢...»"
        let original = "مي‌روم " + quote + " كِتاب"
        XCTAssertEqual(Array(PersianNormalizer.normalize(original).utf8), Array(("می‌روم " + quote + " کِتاب").utf8))
        XCTAssertEqual(PersianNormalizer.normalize("«كتاب و ي»"), "«كتاب و ي»")
    }
    @MainActor func testLiteralDenseConcurrentEditsKeepEveryByte() async {
        let span = "«كتاب ١٢... «يِ»» `مي ١...` https://example.test/مي?x=١٢"
        let prose = "🧑🏽‍💻 می کنم ... كِتاب ١٢؛ café "
        let expected = "🧑🏽‍💻 می‌کنم… کِتاب ۱۲؛ café "
        // Different per-task inputs expose accidental shared document/cache state.
        let correct = await withTaskGroup(of: Bool.self, returning: Bool.self) { g in
            for i in 1...8 {
                g.addTask {
                    let row = "\(i): " + span + "\n"
                    let src = String(repeating: prose + row, count: 40) + "«يِ ١"
                    let want = String(repeating: expected + row, count: 40) + "«يِ ١"
                    return PersianNormalizer.normalize(src).utf8.elementsEqual(want.utf8)
                }
            }
            var ok = true
            for await match in g { ok = ok && match }
            return ok
        }
        XCTAssertTrue(correct)
    }
    func testFreshSettingsAreLocal() {
        XCTAssertEqual(WritingPreferencesData().backend, .offlineRules)
    }
    func testSecretFreeSerializedPreferences() throws {
        var c = WritingPreferencesData()
        c.cloudflareAPIToken = "synthetic-token"
        c.geminiAPIKey = "synthetic-gemini"
        c.groqAPIKey = "synthetic-groq"
        let s = String(decoding: try JSONEncoder().encode(c), as: UTF8.self)
        XCTAssertFalse(s.contains("synthetic-"))
    }
    func testUpdaterManifestAndVersionFailClosed() {
        XCTAssertFalse(SelfUpdater.isNewer("3.1.0-beta.7", than: "3.0.0"))
        XCTAssertFalse(SelfUpdater.isNewer("3.0.1oops", than: "3.0.0"))
        XCTAssertNil(SelfUpdater.officialReleaseURL(for: "v3.0.1-beta.3"))
        XCTAssertNil(SelfUpdater.officialReleaseURL(for: ""))
        XCTAssertEqual(SelfUpdater.officialReleaseURL(for: "v3.1.0")?.absoluteString, "https://github.com/aghamorad/virastar/releases/tag/v3.1.0")
    }
    @MainActor func testStashExactTextAndPrivateFile() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: false)
        defer { try? FileManager.default.removeItem(at: dir) }
        let url = dir.appendingPathComponent("stash.json")
        let s = ClipboardStashStore(fileURL: url)
        s.add("  نمونه\n")
        XCTAssertEqual(s.items.first?.text, "  نمونه\n")
        let a = try FileManager.default.attributesOfItem(atPath: url.path)
        XCTAssertEqual((a[.posixPermissions] as? NSNumber)?.intValue, 0o600)
    }
}
