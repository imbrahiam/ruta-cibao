import RutaKit
import SwiftUI

// MARK: - Buttons

/// A pill: the brand green for the one main action, quiet surfaces for the rest.
struct PillStyle: ButtonStyle {
    enum Kind { case ink, tonal, quiet, outline, danger }
    var kind: Kind = .ink
    var compact = false
    var fill = true
    /// The main action in the colour of the thing it acts on (a place's kind), not the brand's.
    var tint: Color?
    @Environment(\.isEnabled) private var enabled
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// A disabled main action rests as a quiet slab instead of a faded black one.
    private var off: Bool { kind == .ink && !enabled }

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .type(compact ? .label : .bodyStrong, off ? .ink3 : foreground)
            .fontWeight(kind == .ink ? .semibold : .medium)
            .lineLimit(1)
            .padding(.horizontal, compact ? 16 : 22)
            .frame(maxWidth: fill ? .infinity : nil, minHeight: compact ? 40 : 52)
            // One flat fill per kind: no gradient, no rim, no glow under it.
            .background(off ? Color.paper3 : background, in: Capsule())
            .overlay { if kind == .outline { Capsule().strokeBorder(Color.ink4, lineWidth: 1) } }
            .contentShape(Capsule())
            .opacity(enabled || off ? (configuration.isPressed && reduceMotion ? 0.78 : 1) : 0.4)
            // Pressed is felt at the finger: the pill gives a little unless Reduce Motion is on.
            .scaleEffect(configuration.isPressed && !reduceMotion ? 0.97 : 1)
            .animation(reduceMotion ? nil : Motion.quick, value: configuration.isPressed)
    }

    private var foreground: Color {
        switch kind {
        case .ink: .onInk
        case .tonal: .brandDeep
        case .quiet, .outline: .ink
        case .danger: .danger
        }
    }

    private var background: Color {
        switch kind {
        case .ink: tint ?? .action
        case .tonal: .brandSoft
        case .quiet, .danger: .paper2
        case .outline: .clear
        }
    }
}

extension ButtonStyle where Self == PillStyle {
    static var ink: PillStyle { PillStyle() }
    static var quiet: PillStyle { PillStyle(kind: .quiet) }
    /// The main action, filled with the colour of what it acts on.
    static func ink(tint: Color) -> PillStyle { PillStyle(tint: tint) }
    static func pill(_ kind: PillStyle.Kind, compact: Bool = false, fill: Bool = true) -> PillStyle {
        PillStyle(kind: kind, compact: compact, fill: fill)
    }
}

/// A round icon button: 44 pt target, one thin symbol. It rests on a quiet fill; over the map
/// it is a white disc with a shadow; the ways out (close, back) are Liquid Glass.
struct IconButton: View {
    let symbol: String
    let label: String
    var floating = false
    var glass = false
    /// On the brand header: a plain white line glyph, no disc behind it.
    var onBrand = false
    /// A smaller disc where room is tight (a sheet's heading); the target stays 44 points.
    var compact = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: onBrand ? 22 : compact ? 14 : 17, weight: compact ? .semibold : .regular))
                .foregroundStyle(onBrand ? Color.onInk : Color.ink)
                .frame(width: compact ? 34 : 44, height: compact ? 34 : 44)
                .modifier(Surface(floating: floating, glass: glass, onBrand: onBrand))
                .frame(width: 44, height: 44)
                .contentShape(Circle())
        }
        .buttonStyle(Pressable())
        .accessibilityLabel(label)
    }

    private struct Surface: ViewModifier {
        let floating: Bool
        let glass: Bool
        let onBrand: Bool
        func body(content: Content) -> some View {
            if onBrand {
                content
            } else if glass {
                content.glassSurface(in: Circle())
            } else if floating {
                content.floating(in: Circle())
            } else {
                content.background(Color.paper2, in: Circle())
            }
        }
    }
}

/// Interactive Liquid Glass on iOS 26 and later, a system material with a hairline before it, and
/// an opaque surface when Reduce Transparency is enabled.
private struct GlassSurface<S: InsettableShape>: ViewModifier {
    let shape: S
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency

