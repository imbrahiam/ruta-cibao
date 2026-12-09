import RutaKit
import SwiftUI
import UIKit

/// One palette taken from the mark: its pine green for what you act on or have picked, and
/// nothing else green. Surfaces and ink adapt cleanly across Light and tinted Dark Mode while
/// preserving WCAG AA 4.5:1+ text contrast in both appearances.
extension Color {
    nonisolated static func solid(_ hex: UInt32, alpha: Double = 1) -> Color {
        Color(.sRGB, red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255, opacity: alpha)
    }

    nonisolated private static func uiSolid(_ hex: UInt32, alpha: CGFloat = 1) -> UIColor {
        UIColor(
            red: CGFloat((hex >> 16) & 0xFF) / 255,
            green: CGFloat((hex >> 8) & 0xFF) / 255,
            blue: CGFloat(hex & 0xFF) / 255,
            alpha: alpha
        )
    }

    nonisolated static func adaptive(light: UInt32, dark: UInt32, lightAlpha: CGFloat = 1, darkAlpha: CGFloat = 1) -> Color {
        Color(UIColor { traits in
            traits.userInterfaceStyle == .dark ? uiSolid(dark, alpha: darkAlpha) : uiSolid(light, alpha: lightAlpha)
        })
    }

    // Neutral greys with no green in them: the brand is the only green on screen.
    static let ink = adaptive(light: 0x161718, dark: 0xF2F2F3)
    static let ink2 = adaptive(light: 0x5C5E62, dark: 0xB9BBBF)
    /// The lightest text allowed: 5.2:1 on white, 4.7:1 on `paper2`.
    static let ink3 = adaptive(light: 0x6A6C71, dark: 0x9B9DA2)
    static let ink4 = adaptive(light: 0xB4B6BA, dark: 0x5E6065)
    /// The page: white.
    static let paper = adaptive(light: 0xFFFFFF, dark: 0x0F1011)
    /// Groups, fields, chips and icon discs resting on the page.
    static let paper2 = adaptive(light: 0xF7F7F8, dark: 0x1C1D1F)
    static let paper3 = adaptive(light: 0xEFEFF1, dark: 0x27282B)
    static let line = adaptive(light: 0xE6E6E9, dark: 0x2C2D30)
    static let card = adaptive(light: 0xFFFFFF, dark: 0x17181A)
    /// Text and glyphs on a brand or ink fill.
    static let onInk = solid(0xFFFFFF)
    static let success = adaptive(light: 0x2A7A54, dark: 0x56C290)
    static let warning = adaptive(light: 0xB37104, dark: 0xE9AD44)
    static let danger = adaptive(light: 0xC4342B, dark: 0xF16E64)
    /// The mark's pine green: the selected tab, links, the verified seal, map pins.
    static let brand = solid(0x28594A)
    /// The green pressed, and as text on its own soft tint (lightened for AA contrast in dark mode).
    static let brandDeep = adaptive(light: 0x1F4739, dark: 0x8ED5BA)
    /// A tonal button or a picked chip.
    static let brandSoft = adaptive(light: 0xE6EFEB, dark: 0x1A352B)
    /// The main action's fill.
    static let action = brand
    static let scrim = adaptive(light: 0x161718, dark: 0x000000, lightAlpha: 0.32, darkAlpha: 0.58)
    static let pin = brand
    /// Support given to a post or a place.
    static let heart = adaptive(light: 0xDF3549, dark: 0xF46072)
    /// "You are here" on the map.
    static let locate = adaptive(light: 0x2D6CE0, dark: 0x5D97FF)
}

/// The colour of a kind of thing on the map. Categories are database rows with a hex chosen in
/// the admin panel; each folds onto the nearest of these by hue, so the map keeps one family of
/// colours that sit beside the brand green. Each is dark enough for white text at 4.5:1, so
/// the same tone fills a pin, a sheet's disc and that sheet's main button.
enum PinTone: String {
    case pine, moss, clay, ochre, sky, plum, slate
    /// What is happening on the road, and the eco routes.
    case blocked, caution, trail

    var hex: UInt32 {
        switch self {
        case .pine: 0x28594A
        // Green categories (parks, sport, pharmacies): a leaf green, so they never read as the brand's pine.
        case .moss: 0x5E7F2B
        case .clay: 0xB5523B
        case .ochre: 0x94661A
        case .sky: 0x2F6C96
        case .plum: 0x7B5596
        case .slate: 0x5A5C61
        case .blocked: 0xC8372D
        case .caution: 0x9C6400
        case .trail: 0x2F7D57
        }
    }

    var color: Color { .solid(hex) }
    /// The same colour for the map's own layers.
    var css: String { String(format: "#%06X", hex) }

