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
    @Published private(set) var warning: String?
    private var blocked = false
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
        loadSafely()
    }

    @discardableResult func add(_ raw: String) -> Bool {
        guard !blocked else { return false }
        let old = items
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return false }
        items.removeAll { $0.text.utf8.elementsEqual(raw.utf8) }
        items.insert(StashClip(id: UUID(), text: raw, createdAt: Date()), at: 0)
        if items.count > maxItems {
            items = Array(items.prefix(maxItems))
        }
        return persist(previous: old)
    }

    func remove(id: UUID) {
        guard !blocked else { return }
        let old = items
        items.removeAll { $0.id == id }
        _ = persist(previous: old)
    }

    func clear() {
        guard !blocked else { return }
        let old = items
        items.removeAll()
        _ = persist(previous: old)
    }

    private func persist(previous: [StashClip]) -> Bool {
        do { try PrivateStorage.write(JSONEncoder().encode(items), to: fileURL); warning = nil; return true }
        catch { items = previous; warning = "ذخیره‌سازی روی دیسک انجام نشد. نوشتهٔ قبلی دست‌نخورده است."; return false }
    }

    private func loadSafely() {
        do {
            let data = try Data(contentsOf: fileURL)
            self.items = try JSONDecoder().decode([StashClip].self, from: data)
        } catch let error as NSError where error.domain == NSCocoaErrorDomain && error.code == NSFileReadNoSuchFileError { return }
        catch { blocked = true; warning = "فایل ذخیره‌ها خوانده نشد؛ برای حفظ نسخهٔ قبلی چیزی روی آن نوشته نمی‌شود." }
    }
}
