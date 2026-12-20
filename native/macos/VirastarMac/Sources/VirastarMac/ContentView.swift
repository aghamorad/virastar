import AppKit
import SwiftUI

enum NavTab: String, CaseIterable, Identifiable {
    case editor = "میز ویرایش"
    case settings = "تنظیمات"

    var id: String { rawValue }
    var symbol: String {
        switch self {
        case .editor: return "square.and.pencil"
        case .settings: return "gearshape"
        }
    }
}

struct ContentView: View {
    @Environment(\.colorScheme) private var colorScheme
    @AppStorage("virastar.offlineOnly") private var offlineOnly = false
    @AppStorage("virastar.sidebarHidden") private var sidebarHidden = false

    @State private var modes: [WritingMode] = WritingMode.quickIDs.isEmpty ? [] : WritingMode.loadBundled()
    @State private var activeTab: NavTab = .editor
    @State private var selectedModeID: String = "tashih"
    @State private var showAllModes = false
    @State private var draftText = ""
    @State private var outputText = ""
    @State private var lastWasOnline = false
    @State private var hasResult = false
    @State private var isWorking = false
    @State private var copied = false

    private var activeMode: WritingMode {
        modes.first(where: { $0.id == selectedModeID }) ?? modes[0]
    }

    private var quickModes: [WritingMode] {
        let picked = WritingMode.quickIDs.compactMap { id in modes.first(where: { $0.id == id }) }
        return picked.isEmpty ? Array(modes.prefix(6)) : picked
    }

