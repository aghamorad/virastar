import Foundation

struct StashClip: Identifiable, Codable, Equatable, Sendable {
    let id: UUID
    let text: String
    let createdAt: Date
}

/// Persistent Saved Clipboard ("کلیپ‌بورد ذخیره‌شده") so users can stash
/// Persian snippets, leave the app, and come back to copy or edit them anytime.
@MainActor
final class ClipboardStashStore: ObservableObject {
    @Published private(set) var items: [StashClip] = []
    private let fileURL: URL
    private let maxItems = 40

    init(fileURL: URL? = nil) {
        if let custom = fileURL {
            self.fileURL = custom
        } else {
            let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
                ?? FileManager.default.temporaryDirectory
            let dir = base.appendingPathComponent("Virastar", isDirectory: true)
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            self.fileURL = dir.appendingPathComponent("clipboard-stash.json")
        }
        self.items = Self.load(from: self.fileURL)
    }

    func add(_ raw: String) {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        items.removeAll { $0.text == trimmed }
        items.insert(StashClip(id: UUID(), text: trimmed, createdAt: Date()), at: 0)
        if items.count > maxItems {
            items = Array(items.prefix(maxItems))
        }
        persist()
    }

    func remove(id: UUID) {
        items.removeAll { $0.id == id }
        persist()
    }

    func clear() {
        items.removeAll()
        persist()
    }

    private func persist() {
        guard let data = try? JSONEncoder().encode(items) else { return }
        try? data.write(to: fileURL, options: .atomic)
    }

    private static func load(from url: URL) -> [StashClip] {
        guard let data = try? Data(contentsOf: url),
              let decoded = try? JSONDecoder().decode([StashClip].self, from: data) else {
            return []
        }
        return decoded
    }
}
