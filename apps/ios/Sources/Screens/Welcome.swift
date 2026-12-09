import CoreLocation
import SwiftUI

/// First run, before the map: a 4-step story introducing Santiago Rodríguez, Discover & routes,
/// civic consultations, and an optional location prompt with a clear skip.
/// Notifications are requested in context at sign-in (`RutaCibaoApp`), never at first launch.
@MainActor @Observable
final class Welcome: NSObject, CLLocationManagerDelegate {
    private static let seenKey = "ruta.welcomed"
    private static let locationChoiceKey = "ruta.welcome.locationChoice"

    enum Step: Int, CaseIterable, Hashable {
        case hello, discover, community, location
    }

    private(set) var showing: Bool
    var step = Step.hello

    @ObservationIgnored private let manager = CLLocationManager()
    @ObservationIgnored private var waiting: CheckedContinuation<Void, Never>?

    override init() {
        let defaults = UserDefaults.standard
        let welcomed = defaults.bool(forKey: Self.seenKey)
        let needsLocation = welcomed && !defaults.bool(forKey: Self.locationChoiceKey)
            && CLLocationManager().authorizationStatus == .notDetermined
        var show = !welcomed || needsLocation
        var firstStep: Step = needsLocation ? .location : .hello
        #if DEBUG
        // Screenshot runs open a screen directly; they ask for onboarding explicitly.
        if DebugHook.value("RUTA_DEBUG_COMPOSE") == "primer" {
            show = true
            if let raw = DebugHook.value("RUTA_DEBUG_ONBOARDING_STEP"),
               let index = Int(raw),
               let forced = Step(rawValue: index) {
                firstStep = forced
            } else {
                firstStep = .hello
            }
        } else if DebugHook.value("RUTA_DEBUG_TAB") != nil || DebugHook.value("RUTA_DEBUG_COMPOSE") != nil {
            show = false
        }
        #endif
        showing = show
        step = firstStep
        super.init()
        manager.delegate = self
    }

    func next() {
        if step == .location {
            UserDefaults.standard.set(true, forKey: Self.locationChoiceKey)
            return finish()
        }
        guard let following = Step(rawValue: step.rawValue + 1) else { return finish() }
        withAnimation(Motion.settle) { step = following }
    }

    func skipToLocation() {
        if CLLocationManager().authorizationStatus == .notDetermined {
            withAnimation(Motion.settle) { step = .location }
        } else {
            UserDefaults.standard.set(true, forKey: Self.locationChoiceKey)
            finish()
        }
    }

    func allowLocation() async {
        if manager.authorizationStatus == .notDetermined {
            await withCheckedContinuation { continuation in
                waiting = continuation
                manager.requestWhenInUseAuthorization()
            }
        }
        next()
    }

    func finish() {
        UserDefaults.standard.set(true, forKey: Self.seenKey)
        withAnimation(.easeOut(duration: 0.35)) { showing = false }
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let status = manager.authorizationStatus
        Task { @MainActor in
            guard status != .notDetermined else { return }
            self.waiting?.resume()
            self.waiting = nil
        }
    }
}

/// Prepared, swipeable 4-step onboarding with bespoke visual stages for each pillar of Ruta Cibao.
struct Onboarding: View {
    @Bindable var welcome: Welcome
    @State private var working = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        VStack(spacing: 0) {
            // Top bar: animated progress pills + clear Skip action on story steps.
            HStack(spacing: 12) {
                HStack(spacing: 6) {
                    ForEach(Welcome.Step.allCases, id: \.self) { step in
                        let current = step == welcome.step
                        let past = step.rawValue < welcome.step.rawValue
                        Capsule()
                            .fill(current ? Color.brand : (past ? Color.brand.opacity(0.45) : Color.line))
                            .frame(width: current ? 26 : 7, height: 7)
                    }
                }
                .animation(reduceMotion ? nil : Motion.settle, value: welcome.step)
                .accessibilityHidden(true)

                Spacer()

                if welcome.step != .location {
                    Button(L10n.Onboarding.skip) { welcome.skipToLocation() }
                        .font(.system(size: 15, weight: .medium))
                        .foregroundStyle(Color.ink2)
                        .frame(minHeight: 44)
                        .contentShape(Rectangle())
                        .buttonStyle(Pressable())
                }
            }
            .padding(.horizontal, Metrics.gutter)
            .padding(.top, 8)

            // Swipeable pages so curious users can flick naturally or tap Continue.
            TabView(selection: $welcome.step) {
                OnboardingSlide(
                    eyebrow: L10n.Onboarding.welcomeEyebrow,
                    title: L10n.Onboarding.welcomeTitle,
                    bodyText: L10n.Onboarding.exploreBody
                ) {
                    Mark(size: 78)
                }
                .tag(Welcome.Step.hello)

                OnboardingSlide(
                    eyebrow: L10n.Onboarding.discoverEyebrow,
                    title: L10n.Onboarding.discoverTitle,
                    bodyText: L10n.Onboarding.discoverBody
                ) {
                    DiscoverStage()
                }
                .tag(Welcome.Step.discover)

                OnboardingSlide(
                    eyebrow: L10n.Onboarding.communityEyebrow,
                    title: L10n.Onboarding.communityTitle,
                    bodyText: L10n.Onboarding.communityBody
                ) {
                    CommunityStage()
                }
                .tag(Welcome.Step.community)

                OnboardingSlide(
                    eyebrow: L10n.Onboarding.locationEyebrow,
                    title: L10n.Onboarding.locationTitle,
                    bodyText: L10n.Onboarding.locationBody,
                    footnote: L10n.Onboarding.locationPrivacy
                ) {
                    Beacon()
                }
                .tag(Welcome.Step.location)
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .animation(reduceMotion ? nil : Motion.settle, value: welcome.step)

            // Thumb-zone controls.
            VStack(spacing: 8) {
                Button {
                    switch welcome.step {
                    case .location:
                        working = true
                        Task {
                            await welcome.allowLocation()
                            working = false
                        }
                    default:
                        welcome.next()
                    }
                } label: {
                    HStack(spacing: 8) {
                        if working { ProgressView().tint(.onInk) }
                        Text(primaryTitle)
                        if welcome.step != .location {
                            Image(systemName: "arrow.right")
                                .font(.system(size: 14, weight: .semibold))
                        }
                    }
                }
                .buttonStyle(.ink)
                .disabled(working)

                Button(L10n.Onboarding.notNow) { welcome.next() }
                    .font(.system(size: 15.5, weight: .medium))
                    .foregroundStyle(Color.ink2)
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .opacity(welcome.step == .location ? 1 : 0)
                    .disabled(welcome.step != .location || working)
                    .accessibilityHidden(welcome.step != .location)
            }
            .padding(.horizontal, Metrics.gutter)
            .padding(.top, 6)
            .padding(.bottom, 10)
            .readable(520)
        }
        .paperBackground()
        .sensoryFeedback(.selection, trigger: welcome.step)
    }

