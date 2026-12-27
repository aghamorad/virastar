import Foundation

/// New starts/edits invalidate the previous operation even if the transport
/// ignores cancellation. Source identity is byte-exact, not Swift's canonical
/// Unicode equality, so an import or character normalization cannot reuse it.
@MainActor
final class RewriteJob: ObservableObject {
    @Published private(set) var busy = false
    private var current: UUID?
    private var task: Task<Void, Never>?
    func start(_ operation: @escaping @MainActor (UUID) async -> Void) {
        cancel()
        let id = UUID(); current = id; busy = true
        task = Task {
            await operation(id)
            if current == id { busy = false; current = nil; task = nil }
        }
    }
    func accepts(_ id: UUID, source: String, currentText: String) -> Bool {
        current == id && source.utf8.elementsEqual(currentText.utf8) && !Task.isCancelled
    }
    func cancel() {
        current = nil; task?.cancel(); task = nil; busy = false
    }
}
