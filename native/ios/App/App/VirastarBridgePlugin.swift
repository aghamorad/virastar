import Capacitor
import UIKit

// Syncs Virastar app settings to shared App Group UserDefaults so the
// iOS Keyboard Extension (VirastarKeyboard) uses the exact same AI backend,
// Cloudflare token / Gemini key, and active writing style.

@objc(VirastarBridge)
public class VirastarBridge: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VirastarBridge"
    public let jsName = "VirastarBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "syncSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openKeyboardSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getPlatformInfo", returnType: CAPPluginReturnPromise)
    ]

    private let suiteName = "group.com.aghamorad.virastar"

    private func sharedDefaults() -> UserDefaults {
        return UserDefaults(suiteName: suiteName) ?? UserDefaults.standard
    }

    @objc public func syncSettings(_ call: CAPPluginCall) {
        let defaults = sharedDefaults()
        guard FileManager.default.containerURL(forSecurityApplicationGroupIdentifier:suiteName) != nil else {
            call.reject("گروه مشترک برنامه و کیبورد در این نصب فعال نیست.");return
        }
        let backend=call.getString("backend") ?? "rules"
        let keys=["endpoint","model","activeMode","dictationEngine","dictationLanguage"]
        defaults.set("rules",forKey:"virastar_backend")  // fail closed during migration
        for key in keys {if let val=call.getString(key){defaults.set(val,forKey:"virastar_\(key)")}}
        for (key,owner) in [("cloudflareAccountId","byo-cloudflare"),("cloudflareApiToken","byo-cloudflare"),
                            ("geminiApiKey","direct-gemini"),("groqApiKey","direct-groq")] {
            defaults.removeObject(forKey:"virastar_\(key)")
            guard KeyboardSecrets.set(key,backend == owner ? call.getString(key) ?? "" : "") else {
                call.reject("کلیدهای کیبورد ذخیره نشد.");return
            }
        }
        defaults.set(backend,forKey:"virastar_backend")
        defaults.synchronize()
        call.resolve()
    }

    @objc public func openKeyboardSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString),
               UIApplication.shared.canOpenURL(url) {
                UIApplication.shared.open(url, options: [:]) { _ in
                    call.resolve()
                }
            } else {
                call.reject("باز کردن تنظیمات آیفون ممکن نشد")
            }
        }
    }

    @objc public func getPlatformInfo(_ call: CAPPluginCall) {
        call.resolve([
            "platform": "ios",
            "keyboardEnabled": false,
            "keyboardSelected": false
        ])
    }
}