    func body(content: Content) -> some View {
        if reduceTransparency {
            content
                .background(Color.card, in: shape)
                .overlay(shape.strokeBorder(Color.line, lineWidth: 1))
        } else if #available(iOS 26.0, *) {
            content.glassEffect(.regular.interactive(), in: shape)
        } else {
            content
                .background(.regularMaterial, in: shape)
                .overlay(shape.strokeBorder(Color.line.opacity(0.6), lineWidth: 0.5))
        }
    }
}

extension View {
    func glassSurface<S: InsettableShape>(in shape: S) -> some View {
        modifier(GlassSurface(shape: shape))
    }

    /// A solid top edge under the bar buttons, so scrolled text does not show through them. Before
    /// iOS 26 the navigation bar draws its own background on scroll and needs nothing.
    @ViewBuilder
    func hardTopScrollEdge() -> some View {
        if #available(iOS 26.0, *) {
            scrollEdgeEffectStyle(.hard, for: .top)
        } else {
            self
        }
    }

    /// The tab bar recedes on scroll where the system supports it (iOS 26 and later).
    @ViewBuilder
    func tabBarMinimizesOnScroll() -> some View {
        if #available(iOS 26.0, *) {
            tabBarMinimizeBehavior(.onScrollDown)
        } else {
            self
        }
    }
}

/// Any custom tappable: an immediate pressed state, nothing else.
struct Pressable: ButtonStyle {
    var scale: CGFloat = 0.96
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .opacity(configuration.isPressed ? 0.72 : 1)
            .scaleEffect(configuration.isPressed && !reduceMotion ? scale : 1)
            .animation(reduceMotion ? nil : Motion.quick, value: configuration.isPressed)
    }
}

/// A whole row that responds to touch with a paper tint.
struct RowPress: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(Rectangle())
            .background(configuration.isPressed ? Color.paper3 : .clear)
            .animation(Motion.quick, value: configuration.isPressed)
    }
}

// MARK: - Chips

struct Chip: View {
    let title: String
    var symbol: String?
    var model: PlaceModel?
    /// The category's own colour, so its chip matches its pins.
    var tone: Color?
    let selected: Bool
    /// Over the map: a white pill with a shadow, filled green when picked.
    var floating = false
    /// In a brand header: compact, a lighter green that turns white when picked.
    var onBrand = false
    /// A count beside the title (unread notices), in its own small pill.
    var badge: Int?
    /// Off: still shown, dimmed and not tappable.
    var enabled = true
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: onBrand ? 5 : 7) {
                if model != nil || tone != nil {
                    CategoryArtwork(model: model, symbol: symbol ?? "", size: 22, tone: tone, onBrand: onBrand)
                } else if let symbol {
                    Image(systemName: symbol).font(.system(size: onBrand ? 12 : 13, weight: .regular))
                }
                Text(title)
                if let badge, badge > 0 {
                    Text("\(badge)")
                        .font(.system(size: 11.5, weight: .bold).monospacedDigit())
                        .foregroundStyle(onBrand && !selected ? Color.brand : Color.onInk)
                        .padding(.horizontal, 6)
                        .frame(minWidth: 20, minHeight: 20)
                        .background(onBrand && !selected ? Color.onInk : Color.brand, in: Capsule())
                }
            }
            .type(.label, foreground)
            .fontWeight(selected ? .semibold : .medium)
            .padding(.horizontal, onBrand ? 12 : 14)
            .frame(height: onBrand ? 34 : 38)
            .modifier(ChipSurface(selected: selected, floating: floating, onBrand: onBrand))
            // The visible pill is compact; the finger still gets 44 points.
            .frame(minHeight: 44)
            .contentShape(Capsule())
        }
        .buttonStyle(Pressable())
        .disabled(!enabled)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .sensoryFeedback(.selection, trigger: selected)
    }

    private var foreground: Color {
        if !enabled { return .ink3 }
        if onBrand { return selected ? .brand : .onInk }
        if selected { return floating ? .onInk : .brandDeep }
        return .ink
    }
}

/// A chip rests on the page with a hairline; the pick takes the sage fill, dark green ink and a
/// heavier weight. Over the map it floats in white and the pick fills green.
private struct ChipSurface: ViewModifier {
    let selected: Bool
    let floating: Bool
    let onBrand: Bool

