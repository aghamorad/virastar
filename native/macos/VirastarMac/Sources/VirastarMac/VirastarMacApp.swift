import AppKit
import SwiftUI

@main
struct VirastarMacApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        WindowGroup("ویراستار") {
            ContentView()
                .background(TransparentWindowAccessor())
        }
        .windowStyle(.hiddenTitleBar)
        .defaultSize(width: 980, height: 640)

        MenuBarExtra("ویراستار", systemImage: "sparkles") {
            MenuBarQuickView()
        }
        .menuBarExtraStyle(.window)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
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
                Button(busy ? "در حال ویرایش…" : "اصلاح سریع") {
                    Task {
                        busy = true
                        let r = await VirastarClient.rewrite(text: text, mode: defaultMode, offlineOnly: false)
                        result = r.text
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
    }
}
