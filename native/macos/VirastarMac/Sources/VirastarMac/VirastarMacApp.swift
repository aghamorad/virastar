import AppKit
import SwiftUI

extension Notification.Name {
    static let virastarServiceText = Notification.Name("virastarServiceText")
}

@main
struct VirastarMacApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @StateObject private var history = HistoryStore()

    var body: some Scene {
        WindowGroup("ویراستار") {
            ContentView()
                .environmentObject(history)
                .background(TransparentWindowAccessor())
        }
        .windowStyle(.hiddenTitleBar)
        .defaultSize(width: 980, height: 640)

        MenuBarExtra("ویراستار", systemImage: "sparkles") {
            MenuBarQuickView()
                .environmentObject(history)
        }
        .menuBarExtraStyle(.window)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        NSApp.servicesProvider = self
        NSUpdateDynamicServices()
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
            window.titlebarAppearsTransparent = true
            window.isMovableByWindowBackground = true
        }
        return view
    }

    func updateNSView(_ nsView: NSView, context: Context) {}
}

struct MenuBarQuickView: View {
    @EnvironmentObject private var history: HistoryStore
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
                        let r = await VirastarClient.rewrite(text: text, mode: defaultMode, offlineOnly: false)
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
            }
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