    var body: some View {
        HStack(spacing: 14) {
            if !sidebarHidden {
                sidebarSheet
                    .frame(width: 224)
            }

            workspaceSheet
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .padding(14)
        .frame(minWidth: 820, minHeight: 540)
        .environment(\.layoutDirection, .rightToLeft)
        .onAppear {
            if modes.isEmpty {
                modes = WritingMode.loadBundled()
            }
        }
    }

    // MARK: - Floating Sidebar Glass Sheet (26pt continuous radius)
    private var sidebarSheet: some View {
        VStack(alignment: .leading, spacing: 20) {
            HStack(spacing: 10) {
                Image(systemName: "sparkles")
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(NeyshaburPalette.accentInk(colorScheme))
                    .frame(width: 36, height: 36)
                    .background(NeyshaburPalette.accent(colorScheme), in: RoundedRectangle(cornerRadius: 12, style: .continuous))

                VStack(alignment: .leading, spacing: 1) {
                    Text("ویراستار")
                        .font(.custom("Avenir Next", size: 17).weight(.bold))
                    Text("ویرایش فارسی")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }

                Spacer(minLength: 4)

                Button {
                    withAnimation(.easeOut(duration: 0.18)) {
                        sidebarHidden = true
                    }
                } label: {
                    Image(systemName: "sidebar.right")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(.secondary)
                        .frame(width: 28, height: 28)
                        .background(NeyshaburPalette.insetFill(colorScheme), in: Circle())
                }
                .buttonStyle(.plain)
                .help("پنهان کردن نوار کناری")
            }

            VStack(spacing: 6) {
                ForEach(NavTab.allCases) { tab in
                    let isActive = activeTab == tab
                    Button {
                        activeTab = tab
                    } label: {
                        HStack(spacing: 10) {
                            Image(systemName: tab.symbol)
                                .font(.system(size: 14, weight: .semibold))
                            Text(tab.rawValue)
                                .font(.system(size: 13.5, weight: isActive ? .bold : .medium))
                            Spacer()
                        }
                        .padding(.horizontal, 14)
                        .frame(height: 38)
                        .foregroundStyle(isActive ? NeyshaburPalette.accentInk(colorScheme) : .primary)
                        .background(
                            isActive ? NeyshaburPalette.accent(colorScheme) : Color.clear,
                            in: Capsule()
                        )
                    }
                    .buttonStyle(.plain)
                }
            }

            Spacer()

            Divider()
                .overlay(NeyshaburPalette.hairline(colorScheme))

            HStack {
                Text(offlineOnly ? "آفلاین" : "ابری هوشمند")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(NeyshaburPalette.accent(colorScheme))
                Spacer()
                Text("Made by Morad")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(16)
        .background(glassBackground(radius: 26))
        .overlay(
            RoundedRectangle(cornerRadius: 26, style: .continuous)
                .strokeBorder(NeyshaburPalette.hairline(colorScheme), lineWidth: 1)
        )
    }

    // MARK: - Floating Workspace Glass Sheet (26pt continuous radius)
    private var workspaceSheet: some View {
        VStack(spacing: 0) {
            if activeTab == .editor {
                editorContent
            } else {
                settingsContent
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(glassBackground(radius: 26))
        .overlay(
            RoundedRectangle(cornerRadius: 26, style: .continuous)
                .strokeBorder(NeyshaburPalette.hairline(colorScheme), lineWidth: 1)
        )
    }

    private var editorContent: some View {
        VStack(spacing: 14) {
            // Single-row tone pills + One primary action
            HStack(spacing: 8) {
                if sidebarHidden {
                    Button {
                        withAnimation(.easeOut(duration: 0.18)) {
                            sidebarHidden = false
                        }
                    } label: {
                        Image(systemName: "sidebar.right")
                            .frame(width: 32, height: 32)
                            .background(NeyshaburPalette.insetFill(colorScheme), in: Circle())
                    }
                    .buttonStyle(.plain)
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(quickModes) { mode in
                            let selected = mode.id == selectedModeID
                            Button {
                                selectedModeID = mode.id
                            } label: {
                                Text(mode.label)
                                    .font(.system(size: 12.5, weight: selected ? .bold : .medium))
                                    .padding(.horizontal, 13)
                                    .frame(height: 32)
                                    .foregroundStyle(selected ? NeyshaburPalette.accentInk(colorScheme) : .primary)
                                    .background(
                                        selected ? NeyshaburPalette.accent(colorScheme) : NeyshaburPalette.insetFill(colorScheme),
                                        in: Capsule()
                                    )
                            }
                            .buttonStyle(.plain)
                        }

                        Button {
                            showAllModes.toggle()
                        } label: {
                            HStack(spacing: 4) {
                                Text(WritingMode.quickIDs.contains(selectedModeID) ? "سایر سبک‌ها" : activeMode.label)
                                Image(systemName: "chevron.down")
                                    .font(.system(size: 10, weight: .bold))
                            }
                            .font(.system(size: 12.5, weight: .medium))
                            .padding(.horizontal, 13)
                            .frame(height: 32)
                            .background(NeyshaburPalette.insetFill(colorScheme), in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .popover(isPresented: $showAllModes) {
                            allModesPopover
                        }
                    }
                }

                Spacer(minLength: 8)

                Button {
                    Task { await runRewrite() }
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "wand.and.stars")
                            .font(.system(size: 12.5, weight: .bold))
                        Text(isWorking ? "در حال ویرایش…" : "ویرایش")
                            .font(.system(size: 13, weight: .bold))
                    }
                    .padding(.horizontal, 18)
                    .frame(height: 34)
                    .foregroundStyle(NeyshaburPalette.accentInk(colorScheme))
                    .background(NeyshaburPalette.accent(colorScheme), in: Capsule())
                }
                .buttonStyle(.plain)
                .keyboardShortcut(.return, modifiers: .command)
                .disabled(isWorking || draftText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }

            Divider()
                .overlay(NeyshaburPalette.hairline(colorScheme))

            // Dual Writing Panes
            HStack(spacing: 14) {
                draftPane
                outputPane
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .padding(18)
    }

    private var draftPane: some View {
        VStack(spacing: 0) {
            HStack {
                Text("پیش‌نویس")
                    .font(.system(size: 13, weight: .bold))
                Text("\(PersianNormalizer.countWords(draftText)) واژه")
                    .font(.caption.monospacedDigit())
                    .foregroundStyle(.secondary)
                Spacer()
                Button("نیم‌فاصله") {
                    draftText.append(PersianNormalizer.zwnj)
                }
                .buttonStyle(.plain)
                .font(.caption.weight(.semibold))
                .foregroundStyle(NeyshaburPalette.accent(colorScheme))

                Button("چسباندن") {
                    if let str = NSPasteboard.general.string(forType: .string) {
                        draftText = str
                    }
                }
                .buttonStyle(.plain)
                .font(.caption.weight(.medium))
                .foregroundStyle(.secondary)
                .padding(.leading, 6)
            }
            .padding(.horizontal, 14)
            .frame(height: 44)

            Divider().overlay(NeyshaburPalette.hairline(colorScheme))

            TextEditor(text: $draftText)
                .font(.system(size: 15))
                .scrollContentBackground(.hidden)
                .padding(10)
        }
        .background(NeyshaburPalette.insetFill(colorScheme), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .strokeBorder(NeyshaburPalette.hairline(colorScheme), lineWidth: 1)
        )
    }

    private var outputPane: some View {
        VStack(spacing: 0) {
            HStack {
                Text("خروجی (\(activeMode.label))")
                    .font(.system(size: 13, weight: .bold))
                Spacer()
                if hasResult {
                    Text(lastWasOnline ? "ابری" : "آفلاین")
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(NeyshaburPalette.accent(colorScheme))
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(NeyshaburPalette.highlight(colorScheme), in: Capsule())
                }
            }
            .padding(.horizontal, 14)
            .frame(height: 44)

            Divider().overlay(NeyshaburPalette.hairline(colorScheme))

            ScrollView {
                if outputText.isEmpty {
                    Text("نتیجهٔ ویرایش اینجا نمایش داده می‌شود.")
                        .font(.callout)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, minHeight: 200)
                } else {
                    Text(outputText)
                        .font(.system(size: 15))
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(14)
                }
            }

            Divider().overlay(NeyshaburPalette.hairline(colorScheme))

            HStack {
                Button {
                    NSPasteboard.general.clearContents()
                    NSPasteboard.general.setString(outputText, forType: .string)
                    copied = true
                    Task {
                        try? await Task.sleep(for: .seconds(1.5))
                        copied = false
                    }
                } label: {
                    Label(copied ? "کپی شد" : "کپی", systemImage: copied ? "checkmark" : "doc.on.doc")
                        .font(.caption.weight(.semibold))
                }
                .buttonStyle(.plain)
                .disabled(outputText.isEmpty)

                Spacer()

                Button("انتقال به پیش‌نویس") {
                    draftText = outputText
                    outputText = ""
                    hasResult = false
                }
                .buttonStyle(.plain)
                .font(.caption.weight(.medium))
                .foregroundStyle(.secondary)
                .disabled(outputText.isEmpty)
            }
            .padding(.horizontal, 14)
            .frame(height: 40)
        }
        .background(NeyshaburPalette.insetFill(colorScheme), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .strokeBorder(NeyshaburPalette.hairline(colorScheme), lineWidth: 1)
        )
    }

    private var allModesPopover: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("همهٔ \(modes.count) سبک نگارش")
                .font(.caption.weight(.bold))
                .foregroundStyle(.secondary)
            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 6) {
                ForEach(modes) { mode in
                    Button {
                        selectedModeID = mode.id
                        showAllModes = false
                    } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(mode.label)
                                .font(.caption.weight(.bold))
                            Text(mode.tagline)
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(8)
                        .background(
                            mode.id == selectedModeID ? NeyshaburPalette.highlight(colorScheme) : NeyshaburPalette.insetFill(colorScheme),
                            in: RoundedRectangle(cornerRadius: 12, style: .continuous)
                        )
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .padding(14)
        .frame(width: 300)
        .environment(\.layoutDirection, .rightToLeft)
    }

    private var settingsContent: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text("تنظیمات")
                .font(.custom("Avenir Next", size: 22).weight(.bold))

            Toggle("فقط حالت آفلاین (قواعد فارسی، بدون اینترنت)", isOn: $offlineOnly)
                .toggleStyle(.switch)

            Text("وقتی این گزینه خاموش باشد، ویراستار از سرویس ابری هوشمند استفاده می‌کند و در صورت نبود اینترنت خودکار روی قواعد فارسی برمی‌گردد.")
                .font(.caption)
                .foregroundStyle(.secondary)

            Spacer()

            HStack {
                Text("Virastar for macOS — Neyshabur Turquoise Edition")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                Spacer()
                Text("Made by Morad")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.secondary)
            }
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private func runRewrite() async {
        let trimmed = draftText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        isWorking = true
        defer { isWorking = false }
        let res = await VirastarClient.rewrite(text: trimmed, mode: activeMode, offlineOnly: offlineOnly)
        outputText = res.text
        lastWasOnline = res.isOnline
        hasResult = true
    }

    private func glassBackground(radius: CGFloat) -> some View {
        RoundedRectangle(cornerRadius: radius, style: .continuous)
            .fill(.ultraThinMaterial)
            .overlay(
                RoundedRectangle(cornerRadius: radius, style: .continuous)
                    .fill(NeyshaburPalette.sheetFill(colorScheme))
            )
    }
}
