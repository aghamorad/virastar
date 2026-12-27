import Foundation
import XCTest
import Synchronization
@testable import VirastarMac

private final class FakeVault: SecretVault {
    var values: [ProviderSecret:String] = [:]
    var unavailable = false
    func get(_ k: ProviderSecret) throws -> String? { values[k] }
    func put(_ v: String, for k: ProviderSecret) throws {
        if unavailable { throw CocoaError(.fileWriteNoPermission) }
        values[k] = v
    }
}
@MainActor final class NativeBoundaryTests: XCTestCase {
    let source = "  می کنم\n\n"
    func testDenyRemoteLocalMissingOwnKeyAndOfflineSwitchWithoutSending() async {
        let noIO: DataTransport = { _ in XCTFail("No request expected"); throw URLError(.notConnectedToInternet) }
        let mode = WritingMode.loadBundled()[0]
        var cfg = WritingPreferencesData(); cfg.backend = .localOpenAI; cfg.localEndpoint = "https://example.invalid/v1"
        for (backend,offline) in [(AIBackend.localOpenAI,false),(.byoCloudflare,false),(.directGemini,true),(.directGroq,false),(.workersAI,true)] {
            cfg.backend = backend
            let r = await VirastarClient.rewrite(text: source, mode: mode, offlineOnly: offline, config: cfg, send: noIO)
            XCTAssertFalse(r.isOnline); XCTAssertEqual(r.text, "  می‌کنم\n\n")
        }
    }
    func testExactSubmittedSourceAndProviderIsolation() async {
        let mode = WritingMode.loadBundled()[0], original = source
        for backend in [AIBackend.byoCloudflare,.workersAI,.directGemini,.directGroq,.localOpenAI] {
            var cfg = WritingPreferencesData(); cfg.backend = backend
            cfg.cloudflareAccountID = String(repeating: "a", count: 32)
            cfg.cloudflareAPIToken = "synthetic-cf"; cfg.geminiAPIKey = "synthetic-gemini"; cfg.groqAPIKey = "synthetic-groq"
            let r = await VirastarClient.rewrite(text: original, mode: mode, offlineOnly: false, config: cfg, normalize: { _ in
                XCTFail("Successful provider results must not compute the offline fallback")
                return "unused"
            }) { req in
                let url = try XCTUnwrap(req.url)
                let body = try XCTUnwrap(JSONSerialization.jsonObject(with: req.httpBody ?? Data()) as? [String:Any])
                XCTAssertNil(url.query); XCTAssertFalse(url.absoluteString.contains("synthetic"))
                let hosts: [AIBackend:String] = [.byoCloudflare:"api.cloudflare.com",.workersAI:"virastar-edit.kharkhan.workers.dev",.directGemini:"generativelanguage.googleapis.com",.directGroq:"api.groq.com",.localOpenAI:"127.0.0.1"]
                XCTAssertEqual(url.host, hosts[backend]); XCTAssertEqual(req.httpMethod,"POST")
                XCTAssertEqual(req.value(forHTTPHeaderField:"x-goog-api-key"),backend == .directGemini ? "synthetic-gemini" : nil)
                XCTAssertEqual(req.value(forHTTPHeaderField:"Authorization"),backend == .directGroq ? "Bearer synthetic-groq" : backend == .byoCloudflare ? "Bearer synthetic-cf" : nil)
                let sent: String?
                if backend == .directGemini {
                    sent = (((body["contents"] as? [[String:Any]])?.first?["parts"] as? [[String:Any]])?.first?["text"] as? String)
                } else { sent = (body["messages"] as? [[String:String]])?.last?["content"] }
                XCTAssertEqual(sent, original)
                let data: [String:Any] = backend == .byoCloudflare ? ["result":["response":"پاسخ"]] : backend == .directGemini ? ["candidates":[["content":["parts":[["text":"پاسخ"]]]]]] : ["text":"پاسخ"]
                return (try JSONSerialization.data(withJSONObject: data), HTTPURLResponse(url: url,statusCode:200,httpVersion:nil,headerFields:nil)!)
            }
            XCTAssertEqual(r.text,"پاسخ"); XCTAssertEqual(r.isOnline, backend != .localOpenAI); XCTAssertEqual(r.usedLocalModel,backend == .localOpenAI)
        }
    }
    func testFailedFakeTransportComputesExactlyOneOfflineFallback() async {
        let calls = Mutex(0)
        var config = WritingPreferencesData()
        config.backend = .localOpenAI
        config.localEndpoint = "http://127.0.0.1:12345/v1"
        let text = "  می کنم «كتاب ١٢...»\n"
        let result = await VirastarClient.rewrite(text:text, mode:WritingMode.loadBundled()[0], offlineOnly:false, config:config, normalize: {
            calls.withLock { $0 += 1 }
            return PersianNormalizer.normalize($0)
        }, send: { _ in throw URLError(.notConnectedToInternet) })
        XCTAssertEqual(calls.withLock { $0 }, 1)
        XCTAssertTrue(result.text.utf8.elementsEqual("  می‌کنم «كتاب ١٢...»\n".utf8))
        XCTAssertFalse(result.isOnline)
        XCTAssertFalse(result.usedLocalModel)
    }
    func testInterruptedMigrationPreservesLegacyUntilVaultAccepts() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: false)
        defer { try? FileManager.default.removeItem(at: dir) }
        let file = dir.appendingPathComponent("preferences.json"), raw = Data(#"{"geminiAPIKey":"synthetic-only","localModel":"kept-model"}"#.utf8)
        try raw.write(to: file)
        let vault = FakeVault(); vault.unavailable = true
        let first = PreferencesStore(fileURL:file,vault:vault)
        XCTAssertNotNil(first.persistenceWarning); XCTAssertEqual(try Data(contentsOf:file),raw)
        first.data.length = .shorter
        XCTAssertEqual(try Data(contentsOf:file),raw)
        vault.unavailable = false
        let second = PreferencesStore(fileURL:file,vault:vault)
        XCTAssertNil(second.persistenceWarning); XCTAssertEqual(vault.values[.geminiAPIKey],"synthetic-only")
        XCTAssertFalse(String(decoding: try Data(contentsOf:file),as:UTF8.self).contains("synthetic"))
        let reopened = PreferencesStore(fileURL:file,vault:vault)
        XCTAssertEqual(reopened.data.localModel,"kept-model"); XCTAssertEqual(reopened.data.geminiAPIKey,"synthetic-only")
    }
    func testPrivateHistoryRoundTripAndClear() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: false)
        defer { try? FileManager.default.removeItem(at: dir) }
        let u = dir.appendingPathComponent("history.json"), s = HistoryStore(fileURL:u)
        s.save(mode: WritingMode.loadBundled()[0], input: source, output: " ن\n", isOnline: false)
        let restored = HistoryStore(fileURL:u)
        XCTAssertEqual(restored.items.first?.input, source); XCTAssertEqual(restored.items.first?.output," ن\n")
        XCTAssertEqual(try FileManager.default.attributesOfItem(atPath:u.path)[.posixPermissions] as? NSNumber,NSNumber(value:0o600))
        restored.clearAll(); XCTAssertTrue(HistoryStore(fileURL:u).items.isEmpty)
    }
    func testUnreadableHistoryStashAndPreferencesAreNotOverwritten() throws {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString), original = Data("invalid fixture".utf8)
        try original.write(to:url); defer { try? FileManager.default.removeItem(at:url) }
        let history = HistoryStore(fileURL:url), stash = ClipboardStashStore(fileURL:url)
        let prefs = PreferencesStore(fileURL:url,vault:FakeVault())
        prefs.data.intensity = .full
        XCTAssertFalse(history.save(mode:WritingMode.loadBundled()[0],input:"x",output:"y",isOnline:false)); history.clearAll()
        XCTAssertFalse(stash.add("new")); stash.clear()
        XCTAssertNotNil(history.warning); XCTAssertNotNil(stash.warning); XCTAssertNotNil(prefs.persistenceWarning)
        XCTAssertEqual(try Data(contentsOf:url),original)
    }

    func testStaleAndCancelledTasksCannotCommit() async {
        let job = RewriteJob()
        var delivered = [String](), began = false, didFinish = false
        var waiting: CheckedContinuation<Void,Never>?
        job.start { id in
            began = true
            await withCheckedContinuation { waiting = $0 }
            if job.accepts(id, source:"A", currentText:"A") { delivered.append("old") }
            didFinish = true
        }
        while !began { await Task.yield() }
        job.start { id in
            XCTAssertFalse(job.accepts(id, source: "é", currentText:"e\u{301}"))
            if job.accepts(id,source:"B",currentText:"B") { delivered.append("new") }
        }
        waiting?.resume()
        while job.busy || !didFinish { await Task.yield() }
        XCTAssertEqual(delivered,["new"])
        job.start { id in XCTAssertFalse(job.accepts(id,source:"C",currentText:"C")) }
        job.cancel(); await Task.yield(); XCTAssertFalse(job.busy)
    }
    func testUpdaterReportsOnlyStableMacBuildsAndClearsObsoleteOffer() async {
        let u = SelfUpdater()
        for (ver,mac,pre,status,offered) in [("v3.0.2",true,false,200,true),("v3.0.2",false,false,200,false),
                                              ("v4.0.0",true,true,200,false),("v3.0.1",true,false,200,false),("v9.0.0",true,false,503,false)] {
            await u.checkQuietly { req in
                XCTAssertEqual(req.url?.absoluteString,"https://api.github.com/repos/aghamorad/virastar/releases/latest")
                let obj: [String:Any] = ["tag_name":ver,"draft":false,"prerelease":pre,"assets":[["name":mac ? "Virastar-Mac.zip" : "virastar.apk"]]]
                return (try JSONSerialization.data(withJSONObject:obj),HTTPURLResponse(url:req.url!,statusCode:status,httpVersion:nil,headerFields:nil)!)
            }
            XCTAssertEqual(u.available != nil,offered)
        }
    }
    func testRejectingOneChangeDoesNotDisturbOtherOrFormatting() {
        let h = DiffEngine.buildHunks(before:"  الف می کنم\n\n بعد",after:"  ب می کنم\n\n سپس")
        let changes = h.filter(\.isChange)
        XCTAssertEqual(changes.count,2)
        XCTAssertEqual(DiffEngine.render(h,rejecting:Set(changes.prefix(1).map(\.id))),"  الف می کنم\n\n سپس")
        XCTAssertEqual(DiffEngine.render(h,rejecting:Set(changes.map(\.id))),"  الف می کنم\n\n بعد")
    }
}