    func body(content: Content) -> some View {
        if onBrand {
            content
                .background(selected ? Color.onInk : Color.onInk.opacity(0.14), in: Capsule())
                .overlay {
                    if !selected { Capsule().strokeBorder(Color.onInk.opacity(0.18), lineWidth: 0.75) }
                }
        } else if floating, selected {
            content.background(Color.brand, in: Capsule()).shadow(color: Color.ink.opacity(0.12), radius: 10, y: 3)
        } else if floating {
            content.floating(in: Capsule())
        } else {
            // One treatment per state: the pick is a sage fill with dark green ink; the rest sit on
            // an elevated surface with a hairline and dark ink, so they still read as tappable.
            content
                .background(selected ? Color.brandSoft : Color.card, in: Capsule())
                .overlay {
                    Capsule().strokeBorder(selected ? Color.brand.opacity(0.24) : Color.line, lineWidth: 1)
                }
        }
    }
}

// MARK: - Fields

/// A text field: elevated card surface with a soft hairline at rest that sharpens into a pine
/// focus ring while typing, plus an inline clear button on single-line inputs.
struct Field: View {
    let placeholder: String
    @Binding var text: String
    var lines: ClosedRange<Int> = 1...1
    var symbol: String?
    @FocusState private var focused: Bool

    private var singleLine: Bool { lines.upperBound == 1 }

    var body: some View {
        HStack(alignment: singleLine ? .center : .top, spacing: 10) {
            if let symbol {
                Image(systemName: symbol)
                    .font(.system(size: 15, weight: .medium))
                    .foregroundStyle(focused ? Color.brandDeep : Color.ink3)
                    .padding(.top, singleLine ? 0 : 2)
            }
            TextField("", text: $text, prompt: Text(placeholder).foregroundStyle(Color.ink3), axis: lines.upperBound > 1 ? .vertical : .horizontal)
                .lineLimit(lines)
                .type(.body)
                .focused($focused)
            if singleLine && !text.isEmpty && focused {
                Button {
                    text = ""
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .font(.system(size: 16))
                        .foregroundStyle(Color.ink4)
                        .frame(width: 28, height: 28)
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(L10n.Common.close)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 14)
        .frame(minHeight: 52, alignment: singleLine ? .center : .top)
        .background(Color.card, in: RoundedRectangle(cornerRadius: Metrics.radiusField, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: Metrics.radiusField, style: .continuous)
                .strokeBorder(focused ? Color.action : Color.line, lineWidth: focused ? 1.75 : 1)
        }
        .animation(Motion.quick, value: focused)
        .contentShape(Rectangle())
        .onTapGesture { focused = true }
        .accessibilityLabel(placeholder)
    }
}

// MARK: - Small pieces

struct Hairline: View {
    var inset: CGFloat = 0
    @Environment(\.displayScale) private var displayScale
    var body: some View {
        Rectangle().fill(Color.line).frame(height: 1 / max(displayScale, 1) * 2).padding(.leading, inset)
    }
}

/// A glyph on a soft disc. Saturated colour stays on the map.
struct GlyphDisc: View {
    var icon: String = ""
    var symbol: String?
    var model: PlaceModel?
    var size: CGFloat = 40
    var tint: Tint = .neutral
    /// The category's own colour from the data, when the caller has it.
    var tone: Color?
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        // A known kind brings its own colour and wash; the disc is that wash, not a second
        // container around it.
        let kind = model ?? PlaceModel(icon: icon)
        let badge = (tone ?? kind?.tone.color).map { BadgeColors($0, dark: scheme == .dark) }
        let ink: Color = if case .solid = tint { tint.ink } else { badge?.ink ?? tint.ink }
        let wash: Color = if case .solid = tint { tint.fill } else { badge?.wash ?? tint.fill }
        Image(systemName: kind?.symbol ?? symbol ?? Glyph.symbol(icon))
            .font(.system(size: size * 0.44, weight: .semibold))
            .foregroundStyle(ink)
            .frame(width: size, height: size)
            .background(wash, in: Circle())
            .accessibilityHidden(true)
    }
}

/// The location pin: a green teardrop with a white eye (24 by 28 box).
struct TeardropPin: View {
    var height: CGFloat = 42
    var color: Color = .pin

