import AppKit
import SwiftUI

enum NavTab: String, CaseIterable, Identifiable {
    case editor = "میز ویرایش"
    case history = "نوشته‌ها"
    case settings = "تنظیمات"

    var id: String { rawValue }
    var symbol: String {
        switch self {
        case .editor: return "square.and.pencil"
        case .history: return "clock.arrow.circlepath"
        case .settings: return "gearshape"
        }
    }
}

struct ContentView: View {
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @EnvironmentObject private var history: HistoryStore
    @EnvironmentObject private var prefs: PreferencesStore
    @EnvironmentObject private var stash: ClipboardStashStore
    @EnvironmentObject private var updater: SelfUpdater
    @StateObject private var dictation = SpeechDictation()
    @AppStorage("virastar.offlineOnly") private var offlineOnly = false
    @AppStorage("virastar.sidebarHidden") private var sidebarHidden = false
    @AppStorage("virastar.onboardingDone") private var onboardingDone = false
    @AppStorage("virastar.uiScale") private var uiScale: Double = 1.0

    @State private var modes: [WritingMode] = WritingMode.loadBundled()
    @State private var localModels: [LocalPersianModel] = LocalPersianModel.loadBundled()
    @State private var newGlossaryTerm = ""
    @State private var copiedModelID: String?
    @State private var testingConnection = false
    @State private var connectionStatus: (ok: Bool, message: String)?
    @State private var activeTab: NavTab = .editor
    @State private var selectedModeID: String = "tashih"
    @State private var showAllModes = false
    @State private var showTuning = false
    @State private var showStash = false
    @State private var draftText = ""
    @State private var sourceSnapshot = ""
    @State private var outputView: String = "diff"
    @State private var lastWasOnline = false
    @State private var resultModeID: String?
    @State private var rejected: Set<Int> = []
    @State private var originLabel = ""
    @State private var storedHunks: [DiffHunk] = []
    @State private var pendingServiceText: String?
    @State private var confirmClearHistory = false
    @State private var cloudAction: CloudAction?
    private enum CloudAction { case rewrite, compare }
    private var hasResult: Bool { resultModeID == selectedModeID && sourceSnapshot.utf8.elementsEqual(draftText.utf8) }
    private var reviewedText: String { DiffEngine.render(storedHunks, rejecting: rejected) }
    @StateObject private var job = RewriteJob()
    @State private var isComparing = false
    @State private var compareItems: [(mode: WritingMode, result: RewriteResult)] = []
    @State private var copied = false
    @State private var saved = false

    private var activeMode: WritingMode {
        modes.first(where: { $0.id == selectedModeID }) ?? modes[0]
    }

    private var quickModes: [WritingMode] {
        let picked = WritingMode.quickIDs.compactMap { id in modes.first(where: { $0.id == id }) }
        return picked.isEmpty ? Array(modes.prefix(6)) : picked
    }

