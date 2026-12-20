import AVFoundation
import Foundation
import Speech

/// Native macOS Persian (fa-IR) live dictation using Apple's Speech framework
/// + AVAudioEngine. Requires zero API key and runs on-device where supported.
@MainActor
final class SpeechDictation: ObservableObject {
    @Published var isListening = false
    @Published var errorMessage: String?

    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "fa-IR"))
    private let audioEngine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var baseText = ""

    func toggle(currentText: String, onUpdate: @escaping (String) -> Void) {
        if isListening {
            stop()
        } else {
            start(currentText: currentText, onUpdate: onUpdate)
        }
    }

    func start(currentText: String, onUpdate: @escaping (String) -> Void) {
        errorMessage = nil
        guard let recognizer, recognizer.isAvailable else {
            errorMessage = "تشخیص گفتار فارسی روی این مک در دسترس نیست."
            return
        }

        baseText = currentText.trimmingCharacters(in: .whitespacesAndNewlines)

        SFSpeechRecognizer.requestAuthorization { [weak self] status in
            Task { @MainActor in
                guard let self else { return }
                guard status == .authorized else {
                    self.errorMessage = "لطفاً دسترسی تشخیص گفتار را در تنظیمات سیستم فعال کنید."
                    return
                }
                self.beginSession(recognizer: recognizer, onUpdate: onUpdate)
            }
        }
    }

    func stop() {
        audioEngine.stop()
        audioEngine.inputNode.removeTap(onBus: 0)
        request?.endAudio()
        task?.cancel()
        request = nil
        task = nil
        isListening = false
    }

    private func beginSession(recognizer: SFSpeechRecognizer, onUpdate: @escaping (String) -> Void) {
        stop()
        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        self.request = req

        let inputNode = audioEngine.inputNode
        let format = inputNode.outputFormat(forBus: 0)
        inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
            req.append(buffer)
        }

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
                guard let self else { return }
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