    var body: some View {
        Teardrop()
            .fill(color)
            .overlay { GeometryReader { box in Circle().fill(Color.onInk).frame(width: box.size.width / 3, height: box.size.width / 3).position(x: box.size.width / 2, y: box.size.height * 11 / 28) } }
            .frame(width: height * 24 / 28, height: height)
            .shadow(color: .black.opacity(0.22), radius: 3, y: 2)
            .accessibilityHidden(true)
    }

    private nonisolated struct Teardrop: Shape {
        nonisolated func path(in rect: CGRect) -> Path {
            let w = rect.width / 24, h = rect.height / 28
            func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: rect.minX + x * w, y: rect.minY + y * h) }
            var path = Path()
            path.move(to: p(12, 27))
            path.addCurve(to: p(22, 11), control1: p(12, 27), control2: p(22, 16.9))
            path.addArc(center: p(12, 11), radius: 10 * w, startAngle: .degrees(0), endAngle: .degrees(180), clockwise: true)
            path.addCurve(to: p(12, 27), control1: p(2, 16.9), control2: p(12, 27))
            path.closeSubpath()
            return path
        }
    }
}

/// A short fact under a title: a kind, a town, a time. Most lead with a small glyph.
struct Fact: Hashable {
    let text: String
    var symbol: String?

    init(_ text: String, symbol: String? = nil) {
        self.text = text
        self.symbol = symbol
    }

    static func town(_ name: String) -> Fact { Fact(name, symbol: "mappin") }
    static func time(_ text: String) -> Fact { Fact(text, symbol: "clock") }
    static func date(_ text: String) -> Fact { Fact(text, symbol: "calendar") }
}

/// Facts side by side in one run of text. Space and each fact's own glyph set them apart, never
/// a dot. It wraps and truncates like any text.
struct Facts: View {
    private let facts: [Fact]

    init(_ facts: [Fact?]) { self.facts = facts.compactMap { $0 }.filter { !$0.text.isEmpty } }

    var body: some View {
        facts.enumerated().reduce(Text(verbatim: "")) { line, entry in
            let gap = Text(verbatim: entry.offset == 0 ? "" : "\u{2003}")
            guard let symbol = entry.element.symbol else { return Text("\(line)\(gap)\(Text(verbatim: entry.element.text))") }
            return Text("\(line)\(gap)\(Image(systemName: symbol))\(Text(verbatim: "\u{2009}" + entry.element.text))")
        }
        .imageScale(.small)
        .accessibilityLabel(facts.map(\.text).joined(separator: ", "))
    }
}

struct Avatar: View {
    let name: String?
    var size: CGFloat = 40

    var body: some View {
        Text(initials)
            .font(.system(size: size * 0.36, weight: .medium))
            .foregroundStyle(Color.ink2)
            .frame(width: size, height: size)
            .background(Color.paper3, in: Circle())
            .accessibilityHidden(true)
    }

    private var initials: String {
        let parts = (name ?? "").split(separator: " ").prefix(2).compactMap(\.first)
        return parts.isEmpty ? "?" : String(parts).uppercased()
    }
}

/// Where something stands: its word on a soft wash of the state's colour, with the state's glyph
/// when it has one, so the state is read from the word and never from colour alone.
/// Over a photo (`solid: true`), it uses a dark frosted capsule so it harmonizes with photography
/// in both Light and Dark Mode while keeping >7:1 legibility.
struct StatusTag: View {
    let text: String
    var color: Color = .ink3
    /// A glyph for the state, when it has one; otherwise the wash and the word say it.
    var symbol: String?
    var solid = false
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency

    var body: some View {
        HStack(spacing: 5) {
            if let symbol {
                Image(systemName: symbol)
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundStyle(solid ? photoGlyphColor : color)
            }
            Text(text)
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(solid ? Color.white : Color.ink)
        }
        .padding(.horizontal, 10)
        .frame(height: 26)
        .background {
            if solid {
                ZStack {
                    if !reduceTransparency {
                        Capsule()
                            .fill(.ultraThinMaterial)
                            .environment(\.colorScheme, .dark)
                    }
                    Capsule().fill(Color.black.opacity(reduceTransparency ? 0.78 : 0.42))
                }
            } else {
                Capsule().fill(color.opacity(0.13))
            }
        }
        .overlay {
            if solid {
                Capsule().strokeBorder(Color.white.opacity(0.22), lineWidth: 0.75)
            }
        }
        .accessibilityElement(children: .combine)
    }

