import CoreText
import SwiftUI

/// Virastar's signature Neyshabur Turquoise & Obsidian Ink palette.
/// Carries Housekeeper's rich translucent Liquid Glass depth with a distinct
/// jewel-toned Persian teal identity and bundled Vazirmatn typography.
enum NeyshaburPalette {
    static func accent(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.176, green: 0.831, blue: 0.749) // #2dd4bf
            : Color(red: 0.043, green: 0.478, blue: 0.459) // #0b7a75
    }

    static func accentDeep(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.078, green: 0.722, blue: 0.651) // #14b8a6
            : Color(red: 0.031, green: 0.376, blue: 0.361) // #08605c
    }

    static func accentInk(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.024, green: 0.125, blue: 0.118) // #06201e
            : Color(red: 0.965, green: 1.000, blue: 0.996) // #f6fffe
    }

    static func sheetFill(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.045, green: 0.115, blue: 0.118).opacity(0.76)
            : Color(red: 0.965, green: 0.988, blue: 0.984).opacity(0.82)
    }

    static func insetFill(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.025, green: 0.072, blue: 0.076).opacity(0.68)
            : Color(red: 0.905, green: 0.942, blue: 0.937).opacity(0.72)
    }

    static func hairline(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.620, green: 0.930, blue: 0.895).opacity(0.15)
            : Color(red: 0.043, green: 0.478, blue: 0.459).opacity(0.15)
    }

    static func highlight(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.176, green: 0.831, blue: 0.749).opacity(0.17)
            : Color(red: 0.043, green: 0.478, blue: 0.459).opacity(0.12)
    }

    static func sheetShadow(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color.black.opacity(0.45) : Color(red: 0.03, green: 0.14, blue: 0.14).opacity(0.16)
    }
}

enum VirastarFont {
    nonisolated(unsafe) private static var registered = false

    static func registerBundled() {
        guard !registered else { return }
        registered = true
        guard let dir = Bundle.module.url(forResource: "Fonts", withExtension: nil),
              let files = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil) else {
            return
        }
        for url in files where url.pathExtension.lowercased() == "ttf" {
            CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
        }
    }

    static func regular(_ size: CGFloat) -> Font { .custom("Vazirmatn-Regular", size: size) }
    static func medium(_ size: CGFloat) -> Font { .custom("Vazirmatn-Medium", size: size) }
    static func semibold(_ size: CGFloat) -> Font { .custom("Vazirmatn-SemiBold", size: size) }
    static func bold(_ size: CGFloat) -> Font { .custom("Vazirmatn-Bold", size: size) }
    static func extrabold(_ size: CGFloat) -> Font { .custom("Vazirmatn-ExtraBold", size: size) }
}
