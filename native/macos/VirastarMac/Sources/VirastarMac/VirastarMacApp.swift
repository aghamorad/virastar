import AppKit
import Carbon.HIToolbox
import SwiftUI

extension Notification.Name {
    static let virastarServiceText = Notification.Name("virastarServiceText")
    static let virastarToggleSidebar = Notification.Name("virastarToggleSidebar")
    static let virastarSelectTab = Notification.Name("virastarSelectTab")
}

@main
enum VirastarEntry {
    @MainActor static func main() {
        // Packaging proof: execute the shipped binary, resolve resources in
        // the shipped bundle, exercise the offline editor, and exit before it
        // instantiates any AppKit services, settings, keychain or clipboard.
        if CommandLine.arguments.dropFirst().first == "--verify-package" {
            let modes = WritingMode.loadBundled(), models = LocalPersianModel.loadBundled()
            let resources = Bundle.module
            let insideApp = resources.bundleURL.standardizedFileURL.path.hasPrefix(Bundle.main.bundleURL.standardizedFileURL.path + "/Contents/Resources/")
            guard insideApp, modes.count == 13, models.count == 5,
                  resources.url(forResource: "benign-monster-octopus", withExtension: "png") != nil,
                  resources.url(forResource: "Fonts/Vazirmatn-Regular", withExtension: "ttf") != nil,
                  Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String == SelfUpdater.currentVersion,
                  PersianNormalizer.normalize("می کنم") == "می‌کنم" else { exit(1) }
            print("Virastar \(SelfUpdater.currentVersion): packaged resources, 13 modes, 5 catalog entries, offline Persian OK")
            return
        }
        VirastarMacApp.main()
    }
}

struct VirastarMacApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @StateObject private var history = HistoryStore()
    @StateObject private var prefs = PreferencesStore()
    @StateObject private var stash = ClipboardStashStore()
    @StateObject private var updater = SelfUpdater()
    @AppStorage("virastar.uiScale") private var uiScale: Double = 1.0

    var body: some Scene {
        Window("ویراستار", id: "editor") {
            ContentView()
                .environmentObject(history)
                .environmentObject(prefs)
                .environmentObject(stash)
                .environmentObject(updater)
                .background(TransparentWindowAccessor())
                .overlay(alignment: .top) {
                    WindowDragHandle().frame(width: 320, height: 14)
                }
        }
        .windowStyle(.hiddenTitleBar)
        .defaultSize(width: 1080, height: 660)
        .commands {
            CommandGroup(after: .sidebar) {
                Button("نمایش / پنهان کردن نوار کناری") {
                    NotificationCenter.default.post(name: .virastarToggleSidebar, object: nil)
                }
                .keyboardShortcut("s", modifiers: [.option, .command])

                Divider()

                Button("بزرگ‌نمایی (Zoom In)") {
                    uiScale = min(1.5, ((uiScale + 0.1) * 10).rounded() / 10)
                }
                .keyboardShortcut("+", modifiers: .command)

                Button("بزرگ‌نمایی (Zoom In =)") {
                    uiScale = min(1.5, ((uiScale + 0.1) * 10).rounded() / 10)
                }
                .keyboardShortcut("=", modifiers: .command)

                Button("کوچک‌نمایی (Zoom Out)") {
                    uiScale = max(0.8, ((uiScale - 0.1) * 10).rounded() / 10)
                }
                .keyboardShortcut("-", modifiers: .command)

                Button("اندازهٔ پیش‌فرض (۱۰۰٪)") {
                    uiScale = 1.0
                }
                .keyboardShortcut("0", modifiers: .command)

                Divider()

                Button("میز ویرایش") {
                    NotificationCenter.default.post(name: .virastarSelectTab, object: NavTab.editor.rawValue)
                }
                .keyboardShortcut("1", modifiers: .command)

                Button("نوشته‌ها") {
                    NotificationCenter.default.post(name: .virastarSelectTab, object: NavTab.history.rawValue)
                }
                .keyboardShortcut("2", modifiers: .command)

                Button("تنظیمات") {
                    NotificationCenter.default.post(name: .virastarSelectTab, object: NavTab.settings.rawValue)
                }
                .keyboardShortcut("3", modifiers: .command)
            }
        }

        MenuBarExtra("ویراستار", systemImage: "sparkles") {
            MenuBarQuickView()
                .environmentObject(history)
                .environmentObject(prefs)
                .environmentObject(stash)
        }
        .menuBarExtraStyle(.window)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var hotKeyRef: EventHotKeyRef?

    func applicationDidFinishLaunching(_ notification: Notification) {
        VirastarFont.registerBundled()
        NSApp.setActivationPolicy(.regular)
        NSApp.servicesProvider = self
        NSUpdateDynamicServices()
        registerGlobalHotKey()
    }

    func applicationWillTerminate(_ notification: Notification) {
        if let ref = hotKeyRef {
            UnregisterEventHotKey(ref)
        }
    }

    /// Global hotkey: Control + Option + V (⌃⌥V) activates Virastar with clipboard text.
    private func registerGlobalHotKey() {
        let hotKeyID = EventHotKeyID(signature: OSType(0x56495241), id: 1) // "VIRA"
        let modifiers = UInt32(controlKey | optionKey)
        let keyCode = UInt32(kVK_ANSI_V)

        var eventType = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _, _, _ in
            DispatchQueue.main.async {
                NSApp.activate(ignoringOtherApps: true)
                if let clip = NSPasteboard.general.string(forType: .string), !clip.isEmpty {
                    NotificationCenter.default.post(name: .virastarServiceText, object: clip)
                }
            }
            return noErr
        }, 1, &eventType, nil, nil)

        RegisterEventHotKey(keyCode, modifiers, hotKeyID, GetApplicationEventTarget(), 0, &hotKeyRef)
    }

    /// macOS System Service handler: "ویرایش با ویراستار"
    @objc func editWithVirastar(_ pboard: NSPasteboard, userData: String?, error: AutoreleasingUnsafeMutablePointer<NSString?>) {
        guard let str = pboard.string(forType: .string), !str.isEmpty else { return }
        DispatchQueue.main.async {
            NSApp.activate(ignoringOtherApps: true)
            NotificationCenter.default.post(name: .virastarServiceText, object: str)
        }
    }
}

