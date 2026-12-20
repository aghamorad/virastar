import SwiftUI

/// Virastar's signature Neyshabur Turquoise & Obsidian Ink palette.
/// Keeps Housekeeper's hovering multi-sheet Liquid Glass discipline
/// while owning a distinct Persian jewel identity.
enum NeyshaburPalette {
    static func accent(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.176, green: 0.831, blue: 0.749) // #2dd4bf
            : Color(red: 0.043, green: 0.478, blue: 0.459) // #0b7a75
    }

    static func accentInk(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.024, green: 0.125, blue: 0.118) // #06201e
            : Color(red: 0.965, green: 1.000, blue: 0.996) // #f6fffe
    }

    static func sheetFill(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.067, green: 0.102, blue: 0.110).opacity(0.78)
            : Color(red: 0.988, green: 0.996, blue: 0.992).opacity(0.80)
    }

    static func insetFill(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.047, green: 0.078, blue: 0.086).opacity(0.72)
            : Color(red: 0.922, green: 0.949, blue: 0.945).opacity(0.66)
    }

    static func hairline(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.745, green: 0.933, blue: 0.914).opacity(0.13)
            : Color(red: 0.043, green: 0.478, blue: 0.459).opacity(0.15)
    }

    static func highlight(_ scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.176, green: 0.831, blue: 0.749).opacity(0.16)
            : Color(red: 0.043, green: 0.478, blue: 0.459).opacity(0.11)
    }
}
