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
                await checkViaRedirect()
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
            await checkViaRedirect()
        }
    }

    private func checkViaRedirect() async {
        guard let latestPage = URL(string: "https://github.com/aghamorad/virastar/releases/latest") else { return }
        var headReq = URLRequest(url: latestPage, timeoutInterval: 10)
        headReq.httpMethod = "HEAD"
        headReq.setValue("VirastarMac/\(Self.currentVersion)", forHTTPHeaderField: "User-Agent")
        guard let (_, resp) = try? await URLSession.shared.data(for: headReq),
              let http = resp as? HTTPURLResponse, (200...399).contains(http.statusCode),
              let finalURL = http.url else { return }
        let comps = finalURL.pathComponents
        guard let idx = comps.firstIndex(of: "tag"), idx + 1 < comps.count else { return }
        let rawTag = comps[idx + 1]
        let cleaned = rawTag.replacingOccurrences(of: "v", with: "", options: [.anchored, .caseInsensitive])
        guard Self.isNewer(cleaned, than: Self.currentVersion) else { return }
        guard let sumsURL = URL(string: "https://github.com/aghamorad/virastar/releases/download/\(rawTag)/SHA256SUMS.txt"),
              let (sumsData, sumsResp) = try? await URLSession.shared.data(from: sumsURL),
              let sHttp = sumsResp as? HTTPURLResponse, (200..<300).contains(sHttp.statusCode),
              let sumsText = String(data: sumsData, encoding: .utf8) else { return }
        for raw in sumsText.replacingOccurrences(of: "\r\n", with: "\n").split(separator: "\n") {
            let parts = raw.split(whereSeparator: { $0 == " " || $0 == "\t" })
            guard parts.count >= 2 else { continue }
            let fname = String(parts.last!).trimmingCharacters(in: CharacterSet(charactersIn: "*"))
            let low = fname.lowercased()
            if (low.hasSuffix("mac.zip") || low.contains("virastar-mac")),
               let dl = URL(string: "https://github.com/aghamorad/virastar/releases/download/\(rawTag)/\(fname)") {
                available = MacUpdateInfo(version: cleaned, assetURL: dl, checksumsURL: sumsURL)
                return
            }
        }
    }

    nonisolated static func isAllowedUpdateURL(_ url: URL) -> Bool {
        guard url.scheme?.lowercased() == "https",
              let host = url.host?.lowercased() else { return false }
        return host == "github.com"
            || host == "objects.githubusercontent.com"
            || host == "release-assets.githubusercontent.com"
    }

    nonisolated static func parseExpectedSHA256(_ text: String, assetName: String) -> String? {
        let target = assetName.trimmingCharacters(in: .whitespacesAndNewlines)
        for raw in text.replacingOccurrences(of: "\r\n", with: "\n").split(separator: "\n") {
            let parts = raw.trimmingCharacters(in: .whitespaces).split(whereSeparator: { $0 == " " || $0 == "\t" })
            guard parts.count >= 2 else { continue }
            let hash = parts[0].lowercased()
            let file = String(parts[1]).trimmingCharacters(in: CharacterSet(charactersIn: "*")).split(separator: "/").last.map(String.init) ?? ""
            if hash.count == 64, hash.allSatisfy({ $0.isHexDigit }), file.caseInsensitiveCompare(target) == .orderedSame {
                return hash
            }
        }
        return nil
    }

    func installAvailableUpdate() async {
        guard let info = available, let assetURL = info.assetURL, !isInstalling else { return }
        guard Self.isAllowedUpdateURL(assetURL) else {
            statusMessage = "پیوند دریافت از دامنهٔ رسمی GitHub HTTPS نیست؛ نصب لغو شد."
            return
        }
        guard let sumURL = info.checksumsURL, Self.isAllowedUpdateURL(sumURL) else {
            statusMessage = "این نسخه فایل SHA256SUMS.txt ندارد؛ نصب تأییدنشده انجام نشد."
            return
        }
        isInstalling = true
        statusMessage = "در حال دریافت نسخهٔ \(info.version)…"
        defer { isInstalling = false }

        do {
            let (zipData, resp) = try await URLSession.shared.data(from: assetURL)
            guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
                statusMessage = "دریافت نسخهٔ جدید ناموفق بود."
                return
            }

            let (sumData, sumResp) = try await URLSession.shared.data(from: sumURL)
            guard let sumHTTP = sumResp as? HTTPURLResponse, (200..<300).contains(sumHTTP.statusCode),
                  let sumText = String(data: sumData, encoding: .utf8),
                  let expected = Self.parseExpectedSHA256(sumText, assetName: assetURL.lastPathComponent) else {
                statusMessage = "بررسی امنیت فایل (SHA-256) ناموفق بود. نصب لغو شد."
                return
            }
            let digest = SHA256.hash(data: zipData).map { String(format: "%02x", $0) }.joined()
            guard digest.lowercased() == expected.lowercased() else {
                statusMessage = "بررسی امنیت فایل (SHA-256) ناموفق بود. نصب لغو شد."
                return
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
            rm -rf "$2"
            mv "$1" "$2" || exit 1
            if mv "$3" "$1"; then
              open "$1"
              rm -rf "$4"
            else
              mv "$2" "$1"
              open "$1"
            fi
            """
            let sh = Process()
            sh.executableURL = URL(fileURLWithPath: "/bin/sh")
            sh.arguments = ["-c", script, "virastar-update", targetApp.path, backup.path, newApp.path, tmpDir.path]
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
