import AppKit
import Darwin
import SwiftUI
import XCTest
@testable import VirastarMac

private struct CycleVault: SecretVault {
    func get(_ k: ProviderSecret) throws -> String? { nil }
    func put(_ v: String, for k: ProviderSecret) throws { throw CocoaError(.fileWriteNoPermission) }
}

@MainActor final class NativeEditorCycleTests: XCTestCase {
    private func cpu() -> Double {
        var r = rusage()
        precondition(getrusage(RUSAGE_SELF, &r) == 0)
        return Double(r.ru_utime.tv_sec + r.ru_stime.tv_sec) +
            Double(r.ru_utime.tv_usec + r.ru_stime.tv_usec) / 1e6
    }
    private func memory() -> (physical: Double, peak: Double) {
        var r = rusage_info_v4()
        let ok = withUnsafeMutablePointer(to: &r) {
            $0.withMemoryRebound(to: rusage_info_t?.self, capacity: 1) {
                proc_pid_rusage(getpid(), RUSAGE_INFO_V4, $0)
            }
        }
        precondition(ok == 0)
        return (Double(r.ri_phys_footprint) / 1048576, Double(r.ri_lifetime_max_phys_footprint) / 1048576)
    }
    private func observe(_ phase: String) async throws {
        let c = cpu(), t = DispatchTime.now().uptimeNanoseconds
        if let m = ProcessInfo.processInfo.environment["VIRASTAR_SYNTHETIC_PROBE_PID"] {
            try "\(getpid())".write(toFile: m + phase, atomically: true, encoding: .utf8)
        }
        try await Task.sleep(for: .milliseconds(5100))
        let d = Double(DispatchTime.now().uptimeNanoseconds - t) / 1e9
        let mem = memory()
        print(String(format: "NATIVE_%@ observed_s=%.3f CPU_pct=%.4f physical_MiB=%.2f process_peak_MiB=%.2f", phase, d, 100*(cpu()-c)/d, mem.physical, mem.peak))
    }

    @MainActor private final class Witness {
        weak var host: NSView?
        weak var panel: NSPanel?
        weak var history: HistoryStore?
        var alive: String { "\(host != nil)/\(panel != nil)/\(history != nil)" }
    }
    private func cycle(_ number: Int, longIdle: Bool, witness: Witness) async throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories:false)
        defer { try? FileManager.default.removeItem(at: folder) }
        let domain = "org.virastar.synthetic." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: domain))
        defer { defaults.removePersistentDomain(forName: domain) }
        defaults.set(true, forKey:"virastar.onboardingDone"); defaults.set(true, forKey:"virastar.offlineOnly")
        let history = HistoryStore(fileURL: folder.appendingPathComponent("h.json"))
        let view = ContentView().environmentObject(history)
            .environmentObject(PreferencesStore(fileURL:folder.appendingPathComponent("p.json"), vault:CycleVault()))
            .environmentObject(ClipboardStashStore(fileURL:folder.appendingPathComponent("s.json")))
            .environmentObject(SelfUpdater()).defaultAppStorage(defaults)
        let host = NSHostingView(rootView:view)
        let panel = NSPanel(contentRect: NSRect(x:-5000,y:-5000,width:1180,height:760),
                            styleMask:[.nonactivatingPanel,.borderless],backing:.buffered,defer:false)
        panel.isReleasedWhenClosed = false; panel.alphaValue = 0; panel.ignoresMouseEvents = true
        witness.host = host; witness.panel = panel; witness.history = history
        panel.contentView = host; panel.orderBack(nil)
        defer { panel.orderOut(nil); panel.close() }
        host.layoutSubtreeIfNeeded()
        try await Task.sleep(for:.milliseconds(160))
        print(String(format:"NATIVE_CREATED cycle=%d phys_MiB=%.2f", number, memory().physical))
        let literal = "«كتاب ١٢...» `مي` https://example.test/مي?x=١٢\n"
        let text = String(repeating: "🧑🏽‍💻 می کنم ... " + literal, count: 100)
        let expected = String(repeating: "🧑🏽‍💻 می‌کنم… " + literal, count: 100)
        NotificationCenter.default.post(name:.virastarServiceText, object:text)
        try await Task.sleep(for:.milliseconds(200))
        func shortcut(_ value:String,_ code:UInt16) throws -> Bool {
            let ev = try XCTUnwrap(NSEvent.keyEvent(with:.keyDown, location:.zero,modifierFlags:.command,timestamp:0,
              windowNumber:panel.windowNumber,context:nil,characters:value,charactersIgnoringModifiers:value,isARepeat:false,keyCode:code))
            return panel.performKeyEquivalent(with:ev)
        }
        XCTAssertFalse(try shortcut("s",1))
        print(String(format:"NATIVE_IMPORTED cycle=%d phys_MiB=%.2f", number, memory().physical))
        let t = DispatchTime.now().uptimeNanoseconds, c = cpu()
        XCTAssertTrue(try shortcut("\r",36))
        for _ in 0..<500 {
            if try shortcut("s",1) { break }
            try await Task.sleep(for:.milliseconds(10))
        }
        let wall = Double(DispatchTime.now().uptimeNanoseconds-t)/1e6
        XCTAssertEqual(history.items.count,1)
        XCTAssertTrue(history.items.first?.input.utf8.elementsEqual(text.utf8) == true)
        XCTAssertTrue(history.items.first?.output.utf8.elementsEqual(expected.utf8) == true)
        XCTAssertEqual(history.items.first?.isOnline,false)
        print(String(format:"NATIVE_EDIT cycle=%d submitted_to_saved_ms=%.2f CPU_ms=%.2f phys_MiB=%.2f",number,wall,(cpu()-c)*1000,memory().physical))
        if longIdle {
            try await Task.sleep(for:.milliseconds(1650)) // allow Saved status to settle
            try await observe("OPEN")
        }
    }

    func testNativeSyntheticEditorReopenAndExactOfflineSave() async throws {
        _ = NSApplication.shared
        var witnesses: [Witness] = []
        for n in 1...3 {
            let witness = Witness(); witnesses.append(witness)
            try await cycle(n, longIdle: n == 3, witness:witness)
            try await Task.sleep(for:.milliseconds(200))
            print(String(format:"NATIVE_CLOSED cycle=%d phys_MiB=%.2f",n,memory().physical))
        }
        try await observe("CLOSED")
        print("NATIVE_FINAL_ALIVE host/panel/history:", witnesses.map(\.alive))
        XCTAssertTrue(witnesses.allSatisfy { $0.alive == "false/false/false" })
    }
}
