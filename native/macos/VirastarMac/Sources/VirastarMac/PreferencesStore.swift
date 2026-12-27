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
        case .workersAI: return "سرویس ابری ویراستار"
        case .byoCloudflare: return "کلید شخصی کلودفلر"
        case .directGemini: return "Google Gemini (کلید شخصی)"
        case .directGroq: return "Groq (سریع · کلید شخصی)"
        case .localOpenAI: return "سرور محلی مک (oMLX / Ollama / LM Studio)"
        case .offlineRules: return "فقط آفلاین (قواعد فارسی)"
        }
    }

    var sendsOffDevice: Bool { self != .offlineRules && self != .localOpenAI }

    var shortLabel: String {
        switch self {
        case .workersAI: return "سرویس ابری ویراستار"
        case .byoCloudflare: return "کلودفلر شخصی"
        case .directGemini: return "Gemini"
        case .directGroq: return "Groq"
        case .localOpenAI: return "سرور محلی"
        case .offlineRules: return "آفلاین"
        }
    }

    var subtitle: String {
        switch self {
        case .workersAI: return "با انتخاب این گزینه، متن به سرویس ویراستار و ارائه‌دهندهٔ ابری آن فرستاده می‌شود."
        case .byoCloudflare: return "ارسال مستقیم متن به Cloudflare با توکن شخصی شما."
        case .directGemini: return "ارسال متن به Google Gemini با کلید شخصی."
        case .directGroq: return "ارسال متن به Groq با کلید شخصی."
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

struct WritingPreferencesData: Codable, Equatable, Sendable {
    var length: EditLength = .normal
    var intensity: EditIntensity = .balanced
    var glossary: [String] = []
    var preferredLocalModelID: String = LocalPersianModel.defaultModelID

    // Real AI Provider, Model & API Key Configuration
    var backend: AIBackend = .offlineRules
    var cloudflareModel: String = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
    var cloudflareAccountID: String = ""
    var cloudflareAPIToken: String = ""
    var geminiAPIKey: String = ""
    var geminiModel: String = "gemini-2.5-flash"
    var groqAPIKey: String = ""
    var groqModel: String = "llama-3.3-70b-versatile"
    var localEndpoint: String = "http://127.0.0.1:8000/v1"
    var localModel: String = LocalPersianModel.defaultModelID

    enum CodingKeys: String, CodingKey { case length, intensity, glossary, preferredLocalModelID, backend, cloudflareModel, cloudflareAccountID, cloudflareAPIToken, geminiAPIKey, geminiModel, groqAPIKey, groqModel, localEndpoint, localModel }

    init() {}

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(length, forKey: .length)
        try c.encode(intensity, forKey: .intensity)
        try c.encode(glossary, forKey: .glossary)
        try c.encode(preferredLocalModelID, forKey: .preferredLocalModelID)
        try c.encode(backend, forKey: .backend)
        try c.encode(cloudflareModel, forKey: .cloudflareModel)
        try c.encode(cloudflareAccountID, forKey: .cloudflareAccountID)
        try c.encode(geminiModel, forKey: .geminiModel)
        try c.encode(groqModel, forKey: .groqModel)
        try c.encode(localEndpoint, forKey: .localEndpoint)
        try c.encode(localModel, forKey: .localModel)
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        length = try c.decodeIfPresent(EditLength.self, forKey: .length) ?? .normal
        intensity = try c.decodeIfPresent(EditIntensity.self, forKey: .intensity) ?? .balanced
        glossary = try c.decodeIfPresent([String].self, forKey: .glossary) ?? []
        preferredLocalModelID = try c.decodeIfPresent(String.self, forKey: .preferredLocalModelID) ?? LocalPersianModel.defaultModelID
        backend = try c.decodeIfPresent(AIBackend.self, forKey: .backend) ?? .offlineRules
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
        didSet { persist(previous: oldValue) }
    }

    private let fileURL: URL

    private let vault: SecretVault
    @Published private(set) var persistenceWarning: String?
    private var legacyPending = false
    private var undecodableFile = false

    init(fileURL: URL? = nil, vault: SecretVault = SystemSecretVault()) {
        self.vault = vault
        if let fileURL { self.fileURL = fileURL } else {
            let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
            let dir = base.appendingPathComponent("Virastar", isDirectory: true)
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
            self.fileURL = dir.appendingPathComponent("preferences.json")
        }
        let raw = try? Data(contentsOf: self.fileURL)
        let decoded = raw.flatMap { try? JSONDecoder().decode(WritingPreferencesData.self, from: $0) }
        if decoded == nil && (raw != nil || FileManager.default.fileExists(atPath:self.fileURL.path)) {
            self.data = WritingPreferencesData(); undecodableFile = true
            persistenceWarning = "تنظیمات قبلی خوانده نشد؛ برای جلوگیری از پاک شدن آن‌ها، تغییرات این نشست ذخیره نمی‌شوند."
            return
        }
        var loaded = decoded ?? WritingPreferencesData()
        let legacy = ProviderSecret.allCases.filter { !loaded[keyPath: $0.field].isEmpty }
        self.data = loaded
        do {
            // Complete all writes before removing even one legacy credential.
            for key in legacy { try vault.put(loaded[keyPath: key.field], for: key) }
            for key in ProviderSecret.allCases where !legacy.contains(key) {
                if let value = try vault.get(key) { loaded[keyPath: key.field] = value }
            }
            if !legacy.isEmpty { try PrivateStorage.write(JSONEncoder().encode(loaded), to: self.fileURL) }
            self.data = loaded
        } catch {
            legacyPending = !legacy.isEmpty
            persistenceWarning = "دسترسی به کلیددان مک یا ذخیرهٔ تنظیمات ممکن نشد. اطلاعات قبلی حذف نشد."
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

    private func persist(previous: WritingPreferencesData) {
        guard !undecodableFile else { return }
        do {
            for key in ProviderSecret.allCases where (legacyPending && !data[keyPath: key.field].isEmpty) || data[keyPath: key.field] != previous[keyPath: key.field] {
                try vault.put(data[keyPath: key.field], for: key)
            }
            try PrivateStorage.write(JSONEncoder().encode(data), to: fileURL)
            legacyPending = false
            persistenceWarning = nil
        } catch {
            persistenceWarning = "تنظیمات ذخیره نشد. به کلیددان مک و پوشهٔ برنامه دسترسی بدهید و دوباره تلاش کنید."
        }
    }
}
