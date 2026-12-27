import Foundation

struct RewriteResult: Sendable {
    let text: String
    let isOnline: Bool
    let providerLabel: String
    var usedLocalModel = false
}

enum VirastarClient {
    static let workerEndpoint = URL(string: "https://virastar-edit.kharkhan.workers.dev/edit")!

    static func rewrite(
        text: String,
        mode: WritingMode,
        offlineOnly: Bool,
        extraInstruction: String = "",
        config: WritingPreferencesData = WritingPreferencesData(),
        normalize: @Sendable (String) -> String = PersianNormalizer.normalize,
        send: DataTransport = PrivateTransport.send
    ) async -> RewriteResult {
        if Task.isCancelled || offlineOnly || config.backend == .offlineRules {
            return RewriteResult(text: normalize(text), isOnline: false, providerLabel: "قواعد فارسی")
        }

        let suffix = extraInstruction.isEmpty ? "" : "\n\(extraInstruction)"
        let systemPrompt = mode.instruction + suffix + "\nفقط متن نهایی فارسی را برگردان؛ هیچ توضیحی اضافه نکن."

        do {
            switch config.backend {
            case .offlineRules:
                return RewriteResult(text: normalize(text), isOnline: false, providerLabel: "قواعد فارسی")

            case .workersAI:
                if let out = try await callWorker(
                    system: systemPrompt,
                    user: text,
                    model: config.cloudflareModel,
                    cfAccountID: nil,
                    cfToken: nil, send: send
                ) {
                    return RewriteResult(text: out, isOnline: true, providerLabel: "سرویس ابری ویراستار")
                }

            case .byoCloudflare:
                let acc = config.cloudflareAccountID.trimmingCharacters(in: .whitespacesAndNewlines)
                let tok = config.cloudflareAPIToken.trimmingCharacters(in: .whitespacesAndNewlines)
                if acc.range(of: #"^[A-Fa-f0-9]{32}$"#, options: .regularExpression) != nil, !tok.isEmpty, let out = try await callWorker(
                    system: systemPrompt,
                    user: text,
                    model: config.cloudflareModel,
                    cfAccountID: acc,
                    cfToken: tok, send: send
                ) {
                    return RewriteResult(text: out, isOnline: true, providerLabel: "کلودفلر شخصی")
                }

            case .directGemini:
                let key = config.geminiAPIKey.trimmingCharacters(in: .whitespacesAndNewlines)
                if !key.isEmpty,
                   let out = try await callGemini(system: systemPrompt, user: text, apiKey: key, model: config.geminiModel, send: send) {
                    return RewriteResult(text: out, isOnline: true, providerLabel: "Gemini")
                }

            case .directGroq:
                let key = config.groqAPIKey.trimmingCharacters(in: .whitespacesAndNewlines)
                if !key.isEmpty,
                   let out = try await callOpenAICompat(
                    endpoint: "https://api.groq.com/openai/v1",
                    apiKey: key,
                    model: config.groqModel,
                    system: systemPrompt,
                    user: text, send: send
                   ) {
                    return RewriteResult(text: out, isOnline: true, providerLabel: "Groq")
                }

            case .localOpenAI:
                if Self.isLoopbackEndpoint(config.localEndpoint), let out = try await callOpenAICompat(
                    endpoint: config.localEndpoint,
                    apiKey: nil,
                    model: config.localModel,
                    system: systemPrompt,
                    user: text, send: send
                ) {
                    return RewriteResult(text: out, isOnline: false, providerLabel: "مدل محلی (\(config.localModel))", usedLocalModel: true)
                }
            }
        } catch {
            // Fall back cleanly to deterministic Persian normalization when unreachable.
        }
        return RewriteResult(text: normalize(text), isOnline: false, providerLabel: "آفلاین (قواعد فارسی)")
    }

    static func isLoopbackEndpoint(_ string: String) -> Bool {
        guard let u = URLComponents(string: string), ["http", "https"].contains(u.scheme?.lowercased() ?? ""),
              ["localhost","127.0.0.1","[::1]","::1"].contains(u.host?.lowercased() ?? ""),
              u.user == nil, u.password == nil, u.query == nil, u.fragment == nil else { return false }
        return true
    }