/// Makes the outer NSWindow transparent so the two separated rounded glass
/// sheets hover directly over the desktop wallpaper (Housekeeper Rule 15).
struct TransparentWindowAccessor: NSViewRepresentable {
    func makeNSView(context: Context) -> NSView {
        let view = NSView()
        DispatchQueue.main.async {
            guard let window = view.window else { return }
            window.isOpaque = false
            window.backgroundColor = .clear
            window.hasShadow = false
            window.titlebarAppearsTransparent = true
            window.titleVisibility = .hidden
            window.styleMask.insert(.fullSizeContentView)
            window.isMovableByWindowBackground = false
        }
        return view
    }

    func updateNSView(_ nsView: NSView, context: Context) {}
}

/// Keep background drag hit testing out of the editor tree. The existing top
/// sheet margin carries a narrow explicit AppKit drag target; controls and text
/// below it retain their normal selection/interaction.
struct WindowDragHandle: NSViewRepresentable {
    final class DragView: NSView {
        override var mouseDownCanMoveWindow: Bool { false }
        override func mouseDown(with event: NSEvent) { window?.performDrag(with: event) }
    }
    func makeNSView(context: Context) -> DragView { DragView() }
    func updateNSView(_ nsView: DragView, context: Context) {}
}

struct MenuBarQuickView: View {
    @EnvironmentObject private var history: HistoryStore
    @EnvironmentObject private var prefs: PreferencesStore
    @EnvironmentObject private var stash: ClipboardStashStore
    @State private var text = ""
    @State private var result = ""
    @State private var cloudConfirm = false
    @StateObject private var job = RewriteJob()
    @AppStorage("virastar.offlineOnly") private var offlineOnly = false
    private let defaultMode = WritingMode.loadBundled().first!

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("ویراستار سریع")
                    .font(.headline)
                Spacer()
                Button("چسباندن") {
                    text = NSPasteboard.general.string(forType: .string) ?? ""
                }
                .buttonStyle(.borderless)
                .font(.caption)
            }

            TextEditor(text: $text)
                .font(.system(size: 13))
                .frame(height: 84)

            HStack {
                Button(job.busy ? "لغو درخواست" : "اصلاح و کپی") {
                    if job.busy { job.cancel(); return }
                    if prefs.data.backend.sendsOffDevice && !offlineOnly { cloudConfirm = true }
                    else { startRewrite() }
                }
                .buttonStyle(.borderedProminent)
                .disabled(!job.busy && text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)

                Spacer()

                if !result.isEmpty {
                    Button("کپی نتیجه") {
                        NSPasteboard.general.clearContents()
                        NSPasteboard.general.setString(result, forType: .string)
                    }.buttonStyle(.borderless)
                }

                Button("ذخیره در کلیپ‌بورد") {
                    stash.add(result.isEmpty ? text : result)
                }
                .buttonStyle(.borderless)
                .font(.caption2)
                .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }

            if !stash.items.isEmpty {
                Divider()
                VStack(alignment: .leading, spacing: 4) {
                    Text("کلیپ‌بورد ذخیره‌شده")
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(.secondary)
                    ForEach(stash.items.prefix(3)) { item in
                        HStack {
                            Button {
                                text = item.text
                                NSPasteboard.general.clearContents()
                                NSPasteboard.general.setString(item.text, forType: .string)
                            } label: {
                                Text(item.text)
                                    .font(.caption2)
                                    .lineLimit(1)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                            }
                            .buttonStyle(.plain)

                            Button {
                                stash.remove(id: item.id)
                            } label: {
                                Image(systemName: "xmark")
                                    .font(.system(size: 9))
                                    .foregroundStyle(.secondary)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }

            if let warning = stash.warning ?? prefs.persistenceWarning { Text(warning).font(.caption) }
            Text("میانبر سراسری: ⌃⌥V")
                .font(.caption2)
                .foregroundStyle(.secondary)
        }
        .padding(14)
        .frame(width: 300)
        .environment(\.layoutDirection, .rightToLeft)
        .alert("متن به سرویس آنلاین فرستاده شود؟", isPresented: $cloudConfirm) {
            Button("لغو", role: .cancel) {}
            Button("ارسال متن") { startRewrite() }
        } message: { Text("سرویس: " + prefs.data.backend.shortLabel) }
        .onChange(of: text) { _,_ in job.cancel(); result = "" }
        .onChange(of: prefs.data) { _,_ in job.cancel(); result = "" }
        .onDisappear { job.cancel() }
    }
    private func startRewrite() {
        let source = text, config = prefs.data, clipboardGeneration = NSPasteboard.general.changeCount
        job.start { id in
            let r = await VirastarClient.rewrite(
                text: source,
                mode: defaultMode,
                offlineOnly: offlineOnly,
                extraInstruction: prefs.constraintSuffix(),
                config: config
            )
            guard job.accepts(id, source: source, currentText: text), config == prefs.data else { return }
            result = r.text
            guard NSPasteboard.general.changeCount == clipboardGeneration else { return }
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(result, forType: .string)
        }
    }

}
