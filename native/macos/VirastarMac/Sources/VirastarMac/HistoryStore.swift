import Foundation

struct SavedDraft: Identifiable, Codable, Sendable {
    let id: UUID
    let date: Date
    let modeID: String
    let modeLabel: String
    let input: String
    let output: String
    let isOnline: Bool
}

@MainActor
final class HistoryStore: ObservableObject {
    @Published private(set) var items: [SavedDraft] = []
    private let fileURL: URL

    init() {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let dir = base.appendingPathComponent("Virastar", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        self.fileURL = dir.appendingPathComponent("history.json")
        self.items = Self.load(from: fileURL)
    }

    func save(mode: WritingMode, input: String, output: String, isOnline: Bool) {
        let entry = SavedDraft(
            id: UUID(),
            date: Date(),
            modeID: mode.id,
            modeLabel: mode.label,
            input: input,
            output: output,
            isOnline: isOnline
        )
        items.insert(entry, at: 0)
        if items.count > 100 {
            items = Array(items.prefix(100))
        }
        persist()
    }

    func remove(id: UUID) {
        items.removeAll { $0.id == id }
        persist()
    }

    func clearAll() {
        items.removeAll()
        persist()
    }

    private func persist() {
        guard let data = try? JSONEncoder().encode(items) else { return }
        try? data.write(to: fileURL, options: .atomic)
    }

    private static func load(from url: URL) -> [SavedDraft] {
        guard let data = try? Data(contentsOf: url),
              let decoded = try? JSONDecoder().decode([SavedDraft].self, from: data) else {
            return []
        }
        return decoded
    }
}