    private var hunks: [DiffHunk] {
        guard hasResult else { return [] }
        return storedHunks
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
        .frame(minWidth: 960, minHeight: 600)
        .ignoresSafeArea(.container, edges: .top)
        .tint(NeyshaburPalette.accent(colorScheme))
        .environment(\.layoutDirection, .rightToLeft)
        .environment(\.font, VirastarFont.regular(13.5 * uiScale))
        .sheet(isPresented: Binding(get: { !onboardingDone }, set: { if !$0 { onboardingDone = true } })) {
            onboardingSheet
        }
        .onReceive(NotificationCenter.default.publisher(for: .virastarServiceText)) { note in
            if let incoming = note.object as? String, !incoming.isEmpty {
                job.cancel()
                if draftText.isEmpty || draftText.utf8.elementsEqual(incoming.utf8) {
                    draftText = incoming; activeTab = .editor
                } else { pendingServiceText = incoming }
            }
        }
        .confirmationDialog("متن تازه جایگزین پیش‌نویس شود؟", isPresented: Binding(get: { pendingServiceText != nil }, set: { if !$0 { pendingServiceText = nil } }), presenting: pendingServiceText) { incoming in
            Button("جایگزینی پیش‌نویس") { draftText = incoming; activeTab = .editor; pendingServiceText = nil }
            Button("لغو", role: .cancel) { pendingServiceText = nil }
        }
        .alert("متن به سرویس آنلاین فرستاده شود؟", isPresented: Binding(get: { cloudAction != nil }, set: { if !$0 { cloudAction = nil } }), presenting: cloudAction) { action in
            Button("لغو", role: .cancel) { cloudAction = nil }
            Button("ارسال متن") { startJob(action); cloudAction = nil }
        } message: { _ in Text("سرویس: " + prefs.data.backend.shortLabel + ". پیش‌نویس و دستورهای ویرایش ارسال می‌شوند.") }
        .onChange(of: draftText) { _,_ in job.cancel(); compareItems = [] }
        .onChange(of: selectedModeID) { _,_ in job.cancel(); compareItems = [] }
        .onChange(of: prefs.data) { _,_ in job.cancel(); compareItems = [] }
        .confirmationDialog("همهٔ نوشته‌های ذخیره‌شده پاک شوند؟", isPresented: $confirmClearHistory) {
            Button("پاک کردن همه", role: .destructive) { history.clearAll() }
            Button("لغو", role: .cancel) {}
        }
        .onChange(of: activeTab) { _,_ in job.cancel() }
        .onDisappear { job.cancel(); dictation.stop() }
        .onReceive(NotificationCenter.default.publisher(for: .virastarToggleSidebar)) { _ in
            if reduceMotion {
                sidebarHidden.toggle()
            } else {
                withAnimation(.easeOut(duration: 0.18)) {
                    sidebarHidden.toggle()
                }
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: .virastarSelectTab)) { note in
            if let raw = note.object as? String, let tab = NavTab(rawValue: raw) {
                activeTab = tab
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
                            if tab == .history && !history.items.isEmpty {
                                Text("\(history.items.count)")
                                    .font(.caption2.monospacedDigit())
                                    .opacity(0.75)
                            }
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

            VStack(alignment: .leading, spacing: 6) {
                Button {
                    activeTab = .settings
                } label: {
                    HStack(spacing: 6) {
                        Circle()
                            .fill(prefs.data.backend == .offlineRules ? Color.secondary : NeyshaburPalette.accent(colorScheme))
                            .frame(width: 7, height: 7)
                        Text(prefs.data.backend.shortLabel)
                            .font(.caption.weight(.bold))
                            .foregroundStyle(NeyshaburPalette.accent(colorScheme))
                        Spacer()
                        Text("تغییر")
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .background(NeyshaburPalette.insetFill(colorScheme), in: Capsule())
                }
                .buttonStyle(.plain)

                VStack(alignment: .leading, spacing: 2) {
                    Text(prefs.activeModelLabel())
                        .font(VirastarFont.medium(11))
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                    BenignMonsterSignature()
                }
                .padding(.horizontal, 4)
            }
        }
        .padding(16)
        .background(glassBackground(radius: 26))
        .overlay(
            RoundedRectangle(cornerRadius: 26, style: .continuous)
                .strokeBorder(NeyshaburPalette.hairline(colorScheme), lineWidth: 1)
        )
        .shadow(color: NeyshaburPalette.sheetShadow(colorScheme), radius: 22, x: 0, y: 12)
    }

    // MARK: - Floating Workspace Glass Sheet (26pt continuous radius)
    private var workspaceSheet: some View {
        VStack(spacing: 0) {
            if let warning = prefs.persistenceWarning ?? history.warning ?? stash.warning { Text(warning).font(.caption).foregroundStyle(.secondary) }
            if let info = updater.available, !updater.dismissed {
                HStack(spacing: 10) {
                    Image(systemName: "arrow.down.circle.fill")
                        .foregroundStyle(NeyshaburPalette.accent(colorScheme))
                    Text(updater.statusMessage ?? "نسخهٔ جدید ویراستار (\(info.version)) منتشر شده است.")
                        .font(.caption.weight(.semibold))
                    Spacer()
                    Button("صفحهٔ رسمی نسخه") {
                        updater.openOfficialRelease()
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.small)
                    Button("بعداً") {
                        updater.dismissed = true
                    }
                    .buttonStyle(.borderless)
                    .font(.caption)
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
                .background(NeyshaburPalette.highlight(colorScheme))
                Divider().overlay(NeyshaburPalette.hairline(colorScheme))
            }
            switch activeTab {
            case .editor:
                editorContent
            case .history:
                historyContent
            case .settings:
                settingsContent
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(glassBackground(radius: 26))
        .overlay(
            RoundedRectangle(cornerRadius: 26, style: .continuous)
                .strokeBorder(NeyshaburPalette.hairline(colorScheme), lineWidth: 1)
        )
        .shadow(color: NeyshaburPalette.sheetShadow(colorScheme), radius: 24, x: 0, y: 14)
    }

    private var editorContent: some View {
        VStack(spacing: 14) {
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
                    showTuning.toggle()
                } label: {
                    Text("دقت و طول")
                        .font(.system(size: 12, weight: .semibold))
                        .padding(.horizontal, 12)
                        .frame(height: 32)
                        .foregroundStyle(showTuning ? NeyshaburPalette.accent(colorScheme) : .primary)
                        .background(NeyshaburPalette.insetFill(colorScheme), in: Capsule())
                }
                .buttonStyle(.plain)

                Button {
                    if job.busy { job.cancel() } else { requestJob(.rewrite) }
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "wand.and.stars")
                            .font(.system(size: 12.5, weight: .bold))
                        Text(job.busy ? "لغو درخواست" : "ویرایش")
                            .font(.system(size: 13, weight: .bold))
                    }
                    .padding(.horizontal, 18)
                    .frame(height: 34)
                    .foregroundStyle(NeyshaburPalette.accentInk(colorScheme))
                    .background(NeyshaburPalette.accent(colorScheme), in: Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("virastar.rewrite")
                .keyboardShortcut(.return, modifiers: .command)
                .disabled(!job.busy && draftText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }

            if showTuning {
                HStack(spacing: 16) {
                    Picker("طول", selection: $prefs.data.length) {
                        ForEach(EditLength.allCases) { len in
                            Text(len.label).tag(len)
                        }
                    }
                    .pickerStyle(.segmented)
                    .frame(maxWidth: 260)

                    Picker("شدت", selection: $prefs.data.intensity) {
                        ForEach(EditIntensity.allCases) { lvl in
                            Text(lvl.label).tag(lvl)
                        }
                    }
                    .pickerStyle(.segmented)
                    .frame(maxWidth: 280)

                    Spacer()
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .background(NeyshaburPalette.insetFill(colorScheme), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }

            Divider().overlay(NeyshaburPalette.hairline(colorScheme))

            HStack(spacing: 14) {
                draftPane
                outputPane
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)

            if !compareItems.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text("مقایسهٔ ۳ لحن")
                            .font(.caption.weight(.bold))
                        Spacer()
                        Button("بستن") { compareItems = [] }
                            .buttonStyle(.plain)
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                    }
                    HStack(spacing: 10) {
                        ForEach(compareItems, id: \.mode.id) { item in
                            VStack(alignment: .leading, spacing: 6) {
                                Text(item.mode.label)
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(NeyshaburPalette.accent(colorScheme))
                                Text(item.result.text)
                                    .font(.caption)
                                    .lineLimit(3)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                Button("انتخاب") {
                                    selectedModeID = item.mode.id
                                    showResult(item.result, from: draftText, mode: item.mode)
                                }
                                .buttonStyle(.plain)
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(NeyshaburPalette.accent(colorScheme))
                            }
                            .padding(10)
                            .background(NeyshaburPalette.insetFill(colorScheme), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        }
                    }
                }
            }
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

                Button(stash.items.isEmpty ? "کلیپ‌بورد" : "کلیپ‌بورد (\(stash.items.count))") {
                    showStash.toggle()
                }
                .buttonStyle(.plain)
                .font(.caption.weight(.medium))
                .foregroundStyle(showStash ? NeyshaburPalette.accent(colorScheme) : .secondary)
                .padding(.leading, 6)
                .popover(isPresented: $showStash) {
                    savedClipboardPopover
                }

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
                .font(VirastarFont.regular(15.5 * uiScale))
                .scrollContentBackground(.hidden)
                .padding(10)

            Divider().overlay(NeyshaburPalette.hairline(colorScheme))

            HStack(spacing: 10) {
                Button {
                    dictation.toggle(currentText: draftText) { updated in
                        draftText = updated
                    }
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: dictation.isListening ? "stop.circle.fill" : "mic.fill")
                            .font(.system(size: 12.5, weight: .bold))
                        Text(dictation.isListening ? "توقف ضبط" : "گفتار")
                            .font(VirastarFont.semibold(12))
                    }
                    .padding(.horizontal, 12)
                    .frame(height: 28)
                    .foregroundStyle(dictation.isListening ? NeyshaburPalette.accentInk(colorScheme) : NeyshaburPalette.accent(colorScheme))
                    .background(
                        dictation.isListening ? NeyshaburPalette.accent(colorScheme) : NeyshaburPalette.highlight(colorScheme),
                        in: Capsule()
                    )
                }
                .buttonStyle(.plain)
                .accessibilityLabel(dictation.isListening ? "توقف ضبط صدا" : "شروع دیکتهٔ فارسی")

                if let err = dictation.errorMessage {
                    Text(err)
                        .font(VirastarFont.regular(11))
                        .foregroundStyle(Color(red: 0.90, green: 0.36, blue: 0.40))
                        .lineLimit(1)
                } else if dictation.isListening {
                    Text("در حال گوش دادن… (فارسی)")
                        .font(VirastarFont.medium(11))
                        .foregroundStyle(NeyshaburPalette.accent(colorScheme))
                }

                Spacer()
                Text("⌘↵")
                    .font(.caption2.monospaced())
                    .foregroundStyle(.tertiary)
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

    private var outputPane: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Text("خروجی (\(activeMode.label))")
                    .font(.system(size: 13, weight: .bold))
                if hasResult {
                    let changes = DiffEngine.countChanges(hunks)
                    if changes > 0 {
                        Text("\(changes) تغییر")
                            .font(.caption2.weight(.bold).monospacedDigit())
                            .foregroundStyle(NeyshaburPalette.accent(colorScheme))
                            .padding(.horizontal, 7)
                            .padding(.vertical, 2)
                            .background(NeyshaburPalette.highlight(colorScheme), in: Capsule())
                    }
                }
                Spacer()
                if hasResult {
                    Picker("", selection: $outputView) {
                        Text("تغییرات").tag("diff")
                        Text("متن نهایی").tag("clean")
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 140)
                }
            }
            .padding(.horizontal, 14)
            .frame(height: 44)

            Divider().overlay(NeyshaburPalette.hairline(colorScheme))

            ScrollView {
                if !hasResult {
                    Text("نتیجهٔ ویرایش اینجا نمایش داده می‌شود.")
                        .font(.callout)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, minHeight: 240)
                } else if outputView == "diff" {
                    Text(buildAttributedDiff())
                        .font(VirastarFont.regular(15.5 * uiScale))
                        .lineSpacing(6 * uiScale)
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(14)
                    ForEach(hunks.filter(\.isChange)) { h in
                        Button {
                            if !rejected.insert(h.id).inserted { rejected.remove(h.id) }
                        } label: {
                            Label((rejected.contains(h.id) ? "اعمال تغییر: " : "برگرداندن تغییر: ") + String((h.after.isEmpty ? h.before : h.after).prefix(32)), systemImage: rejected.contains(h.id) ? "plus.circle" : "arrow.uturn.backward")
                        }.buttonStyle(.borderless)
                    }
                } else {
                    Text(reviewedText)
                        .font(VirastarFont.regular(15.5 * uiScale))
                        .lineSpacing(6 * uiScale)
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(14)
                }
            }

            Divider().overlay(NeyshaburPalette.hairline(colorScheme))

            HStack(spacing: 12) {
                Button {
                    NSPasteboard.general.clearContents()
                    NSPasteboard.general.setString(reviewedText, forType: .string)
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
                .disabled(!hasResult)

                Button {
                    saved = history.save(mode: activeMode, input: sourceSnapshot, output: reviewedText, isOnline: lastWasOnline)
                    Task {
                        try? await Task.sleep(for: .seconds(1.5))
                        saved = false
                    }
                } label: {
                    Label(saved ? "ذخیره شد" : "ذخیره", systemImage: saved ? "checkmark" : "bookmark")
                        .font(.caption.weight(.semibold))
                }
                .buttonStyle(.plain)
                .keyboardShortcut("s", modifiers: .command)
                .accessibilityIdentifier("virastar.save")
                .disabled(!hasResult)

                Button("جایگزینی") {
                    draftText = reviewedText
                    resultModeID = nil
                }
                .buttonStyle(.plain)
                .font(.caption.weight(.medium))
                .foregroundStyle(.secondary)
                .disabled(!hasResult)

                Button(job.busy && isComparing ? "مقایسه…" : "۳ لحن") {
                    requestJob(.compare)
                }
                .buttonStyle(.plain)
                .font(.caption.weight(.semibold))
                .foregroundStyle(NeyshaburPalette.accent(colorScheme))
                .disabled(job.busy || draftText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)

                Spacer()

                if hasResult {
                    Text(originLabel)
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.secondary)
                }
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

    private func buildAttributedDiff() -> AttributedString {
        var result = AttributedString()
        for hunk in hunks {
            if !hunk.isChange || rejected.contains(hunk.id) {
                result.append(AttributedString(hunk.before))
            } else {
                if !hunk.before.isEmpty {
                    var del = AttributedString(hunk.before)
                    del.strikethroughStyle = .single
                    del.foregroundColor = Color(red: 0.72, green: 0.20, blue: 0.26)
                    del.backgroundColor = Color(red: 0.72, green: 0.20, blue: 0.26).opacity(0.11)
                    result.append(del)
                }
                if !hunk.before.isEmpty && !hunk.after.isEmpty {
                    result.append(AttributedString(" "))
                }
                if !hunk.after.isEmpty {
                    var ins = AttributedString(hunk.after)
                    ins.inlinePresentationIntent = .stronglyEmphasized
                    ins.backgroundColor = NeyshaburPalette.highlight(colorScheme)
                    result.append(ins)
                }
            }
        }
        return result
    }

    private var historyContent: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("نوشته‌های ذخیره‌شده")
                    .font(.custom("Avenir Next", size: 22).weight(.bold))
                Spacer()
                if !history.items.isEmpty {
                    Button("پاک کردن همه") {
                        confirmClearHistory = true
                    }
                    .buttonStyle(.plain)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(Color(red: 0.72, green: 0.20, blue: 0.26))
                }
            }

            if history.items.isEmpty {
                VStack(spacing: 8) {
                    Image(systemName: "bookmark")
                        .font(.system(size: 28))
                        .foregroundStyle(.secondary)
                    Text("هنوز نوشته‌ای ذخیره نشده است.")
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                ScrollView {
                    LazyVStack(spacing: 10) {
                        ForEach(history.items) { entry in
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Text(entry.modeLabel)
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(NeyshaburPalette.accent(colorScheme))
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 2)
                                        .background(NeyshaburPalette.highlight(colorScheme), in: Capsule())
                                    Spacer()
                                    Button("باز کردن") {
                                        draftText = entry.input
                                        sourceSnapshot = entry.input; resultModeID = entry.modeID; rejected = []; lastWasOnline = entry.isOnline; originLabel = "از نوشته‌های ذخیره‌شده"; storedHunks = DiffEngine.buildHunks(before: entry.input, after: entry.output)
                                        selectedModeID = entry.modeID
                                        activeTab = .editor
                                    }
                                    .buttonStyle(.plain)
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(NeyshaburPalette.accent(colorScheme))

                                    Button {
                                        history.remove(id: entry.id)
                                    } label: {
                                        Image(systemName: "trash")
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                    }
                                    .buttonStyle(.plain)
                                }
                                Text(entry.output)
                                    .font(.callout)
                                    .lineLimit(3)
                            }
                            .padding(14)
                            .background(NeyshaburPalette.insetFill(colorScheme), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        }
                    }
                }
            }
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private var savedClipboardPopover: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("کلیپ‌بورد ذخیره‌شده")
                    .font(.caption.weight(.bold))
                Spacer()
                Button("+ ذخیرهٔ پیش‌نویس") {
                    stash.add(draftText)
                }
                .buttonStyle(.plain)
                .font(.caption2.weight(.semibold))
                .foregroundStyle(NeyshaburPalette.accent(colorScheme))
                .disabled(draftText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)

                Button("+ از سیستم") {
                    if let clip = NSPasteboard.general.string(forType: .string) {
                        stash.add(clip)
                    }
                }
                .buttonStyle(.plain)
                .font(.caption2)
                .foregroundStyle(.secondary)
            }

            if stash.items.isEmpty {
                Text("متن‌های پرکاربرد یا ناتمام را اینجا ذخیره کنید تا هر زمان خواستید برگردید.")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            } else {
                ScrollView {
                    VStack(spacing: 6) {
                        ForEach(stash.items) { item in
                            HStack(spacing: 8) {
                                Button {
                                    draftText = item.text
                                    showStash = false
                                } label: {
                                    Text(item.text)
                                        .font(.caption)
                                        .lineLimit(2)
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                }
                                .buttonStyle(.plain)

                                Button("کپی") {
                                    NSPasteboard.general.clearContents()
                                    NSPasteboard.general.setString(item.text, forType: .string)
                                }
                                .buttonStyle(.plain)
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(NeyshaburPalette.accent(colorScheme))

                                Button {
                                    stash.remove(id: item.id)
                                } label: {
                                    Image(systemName: "trash")
                                        .font(.caption2)
                                        .foregroundStyle(.secondary)
                                }
                                .buttonStyle(.plain)
                            }
                            .padding(8)
                            .background(NeyshaburPalette.insetFill(colorScheme), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        }
                    }
                }
                .frame(maxHeight: 220)
            }
        }
        .padding(14)
        .frame(width: 320)
        .environment(\.layoutDirection, .rightToLeft)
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
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(spacing: 8) {
                    Text("تنظیمات")
                        .font(VirastarFont.extrabold(22))
                    Spacer()
                    if let status = updater.statusMessage { Text(status).font(.caption) }
                    Button {
                        Task { await updater.checkQuietly() }
                    } label: {
                        Text("بررسی به‌روزرسانی")
                            .font(VirastarFont.semibold(12))
                            .padding(.horizontal, 12)
                            .frame(height: 30)
                            .background(NeyshaburPalette.insetFill(colorScheme), in: Capsule())
                            .overlay(Capsule().strokeBorder(NeyshaburPalette.hairline(colorScheme), lineWidth: 1))
                    }
                    .buttonStyle(.plain)

                    Button {
                        onboardingDone = false
                    } label: {
                        Text("راهنمای شروع")
                            .font(VirastarFont.semibold(12))
                            .padding(.horizontal, 12)
                            .frame(height: 30)
                            .background(NeyshaburPalette.insetFill(colorScheme), in: Capsule())
                            .overlay(Capsule().strokeBorder(NeyshaburPalette.hairline(colorScheme), lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                }

                // AI Provider, Model & API Key Configuration
                VStack(alignment: .leading, spacing: 12) {
                    Text("موتور هوش مصنوعی و کلید API")
                        .font(.subheadline.weight(.bold))

                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                        ForEach(AIBackend.allCases) { backend in
                            let selected = prefs.data.backend == backend
                            Button {
                                prefs.data.backend = backend
                                offlineOnly = (backend == .offlineRules)
                                connectionStatus = nil
                            } label: {
                                VStack(alignment: .leading, spacing: 3) {
                                    HStack {
                                        Text(backend.shortLabel)
                                            .font(.caption.weight(.bold))
                                        Spacer()
                                        if selected {
                                            Image(systemName: "checkmark.circle.fill")
                                                .foregroundStyle(NeyshaburPalette.accent(colorScheme))
                                                .font(.caption)
                                        }
                                    }
                                    Text(backend.subtitle)
                                        .font(.caption2)
                                        .foregroundStyle(.secondary)
                                        .lineLimit(2)
                                        .multilineTextAlignment(.leading)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(10)
                                .background(
                                    selected ? NeyshaburPalette.highlight(colorScheme) : NeyshaburPalette.insetFill(colorScheme),
                                    in: RoundedRectangle(cornerRadius: 14, style: .continuous)
                                )
                                .overlay(
                                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                                        .strokeBorder(selected ? NeyshaburPalette.accent(colorScheme).opacity(0.6) : NeyshaburPalette.hairline(colorScheme), lineWidth: 1)
                                )
                            }
                            .buttonStyle(.plain)
                        }
                    }

                    // Active Backend Model & Key Controls
                    VStack(alignment: .leading, spacing: 10) {
                        if prefs.data.backend == .workersAI || prefs.data.backend == .byoCloudflare {
                            Picker("مدل کلودفلر", selection: $prefs.data.cloudflareModel) {
                                ForEach(ModelPreset.cloudflare) { preset in
                                    Text(preset.label).tag(preset.id)
                                }
                            }
                        }

                        if prefs.data.backend == .byoCloudflare {
                            keyField(label: "Cloudflare Account ID", text: $prefs.data.cloudflareAccountID, secure: false, placeholder: "Account ID")
                            keyField(label: "Cloudflare API Token", text: $prefs.data.cloudflareAPIToken, secure: true, placeholder: "Token")
                        }

                        if prefs.data.backend == .directGemini {
                            Picker("مدل Gemini", selection: $prefs.data.geminiModel) {
                                ForEach(ModelPreset.gemini) { preset in
                                    Text(preset.label).tag(preset.id)
                                }
                            }
                            keyField(label: "Gemini API Key", text: $prefs.data.geminiAPIKey, secure: true, placeholder: "AIza...")
                        }

                        if prefs.data.backend == .directGroq {
                            Picker("مدل Groq", selection: $prefs.data.groqModel) {
                                ForEach(ModelPreset.groq) { preset in
                                    Text(preset.label).tag(preset.id)
                                }
                            }
                            keyField(label: "Groq API Key", text: $prefs.data.groqAPIKey, secure: true, placeholder: "gsk_...")
                        }

                        if prefs.data.backend == .localOpenAI {
                            HStack(spacing: 6) {
                                Text("پیش‌تنظیم سریع:")
                                    .font(.caption2)
                                    .foregroundStyle(.secondary)
                                Button("oMLX (:8000)") {
                                    prefs.data.localEndpoint = "http://127.0.0.1:8000/v1"
                                }
                                .buttonStyle(.bordered)
                                .controlSize(.mini)
                                Button("Ollama (:11434)") {
                                    prefs.data.localEndpoint = "http://127.0.0.1:11434/v1"
                                }
                                .buttonStyle(.bordered)
                                .controlSize(.mini)
                                Button("LM Studio (:1234)") {
                                    prefs.data.localEndpoint = "http://127.0.0.1:1234/v1"
                                }
                                .buttonStyle(.bordered)
                                .controlSize(.mini)
                            }
                            keyField(label: "آدرس سرور محلی", text: $prefs.data.localEndpoint, secure: false, placeholder: "http://127.0.0.1:8000/v1")
                            keyField(label: "نام مدل محلی", text: $prefs.data.localModel, secure: false, placeholder: "ibnsina-3b")
                        }

                        HStack(spacing: 10) {
                            Button {
                                Task {
                                    testingConnection = true
                                    connectionStatus = await VirastarClient.testConnection(config: prefs.data)
                                    testingConnection = false
                                }
                            } label: {
                                HStack(spacing: 6) {
                                    Image(systemName: "bolt.horizontal.fill")
                                        .font(.system(size: 11, weight: .bold))
                                    Text(testingConnection ? "در حال آزمایش…" : "آزمایش اتصال")
                                        .font(VirastarFont.bold(12.5))
                                }
                                .padding(.horizontal, 16)
                                .frame(height: 34)
                                .foregroundStyle(NeyshaburPalette.accentInk(colorScheme))
                                .background(NeyshaburPalette.accent(colorScheme), in: Capsule())
                            }
                            .buttonStyle(.plain)
                            .disabled(testingConnection)

                            if let status = connectionStatus {
                                Text(status.message)
                                    .font(VirastarFont.semibold(12))
                                    .foregroundStyle(status.ok ? NeyshaburPalette.accent(colorScheme) : Color(red: 0.90, green: 0.36, blue: 0.40))
                            }
                        }
                    }
                    .padding(12)
                    .background(NeyshaburPalette.insetFill(colorScheme), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }

                Divider().overlay(NeyshaburPalette.hairline(colorScheme))

                // Accessibility & Interface Zoom (⌘+ / ⌘- / ⌘0)
                HStack(spacing: 10) {
                    Text("اندازهٔ رابط و متن")
                        .font(VirastarFont.bold(13.5))
                    Spacer()
                    Button {
                        uiScale = max(0.8, ((uiScale - 0.1) * 10).rounded() / 10)
                    } label: {
                        Image(systemName: "minus")
                            .frame(width: 28, height: 28)
                            .background(NeyshaburPalette.insetFill(colorScheme), in: Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("کوچک‌نمایی")

                    Text("\(Int((uiScale * 100).rounded()))٪")
                        .font(VirastarFont.semibold(12.5).monospacedDigit())
                        .frame(minWidth: 46)

                    Button {
                        uiScale = min(1.5, ((uiScale + 0.1) * 10).rounded() / 10)
                    } label: {
                        Image(systemName: "plus")
                            .frame(width: 28, height: 28)
                            .background(NeyshaburPalette.insetFill(colorScheme), in: Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("بزرگ‌نمایی")

                    Button("۱۰۰٪") {
                        uiScale = 1.0
                    }
                    .buttonStyle(.plain)
                    .font(VirastarFont.semibold(11.5))
                    .foregroundStyle(NeyshaburPalette.accent(colorScheme))
                }

                Divider().overlay(NeyshaburPalette.hairline(colorScheme))

                // Personal Glossary
                VStack(alignment: .leading, spacing: 8) {
                    Text("واژه‌نامهٔ من (واژه‌های قفل‌شده)")
                        .font(.subheadline.weight(.bold))
                    HStack(spacing: 8) {
                        TextField("مثلاً: حافظ، فردوسی، شیراز…", text: $newGlossaryTerm)
                            .textFieldStyle(.plain)
                            .font(VirastarFont.regular(13))
                            .padding(.horizontal, 14)
                            .frame(height: 36)
                            .background(NeyshaburPalette.insetFill(colorScheme), in: Capsule())
                            .overlay(Capsule().strokeBorder(NeyshaburPalette.hairline(colorScheme), lineWidth: 1))
                            .onSubmit {
                                prefs.addGlossaryTerm(newGlossaryTerm)
                                newGlossaryTerm = ""
                            }
                        Button {
                            prefs.addGlossaryTerm(newGlossaryTerm)
                            newGlossaryTerm = ""
                        } label: {
                            Text("افزودن")
                                .font(VirastarFont.bold(12.5))
                                .padding(.horizontal, 16)
                                .frame(height: 36)
                                .foregroundStyle(NeyshaburPalette.accentInk(colorScheme))
                                .background(NeyshaburPalette.accent(colorScheme), in: Capsule())
                        }
                        .buttonStyle(.plain)
                    }
                    if !prefs.data.glossary.isEmpty {
                        HStack(spacing: 6) {
                            ForEach(prefs.data.glossary, id: \.self) { term in
                                HStack(spacing: 4) {
                                    Text(term).font(.caption)
                                    Button {
                                        prefs.removeGlossaryTerm(term)
                                    } label: {
                                        Image(systemName: "xmark").font(.system(size: 9))
                                    }
                                    .buttonStyle(.plain)
                                }
                                .padding(.horizontal, 10)
                                .padding(.vertical, 4)
                                .background(NeyshaburPalette.highlight(colorScheme), in: Capsule())
                            }
                        }
                    }
                }

                Divider().overlay(NeyshaburPalette.hairline(colorScheme))

                // Local Persian Model Catalog (Base: IbnSina 3B)
                VStack(alignment: .leading, spacing: 10) {
                    Text("مدل‌های محلی فارسی (پایه: IbnSina 3B)")
                        .font(.subheadline.weight(.bold))
                    ForEach(localModels) { model in
                        let selected = prefs.data.preferredLocalModelID == model.id
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text(model.persianName)
                                    .font(.caption.weight(.bold))
                                Text("\(model.params) · \(model.sizeApprox)")
                                    .font(.caption2)
                                    .foregroundStyle(.secondary)
                                Spacer()
                                Button {
                                    prefs.data.preferredLocalModelID = model.id
                                    prefs.data.localModel = model.id
                                } label: {
                                    Text(selected ? "پایهٔ فعال" : "انتخاب پایه")
                                        .font(VirastarFont.bold(11))
                                        .padding(.horizontal, 12)
                                        .frame(height: 26)
                                        .foregroundStyle(selected ? NeyshaburPalette.accentInk(colorScheme) : .primary)
                                        .background(selected ? NeyshaburPalette.accent(colorScheme) : NeyshaburPalette.insetFill(colorScheme), in: Capsule())
                                        .overlay(Capsule().strokeBorder(NeyshaburPalette.hairline(colorScheme), lineWidth: selected ? 0 : 1))
                                }
                                .buttonStyle(.plain)
                            }
                            Text(model.tagline)
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                            HStack(spacing: 10) {
                                Button(copiedModelID == model.id ? "کپی شد" : "کپی دستور دانلود") {
                                    NSPasteboard.general.clearContents()
                                    NSPasteboard.general.setString(model.ollamaCmd, forType: .string)
                                    copiedModelID = model.id
                                    Task {
                                        try? await Task.sleep(for: .seconds(1.5))
                                        copiedModelID = nil
                                    }
                                }
                                .buttonStyle(.plain)
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(NeyshaburPalette.accent(colorScheme))

                                if let url = URL(string: model.hfUrl) {
                                    Link("Hugging Face ←", destination: url)
                                        .font(.caption2.weight(.semibold))
                                }
                            }
                        }
                        .padding(12)
                        .background(
                            selected ? NeyshaburPalette.highlight(colorScheme) : NeyshaburPalette.insetFill(colorScheme),
                            in: RoundedRectangle(cornerRadius: 14, style: .continuous)
                        )
                    }
                }

                Divider().overlay(NeyshaburPalette.hairline(colorScheme))

                HStack {
                    Text("Virastar for macOS v\(SelfUpdater.currentVersion) — ⌃⌥V")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                    Spacer()
                    BenignMonsterSignature(height: 9, fontSize: 8.5, opacity: 0.42)
                }
            }
            .padding(24)
        }
    }

    private var onboardingSheet: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 12) {
                Image(systemName: "sparkles")
                    .font(.system(size: 20, weight: .bold))
                    .foregroundStyle(NeyshaburPalette.accentInk(colorScheme))
                    .frame(width: 44, height: 44)
                    .background(NeyshaburPalette.accent(colorScheme), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text("به ویراستار خوش آمدید")
                        .font(.custom("Avenir Next", size: 22).weight(.bold))
                    Text("ویرایش، بازنویسی و کلیپ‌بورد هوشمند فارسی")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }

            VStack(spacing: 10) {
                onboardingRow(icon: "cloud", title: "ویرایش خصوصی روی مک", detail: "حالت آفلاین متن را نمی‌فرستد. اگر سرویس ابری را انتخاب کنید، متن هر درخواست به سرویس آنلاین فرستاده می‌شود.")
                onboardingRow(icon: "cpu", title: "انتخاب مدل و کلید شخصی", detail: "هر زمان خواستید در تنظیمات به Gemini، Groq، کلودفلر شخصی یا مدل محلی (IbnSina 3B) وصل شوید.")
                onboardingRow(icon: "doc.on.clipboard", title: "میانبر ⌃⌥V و کلیپ‌بورد ذخیره‌شده", detail: "با ⌃⌥V از هر برنامهٔ مک برگردید و متن‌های پرکاربرد را در کلیپ‌بورد نگه دارید.")
            }

            HStack(spacing: 10) {
                Button {
                    prefs.data.backend = .workersAI
                    offlineOnly = false
                    onboardingDone = true
                } label: {
                    Text("ارسال به سرویس ابری")
                        .font(.system(size: 13.5, weight: .bold))
                        .padding(.horizontal, 22)
                        .frame(height: 36)
                        .foregroundStyle(NeyshaburPalette.accentInk(colorScheme))
                        .background(NeyshaburPalette.accent(colorScheme), in: Capsule())
                }
                .buttonStyle(.plain)

                Button("تنظیم مدل یا کلید API") {
                    onboardingDone = true
                    activeTab = .settings
                }
                .buttonStyle(.bordered)
                .controlSize(.regular)

                Button("حالت آفلاین") {
                    prefs.data.backend = .offlineRules
                    offlineOnly = true
                    onboardingDone = true
                }
                .buttonStyle(.plain)
                .font(.caption.weight(.semibold))
                .foregroundStyle(.secondary)
            }
        }
        .padding(24)
        .frame(width: 480)
        .environment(\.layoutDirection, .rightToLeft)
    }

    private func onboardingRow(icon: String, title: String, detail: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: icon)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(NeyshaburPalette.accent(colorScheme))
                .frame(width: 26, height: 26)
                .background(NeyshaburPalette.highlight(colorScheme), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.subheadline.weight(.bold))
                Text(detail)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(NeyshaburPalette.insetFill(colorScheme), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private func keyField(label: String, text: Binding<String>, secure: Bool, placeholder: String) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(label)
                .font(VirastarFont.semibold(11.5))
                .foregroundStyle(.secondary)
            HStack(spacing: 8) {
                Group {
                    if secure {
                        SecureField(placeholder, text: text)
                    } else {
                        TextField(placeholder, text: text)
                    }
                }
                .textFieldStyle(.plain)
                .font(.system(size: 12.5, design: .monospaced))
                .padding(.horizontal, 12)
                .frame(height: 34)
                .background(NeyshaburPalette.sheetFill(colorScheme), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(NeyshaburPalette.hairline(colorScheme), lineWidth: 1))
                .environment(\.layoutDirection, .leftToRight)

                Button {
                    if let clip = NSPasteboard.general.string(forType: .string) {
                        text.wrappedValue = clip.trimmingCharacters(in: .whitespacesAndNewlines)
                    }
                } label: {
                    Text("چسباندن")
                        .font(VirastarFont.semibold(11.5))
                        .padding(.horizontal, 12)
                        .frame(height: 34)
                        .background(NeyshaburPalette.insetFill(colorScheme), in: Capsule())
                        .overlay(Capsule().strokeBorder(NeyshaburPalette.hairline(colorScheme), lineWidth: 1))
                }
                .buttonStyle(.plain)
            }
        }
    }

    private func requestJob(_ action: CloudAction) {
        if prefs.data.backend.sendsOffDevice && !offlineOnly { cloudAction = action } else { startJob(action) }
    }
    private func startJob(_ action: CloudAction) {
        switch action {
        case .rewrite: isComparing = false; job.start { id in await runRewrite(id) }
        case .compare: isComparing = true; job.start { id in await runCompareThree(id) }
        }
    }

    private func showResult(_ res: RewriteResult, from source: String, mode: WritingMode) {
        sourceSnapshot = source; resultModeID = mode.id
        storedHunks = DiffEngine.buildHunks(before: source, after: res.text)
        rejected = []; lastWasOnline = res.isOnline; originLabel = res.providerLabel; outputView = "diff"
    }

    private func runRewrite(_ id: UUID) async {
        let source = draftText, mode = activeMode, config = prefs.data
        guard job.accepts(id, source: source, currentText: draftText),
              !source.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        resultModeID = nil; compareItems = []
        let res = await VirastarClient.rewrite(text: source, mode: mode, offlineOnly: offlineOnly,
            extraInstruction: prefs.constraintSuffix(), config: config)
        guard job.accepts(id, source: source, currentText: draftText), selectedModeID == mode.id, config == prefs.data else { return }
        showResult(res, from: source, mode: mode)
    }

    private func runCompareThree(_ id: UUID) async {
        let source = draftText, modeID = selectedModeID, config = prefs.data
        guard !source.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        let targets = ["rasmi", "edari", "khodmani", "adabi"].filter { $0 != modeID }.prefix(3).compactMap { id in modes.first(where: { $0.id == id }) }
        var collected: [(mode: WritingMode, result: RewriteResult)] = []
        let suffix = prefs.constraintSuffix(), offline = offlineOnly
        for m in targets {
            guard job.accepts(id, source: source, currentText: draftText), config == prefs.data, modeID == selectedModeID else { return }
            let r = await VirastarClient.rewrite(text: source, mode: m, offlineOnly: offline, extraInstruction: suffix, config: config)
            collected.append((m,r))
        }
        guard job.accepts(id, source: source, currentText: draftText), config == prefs.data, modeID == selectedModeID else { return }
        compareItems = collected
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

/// Barely-there Benign Monster maker's signature (auto-tinted template octopus + tiny muted label).
struct BenignMonsterSignature: View {
    var height: CGFloat = 9
    var fontSize: CGFloat = 7.5
    var opacity: Double = 0.30

    private static let mark: NSImage? = {
        guard let url = Bundle.module.url(forResource: "benign-monster-octopus", withExtension: "png"),
              let raw = NSImage(contentsOf: url) else { return nil }
        let copy = (raw.copy() as? NSImage) ?? raw
        copy.isTemplate = true
        return copy
    }()

    var body: some View {
        HStack(spacing: 3.5) {
            if let img = Self.mark {
                Image(nsImage: img)
                    .renderingMode(.template)
                    .interpolation(.high)
                    .resizable()
                    .aspectRatio(contentMode: .fit)
                    .frame(height: height)
                    .accessibilityHidden(true)
            }
            Text("Made by Morad")
                .font(.system(size: fontSize, weight: .regular))
        }
        .foregroundStyle(.secondary.opacity(opacity))
        .help("Benign Monster")
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Made by Morad, Benign Monster")
    }
}
