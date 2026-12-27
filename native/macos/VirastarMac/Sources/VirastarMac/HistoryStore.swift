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
    @Published private(set) var warning: String?
    private var blocked = false
    private let fileURL: URL

    init(fileURL: URL? = nil) {
        if let fileURL { self.fileURL = fileURL; loadSafely(); return }
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let dir = base.appendingPathComponent("Virastar", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        self.fileURL = dir.appendingPathComponent("history.json")
        loadSafely()
    }

    @discardableResult func save(mode: WritingMode, input: String, output: String, isOnline: Bool) -> Bool {
        guard !blocked else { return false }
        let old = items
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
        return persist(previous: old)
    }

    func remove(id: UUID) {
        guard !blocked else { return }
        let old = items
        items.removeAll { $0.id == id }
        _ = persist(previous: old)
    }

    func clearAll() {
        guard !blocked else { return }
        let old = items
        items.removeAll()
        _ = persist(previous: old)
    }

    private func persist(previous: [SavedDraft]) -> Bool {
        do { try PrivateStorage.write(JSONEncoder().encode(items), to: fileURL); warning = nil; return true }
        catch { items = previous; warning = "ذخیره‌سازی روی دیسک انجام نشد. نوشتهٔ قبلی دست‌نخورده است."; return false }
    }

    private func loadSafely() {
        do {
            let data = try Data(contentsOf: fileURL)
            self.items = try JSONDecoder().decode([SavedDraft].self, from: data)
        } catch let error as NSError where error.domain == NSCocoaErrorDomain && error.code == NSFileReadNoSuchFileError { return }
        catch { blocked = true; warning = "فایل ذخیره‌ها خوانده نشد؛ برای حفظ نسخهٔ قبلی چیزی روی آن نوشته نمی‌شود." }
    }
}