    static func testConnection(config: WritingPreferencesData) async -> (ok: Bool, message: String) {
        if config.backend == .offlineRules {
            return (true, "حالت آفلاین آماده است (بدون نیاز به اینترنت).")
        }
        let start = Date()
        let mode = WritingMode(
            id: "tashih",
            label: "اصلاح",
            tagline: "",
            description: "",
            group: "practical",
            register: "standard",
            instruction: "این جمله فارسی را فقط اصلاح کن و فقط جمله نهایی را برگردان."
        )
        let res = await rewrite(text: "سلام حال شما چطوره؟", mode: mode, offlineOnly: false, config: config)
        let ms = Int(Date().timeIntervalSince(start) * 1000)
        if res.isOnline || res.usedLocalModel {
            return (true, "اتصال موفق (\(res.providerLabel)) — \(ms) میلی‌ثانیه")
        }
        return (false, "اتصال برقرار نشد. کلید API یا آدرس سرور را بررسی کنید.")
    }

    private static func callWorker(
        system: String,
        user: String,
        model: String,
        cfAccountID: String?,
        cfToken: String?, send: DataTransport
    ) async throws -> String? {
        let payload: [String: Any] = [
            "model": model,
            "stream": false,
            "messages": [
                ["role": "system", "content": system],
                ["role": "user", "content": user],
            ],
        ]
        let url: URL
        if let acc = cfAccountID {
            guard model.range(of: #"^@cf/[A-Za-z0-9_-]+/[A-Za-z0-9._-]+$"#, options: .regularExpression) != nil,
                  let direct = URL(string: "https://api.cloudflare.com/client/v4/accounts/\(acc)/ai/run/\(model)") else { return nil }
            url = direct
        } else { url = workerEndpoint }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 30
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let tok = cfToken {
            req.setValue("Bearer \(tok)", forHTTPHeaderField: "Authorization")
        }
        req.httpBody = try JSONSerialization.data(withJSONObject: payload)
        let (data, response) = try await send(req)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            return nil
        }
        return extractText(from: data)
    }

    private static func callGemini(
        system: String,
        user: String,
        apiKey: String,
        model: String, send: DataTransport
    ) async throws -> String? {
        let safeModel = model.isEmpty ? "gemini-2.5-flash" : model
        guard let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/\(safeModel):generateContent") else {
            return nil
        }
        let payload: [String: Any] = [
            "systemInstruction": ["parts": [["text": system]]],
            "contents": [["role": "user", "parts": [["text": user]]]],
            "generationConfig": ["temperature": 0.25],
        ]
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 30
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(apiKey, forHTTPHeaderField: "x-goog-api-key")
        req.httpBody = try JSONSerialization.data(withJSONObject: payload)
        let (data, response) = try await send(req)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let candidates = obj["candidates"] as? [[String: Any]],
              let content = candidates.first?["content"] as? [String: Any],
              let parts = content["parts"] as? [[String: Any]],
              let text = parts.first?["text"] as? String else {
            return nil
        }
        let trimmed = stripThinking(text)
        return trimmed.isEmpty ? nil : trimmed
    }

    private static func callOpenAICompat(
        endpoint: String,
        apiKey: String?,
        model: String,
        system: String,
        user: String, send: DataTransport
    ) async throws -> String? {
        var ep = endpoint.trimmingCharacters(in: .whitespacesAndNewlines)
        while ep.hasSuffix("/") { ep.removeLast() }
        let full = ep.hasSuffix("/chat/completions") ? ep : "\(ep)/chat/completions"
        guard let url = URL(string: full) else { return nil }

        let payload: [String: Any] = [
            "model": model,
            "temperature": 0.25,
            "messages": [
                ["role": "system", "content": system],
                ["role": "user", "content": user],
            ],
            "chat_template_kwargs": ["enable_thinking": false],
        ]
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 45
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let key = apiKey, !key.isEmpty {
            req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
        }
        req.httpBody = try JSONSerialization.data(withJSONObject: payload)
        let (data, response) = try await send(req)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            return nil
        }
        return extractText(from: data)
    }

    private static func stripThinking(_ value: String) -> String {
        guard let regex = try? NSRegularExpression(pattern: #"<think>[\s\S]*?</think>"#, options: [.caseInsensitive]) else {
            return value.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        let range = NSRange(value.startIndex..., in: value)
        return regex.stringByReplacingMatches(in: value, range: range, withTemplate: "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func extractText(from data: Data) -> String? {
        guard let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return nil
        }
        if let result = obj["result"] as? [String:Any], let txt = result["response"] as? String {
            let clean = stripThinking(txt); return clean.isEmpty ? nil : clean
        }
        if let text = obj["text"] as? String {
            let clean = stripThinking(text)
            return clean.isEmpty ? nil : clean
        }
        if let text = obj["response"] as? String {
            let clean = stripThinking(text)
            return clean.isEmpty ? nil : clean
        }
        if let choices = obj["choices"] as? [[String: Any]],
           let message = choices.first?["message"] as? [String: Any],
           let content = message["content"] as? String {
            let clean = stripThinking(content)
            return clean.isEmpty ? nil : clean
        }
        return nil
    }
}
