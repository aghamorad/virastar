import AVFoundation
import Foundation
import Speech

/// Native macOS Persian (fa-IR) live dictation using Apple's Speech framework
/// + AVAudioEngine. Requires zero API key and runs on-device where supported.
@MainActor
final class SpeechDictation: ObservableObject {
    @Published var isListening = false
    @Published var errorMessage: String?

    private lazy var recognizer = SFSpeechRecognizer(locale: Locale(identifier: "fa-IR"))
    private lazy var audioEngine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var baseText = ""
    private var sessionID: UUID?
    private var tapInstalled = false

    func toggle(currentText: String, onUpdate: @escaping (String) -> Void) {
        if sessionID != nil {
            stop()
        } else {
            start(currentText: currentText, onUpdate: onUpdate)
        }
    }

    func start(currentText: String, onUpdate: @escaping (String) -> Void) {
        errorMessage = nil
        guard let recognizer, recognizer.isAvailable, recognizer.supportsOnDeviceRecognition else {
            errorMessage = "تشخیص گفتار آفلاین فارسی روی این مک در دسترس نیست. صدایی ارسال نشد."
            return
        }

        let id = UUID(); sessionID = id
        baseText = currentText

        SFSpeechRecognizer.requestAuthorization { [weak self] status in
            Task { @MainActor in
                guard let self, self.sessionID == id else { return }
                guard status == .authorized else {
                    self.sessionID = nil
                    self.errorMessage = "لطفاً دسترسی تشخیص گفتار را در تنظیمات سیستم فعال کنید."
                    return
                }
                self.beginSession(id: id, recognizer: recognizer, onUpdate: onUpdate)
            }
        }
    }

    func stop() {
        guard sessionID != nil || tapInstalled || isListening || request != nil else { return }
        sessionID = nil
        if audioEngine.isRunning { audioEngine.stop() }
        if tapInstalled { audioEngine.inputNode.removeTap(onBus: 0); tapInstalled = false }
        request?.endAudio()
        task?.cancel()
        request = nil
        task = nil
        isListening = false
    }

    private func beginSession(id: UUID, recognizer: SFSpeechRecognizer, onUpdate: @escaping (String) -> Void) {
        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        req.requiresOnDeviceRecognition = true
        self.request = req

        let inputNode = audioEngine.inputNode
        let format = inputNode.outputFormat(forBus: 0)
        guard format.channelCount > 0, format.sampleRate > 0 else { errorMessage = "میکروفون در دسترس نیست."; stop(); return }
        inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
            req.append(buffer)
        }

        tapInstalled = true
        audioEngine.prepare()
        do {
            try audioEngine.start()
        } catch {
            errorMessage = "دسترسی به میکروفون برقرار نشد."
            stop()
            return
        }

        isListening = true
        task = recognizer.recognitionTask(with: req) { [weak self] result, error in
            Task { @MainActor in
                guard let self, self.sessionID == id else { return }
                if let result {
                    let spoken = result.bestTranscription.formattedString
                    let combined = self.baseText.isEmpty ? spoken : "\(self.baseText) \(spoken)"
                    onUpdate(combined)
                }
                if error != nil || (result?.isFinal ?? false) {
                    self.stop()
                }
            }
        }
    }
}