    /// Brightens muted status tints slightly on dark frosted photo badges so the glyph stays crisp.
    private var photoGlyphColor: Color {
        color.mix(with: .white, by: 0.32)
    }
}

/// Progressive bottom blur + smooth multi-stop dark scrim for editorial media cards.
/// Keeps the upper photograph sharp and vivid while guaranteeing effortless legibility for
/// white typography at the foot of the card. Honours Reduce Transparency automatically.
struct MediaCaptionScrim: View {
    var blurStart: Double = 0.36
    var scrimStart: Double = 0.24
    var peakOpacity: Double = 0.86
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency

    var body: some View {
        ZStack {
            if !reduceTransparency {
                Rectangle()
                    .fill(.ultraThinMaterial)
                    .environment(\.colorScheme, .dark)
                    .mask {
                        LinearGradient(
                            stops: [
                                .init(color: .clear, location: blurStart),
                                .init(color: .black.opacity(0.65), location: blurStart + (1 - blurStart) * 0.45),
                                .init(color: .black, location: 0.86),
                                .init(color: .black, location: 1.0),
                            ],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    }
            }
            LinearGradient(
                stops: [
                    .init(color: .clear, location: scrimStart),
                    .init(color: .black.opacity(reduceTransparency ? 0.45 : 0.28), location: 0.56),
                    .init(color: .black.opacity(reduceTransparency ? 0.82 : 0.64), location: 0.82),
                    .init(color: .black.opacity(reduceTransparency ? 0.94 : peakOpacity), location: 1.0),
                ],
                startPoint: .top,
                endPoint: .bottom
            )
        }
        .allowsHitTesting(false)
    }
}

/// Subtle 1px top-lit inner highlight rim for media cards, giving crisp separation against both
/// light and dark page backgrounds.
struct MediaCardRim: View {
    var radius: CGFloat = 22

    var body: some View {
        RoundedRectangle(cornerRadius: radius, style: .continuous)
            .strokeBorder(
                LinearGradient(
                    colors: [Color.white.opacity(0.28), Color.white.opacity(0.08)],
                    startPoint: .top,
                    endPoint: .bottom
                ),
                lineWidth: 1
            )
            .allowsHitTesting(false)
    }
}

/// The mark ("Vínculo"): two links of a chain, drawn from the same paths as the brand's SVG
/// (256 unit box, the links scaled to 75% around the centre).
struct MarkLinks: View {
    var size: CGFloat = 56
    var color: Color = .onInk

