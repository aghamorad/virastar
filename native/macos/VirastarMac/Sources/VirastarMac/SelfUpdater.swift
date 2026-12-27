import AppKit
import Foundation

struct MacUpdateInfo: Equatable, Sendable {
    let version: String
}

/// This ad-hoc build has no pinned distribution signing identity. Offer a
/// user-initiated official release page; never unpack or replace a running app.
@MainActor
final class SelfUpdater: ObservableObject {
    static let currentVersion = "3.0.1"
    static let releasesAPI = URL(string: "https://api.github.com/repos/aghamorad/virastar/releases/latest")!
    @Published var available: MacUpdateInfo?
    @Published var statusMessage: String?
    @Published var dismissed = false
    private var checking = false

    func checkQuietly(send: DataTransport = PrivateTransport.send) async {
        guard !checking else { return }; checking = true; defer { checking = false }
        var req = URLRequest(url: Self.releasesAPI, timeoutInterval: 10)
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        do {
            let (data, response) = try await send(req)
            guard !Task.isCancelled, let http = response as? HTTPURLResponse, http.statusCode == 200,
                  let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                  obj["draft"] as? Bool == false, obj["prerelease"] as? Bool == false,
                  let tag = obj["tag_name"] as? String,
                  let assets = obj["assets"] as? [[String:Any]] else { throw URLError(.badServerResponse) }
            let version = tag.hasPrefix("v") ? String(tag.dropFirst()) : tag
            guard Self.officialReleaseURL(for: tag) != nil else { throw URLError(.cannotParseResponse) }
            // Never offer Android/web releases to a Mac user.
            let hasMac = assets.contains { asset in
                guard let name = (asset["name"] as? String)?.lowercased() else { return false }
                return name.hasPrefix("virastar") && (name.contains("mac") || name.contains("darwin"))
                    && (name.hasSuffix(".zip") || name.hasSuffix(".dmg"))
            }
            if hasMac && Self.isNewer(version, than: Self.currentVersion) {
                available = MacUpdateInfo(version: tag); dismissed = false; statusMessage = nil
            } else {
                available = nil; statusMessage = "نسخهٔ جدیدی برای مک پیدا نشد."
            }
        } catch { available = nil; statusMessage = "بررسی نسخهٔ مک ممکن نشد. بعداً دوباره امتحان کنید." }
    }

    func openOfficialRelease() {
        guard let tag = available?.version, let url = Self.officialReleaseURL(for: tag) else { return }
        if !NSWorkspace.shared.open(url) { statusMessage = "صفحهٔ رسمی نسخه باز نشد." }
    }

    nonisolated static func officialReleaseURL(for tag: String) -> URL? {
        let version = tag.hasPrefix("v") ? String(tag.dropFirst()) : tag
        guard components(version) != nil else { return nil }
        return URL(string: "https://github.com/aghamorad/virastar/releases/tag/\(tag)")
    }
    private nonisolated static func components(_ value: String) -> [Int]? {
        let p = value.split(separator: ".", omittingEmptySubsequences: false)
        guard p.count == 3, p.allSatisfy({ !$0.isEmpty && $0.utf8.allSatisfy({ (48...57).contains($0) }) && ($0.count == 1 || $0.first != "0") && Int($0) != nil }) else { return nil }
        return p.compactMap { Int($0) }
    }
    nonisolated static func isNewer(_ candidate: String, than current: String) -> Bool {
        guard let a = components(candidate), let b = components(current) else { return false }
        return b.lexicographicallyPrecedes(a)
    }
}
