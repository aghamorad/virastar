import Foundation

struct WritingMode: Identifiable, Codable, Hashable, Sendable {
    let id: String
    let label: String
    let tagline: String
    let description: String
    let group: String
    let register: String
    let instruction: String

    static let quickIDs = ["tashih", "rasmi", "edari", "daneshgahi", "khodmani", "adabi"]

    static func loadBundled() -> [WritingMode] {
        guard let url = Bundle.module.url(forResource: "modes", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let decoded = try? JSONDecoder().decode([WritingMode].self, from: data),
              !decoded.isEmpty else {
            return [
                WritingMode(
                    id: "tashih",
                    label: "اصلاح",
                    tagline: "غلط‌گیری نوشته",
                    description: "غلط‌های املایی و نیم‌فاصله‌ها را اصلاح می‌کند.",
                    group: "practical",
                    register: "standard",
                    instruction: "متن فارسی را فقط اصلاح کن و فقط متن اصلاح‌شده را برگردان."
                )
            ]
        }
        return decoded
    }
}