    var body: some View {
        Canvas { context, canvas in
            var links = Path()
            links.move(to: CGPoint(x: 112, y: 78))
            links.addLine(to: CGPoint(x: 94, y: 60))
            links.addCurve(to: CGPoint(x: 36, y: 60), control1: CGPoint(x: 78, y: 44), control2: CGPoint(x: 52, y: 44))
            links.addCurve(to: CGPoint(x: 36, y: 118), control1: CGPoint(x: 20, y: 76), control2: CGPoint(x: 20, y: 102))
            links.addLine(to: CGPoint(x: 74, y: 156))
            links.addCurve(to: CGPoint(x: 132, y: 156), control1: CGPoint(x: 90, y: 172), control2: CGPoint(x: 116, y: 172))
            links.addLine(to: CGPoint(x: 148, y: 140))
            links.move(to: CGPoint(x: 144, y: 178))
            links.addLine(to: CGPoint(x: 162, y: 196))
            links.addCurve(to: CGPoint(x: 220, y: 196), control1: CGPoint(x: 178, y: 212), control2: CGPoint(x: 204, y: 212))
            links.addCurve(to: CGPoint(x: 220, y: 138), control1: CGPoint(x: 236, y: 180), control2: CGPoint(x: 236, y: 154))
            links.addLine(to: CGPoint(x: 182, y: 100))
            links.addCurve(to: CGPoint(x: 124, y: 100), control1: CGPoint(x: 166, y: 84), control2: CGPoint(x: 140, y: 84))
            links.addLine(to: CGPoint(x: 108, y: 116))
            let unit = canvas.width / 256
            let place = CGAffineTransform(translationX: 32, y: 32).scaledBy(x: 0.75, y: 0.75).concatenating(CGAffineTransform(scaleX: unit, y: unit))
            context.stroke(links.applying(place), with: .color(color), style: StrokeStyle(lineWidth: 27 * 0.75 * unit, lineCap: .round, lineJoin: .round))
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

/// The mark on its green tile, as the app icon shows it.
struct Mark: View {
    var size: CGFloat = 56

    var body: some View {
        MarkLinks(size: size)
            .background(Color.brand, in: RoundedRectangle(cornerRadius: size * 0.235, style: .continuous))
    }
}

// MARK: - States

struct Skeleton<Content: View>: View {
    @ViewBuilder var content: () -> Content
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pulse = false

    var body: some View {
        content()
            .foregroundStyle(pulse ? Color.line.mix(with: .paper, by: 0.42) : Color.line)
            .task(id: reduceMotion) {
                pulse = false
                guard !reduceMotion else { return }
                do { try await Task.sleep(for: .milliseconds(180)) } catch { return }
                withAnimation(.easeInOut(duration: 0.95).repeatForever(autoreverses: true)) {
                    pulse = true
                }
            }
            .allowsHitTesting(false)
            .accessibilityRepresentation { Text(L10n.Common.loading) }
    }
}

/// An adaptable run of text in a loading layout, with the real line height around the bar.
struct SkeletonLine: View {
    let width: CGFloat
    @ScaledMetric private var lineHeight: CGFloat
    @ScaledMetric private var barHeight: CGFloat

    init(_ width: CGFloat, lineHeight: CGFloat = 22, barHeight: CGFloat = 13, relativeTo: Font.TextStyle = .body) {
        self.width = width
        _lineHeight = ScaledMetric(wrappedValue: lineHeight, relativeTo: relativeTo)
        _barHeight = ScaledMetric(wrappedValue: barHeight, relativeTo: relativeTo)
    }

    var body: some View {
        Capsule()
            .frame(maxWidth: width)
            .frame(height: barHeight)
            .frame(height: lineHeight)
    }
}

/// Empty, offline or failed: one thin glyph, a title, a line of why, and one next step.
struct StateView: View {
    var symbol: String?
    var model: PlaceModel?
    let title: String
    var message: String?
    var actionTitle: String?
    /// The page's main way forward (signing in): a filled button instead of an outlined one.
    var prominent = false
    var action: (() -> Void)?

    var body: some View {
        VStack(spacing: 14) {
            Group {
                if let model {
                    CategoryArtwork(model: model, symbol: symbol ?? "", size: 56)
                } else if let symbol {
                    Image(systemName: symbol).font(.system(size: 30, weight: .light)).foregroundStyle(Color.ink3)
                } else {
                    Mark(size: 44)
                }
            }
            .accessibilityHidden(true)

            VStack(spacing: 6) {
                Text(title).type(.title)
                if let message { Text(message).type(.body, .ink3) }
            }
            .multilineTextAlignment(.center)

            if let actionTitle, let action {
                // A real button, so an empty or failed state reads as a next step.
                if prominent {
                    Button(actionTitle, action: action).buttonStyle(.ink).frame(maxWidth: 300).padding(.top, 6)
                } else {
                    Button(actionTitle, action: action).buttonStyle(.pill(.outline, compact: true, fill: false)).padding(.top, 4)
                }
            }
        }
        .padding(32)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

extension StateView {
    /// The shared error mapping: offline reads differently from a failure.
    init(error: UiError, retry: @escaping () -> Void) {
        let offline = error == .offline
        self.init(
            symbol: offline ? "wifi.slash" : "exclamationmark.circle",
            title: offline ? L10n.Common.offline : L10n.Common.errorTitle,
            message: offline ? L10n.Common.offlineBody : nil,
            actionTitle: L10n.Common.retry,
            action: retry
        )
    }
}

// MARK: - Screen furniture

/// Your account, from every header: your face on a white ring once signed in, a person outline
/// before that.
struct AccountButton: View {
    @Environment(AppChrome.self) private var chrome: AppChrome?
    @Environment(\.account) private var account

    var body: some View {
        Button { chrome?.openAccount() } label: {
            // The avatar matches the search field height, with the rank on its edge.
            Group {
                if let state = account?.state, state.signedIn {
                    PersonAvatar(name: state.me?.displayName, image: state.me?.image, size: HeaderActions.size - 16)
                        .padding(2)
                        .background(Color.white, in: Circle())
                } else {
                    Image(systemName: "person.fill")
                        .font(.system(size: 18, weight: .semibold))
                        .foregroundStyle(Color.brand)
                }
            }
            .frame(width: HeaderActions.size, height: HeaderActions.size)
            .background(Color.white, in: Circle())
            .overlay(alignment: .bottomTrailing) {
                if let state = account?.state, state.signedIn, let rank = state.reputation?.rank {
                    RankEmblem(rank: rank, size: 17, ring: false)
                        .padding(3)
                        .background(Color.white, in: Circle())
                        .offset(x: 3, y: 3)
                }
            }
            .contentShape(Circle())
        }
        .buttonStyle(Pressable())
        .accessibilityLabel(L10n.Reputation.account)
    }
}

/// The account action at the trailing edge of each tab's header.
struct HeaderActions: View {
    static let size: CGFloat = 48

    var body: some View { AccountButton() }
}

extension View {
    /// A sideways row that runs past an edge fades into its background instead of being cut by
    /// it. The fade is as wide as the row's own inset, so the first item is whole at rest.
    func edgeFade(_ width: CGFloat = Metrics.gutter, leading: Bool = true, trailing: Bool = true) -> some View {
        mask {
            HStack(spacing: 0) {
                LinearGradient(colors: [leading ? .clear : .black, .black], startPoint: .leading, endPoint: .trailing).frame(width: width)
                Color.black
                LinearGradient(colors: [.black, trailing ? .clear : .black], startPoint: .leading, endPoint: .trailing).frame(width: width)
            }
        }
    }

    /// A tab's own header in place of the system navigation bar: the title, what you can do
    /// here and your account on one row, with the tab's filters below.
    /// The page scrolls under it. Pushed pages keep the system bar and its back swipe.
    func rootHeader<Trailing: View, Accessory: View>(_ title: String, @ViewBuilder trailing: () -> Trailing, @ViewBuilder accessory: () -> Accessory) -> some View {
        toolbarVisibility(.hidden, for: .navigationBar)
            .safeAreaInset(edge: .top, spacing: 0) {
                VStack(alignment: .leading, spacing: 12) {
                    HStack(spacing: 10) {
                        // One line always: a long title shrinks before it wraps.
                        Text(title).font(.system(size: 28, weight: .bold)).tracking(-0.6).foregroundStyle(Color.onInk)
                            .lineLimit(1).minimumScaleFactor(0.7)
                            .accessibilityAddTraits(.isHeader)
                        Spacer(minLength: 8)
                        trailing()
                        HeaderActions()
                    }
                    .padding(.horizontal, Metrics.gutter)
                    accessory()
                }
                .padding(.top, 4)
                .padding(.bottom, 14)
                .brandHeader()
            }
    }

    func rootHeader<Accessory: View>(_ title: String, @ViewBuilder accessory: () -> Accessory) -> some View {
        rootHeader(title, trailing: { EmptyView() }, accessory: accessory)
    }

    /// The header's slab: the brand green from the top of the screen, rounded where it meets
    /// the page. Flat: no gradient, no texture. It runs to both screen edges, under the column a
    /// wide iPhone keeps for the clock and the tab rail, so it never ends short like a card.
    func brandHeader() -> some View {
        background {
            UnevenRoundedRectangle(bottomLeadingRadius: Metrics.radiusPanel, bottomTrailingRadius: Metrics.radiusPanel, style: .continuous)
                .fill(Color.brand)
                .ignoresSafeArea(edges: [.top, .horizontal])
        }
        .lightStatusBar()
    }
}

/// A row of filters inside a brand header, scrolling sideways when they do not fit.
struct HeaderFilters<Content: View>: View {
    @ViewBuilder var content: Content

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 6) { content }.padding(.horizontal, Metrics.gutter)
        }
        .scrollIndicators(.hidden)
        .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
        .edgeFade()
    }
}

/// A sheet or pushed form's top row: a centred title with the way out at the trailing edge.
/// When the sheet has its own main action (send a reply), that takes the trailing edge and the
/// way out moves to the leading one, as in the system's compose sheets.
struct SheetBar<Action: View>: View {
    let title: String
    let close: () -> Void
    @ViewBuilder var action: Action

    private var closeButton: some View { IconButton(symbol: "xmark", label: L10n.Common.close, glass: true, action: close) }

    var body: some View {
        ZStack {
            Text(title).type(.bodyStrong).accessibilityAddTraits(.isHeader)
            HStack {
                if Action.self != EmptyView.self { closeButton }
                Spacer()
                if Action.self == EmptyView.self { closeButton } else { action }
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
    }
}

extension SheetBar where Action == EmptyView {
    init(title: String, close: @escaping () -> Void) { self.init(title: title, close: close) { EmptyView() } }
}

/// Content rises into place once, staggered by its order on the page.
struct Rise: ViewModifier {
    let order: Int
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var shown = false

    func body(content: Content) -> some View {
        content
            .opacity(shown || reduceMotion ? 1 : 0)
            .offset(y: shown || reduceMotion ? 0 : 10)
            .onAppear {
                if reduceMotion {
                    shown = true
                } else {
                    withAnimation(Motion.rise.delay(Double(order) * 0.05)) { shown = true }
                }
            }
    }
}

extension View {
    func rise(_ order: Int = 0) -> some View { modifier(Rise(order: order)) }

    /// Keeps a scrolling page at a comfortable reading width on wide windows.
    func readable(_ limit: CGFloat = 640) -> some View { frame(maxWidth: limit).frame(maxWidth: .infinity) }
}

// MARK: - Pages and rows

/// A pushed page: the system navigation bar (back swipe and all) over scrolling content.
struct Page<Content: View, Trailing: View>: View {
    let title: String
    @ViewBuilder var trailing: Trailing
    @ViewBuilder var content: Content

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) { content }
                .padding(.horizontal, Metrics.gutter)
                .padding(.top, 10)
                .padding(.bottom, 28)
                .readable()
        }
        .hardTopScrollEdge()
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .topBarTrailing) { trailing } }
        .paperBackground()
    }
}

