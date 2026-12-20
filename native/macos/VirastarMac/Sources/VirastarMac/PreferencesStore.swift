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

enum AIBackend: String, CaseIterable, Codable, Identifiable, Sendable {
    case workersAI = "workersai"
    case byoCloudflare = "byo-cloudflare"
    case directGemini = "direct-gemini"
    case directGroq = "direct-groq"
    case localOpenAI = "local-openai"
    case offlineRules = "offline-rules"

    var id: String { rawValue }

    var title: String {
        switch self {
        case .workersAI: return "کلودفلر ویراستار (پیش‌فرض)"
        case .byoCloudflare: return "کلید شخصی کلودفلر"
        case .directGemini: return "Google Gemini (کلید شخصی)"
        case .directGroq: return "Groq (سریع · کلید شخصی)"
        case .localOpenAI: return "سرور محلی مک (oMLX / Ollama / LM Studio)"
        case .offlineRules: return "فقط آفلاین (قواعد فارسی)"
        }
    }

    var shortLabel: String {
        switch self {
        case .workersAI: return "کلودفلر"
        case .byoCloudflare: return "کلودفلر شخصی"
        case .directGemini: return "Gemini"
        case .directGroq: return "Groq"
        case .localOpenAI: return "سرور محلی"
        case .offlineRules: return "آفلاین"
        }
    }

    var subtitle: String {
        switch self {
        case .workersAI: return "آمادهٔ کار، بدون نیاز به حساب یا کلید."
        case .byoCloudflare: return "سهمیهٔ رایگان جداگانه با Account ID و Token شما."
        case .directGemini: return "اتصال مستقیم با کلید رایگان Google AI Studio."
        case .directGroq: return "پاسخ‌گویی فوق‌سریع با کلید Groq."
        case .localOpenAI: return "اجرای کامل روی مک با IbnSina 3B، Qwen یا هر مدل محلی."
        case .offlineRules: return "اصلاح فوری نیم‌فاصله، حروف عربی و نشانه‌گذاری بدون اینترنت."
        }
    }
}

struct ModelPreset: Identifiable, Hashable, Sendable {
    let id: String
    let label: String

    static let cloudflare: [ModelPreset] = [
        ModelPreset(id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", label: "Llama 3.3 70B (پایدار و سریع)"),
        ModelPreset(id: "@cf/google/gemma-4-26b-a4b-it", label: "Gemma 4 26B (نثر فارسی عالی)"),
        ModelPreset(id: "@cf/google/gemma-3-12b-it", label: "Gemma 3 12B (سبک و چابک)"),
        ModelPreset(id: "@cf/mistralai/mistral-small-3.1-24b-instruct", label: "Mistral Small 24B (رسمی و دقیق)"),
        ModelPreset(id: "@cf/qwen/qwen3-30b-a3b-fp8", label: "Qwen 3 30B MoE"),
    ]

    static let gemini: [ModelPreset] = [
        ModelPreset(id: "gemini-2.5-flash", label: "Gemini 2.5 Flash (سریع)"),
        ModelPreset(id: "gemini-2.5-pro", label: "Gemini 2.5 Pro (دقیق‌تر)"),
    ]

    static let groq: [ModelPreset] = [
        ModelPreset(id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B"),
        ModelPreset(id: "qwen-qwq-32b", label: "Qwen 32B"),
    ]
}

struct WritingPreferencesData: Codable, Sendable {
    var length: EditLength = .normal
    var intensity: EditIntensity = .balanced
    var glossary: [String] = []
    var preferredLocalModelID: String = LocalPersianModel.defaultModelID

    // Real AI Provider, Model & API Key Configuration
    var backend: AIBackend = .workersAI
    var cloudflareModel: String = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
    var cloudflareAccountID: String = ""
    var cloudflareAPIToken: String = ""
    var geminiAPIKey: String = ""
    var geminiModel: String = "gemini-2.5-flash"
    var groqAPIKey: String = ""
    var groqModel: String = "llama-3.3-70b-versatile"
    var localEndpoint: String = "http://127.0.0.1:8000/v1"
    var localModel: String = LocalPersianModel.defaultModelID

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        length = try c.decodeIfPresent(EditLength.self, forKey: .length) ?? .normal
        intensity = try c.decodeIfPresent(EditIntensity.self, forKey: .intensity) ?? .balanced
        glossary = try c.decodeIfPresent([String].self, forKey: .glossary) ?? []
        preferredLocalModelID = try c.decodeIfPresent(String.self, forKey: .preferredLocalModelID) ?? LocalPersianModel.defaultModelID
        backend = try c.decodeIfPresent(AIBackend.self, forKey: .backend) ?? .workersAI
        cloudflareModel = try c.decodeIfPresent(String.self, forKey: .cloudflareModel) ?? "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
        cloudflareAccountID = try c.decodeIfPresent(String.self, forKey: .cloudflareAccountID) ?? ""
        cloudflareAPIToken = try c.decodeIfPresent(String.self, forKey: .cloudflareAPIToken) ?? ""
        geminiAPIKey = try c.decodeIfPresent(String.self, forKey: .geminiAPIKey) ?? ""
        geminiModel = try c.decodeIfPresent(String.self, forKey: .geminiModel) ?? "gemini-2.5-flash"
        groqAPIKey = try c.decodeIfPresent(String.self, forKey: .groqAPIKey) ?? ""
        groqModel = try c.decodeIfPresent(String.self, forKey: .groqModel) ?? "llama-3.3-70b-versatile"
        localEndpoint = try c.decodeIfPresent(String.self, forKey: .localEndpoint) ?? "http://127.0.0.1:8000/v1"
        localModel = try c.decodeIfPresent(String.self, forKey: .localModel) ?? LocalPersianModel.defaultModelID
    }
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

    func activeModelLabel() -> String {
        switch data.backend {
        case .workersAI, .byoCloudflare:
            return ModelPreset.cloudflare.first(where: { $0.id == data.cloudflareModel })?.label ?? data.cloudflareModel
        case .directGemini:
            return data.geminiModel
        case .directGroq:
            return data.groqModel
        case .localOpenAI:
            return data.localModel
        case .offlineRules:
            return "قواعد فارسی"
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
