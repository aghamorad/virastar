import Foundation

enum EditLength: String, CaseIterable, Codable, Identifiable, Sendable {
    case shorter
    case normal
    case longer

    var id: String { rawValue }
    var label: String {
        switch self {
        case .shorter: return "کوتاه‌تر"
        case .normal: return "عادی"
        case .longer: return "مفصل‌تر"
        }
    }
}

enum EditIntensity: String, CaseIterable, Codable, Identifiable, Sendable {
    case light
    case balanced
    case full

    var id: String { rawValue }
    var label: String {
        switch self {
        case .light: return "فقط اصلاح"
        case .balanced: return "متعادل"
        case .full: return "بازنویسی کامل"
        }
    }
}

struct WritingPreferencesData: Codable, Sendable {
    var length: EditLength = .normal
    var intensity: EditIntensity = .balanced
    var glossary: [String] = []
    var preferredLocalModelID: String = LocalPersianModel.defaultModelID
}

@MainActor
final class PreferencesStore: ObservableObject {
    @Published var data: WritingPreferencesData {
        didSet { persist() }
    }

    private let fileURL: URL

    init() {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let dir = base.appendingPathComponent("Virastar", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        self.fileURL = dir.appendingPathComponent("preferences.json")
        if let raw = try? Data(contentsOf: fileURL),
           let decoded = try? JSONDecoder().decode(WritingPreferencesData.self, from: raw) {
            self.data = decoded
        } else {
            self.data = WritingPreferencesData()
        }
    }

    func addGlossaryTerm(_ term: String) {
        let cleaned = term.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleaned.isEmpty, !data.glossary.contains(cleaned) else { return }
        data.glossary.append(cleaned)
    }

    func removeGlossaryTerm(_ term: String) {
        data.glossary.removeAll { $0 == term }
    }

    func constraintSuffix() -> String {
        var parts: [String] = []
        switch data.length {
        case .shorter:
            parts.append("متن را کوتاه‌تر، فشرده‌تر و بدون حاشیه بنویس.")
        case .longer:
            parts.append("متن را کمی مفصل‌تر و روان‌تر بازنویسی کن، بدون افزودن واقعیت جعلی.")
        case .normal:
            break
        }
        switch data.intensity {
        case .light:
            parts.append("تغییرات را به حداقل برسان و فقط غلط‌های روشن، نیم‌فاصله و نشانه‌گذاری را اصلاح کن.")
        case .full:
            parts.append("ساختار جمله‌ها را در صورت نیاز کاملاً بازسازی کن تا نثر نهایی روان و حرفه‌ای شود.")
        case .balanced:
            break
        }
        if !data.glossary.isEmpty {
            parts.append("این واژه‌ها و نام‌ها را دقیقاً با همین املا حفظ کن: \(data.glossary.joined(separator: "، ")).")
        }
        return parts.joined(separator: "\n")
    }

    private func persist() {
        guard let encoded = try? JSONEncoder().encode(data) else { return }
        try? encoded.write(to: fileURL, options: .atomic)
    }
}