    private var primaryTitle: String {
        switch welcome.step {
        case .hello: L10n.Onboarding.start
        case .discover, .community: L10n.Common.`continue`
        case .location: L10n.Onboarding.allowLocation
        }
    }
}

private struct OnboardingSlide<Stage: View>: View {
    let eyebrow: String
    let title: String
    let bodyText: String
    var footnote: String? = nil
    @ViewBuilder var stage: () -> Stage

    var body: some View {
        GeometryReader { page in
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Spacer(minLength: 24)

                    stage()
                        .font(.system(size: 64, weight: .light))
                        .foregroundStyle(Color.brand)
                        .accessibilityHidden(true)
                        .frame(maxWidth: .infinity, minHeight: 210, alignment: .center)
                        .padding(.bottom, 20)

                    Text(eyebrow.uppercased())
                        .font(.system(size: 11.5, weight: .bold))
                        .tracking(1.0)
                        .foregroundStyle(Color.brandDeep)

                    Text(title)
                        .type(.display)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.top, 8)
                        .accessibilityAddTraits(.isHeader)

                    Text(bodyText)
                        .type(.body, .ink2)
                        .lineSpacing(3)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.top, 10)

                    if let footnote {
                        HStack(alignment: .top, spacing: 8) {
                            Image(systemName: "lock.shield.fill")
                                .font(.system(size: 13))
                                .foregroundStyle(Color.brandDeep)
                                .padding(.top, 2)
                            Text(footnote)
                                .type(.caption, .ink3)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(.top, 14)
                    }

                    Spacer(minLength: 24)
                }
                .frame(minHeight: page.size.height, alignment: .top)
                .padding(.horizontal, Metrics.gutter)
                .readable(520)
            }
            .scrollBounceBehavior(.basedOnSize)
            .scrollIndicators(.hidden)
        }
    }
}

/// Step 2's visual: a walker between the two things Discover is for, without a card or a glow.
private struct DiscoverStage: View {
    var body: some View {
        ZStack {
            Image(systemName: "figure.hiking")
                .font(.system(size: 66, weight: .light))
                .foregroundStyle(Color.brand)
            Image(systemName: "fork.knife")
                .font(.system(size: 18, weight: .medium))
                .foregroundStyle(Color.ink3)
                .offset(x: -62, y: 34)
            Image(systemName: "leaf.fill")
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(Color.brandDeep)
                .offset(x: 62, y: -34)
        }
        .frame(width: 190, height: 150)
    }
}

/// Step 3's visual: the neighbour's question and the ayuntamiento's answer, as two plain glyphs.
private struct CommunityStage: View {
    var body: some View {
        ZStack {
            Image(systemName: "bubble.left.fill")
                .font(.system(size: 58, weight: .light))
                .foregroundStyle(Color.brand.opacity(0.16))
                .offset(x: -18, y: 4)
            Image(systemName: "bubble.left.and.bubble.right")
                .font(.system(size: 62, weight: .light))
                .foregroundStyle(Color.brand)
                .offset(x: 10, y: -4)
            Image(systemName: "checkmark.seal.fill")
                .font(.system(size: 20, weight: .semibold))
                .foregroundStyle(Color.success)
                .offset(x: 48, y: -42)
        }
        .frame(width: 190, height: 150)
    }
}

/// The location step's beacon: a pin with rings going out from where it stands.
private struct Beacon: View {
    @State private var out = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack(alignment: .bottom) {
            ForEach(0..<3, id: \.self) { ring in
                Ellipse()
                    .strokeBorder(Color.brand.opacity(0.26), lineWidth: 1.2)
                    .frame(width: 64 + CGFloat(ring) * 46, height: 20 + CGFloat(ring) * 15)
                    .scaleEffect(out ? 1.08 : 0.9)
                    .opacity(out ? 0.18 : 0.9)
                    .animation(
                        reduceMotion ? nil : .easeInOut(duration: 1.8).repeatForever(autoreverses: true).delay(Double(ring) * 0.22),
                        value: out
                    )
                    .offset(y: 10 + CGFloat(ring) * 7)
            }
            TeardropPin(height: 82)
        }
        .frame(width: 190, height: 150, alignment: .bottom)
        .padding(.bottom, 18)
        .onAppear { out = true }
    }
}
