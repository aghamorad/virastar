import UIKit

/// Virastar iOS Custom Keyboard Extension (v2.0.0 — Liquid Glass Edition)
/// - Adaptive Liquid Glass Carmine / Obsidian chrome
/// - Spacious 13-style Persian selection screen/box directly inside the keyboard
/// - Live async AI rewrite via Virastar Cloudflare Worker / BYO Cloudflare Token / Gemini
/// - Automatic offline Persian normalization fallback + 1-tap Undo ("بازگردانی")
/// - Dedicated Half-Space ("نیم‌فاصله") key, 123 symbols toggle, and Dictation app handoff
class KeyboardViewController: UIInputViewController {

    private struct StyleMode {
        let id: String
        let label: String
        let tagline: String
        let instruction: String
    }

    private let modes: [StyleMode] = [
        StyleMode(id: "tashih", label: "اصلاح", tagline: "غلط‌گیری و نیم‌فاصله",
                  instruction: "متن فارسی را فقط اصلاح کن: غلط‌های املایی، نیم‌فاصله و نشانه‌گذاری را درست کن و معنا و لحن نویسنده را حفظ کن. فقط متن اصلاح‌شده را برگردان."),
        StyleMode(id: "rasmi", label: "رسمی", tagline: "ایمیل و پیام کاری",
                  instruction: "این متن را به فارسی رسمی، مودبانه و حرفه‌ای مناسب ایمیل و مکاتبه کاری بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        StyleMode(id: "edari", label: "اداری", tagline: "نامه و درخواست رسمی",
                  instruction: "این متن را به زبان اداری رسمی و محترمانه مناسب درخواست و مکاتبه اداری بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        StyleMode(id: "daneshgahi", label: "دانشگاهی", tagline: "علمی و پژوهشی",
                  instruction: "این متن را به زبان دانشگاهی و علمی دقیق و منظم بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        StyleMode(id: "hoghooghi", label: "حقوقی", tagline: "دادگاهی و مستدل",
                  instruction: "این متن را به زبان رسمی حقوقی و قضایی با اصطلاحات دقیق حقوقی بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        StyleMode(id: "khodmani", label: "خودمانی", tagline: "گرم و روزمره",
                  instruction: "این متن را به فارسی خودمانی، طبیعی، گرم و روان مناسب پیام روزمره بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        StyleMode(id: "adabi", label: "ادبی", tagline: "نثر خوش‌ساخت",
                  instruction: "این متن را به نثر ادبی ظریف و خوش‌ساخت فارسی بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        StyleMode(id: "lati", label: "لاتی", tagline: "تهرانی باصفا",
                  instruction: "این متن را به زبان لاتی، داش‌مشتی و تهرانی صمیمی و باصفا (بدون کلمات رکیک) بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        StyleMode(id: "taaroofi", label: "تعارفی", tagline: "ادب و احترام ایرانی",
                  instruction: "این متن را با تعارف اصیل و محترمانه ایرانی و تواضع بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        StyleMode(id: "pachelhkhor", label: "پاچه‌خواری", tagline: "تعریف اغراق‌آمیز بامزه",
                  instruction: "این متن را با تعریف و تمجید اغراق‌آمیز و طنزآمیز و شیرین بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        StyleMode(id: "naslezed", label: "نسل زد", tagline: "زبان اینترنتی امروز",
                  instruction: "این متن را به زبان امروزی و اصطلاحات اینترنتی جوانان فارسی بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        StyleMode(id: "shaeraneh", label: "شاعرانه", tagline: "ریتم و تصویر",
                  instruction: "این متن را به نثر شاعرانه، آهنگین و سرشار از تصویرسازی لطیف بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان."),
        StyleMode(id: "divani", label: "دیوانی قدیم", tagline: "منشیانه قجری",
                  instruction: "این متن را به نثر منشیانه و دیوانی عهد قاجار با واژگان فاخر اداری قدیم بازنویسی کن. معنا را حفظ کن و فقط متن بازنویسی‌شده را برگردان.")
    ]

