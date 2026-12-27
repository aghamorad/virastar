import Foundation
import Darwin
import Security

enum PrivateStorage {
    /// mkstemp creates a mode-0600 file before the first byte is written. The
    /// atomic rename leaves the last good contents intact on write failure.
    static func write(_ data: Data, to url: URL) throws {
        var template = Array(url.deletingLastPathComponent().appendingPathComponent(".virastar-XXXXXX").path.utf8CString)
        let fd = mkstemp(&template)
        guard fd >= 0 else { throw POSIXError(.EIO) }
        let tmp = String(decoding: template.prefix(while: { $0 != 0 }).map { UInt8(bitPattern: $0) }, as: UTF8.self)
        defer { _ = unlink(tmp) }
        let handle = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
        try handle.write(contentsOf: data)
        try handle.close()
        guard rename(tmp, url.path) == 0 else { throw POSIXError(.EIO) }
    }
}

enum ProviderSecret: String, CaseIterable {
    case cloudflareAPIToken, geminiAPIKey, groqAPIKey
    var field: WritableKeyPath<WritingPreferencesData, String> {
        switch self {
        case .cloudflareAPIToken: return \.cloudflareAPIToken
        case .geminiAPIKey: return \.geminiAPIKey
        case .groqAPIKey: return \.groqAPIKey
        }
    }
}

protocol SecretVault {
    func get(_ key: ProviderSecret) throws -> String?
    func put(_ value: String, for key: ProviderSecret) throws
}

struct SystemSecretVault: SecretVault {
    private func query(_ key: ProviderSecret) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "com.aghamorad.virastar.mac.providers", kSecAttrAccount as String: key.rawValue]
    }
    func get(_ key: ProviderSecret) throws -> String? {
        var q = query(key); q[kSecReturnData as String] = true
        var item: CFTypeRef?
        let status = SecItemCopyMatching(q as CFDictionary, &item)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let d = item as? Data, let value = String(data: d, encoding: .utf8) else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(status)) }
        return value
    }
    func put(_ value: String, for key: ProviderSecret) throws {
        var q = query(key)
        let status: OSStatus
        if value.isEmpty {
            status = SecItemDelete(q as CFDictionary)
            if status == errSecItemNotFound { return }
        } else {
            let attrs = [kSecValueData as String: Data(value.utf8), kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly] as [String:Any]
            let changed = SecItemUpdate(q as CFDictionary, attrs as CFDictionary)
            if changed == errSecItemNotFound {
                q.merge(attrs, uniquingKeysWith: { _, v in v }); status = SecItemAdd(q as CFDictionary,nil)
            } else { status = changed }
        }
        guard status == errSecSuccess else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(status)) }
    }
}