    static func of(hex: String) -> PinTone {
        var value = hex.trimmingCharacters(in: .whitespaces)
        if value.hasPrefix("#") { value.removeFirst() }
        guard value.count == 6, let rgb = UInt32(value, radix: 16) else { return .slate }
        let r = Double((rgb >> 16) & 0xFF) / 255, g = Double((rgb >> 8) & 0xFF) / 255, b = Double(rgb & 0xFF) / 255
        let high = max(r, g, b), delta = high - min(r, g, b)
        guard high > 0, delta / high > 0.25 else { return .slate }
        var hue = high == r ? 60 * ((g - b) / delta).truncatingRemainder(dividingBy: 6) : high == g ? 60 * ((b - r) / delta + 2) : 60 * ((r - g) / delta + 4)
        if hue < 0 { hue += 360 }
        switch hue {
        case 0..<20, 335...360: return .clay
        case 20..<65: return .ochre
        case 65..<170: return .moss
        case 170..<250: return .sky
        default: return .plum
        }
    }
}

/// A list glyph's disc: quiet by default, the brand's soft green where the row is the app's own.
enum Tint {
    case brand, neutral
    /// A category's own colour with a white glyph, as on its map pin.
    case solid(Color)

    var fill: Color {
        // One disc colour for every list glyph; only a category's own pin colour differs.
        switch self {
        case .brand, .neutral: .paper2
        case .solid(let color): color
        }
    }

    var ink: Color {
        switch self {
        case .brand: .brandDeep
        case .neutral: .ink
        case .solid: .onInk
        }
    }
}

/// The landing's type: light weights, tight tracking on large sizes, small quiet captions.
enum TextStyle {
    /// Screen titles: large, regular weight, tracked in.
    case display
    case title
    case heading
    case body
    case bodyStrong
    case callout
    case caption
    case label

    var size: CGFloat {
        switch self {
        case .display: 34
        case .title: 22
        case .heading: 17
        case .body, .bodyStrong: 16
        case .callout, .label: 14
        case .caption: 12.5
        }
    }

    var weight: Font.Weight {
        switch self {
        case .display, .title: .bold
        case .heading: .semibold
        case .bodyStrong, .label: .medium
        case .body, .callout, .caption: .regular
        }
    }

    var font: Font { .system(size: size, weight: weight) }

    /// The landing tracks headlines at -0.03em and leaves text alone.
    var tracking: CGFloat {
        switch self {
        case .display: -0.6
        case .title: -0.4
        case .heading: -0.35
        default: -0.1
        }
    }

    /// Scales with Dynamic Type against the closest system style.
    var relative: Font.TextStyle {
        switch self {
        case .display: .largeTitle
        case .title: .title2
        case .heading: .headline
        case .body, .bodyStrong: .body
        case .callout, .label: .subheadline
        case .caption: .caption
        }
    }
}

private struct Typed: ViewModifier {
    let style: TextStyle
    @ScaledMetric private var scaledSize: CGFloat

    init(style: TextStyle) {
        self.style = style
        _scaledSize = ScaledMetric(wrappedValue: style.size, relativeTo: style.relative)
    }

    func body(content: Content) -> some View {
        content.font(.system(size: scaledSize, weight: style.weight)).tracking(style.tracking)
    }
}

extension View {
    func type(_ style: TextStyle, _ color: Color = .ink) -> some View {
        modifier(Typed(style: style)).foregroundStyle(color)
    }

    /// The page surface behind a whole screen.
    func paperBackground() -> some View { background(Color.paper.ignoresSafeArea()) }

    /// A floating surface: hairline ring and the landing's soft shadow. Only for things
    /// that sit over something else (the tab bar, controls over the map).
    func floating<S: InsettableShape>(in shape: S) -> some View {
        background(Color.card, in: shape)
            .overlay(shape.strokeBorder(Color.ink.opacity(0.07), lineWidth: 1))
            .shadow(color: Color.ink.opacity(0.10), radius: 10, y: 3)
    }
}

enum Metrics {
    static let gutter: CGFloat = 20
    static let radiusField: CGFloat = 14
    static let radiusCard: CGFloat = 18
    static let radiusPanel: CGFloat = 26
    static let tap: CGFloat = 48
}

enum Motion {
    static let quick = Animation.snappy(duration: 0.22)
    static let settle = Animation.spring(duration: 0.42, bounce: 0.18)
    static let rise = Animation.spring(duration: 0.5, bounce: 0.1)
}

extension EnvironmentValues {
    /// The app graph. Previews and tests can inject their own.
    @Entry var graph: AppGraph? = nil
}

/// Test hooks for simulator runs, inert in Release. A value comes from the environment
/// (`SIMCTL_CHILD_RUTA_DEBUG_TAB=map`) or from a launch argument (`-RUTA_DEBUG_TAB map`).
enum DebugHook {
    static func value(_ key: String) -> String? {
        #if DEBUG
        ProcessInfo.processInfo.environment[key] ?? UserDefaults.standard.string(forKey: key)
        #else
        nil
        #endif
    }
}