/// A section's heading, as in the system's own browse screens: bold, with a chevron when it leads somewhere.
struct SectionHeader: View {
    let title: String
    var action: (() -> Void)?

    var body: some View {
        Button { action?() } label: {
            HStack(spacing: 6) {
                Text(title).type(.title)
                if action != nil { Image(systemName: "chevron.right").font(.system(size: 15, weight: .bold)).foregroundStyle(Color.ink3) }
                Spacer(minLength: 0)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(Pressable(scale: 1))
        .disabled(action == nil)
        .accessibilityAddTraits(.isHeader)
        .padding(.horizontal, Metrics.gutter)
        .padding(.top, 26)
        .padding(.bottom, 12)
    }
}

extension Page where Trailing == EmptyView {
    init(title: String, @ViewBuilder content: () -> Content) {
        self.init(title: title, trailing: { EmptyView() }, content: content)
    }
}

/// Rows that belong together, on one quiet slab.
struct RowGroup<Content: View>: View {
    @ViewBuilder var content: Content

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: Metrics.radiusCard, style: .continuous)
        VStack(spacing: 0) { content }
            .background(Color.paper2, in: shape)
            .clipShape(shape)
    }
}

/// One line of a group: a thin glyph, a title, an optional value, and where it leads.
struct RowLabel: View {
    var symbol: String?
    let title: String
    var value: String?
    var badge: Int?
    var chevron = true
    var danger = false
    var divider = true

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 14) {
                if let symbol {
                    Image(systemName: symbol).font(.system(size: 17, weight: .light)).foregroundStyle(danger ? Color.danger : Color.ink).frame(width: 24)
                }
                Text(title).type(.body, danger ? .danger : .ink)
                Spacer(minLength: 8)
                if let badge, badge > 0 {
                    Text("\(badge)").font(.system(size: 12, weight: .semibold).monospacedDigit()).foregroundStyle(Color.onInk)
                        .padding(.horizontal, 7).frame(minWidth: 22, minHeight: 22).background(Color.action, in: Capsule())
                }
                if let value { Text(value).type(.callout, .ink3).lineLimit(1) }
                if chevron { Image(systemName: "chevron.right").font(.system(size: 12, weight: .semibold)).foregroundStyle(Color.ink4) }
            }
            .padding(.horizontal, 14)
            .frame(minHeight: 56)
            if divider { Hairline(inset: symbol == nil ? 14 : 52) }
        }
        .contentShape(Rectangle())
    }
}
