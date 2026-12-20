import AppKit
import CryptoKit
import Foundation

struct MacUpdateInfo: Equatable, Sendable {
    let version: String
    let assetURL: URL?
    let checksumsURL: URL?
}

/// Mandatory 1-click in-app self-updater (75-Year-Old Rule).
/// Quietly checks GitHub Releases (`aghamorad/virastar`), verifies SHA-256 when
/// `SHA256SUMS.txt` is attached, atomically replaces the running `.app` bundle
/// with backup rollback, and relaunches — never dumping users onto GitHub.
@MainActor
final class SelfUpdater: ObservableObject {
    static let currentVersion = "3.0.0"
    static let releasesAPI = URL(string: "https://api.github.com/repos/aghamorad/virastar/releases/latest")!

    @Published var available: MacUpdateInfo?
    @Published var statusMessage: String?
    @Published var isInstalling = false
    @Published var dismissed = false

    func checkQuietly() async {
        var req = URLRequest(url: Self.releasesAPI)
        req.timeoutInterval = 10
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.setValue("VirastarMac/\(Self.currentVersion)", forHTTPHeaderField: "User-Agent")

        do {
            let (data, response) = try await URLSession.shared.data(for: req)
            guard let http = response as? HTTPURLResponse, http.statusCode == 200,
                  let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let tag = obj["tag_name"] as? String else {
                return
            }
            let cleaned = tag.trimmingCharacters(in: .whitespacesAndNewlines)
                .replacingOccurrences(of: "v", with: "", options: [.anchored, .caseInsensitive])
            guard Self.isNewer(cleaned, than: Self.currentVersion) else { return }

            let assets = (obj["assets"] as? [[String: Any]]) ?? []
            let macAsset = assets.first { ($0["name"] as? String)?.lowercased().hasSuffix("mac.zip") == true }
                ?? assets.first { ($0["name"] as? String)?.lowercased().contains("virastar-mac") == true }
            let sumAsset = assets.first { ($0["name"] as? String)?.uppercased() == "SHA256SUMS.TXT" }

            let assetURL = (macAsset?["browser_download_url"] as? String).flatMap(URL.init(string:))
            let checksumsURL = (sumAsset?["browser_download_url"] as? String).flatMap(URL.init(string:))
            if assetURL != nil {
                available = MacUpdateInfo(version: cleaned, assetURL: assetURL, checksumsURL: checksumsURL)
            }
        } catch {
            // Stay silent on network/rate-limit errors so startup stays calm.
        }
    }

    func installAvailableUpdate() async {
        guard let info = available, let assetURL = info.assetURL, !isInstalling else { return }
        isInstalling = true
        statusMessage = "در حال دریافت نسخهٔ \(info.version)…"
        defer { isInstalling = false }

        do {
            let (zipData, resp) = try await URLSession.shared.data(from: assetURL)
            guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
                statusMessage = "دریافت نسخهٔ جدید ناموفق بود."
                return
            }

            if let sumURL = info.checksumsURL {
                let (sumData, _) = try await URLSession.shared.data(from: sumURL)
                let sumText = String(data: sumData, encoding: .utf8) ?? ""
                let digest = SHA256.hash(data: zipData).map { String(format: "%02x", $0) }.joined()
                let assetName = assetURL.lastPathComponent
                let expectedLine = sumText.split(separator: "\n").first { $0.contains(assetName) }
                if let line = expectedLine, !line.lowercased().contains(digest.lowercased()) {
                    statusMessage = "بررسی امنیت فایل (SHA-256) ناموفق بود. نصب لغو شد."
                    return
                }
            }

            let tmpDir = FileManager.default.temporaryDirectory.appendingPathComponent("virastar-update-\(UUID().uuidString)")
            try FileManager.default.createDirectory(at: tmpDir, withIntermediateDirectories: true)
            let zipURL = tmpDir.appendingPathComponent("update.zip")
            try zipData.write(to: zipURL)

            let unzip = Process()
            unzip.executableURL = URL(fileURLWithPath: "/usr/bin/ditto")
            unzip.arguments = ["-x", "-k", zipURL.path, tmpDir.path]
            try unzip.run()
            unzip.waitUntilExit()
            guard unzip.terminationStatus == 0 else {
                statusMessage = "باز کردن فایل به‌روزرسانی ناموفق بود."
                return
            }

            let targetApp = Bundle.main.bundleURL
            let candidates = (try? FileManager.default.contentsOfDirectory(at: tmpDir, includingPropertiesForKeys: nil)) ?? []
            guard let newApp = candidates.first(where: { $0.pathExtension == "app" }) else {
                statusMessage = "بستهٔ برنامه در فایل دریافتی پیدا نشد."
                return
            }

            // Atomic swap with rollback backup via detached shell script after quit.
            let backup = tmpDir.appendingPathComponent("Virastar.backup.app")
            let script = """
            sleep 1
            rm -rf "\(backup.path)"
            mv "\(targetApp.path)" "\(backup.path)" || exit 1
            if mv "\(newApp.path)" "\(targetApp.path)"; then
              open "\(targetApp.path)"
              rm -rf "\(tmpDir.path)"
            else
              mv "\(backup.path)" "\(targetApp.path)"
              open "\(targetApp.path)"
            fi
            """
            let sh = Process()
            sh.executableURL = URL(fileURLWithPath: "/bin/sh")
            sh.arguments = ["-c", script]
            try sh.run()
            NSApp.terminate(nil)
        } catch {
            statusMessage = "به‌روزرسانی انجام نشد."
        }
    }

    nonisolated static func isNewer(_ candidate: String, than current: String) -> Bool {
        let a = candidate.split(separator: ".").compactMap { Int($0.filter(\.isNumber)) }
        let b = current.split(separator: ".").compactMap { Int($0.filter(\.isNumber)) }
        for i in 0..<max(a.count, b.count) {
            let x = i < a.count ? a[i] : 0
            let y = i < b.count ? b[i] : 0
            if x != y { return x > y }
        }
        return false
    }
}
