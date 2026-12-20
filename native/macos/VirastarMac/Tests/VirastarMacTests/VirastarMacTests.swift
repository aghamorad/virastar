import XCTest
@testable import VirastarMac

final class VirastarMacTests: XCTestCase {
    func testModesLoadAllThirteenUnique() {
        let modes = WritingMode.loadBundled()
        XCTAssertEqual(modes.count, 13)
        XCTAssertEqual(Set(modes.map(\.id)).count, 13)
    }

    func testPersianNormalizerFixesArabicCharsAndDigits() {
        let raw = "كتاب و مدرسة ١٢٣"
        let normalized = PersianNormalizer.normalize(raw)
        XCTAssertEqual(normalized, "کتاب و مدرسه ۱۲۳")
    }

    func testPersianNormalizerInsertsHalfSpaceWithoutBreakingNouns() {
        XCTAssertEqual(PersianNormalizer.normalize("می خواهم"), "می\u{200C}خواهم")
        XCTAssertEqual(PersianNormalizer.normalize("کتاب ها"), "کتاب\u{200C}ها")
        XCTAssertEqual(PersianNormalizer.normalize("میدان و میوه"), "میدان و میوه")
    }

    func testDiffEngineBuildsExactChanges() {
        let before = "سلام استاد تمرین رو فرستادم"
        let after = "سلام استاد، تمرین را ارسال کردم"
        let hunks = DiffEngine.buildHunks(before: before, after: after)
        XCTAssertGreaterThanOrEqual(DiffEngine.countChanges(hunks), 2)
        XCTAssertEqual(hunks.map(\.before).joined(), before)
        XCTAssertEqual(hunks.map(\.after).joined(), after)
    }

    func testLocalModelCatalogDefaultsToIbnSina3B() {
        let models = LocalPersianModel.loadBundled()
        XCTAssertEqual(models.count, 5)
        XCTAssertTrue(models.contains(where: { $0.id == "ibnsina-3b" && $0.recommended }))
        XCTAssertTrue(models.contains(where: { $0.id == "ibnsina-1.5b" }))
        XCTAssertTrue(models.contains(where: { $0.id == "ibnsina-30b-chat" }))
        XCTAssertTrue(models.contains(where: { $0.id == "dorna2-8b" }))
        XCTAssertTrue(models.contains(where: { $0.id == "diba-base" }))
    }

    func testSelfUpdaterVersionComparison() {
        XCTAssertTrue(SelfUpdater.isNewer("3.1.0", than: "3.0.0"))
        XCTAssertTrue(SelfUpdater.isNewer("3.0.1", than: "3.0.0"))
        XCTAssertFalse(SelfUpdater.isNewer("3.0.0", than: "3.0.0"))
        XCTAssertFalse(SelfUpdater.isNewer("2.9.9", than: "3.0.0"))
    }
}
