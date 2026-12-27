import AppKit
import SwiftUI
import XCTest
@testable import VirastarMac

private struct EmptyTestVault: SecretVault {
    func get(_ k: ProviderSecret) throws -> String? { nil }
    func put(_ v: String, for k: ProviderSecret) throws { throw CocoaError(.fileWriteNoPermission) }
}

/// Exercise the real compiled SwiftUI editor in a non-key, transparent test
/// window. It never uses the system clipboard or a real provider or profile.
@MainActor final class NativeHostTests: XCTestCase {
    func testImportRequiresClickAndSavedPairKeepsExactOriginal() async throws {
        _ = NSApplication.shared
        let suite = "org.virastar.qa." + UUID().uuidString
        let prefs = try XCTUnwrap(UserDefaults(suiteName:suite))
        defer { prefs.removePersistentDomain(forName:suite) }
        prefs.set(true,forKey:"virastar.onboardingDone"); prefs.set(true,forKey:"virastar.offlineOnly")
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:false)
        defer { try? FileManager.default.removeItem(at:folder) }
        let history = HistoryStore(fileURL:folder.appendingPathComponent("history.json"))
        let settings = PreferencesStore(fileURL:folder.appendingPathComponent("prefs.json"),vault:EmptyTestVault())
        let view = ContentView().environmentObject(history).environmentObject(settings)
            .environmentObject(ClipboardStashStore(fileURL:folder.appendingPathComponent("stash.json")))
            .environmentObject(SelfUpdater()).defaultAppStorage(prefs)
        let host = NSHostingView(rootView:view), size = NSRect(x:-5000,y:-5000,width:1180,height:760)
        let panel = NSPanel(contentRect:size,styleMask:[.nonactivatingPanel,.borderless],backing:.buffered,defer:false)
        panel.isReleasedWhenClosed = false; panel.alphaValue = 0; panel.ignoresMouseEvents = true
        panel.contentView = host; panel.orderBack(nil)
        defer { panel.orderOut(nil); panel.close() }
        host.layoutSubtreeIfNeeded()
        try await Task.sleep(for:.milliseconds(160))
        func textViews(_ node: NSView) -> [NSTextView] {
            (node as? NSTextView).map { [$0] } ?? node.subviews.flatMap(textViews)
        }
        let text = "  می کنم\n\n"
        NotificationCenter.default.post(name:.virastarServiceText,object:text)
        try await Task.sleep(for:.milliseconds(160))
        XCTAssertTrue(textViews(host).contains(where: { $0.string.utf8.elementsEqual(text.utf8) }),"The native editor must show the exact selected text")
        XCTAssertTrue(history.items.isEmpty)
        func shortcut(_ value:String, _ code:UInt16) throws -> Bool {
            let event = try XCTUnwrap(NSEvent.keyEvent(with:.keyDown,location:.zero,modifierFlags:.command,timestamp:0,
              windowNumber:panel.windowNumber,context:nil,characters:value,charactersIgnoringModifiers:value,isARepeat:false,keyCode:code))
            return panel.performKeyEquivalent(with:event)
        }
        XCTAssertFalse(try shortcut("s",1),"No result may be saved before an explicit rewrite")
        XCTAssertTrue(try shortcut("\r",36),"The editor must route its real Cmd-Return shortcut")
        try await Task.sleep(for:.milliseconds(200))
        XCTAssertTrue(try shortcut("s",1),"The editor must route its real Save command")
        try await Task.sleep(for:.milliseconds(60))
        XCTAssertEqual(history.items.first?.input,text); XCTAssertEqual(history.items.first?.output,"  می‌کنم\n\n")
        XCTAssertFalse(history.items.first?.isOnline ?? true)
    }
}