    private let row1 = ["ض", "ص", "ث", "ق", "ف", "غ", "ع", "ه", "خ", "ح", "ج", "چ"]
    private let row2 = ["ش", "س", "ی", "ب", "ل", "ا", "ت", "ن", "م", "ک", "گ"]
    private let row3 = ["ظ", "ط", "ز", "ر", "ذ", "د", "پ", "و", "ژ", "آ"]
    private let rowNums = ["۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹", "۰"]
    private let rowSyms = ["،", "؛", "؟", "!", ".", "«", "»", ":", "–", "٪"]

    private let suiteName = "group.com.aghamorad.virastar"
    private let defaultEndpoint = "https://virastar-edit.kharkhan.workers.dev"
    private let defaultModel = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"

    private var activeModeId: String = "tashih"
    private var numericMode = false
    private var stylePickerOpen = false
    private var isEditingLive = false
    private var lastEdit: (Selection,String)?
    private var revision = 0
    private var job = UUID()
    private func selection() -> Selection? {
        let p=textDocumentProxy
        guard let t=p.selectedText, !t.isEmpty, t.utf16.count <= 8192, p.isSecureTextEntry != true else {return nil}
        return Selection(doc:p.documentIdentifier,before:p.documentContextBeforeInput,after:p.documentContextAfterInput,text:t)
    }
    override func textWillChange(_ textInput: UITextInput?) { super.textWillChange(textInput); revision += 1 }
    override func selectionWillChange(_ textInput: UITextInput?) {super.selectionWillChange(textInput); revision += 1}
    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated); revision += 1; job=UUID(); lastEdit=nil; isEditingLive=false
        undoButton?.isHidden=true
    }

    // UI Elements
    private var mainStack: UIStackView!
    private var stylePickerButton: UIButton!
    private var magicEditButton: UIButton!
    private var undoButton: UIButton!
    private var statusLabel: UILabel!
    private var stylePickerScroll: UIScrollView!
    private var keysContainer: UIStackView!
    private var nextKeyboardButton: UIButton!

    private var isDark: Bool {
        traitCollection.userInterfaceStyle == .dark
    }

    private var brandColor: UIColor {
        isDark
            ? UIColor(red: 0.85, green: 0.30, blue: 0.39, alpha: 1.0)
            : UIColor(red: 0.62, green: 0.16, blue: 0.23, alpha: 1.0)
    }

    private var sheetBgColor: UIColor {
        isDark
            ? UIColor(red: 0.15, green: 0.10, blue: 0.13, alpha: 0.88)
            : UIColor(red: 0.99, green: 0.97, blue: 0.95, alpha: 0.88)
    }

    private var keyBgColor: UIColor {
        isDark
            ? UIColor(red: 0.22, green: 0.15, blue: 0.19, alpha: 0.95)
            : UIColor.white
    }

    private var specialKeyBgColor: UIColor {
        isDark
            ? UIColor(red: 0.17, green: 0.11, blue: 0.14, alpha: 0.95)
            : UIColor(red: 0.94, green: 0.90, blue: 0.86, alpha: 1.0)
    }

    private var inkColor: UIColor {
        isDark ? UIColor(red: 0.97, green: 0.93, blue: 0.94, alpha: 1.0) : UIColor(red: 0.12, green: 0.09, blue: 0.10, alpha: 1.0)
    }

    private var inkSoftColor: UIColor {
        isDark ? UIColor(red: 0.74, green: 0.66, blue: 0.69, alpha: 1.0) : UIColor(red: 0.36, green: 0.31, blue: 0.33, alpha: 1.0)
    }

    private func sharedDefaults() -> UserDefaults {
        return UserDefaults(suiteName: suiteName) ?? UserDefaults.standard
    }

    private func currentMode() -> StyleMode {
        return modes.first(where: { $0.id == activeModeId }) ?? modes[0]
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        if let saved = sharedDefaults().string(forKey: "virastar_activeMode"),
           modes.contains(where: { $0.id == saved }) {
            activeModeId = saved
        }
        setupUI()
    }

    private func setupUI() {
        view.semanticContentAttribute = .forceRightToLeft
        view.backgroundColor = isDark
            ? UIColor(red: 0.09, green: 0.06, blue: 0.08, alpha: 1.0)
            : UIColor(red: 0.94, green: 0.91, blue: 0.87, alpha: 1.0)

        // Subtle translucent glass backdrop
        let blur = UIVisualEffectView(effect: UIBlurEffect(style: isDark ? .systemChromeMaterialDark : .systemChromeMaterialLight))
        blur.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(blur)
        NSLayoutConstraint.activate([
            blur.topAnchor.constraint(equalTo: view.topAnchor),
            blur.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            blur.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            blur.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])

        mainStack = UIStackView()
        mainStack.axis = .vertical
        mainStack.spacing = 6
        mainStack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(mainStack)

        NSLayoutConstraint.activate([
            mainStack.topAnchor.constraint(equalTo: view.topAnchor, constant: 6),
            mainStack.bottomAnchor.constraint(equalTo: view.bottomAnchor, constant: -6),
            mainStack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 5),
            mainStack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -5)
        ])

        // 1. Smart Top Toolbar
        mainStack.addArrangedSubview(createToolbar())

        // Status Feedback Label
        statusLabel = UILabel()
        statusLabel.font = UIFont.systemFont(ofSize: 11, weight: .semibold)
        statusLabel.textColor = inkSoftColor
        statusLabel.textAlignment = .center
        statusLabel.isHidden = true
        mainStack.addArrangedSubview(statusLabel)

        // 2. Style Selection Screen / Box (Hidden by default)
        stylePickerScroll = createStylePickerBox()
        stylePickerScroll.isHidden = true
        stylePickerScroll.heightAnchor.constraint(equalToConstant: 210).isActive = true
        mainStack.addArrangedSubview(stylePickerScroll)

        // 3. Keyboard Rows Container
        keysContainer = UIStackView()
        keysContainer.axis = .vertical
        keysContainer.spacing = 6
        mainStack.addArrangedSubview(keysContainer)
        renderKeyRows()
    }

    private func createToolbar() -> UIView {
        let container = UIView()
        container.backgroundColor = sheetBgColor
        container.layer.cornerRadius = 18
        container.layer.cornerCurve = .continuous
        container.translatesAutoresizingMaskIntoConstraints = false
        container.heightAnchor.constraint(equalToConstant: 44).isActive = true

        let row = UIStackView()
        row.axis = .horizontal
        row.spacing = 6
        row.alignment = .center
        row.semanticContentAttribute = .forceRightToLeft
        row.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(row)

        NSLayoutConstraint.activate([
            row.topAnchor.constraint(equalTo: container.topAnchor, constant: 4),
            row.bottomAnchor.constraint(equalTo: container.bottomAnchor, constant: -4),
            row.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 6),
            row.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -6)
        ])

        // Style Picker Box Trigger
        stylePickerButton = makePillButton(title: "لحن: \(currentMode().label) ▾", bg: specialKeyBgColor, fg: inkColor)
        stylePickerButton.addTarget(self, action: #selector(toggleStylePicker), for: .touchUpInside)
        row.addArrangedSubview(stylePickerButton)

        // Primary AI Edit Button
        magicEditButton = makePillButton(title: "ویرایش", bg: brandColor, fg: .white)
        magicEditButton.addTarget(self, action: #selector(handleMagicEdit), for: .touchUpInside)
        row.addArrangedSubview(magicEditButton)

        // Undo Button
        undoButton = makePillButton(title: "بازگردانی", bg: specialKeyBgColor, fg: brandColor)
        undoButton.isHidden = true
        undoButton.addTarget(self, action: #selector(handleUndo), for: .touchUpInside)
        row.addArrangedSubview(undoButton)

        // Dictation Handoff Button
        let micBtn = makePillButton(title: "گفتار", bg: specialKeyBgColor, fg: inkColor)
        micBtn.addTarget(self, action: #selector(handleDictationTap), for: .touchUpInside)
        row.addArrangedSubview(micBtn)

        return container
    }

    private func createStylePickerBox() -> UIScrollView {
        let scroll = UIScrollView()
        scroll.backgroundColor = sheetBgColor
        scroll.layer.cornerRadius = 18
        scroll.layer.cornerCurve = .continuous
        scroll.semanticContentAttribute = .forceRightToLeft

        let stack = UIStackView()
        stack.axis = .vertical
        stack.spacing = 6
        stack.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(stack)

        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: scroll.topAnchor, constant: 10),
            stack.bottomAnchor.constraint(equalTo: scroll.bottomAnchor, constant: -10),
            stack.leadingAnchor.constraint(equalTo: scroll.leadingAnchor, constant: 10),
            stack.trailingAnchor.constraint(equalTo: scroll.trailingAnchor, constant: -10),
            stack.widthAnchor.constraint(equalTo: scroll.widthAnchor, constant: -20)
        ])

        let titleLbl = UILabel()
        titleLbl.text = "سبک نوشتار خود را انتخاب کنید (۱۳ لحن فارسی)"
        titleLbl.font = UIFont.systemFont(ofSize: 12, weight: .bold)
        titleLbl.textColor = inkColor
        titleLbl.textAlignment = .right
        stack.addArrangedSubview(titleLbl)

        // 2-column grid of all 13 Persian writing modes
        var index = 0
        while index < modes.count {
            let row = UIStackView()
            row.axis = .horizontal
            row.spacing = 6
            row.distribution = .fillEqually
            row.semanticContentAttribute = .forceRightToLeft

            for col in 0..<2 {
                let idx = index + col
                if idx < modes.count {
                    row.addArrangedSubview(makeStyleCard(modes[idx]))
                } else {
                    row.addArrangedSubview(UIView())
                }
            }
            stack.addArrangedSubview(row)
            index += 2
        }

        return scroll
    }

    private func makeStyleCard(_ mode: StyleMode) -> UIButton {
        let selected = mode.id == activeModeId
        let btn = UIButton(type: .system)
        btn.accessibilityIdentifier = mode.id
        btn.backgroundColor = selected ? brandColor : keyBgColor
        btn.layer.cornerRadius = 14
        btn.layer.cornerCurve = .continuous
        btn.contentHorizontalAlignment = .right
        btn.contentEdgeInsets = UIEdgeInsets(top: 8, left: 10, bottom: 8, right: 10)
        btn.titleLabel?.numberOfLines = 2
        btn.titleLabel?.textAlignment = .right

        let title = NSMutableAttributedString(
            string: mode.label + "\n",
            attributes: [
                .font: UIFont.systemFont(ofSize: 13, weight: .bold),
                .foregroundColor: selected ? UIColor.white : inkColor
            ]
        )
        title.append(NSAttributedString(
            string: mode.tagline,
            attributes: [
                .font: UIFont.systemFont(ofSize: 10, weight: .regular),
                .foregroundColor: selected ? UIColor(white: 1.0, alpha: 0.85) : inkSoftColor
            ]
        ))
        btn.setAttributedTitle(title, for: .normal)
        btn.addTarget(self, action: #selector(styleCardTapped(_:)), for: .touchUpInside)
        return btn
    }

    private func rebuildStylePickerBox() {
        let wasHidden = stylePickerScroll.isHidden
        guard let idx = mainStack.arrangedSubviews.firstIndex(of: stylePickerScroll) else { return }
        mainStack.removeArrangedSubview(stylePickerScroll)
        stylePickerScroll.removeFromSuperview()
        stylePickerScroll = createStylePickerBox()
        stylePickerScroll.isHidden = wasHidden
        stylePickerScroll.heightAnchor.constraint(equalToConstant: 210).isActive = true
        mainStack.insertArrangedSubview(stylePickerScroll, at: idx)
    }

    @objc private func toggleStylePicker() {
        stylePickerOpen.toggle()
        if stylePickerOpen {
            rebuildStylePickerBox()
        }
        stylePickerScroll.isHidden = !stylePickerOpen
        keysContainer.isHidden = stylePickerOpen
        refreshToolbarTitles()
    }

    @objc private func styleCardTapped(_ sender: UIButton) {
        guard let id = sender.accessibilityIdentifier else { return }
        activeModeId = id
        sharedDefaults().set(id, forKey: "virastar_activeMode")
        stylePickerOpen = false
        stylePickerScroll.isHidden = true
        keysContainer.isHidden = false
        refreshToolbarTitles()
        showStatus("لحن «\(currentMode().label)» انتخاب شد — برای بازنویسی دکمهٔ «ویرایش» را بزنید.")
    }

    private func renderKeyRows() {
        keysContainer.arrangedSubviews.forEach {
            keysContainer.removeArrangedSubview($0)
            $0.removeFromSuperview()
        }

        if !numericMode {
            keysContainer.addArrangedSubview(createRowStack(chars: row1))
            keysContainer.addArrangedSubview(createRowStack(chars: row2))

            let row3Stack = createRowStack(chars: row3)
            let backspaceBtn = createSpecialButton(title: "⌫", action: #selector(handleBackspace))
            backspaceBtn.setTitleColor(brandColor, for: .normal)
            backspaceBtn.widthAnchor.constraint(equalToConstant: 44).isActive = true
            row3Stack.addArrangedSubview(backspaceBtn)
            keysContainer.addArrangedSubview(row3Stack)
        } else {
            keysContainer.addArrangedSubview(createRowStack(chars: rowNums))
            let symStack = createRowStack(chars: rowSyms)
            let backspaceBtn = createSpecialButton(title: "⌫", action: #selector(handleBackspace))
            backspaceBtn.setTitleColor(brandColor, for: .normal)
            backspaceBtn.widthAnchor.constraint(equalToConstant: 44).isActive = true
            symStack.addArrangedSubview(backspaceBtn)
            keysContainer.addArrangedSubview(symStack)
        }

        // Bottom Utility Row
        let row4 = UIStackView()
        row4.axis = .horizontal
        row4.spacing = 4
        row4.semanticContentAttribute = .forceRightToLeft

        let numToggle = createSpecialButton(title: numericMode ? "الفبا" : "۱۲۳", action: #selector(toggleNumeric))
        numToggle.titleLabel?.font = UIFont.systemFont(ofSize: 12, weight: .bold)
        numToggle.widthAnchor.constraint(equalToConstant: 44).isActive = true
        row4.addArrangedSubview(numToggle)

        nextKeyboardButton = createSpecialButton(title: "زبان", action: #selector(handleInputModeList(from:with:)))
        nextKeyboardButton.titleLabel?.font = UIFont.systemFont(ofSize: 12, weight: .bold)
        nextKeyboardButton.widthAnchor.constraint(equalToConstant: 42).isActive = true
        row4.addArrangedSubview(nextKeyboardButton)

        let zwnjBtn = createSpecialButton(title: "نیم‌فاصله", action: #selector(handleHalfSpace))
        zwnjBtn.setTitleColor(brandColor, for: .normal)
        zwnjBtn.titleLabel?.font = UIFont.systemFont(ofSize: 12, weight: .bold)
        zwnjBtn.widthAnchor.constraint(equalToConstant: 64).isActive = true
        row4.addArrangedSubview(zwnjBtn)

        let spaceBtn = createKeyButton(title: "فاصله")
        spaceBtn.titleLabel?.font = UIFont.systemFont(ofSize: 13, weight: .medium)
        spaceBtn.setContentHuggingPriority(.defaultLow, for: .horizontal)
        row4.addArrangedSubview(spaceBtn)

        let commaBtn = createKeyButton(title: "،")
        commaBtn.widthAnchor.constraint(equalToConstant: 34).isActive = true
        row4.addArrangedSubview(commaBtn)

        let dotBtn = createKeyButton(title: ".")
        dotBtn.widthAnchor.constraint(equalToConstant: 34).isActive = true
        row4.addArrangedSubview(dotBtn)

        let returnBtn = createSpecialButton(title: "↵", action: #selector(handleReturn))
        returnBtn.backgroundColor = brandColor
        returnBtn.setTitleColor(.white, for: .normal)
        returnBtn.titleLabel?.font = UIFont.systemFont(ofSize: 17, weight: .bold)
        returnBtn.widthAnchor.constraint(equalToConstant: 44).isActive = true
        row4.addArrangedSubview(returnBtn)

        keysContainer.addArrangedSubview(row4)
    }

    private func createRowStack(chars: [String]) -> UIStackView {
        let stack = UIStackView()
        stack.axis = .horizontal
        stack.spacing = 4
        stack.distribution = .fillEqually
        stack.semanticContentAttribute = .forceRightToLeft
        for ch in chars {
            stack.addArrangedSubview(createKeyButton(title: ch))
        }
        return stack
    }

    private func createKeyButton(title: String) -> UIButton {
        let btn = UIButton(type: .system)
        btn.setTitle(title, for: .normal)
        btn.setTitleColor(inkColor, for: .normal)
        btn.titleLabel?.font = UIFont.systemFont(ofSize: 18, weight: .semibold)
        btn.backgroundColor = keyBgColor
        btn.layer.cornerRadius = 10
        btn.layer.cornerCurve = .continuous
        btn.translatesAutoresizingMaskIntoConstraints = false
        btn.heightAnchor.constraint(equalToConstant: 44).isActive = true
        btn.addTarget(self, action: #selector(keyTapped(_:)), for: .touchUpInside)
        return btn
    }

    private func createSpecialButton(title: String, action: Selector) -> UIButton {
        let btn = UIButton(type: .system)
        btn.setTitle(title, for: .normal)
        btn.setTitleColor(inkColor, for: .normal)
        btn.backgroundColor = specialKeyBgColor
        btn.layer.cornerRadius = 10
        btn.layer.cornerCurve = .continuous
        btn.translatesAutoresizingMaskIntoConstraints = false
        btn.heightAnchor.constraint(equalToConstant: 44).isActive = true
        btn.addTarget(self, action: action, for: .touchUpInside)
        return btn
    }

    private func makePillButton(title: String, bg: UIColor, fg: UIColor) -> UIButton {
        let btn = UIButton(type: .system)
        btn.setTitle(title, for: .normal)
        btn.setTitleColor(fg, for: .normal)
        btn.titleLabel?.font = UIFont.systemFont(ofSize: 12, weight: .bold)
        btn.backgroundColor = bg
        btn.layer.cornerRadius = 16
        btn.layer.cornerCurve = .continuous
        btn.contentEdgeInsets = UIEdgeInsets(top: 7, left: 10, bottom: 7, right: 10)
        return btn
    }

    private func refreshToolbarTitles() {
        stylePickerButton.setTitle(stylePickerOpen ? "بستن لحن‌ها ▴" : "لحن: \(currentMode().label) ▾", for: .normal)
        magicEditButton.setTitle(isEditingLive ? "در حال ویرایش…" : "ویرایش", for: .normal)
        magicEditButton.isEnabled = !isEditingLive
    }

    private func showStatus(_ message: String) {
        statusLabel.text = message
        statusLabel.isHidden = false
        DispatchQueue.main.asyncAfter(deadline: .now() + 3.5) { [weak self] in
            if self?.statusLabel.text == message {
                self?.statusLabel.isHidden = true
            }
        }
    }

    @objc private func toggleNumeric() {
        numericMode.toggle()
        renderKeyRows()
    }

    @objc private func keyTapped(_ sender: UIButton) {
        guard let title = sender.currentTitle else { return }
        textDocumentProxy.insertText(title == "فاصله" ? " " : title)
    }

    @objc private func handleBackspace() {
        textDocumentProxy.deleteBackward()
    }

    @objc private func handleHalfSpace() {
        textDocumentProxy.insertText("\u{200C}")
    }

    @objc private func handleReturn() {
        textDocumentProxy.insertText("\n")
    }

    @objc private func handleDictationTap() {
        // A keyboard extension may not open UIApplication or capture host audio.
        showStatus("برای گفتار فارسی، برنامهٔ ویراستار را باز کنید.")
    }

    @objc private func handleUndo() {
        guard let (original,replacement)=lastEdit, let live=selection(),
              original.same(live, expected: replacement) else {
            showStatus("برای بازگردانی، همان بخش ویرایش‌شده را انتخاب کنید."); return
        }
        textDocumentProxy.insertText(original.text)
        lastEdit=nil; undoButton.isHidden=true
        showStatus("متن اصلی بازگردانده شد.")
    }
    @objc private func handleMagicEdit() {
        guard !isEditingLive else {return}
        guard let source=selection(), !source.text.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty else {
            showStatus("ابتدا بخشی از متن را برای ویرایش انتخاب کنید."); return
        }
        let epoch=revision, id=UUID();job=id
        func finish(_ replacement:String,_ message:String) {
            guard job==id else {return}
            isEditingLive=false;refreshToolbarTitles()
            guard epoch==revision,let live=selection(),source.same(live),!replacement.isEmpty else {
                showStatus("انتخاب تغییر کرد؛ متن دست‌نخورده ماند.");return
            }
            guard !source.text.utf8.elementsEqual(replacement.utf8) else {showStatus("تغییری لازم نبود.");return}
            // insertText replaces precisely the host's current selection in one operation.
            textDocumentProxy.insertText(replacement)
            lastEdit=(source,replacement);undoButton.isHidden=false;showStatus(message)
        }
        guard hasFullAccess else {finish(polishPersianOffline(source.text),"ویرایش آفلاین انجام شد.");return}
        isEditingLive=true;refreshToolbarTitles()
        requestAiRewrite(input:source.text,mode:currentMode()){ [weak self] result in
            DispatchQueue.main.async {
                guard let self=self else{return}
                switch result {
                case let .success(text):finish(text,"متن انتخاب‌شده ویرایش شد.")
                case .failure:finish(self.polishPersianOffline(source.text),"فقط ویرایش آفلاین انجام شد.")
                }
            }
        }
    }

    private func requestAiRewrite(input: String, mode: StyleMode, completion: @escaping (Result<String, Error>) -> Void) {
        let fail=NSError(domain:"VirastarKeyboard",code:1)
        guard FileManager.default.containerURL(forSecurityApplicationGroupIdentifier:suiteName) != nil else {completion(.failure(fail));return}
        let d=sharedDefaults(), backend=d.string(forKey:"virastar_backend") ?? "rules"
        let model=d.string(forKey:"virastar_model") ?? defaultModel
        let system=mode.instruction+"\nفقط متن نهایی را برگردان؛ اعداد و اسامی را حفظ کن."
        let messages=[["role":"system","content":system],["role":"user","content":input]]
        var endpoint=defaultEndpoint, headers=[String:String]()
        var body:[String:Any]=["model":model,"messages":messages,"stream":false,"temperature":0.3]
        switch backend {
        case "workersai","gemini": body["backend"]=backend
        case "custom-worker":
            guard let e=d.string(forKey:"virastar_endpoint"),!e.isEmpty else {completion(.failure(fail));return};endpoint=e
            body["backend"]="workersai"
        case "byo-cloudflare":
            guard let account=KeyboardSecrets.get("cloudflareAccountId"),account.range(of:"^[0-9A-Fa-f]{32}$",options:.regularExpression) != nil,
                let token=KeyboardSecrets.get("cloudflareApiToken"),!token.isEmpty, model.range(of:"^@cf/[A-Za-z0-9_-]+/[A-Za-z0-9._-]+$",options:.regularExpression) != nil,
                !model.contains("..") else {completion(.failure(fail));return}
            endpoint="https://api.cloudflare.com/client/v4/accounts/"+account+"/ai/run/"+model;headers["Authorization"]="Bearer "+token
            body.removeValue(forKey:"model")
        case "direct-gemini":
            guard let token=KeyboardSecrets.get("geminiApiKey"), !token.isEmpty else{completion(.failure(fail));return}
            endpoint="https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
            headers["x-goog-api-key"]=token
            body=["systemInstruction":["parts":[["text":system]]],"contents":[["role":"user","parts":[["text":input]]]]]
        case "direct-groq":
            guard let token=KeyboardSecrets.get("groqApiKey"),!token.isEmpty else{completion(.failure(fail));return}
            endpoint="https://api.groq.com/openai/v1/chat/completions";headers["Authorization"]="Bearer "+token
            body["model"]="llama-3.3-70b-versatile"
        default:completion(.failure(fail));return  // e.g. local-only/rules must not send text away.
        }
        guard let url=URL(string:endpoint),url.scheme=="https",url.host != nil,url.user==nil,url.password==nil else{completion(.failure(fail));return}
        var req=URLRequest(url:url,timeoutInterval:25);req.httpMethod="POST"
        headers["Content-Type"]="application/json; charset=utf-8";req.allHTTPHeaderFields=headers
        req.httpBody=try? JSONSerialization.data(withJSONObject:body)
        let session=URLSession(configuration:.ephemeral)
        Task {
            defer {session.invalidateAndCancel()}
            do {
                let (stream,response)=try await session.bytes(for:req,delegate:NoRedirect())
                guard let http=response as? HTTPURLResponse,(200..<300).contains(http.statusCode),response.expectedContentLength<=1_048_576 else{throw fail}
                var data=Data()
                for try await byte in stream {guard data.count<1_048_576 else{throw fail};data.append(byte)}
                guard let obj=try JSONSerialization.jsonObject(with:data) as? [String:Any] else{throw fail}
                var content:String?
                switch backend {
                case "direct-gemini":
                    let candidate=(obj["candidates"] as? [[String:Any]])?.first?["content"] as? [String:Any]
                    content=(candidate?["parts"] as? [[String:Any]])?.first?["text"] as? String
                case "byo-cloudflare":content=(obj["result"] as? [String:Any])?["response"] as? String
                default:let msg=(obj["choices"] as? [[String:Any]])?.first?["message"] as? [String:Any];content=msg?["content"] as? String
                }
                guard let result=content?.replacingOccurrences(of:"<think>[\\s\\S]*?</think>",with:"",options:.regularExpression),!result.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty,result.utf16.count<=32768 else{throw fail}
                completion(.success(result))
            } catch {completion(.failure(fail))}
        }
    }

    private final class NoRedirect:NSObject,URLSessionTaskDelegate {
        func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,
                        newRequest request:URLRequest,completionHandler:@escaping(URLRequest?)->Void){completionHandler(nil)}
    }

    private func polishPersianOffline(_ input: String) -> String {
        OfflinePersianNormalizer.normalize(input)
    }
}
