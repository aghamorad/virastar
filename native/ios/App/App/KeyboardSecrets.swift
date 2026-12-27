import Foundation
import Security

// App Groups are valid shared keychain access groups. No secret goes into defaults or backups.
enum KeyboardSecrets {
    static let group="group.com.aghamorad.virastar"
    private static func query(_ name:String)->[String:Any] {
        [kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:"virastar.keyboard.providers",
         kSecAttrAccessGroup as String:group,kSecAttrAccount as String:name]
    }
    static func set(_ name:String,_ value:String)->Bool {
        let q=query(name)
        if value.isEmpty {let r=SecItemDelete(q as CFDictionary);return r==errSecSuccess||r==errSecItemNotFound}
        let attrs:[String:Any]=[kSecValueData as String:Data(value.utf8),kSecAttrAccessible as String:kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        let u=SecItemUpdate(q as CFDictionary, attrs as CFDictionary)
        if u==errSecSuccess{return true}
        guard u==errSecItemNotFound else{return false}
        return SecItemAdd(q.merging(attrs){_,n in n} as CFDictionary,nil)==errSecSuccess
    }
    static func get(_ name:String)->String? {
        var q=query(name);q[kSecReturnData as String]=true
        var item:CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary,&item)==errSecSuccess,let d=item as? Data else{return nil}
        return String(data:d,encoding:.utf8)
    }
}
