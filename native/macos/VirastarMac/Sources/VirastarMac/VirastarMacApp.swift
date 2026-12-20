import AppKit
import Carbon.HIToolbox
import SwiftUI

extension Notification.Name {
    static let virastarServiceText = Notification.Name("virastarServiceText")
    static let virastarToggleSidebar = Notification.Name("virastarToggleSidebar")
    static let virastarSelectTab = Notification.Name("virastarSelectTab")
}

@main
struct VirastarMacApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @StateObject private var history = HistoryStore()
    @StateObject private var prefs = PreferencesStore()
    @StateObject private var stash = ClipboardStashStore()
    @StateObject private var updater = SelfUpdater()
    @AppStorage("virastar.uiScale") private var uiScale: Double = 1.0

    var body: some Scene {
        WindowGroup("ویراستار") {
            ContentView()
                .environmentObject(history)
                .environmentObject(prefs)
                .environmentObject(stash)
                .environmentObject(updater)
                .background(TransparentWindowAccessor())
                .task {
                    await updater.checkQuietly()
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
            window.isMovableByWindowBackground = true
        }
        return view
    }

    func updateNSView(_ nsView: NSView, context: Context) {}
}

struct MenuBarQuickView: View {
    @EnvironmentObject private var history: HistoryStore
    @EnvironmentObject private var prefs: PreferencesStore
    @EnvironmentObject private var stash: ClipboardStashStore
    @State private var text = ""
    @State private var result = ""
    @State private var busy = false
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
                Button(busy ? "در حال ویرایش…" : "اصلاح و کپی") {
                    Task {
                        busy = true
                        let r = await VirastarClient.rewrite(
                            text: text,
                            mode: defaultMode,
                            offlineOnly: false,
                            extraInstruction: prefs.constraintSuffix(),
                            config: prefs.data
                        )
                        result = r.text
                        history.save(mode: defaultMode, input: text, output: r.text, isOnline: r.isOnline)
                        NSPasteboard.general.clearContents()
                        NSPasteboard.general.setString(result, forType: .string)
                        busy = false
                    }
                }
                .buttonStyle(.borderedProminent)
                .disabled(busy || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)

                Spacer()

                if !result.isEmpty {
                    Text("کپی شد")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.secondary)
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

            Text("میانبر سراسری: ⌃⌥V")
                .font(.caption2)
                .foregroundStyle(.secondary)
        }
        .padding(14)
        .frame(width: 300)
        .environment(\.layoutDirection, .rightToLeft)
        .onAppear {
            if text.isEmpty, let clip = NSPasteboard.general.string(forType: .string), clip.count < 800 {
                text = clip
            }
        }
    }
}
