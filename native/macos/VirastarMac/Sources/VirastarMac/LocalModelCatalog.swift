import Foundation

struct LocalPersianModel: Identifiable, Codable, Hashable, Sendable {
    let id: String
    let name: String
    let persianName: String
    let params: String
    let sizeApprox: String
    let license: String
    let recommended: Bool
    let gated: Bool
    let tagline: String
    let hfRepo: String
    let hfUrl: String
    let ollamaCmd: String
    let runnerHint: String

    static let defaultModelID = "ibnsina-3b"

    static func loadBundled() -> [LocalPersianModel] {
        guard let url = Bundle.module.url(forResource: "models", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let decoded = try? JSONDecoder().decode([LocalPersianModel].self, from: data),
              !decoded.isEmpty else {
            return []
        }
        return decoded
    }
}
