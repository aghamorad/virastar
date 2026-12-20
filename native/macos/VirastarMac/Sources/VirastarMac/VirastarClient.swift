import Foundation

struct RewriteResult: Sendable {
    let text: String
    let isOnline: Bool
}

enum VirastarClient {
    static let endpoint = URL(string: "https://virastar-edit.kharkhan.workers.dev/edit")!
    static let defaultModel = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"

    static func rewrite(
        text: String,
        mode: WritingMode,
        offlineOnly: Bool,
        extraInstruction: String = ""
    ) async -> RewriteResult {
        let cleaned = PersianNormalizer.normalize(text)
        if offlineOnly {
            return RewriteResult(text: cleaned, isOnline: false)
        }

        let suffix = extraInstruction.isEmpty ? "" : "\n\(extraInstruction)"
        let payload: [String: Any] = [
            "model": defaultModel,
            "stream": false,
            "messages": [
                [
                    "role": "system",
                    "content": mode.instruction + suffix + "\nفقط متن نهایی فارسی را برگردان؛ هیچ توضیحی اضافه نکن."
                ],
                [
                    "role": "user",
                    "content": cleaned
                ]
            ]
        ]

        guard let body = try? JSONSerialization.data(withJSONObject: payload) else {
            return RewriteResult(text: cleaned, isOnline: false)
        }

        var request = URLRequest(url: endpoint)
        request.httpMethod = "POST"
        request.timeoutInterval = 25
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = body

        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
                return RewriteResult(text: cleaned, isOnline: false)
            }
            if let extracted = extractText(from: data), !extracted.isEmpty {
                return RewriteResult(text: extracted, isOnline: true)
            }
        } catch {
            // Fall back cleanly to deterministic Persian normalization when offline.
        }
        return RewriteResult(text: cleaned, isOnline: false)
    }

    private static func extractText(from data: Data) -> String? {
        guard let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return nil
        }
        if let text = obj["text"] as? String {
            return text.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        if let text = obj["response"] as? String {
            return text.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        if let choices = obj["choices"] as? [[String: Any]],
           let first = choices.first,
           let message = first["message"] as? [String: Any],
           let content = message["content"] as? String {
            return content.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        return nil
    }
}
