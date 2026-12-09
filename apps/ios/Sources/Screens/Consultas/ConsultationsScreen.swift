import RutaKit
import SwiftUI

struct ConsultationRoute: Hashable {
    let slug: String
    var showOfficialReplies = false
}

/// The public feed of consultations: what neighbours asked and where each one stands.
struct ConsultationsScreen: View {
    @Environment(AppChrome.self) private var chrome
    @Environment(DeepLinks.self) private var links
    @State private var path: [ConsultationRoute] = {
        #if DEBUG
        if let slug = DebugHook.value("RUTA_DEBUG_SLUG"), !slug.isEmpty { return [ConsultationRoute(slug: slug)] }
        #endif
        return []
    }()

    var body: some View {
        NavigationStack(path: $path) {
            Host(make: { $0.consultations() }, flow: { $0.state }) { model in
                Feed(model: model, open: { path.append(ConsultationRoute(slug: $0)) }, compose: { chrome.tab = .contributions })
                    .toolbarVisibility(model.state.phase == .failed && model.state.error == .offline ? .hidden : .automatic, for: .tabBar)
                    .rootHeader(L10n.Consultations.title) {
                        if model.state.canFilter {
                            HeaderFilters {
                                Chip(title: L10n.Consultations.allTab, selected: model.state.status == nil, onBrand: true) { model.vm.selectStatus(status: nil) }
                                ForEach(ConsultationsBrowseInput.Status.allCases, id: \.self) { status in
                                    Chip(title: status.label, selected: model.state.status == status, onBrand: true) { model.vm.selectStatus(status: status) }
                                }
                            }
                        }
                    }
            }
            .navigationTitle(L10n.Consultations.title)
            .paperBackground()
            .navigationDestination(for: ConsultationRoute.self) { ConsultationDetailScreen(slug: $0.slug) }
        }
        .onChange(of: links.requestId, initial: true) { _, _ in
            guard case .consultation(let slug) = links.pending else { return }
            links.pending = nil
            path = [ConsultationRoute(slug: slug)]
        }
    }

}

private struct Feed: View {
    let model: Screen<ConsultationsViewModel, ConsultationsUiState>
    let open: (String) -> Void
    let compose: () -> Void
    @State private var menuFor: Consultation?

    private var state: ConsultationsUiState { model.state }

    /// The newest cases that have a picture lead the page, only on the unfiltered feed: under a
    /// state filter they would repeat the list right below.
    private var featured: [Consultation] {
        guard state.status == nil else { return [] }
        return state.items.filter { !($0.photos ?? []).isEmpty }.prefix(6).map { $0 }
    }

    /// The list skips what the carousel already shows.
    private var listed: [Consultation] {
        let shown = Set(featured.map(\.id))
        return state.items.filter { !shown.contains($0.id) }
    }

    private var featuredSkeleton: some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionHeader(title: L10n.Explore.highlights)
            ScrollView(.horizontal) {
                Skeleton {
                    HStack(spacing: 14) {
                        ForEach(0..<2) { _ in
                            RoundedRectangle(cornerRadius: FeatureCard.radius)
                                .frame(width: FeatureCard.width, height: FeatureCard.height)
                                .overlay(alignment: .topLeading) {
                                    Capsule().fill(Color.paper2).frame(width: 78, height: 23).padding(12)
                                }
                                .overlay(alignment: .bottomLeading) {
                                    VStack(alignment: .leading, spacing: 4) {
                                        SkeletonLine(150, lineHeight: 25, barHeight: 15, relativeTo: .headline)
                                        SkeletonLine(96, lineHeight: 17, barHeight: 10, relativeTo: .caption)
                                    }
                                    .foregroundStyle(Color.paper2)
                                    .padding(16)
                                }
                        }
                    }
                    .padding(.horizontal, Metrics.gutter)
                }
            }
            .scrollIndicators(.hidden)
        }
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                switch state.phase {
                case .loading:
                    if state.status == nil {
                        featuredSkeleton
                        SectionHeader(title: L10n.Consultations.more)
                    }
                    ConsultationRowSkeleton(count: 4, showsStatus: state.status == nil)
                        .padding(.top, state.status == nil ? 0 : 12)
                case .failed:
                    StateView(error: state.error ?? .unknown) { model.vm.retry() }.frame(height: 360)
                case .empty:
                    StateView(symbol: "bubble.left.and.bubble.right", title: L10n.Consultations.empty, message: L10n.Consultations.emptyBody, actionTitle: L10n.Contributions.title, action: compose)
                        .frame(height: 380)
                case .ready:
                    if !featured.isEmpty {
                        SectionHeader(title: L10n.Explore.highlights)
                        ScrollView(.horizontal) {
                            LazyHStack(alignment: .top, spacing: 14) {
                                ForEach(featured, id: \.id) { item in FeatureCard(item: item) { open(item.slug) } }
                            }
                            .scrollTargetLayout()
                            .padding(.horizontal, Metrics.gutter)
                            .padding(.top, 6)
                            .padding(.bottom, 18)
                        }
                        .scrollIndicators(.hidden)
                        .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
                        .scrollTargetBehavior(.viewAligned)
                        .edgeFade()
                        .padding(.top, -6)
                        .padding(.bottom, -18)
                    }
                    // Filtered, the chip in the header already names the list.
                    if featured.isEmpty { Color.clear.frame(height: 12) } else { SectionHeader(title: L10n.Consultations.more) }
                    ForEach(Array(listed.enumerated()), id: \.element.id) { index, item in
                        // Filtered by a state, every row has it: saying it again on each is noise.
                        CompactRow(item: item, showsStatus: state.status == nil,
                                   open: { open(item.slug) }, support: { model.vm.toggleSupport(id: item.id) },
                                   more: { menuFor = item })
                            .contextMenu {
                                ShareLink(item: shareURL(item.slug), subject: Text(item.title)) { Label(L10n.Common.share, systemImage: "square.and.arrow.up") }
                                Button(L10n.Safety.Report.action, systemImage: "flag") { menuFor = item }
                            }
                            .onAppear { if index >= listed.count - 3 { model.vm.loadMore() } }
                        Hairline(inset: Metrics.gutter)
                    }
                    if state.loadingMore { ConsultationRowSkeleton(count: 1, showsStatus: state.status == nil) }
                }
            }
            .padding(.bottom, 24)
            .readable()
        }
        .refreshable { model.vm.refresh() }
        .sheet(item: $menuFor) { item in
            PostMenu(consultationId: item.id, slug: item.slug, title: item.title) { model.vm.hiddenChanged(consultationId: item.id) }
        }
        .fullScreenCover(isPresented: Binding(get: { state.signInRequested }, set: { if !$0 { model.vm.signInHandled() } })) { SignInScreen() }
    }
}

extension ConsultationsBrowseOutput.Item: @retroactive Identifiable {}

/// A case with a picture, as a large editorial card in the opening carousel.
private struct FeatureCard: View {
    static let width: CGFloat = 276
    static let height: CGFloat = 260
    static let radius: CGFloat = 22

    let item: Consultation
    let open: () -> Void
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        let tone = PinTone.of(hex: item.categoryColor).color
        Button(action: open) {
            // The picture carries the card; a progressive blur + scrim at the foot keeps the title
            // and civic metadata effortless to read without dulling the upper photo.
            ZStack(alignment: .bottomLeading) {
                RemoteImage(url: item.photos?.first?.url ?? "")
                    .frame(width: Self.width, height: Self.height)
                MediaCaptionScrim(blurStart: 0.34, scrimStart: 0.22, peakOpacity: 0.88)
                VStack(alignment: .leading, spacing: 6) {
                    Text(item.title)
                        .font(.system(size: 18.5, weight: .semibold))
                        .tracking(-0.3)
                        .foregroundStyle(.white)
                        .lineLimit(3)
                        .multilineTextAlignment(.leading)

                    HStack(spacing: 5) {
                        Image(systemName: Glyph.symbol(item.categoryIcon, filled: true))
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundStyle(tone.mix(with: .white, by: 0.45))
                        Facts([Fact(item.categoryName), .town(item.municipalityName)])
                            .font(.system(size: 13, weight: .medium))
                            .foregroundStyle(.white.opacity(0.9))
                            .lineLimit(1)
                    }

                    HStack(spacing: 10) {
                        Text(item.createdAt.relativeText)
                            .font(.system(size: 12, weight: .medium))
                        Spacer(minLength: 4)
                        if item.supportCount > 0 {
                            HStack(spacing: 3) {
                                Image(systemName: item.supported ? "heart.fill" : "heart")
                                    .font(.system(size: 11, weight: .semibold))
                                    .foregroundStyle(item.supported ? Color.heart : .white.opacity(0.8))
                                Text("\(item.supportCount)").monospacedDigit()
                            }
                            .font(.system(size: 12, weight: .medium))
                        }
                        if item.responseCount > 0 {
                            HStack(spacing: 3) {
                                Image(systemName: "bubble.left.fill")
                                    .font(.system(size: 10.5, weight: .semibold))
                                Text("\(item.responseCount)").monospacedDigit()
                            }
                            .font(.system(size: 12, weight: .medium))
                        }
                    }
                    .foregroundStyle(.white.opacity(0.76))
                }
                .padding(16)
            }
            .frame(width: Self.width, height: Self.height)
            .overlay(alignment: .topLeading) { StatusBadge(status: item.statusValue, solid: true).padding(12) }
            .clipShape(RoundedRectangle(cornerRadius: Self.radius, style: .continuous))
            .overlay(MediaCardRim(radius: Self.radius))
            .shadow(color: colorScheme == .light ? Color.black.opacity(0.07) : .clear, radius: 10, y: 4)
        }
        .buttonStyle(Pressable(scale: 0.98))
    }
}

private struct ConsultationRowSkeleton: View {
    let count: Int
    let showsStatus: Bool

    var body: some View {
        Skeleton {
            VStack(spacing: 0) {
                ForEach(0..<count, id: \.self) { _ in
                    HStack(alignment: .top, spacing: 14) {
                        Circle().frame(width: 40, height: 40)
                        VStack(alignment: .leading, spacing: 4) {
                            SkeletonLine(178)
                            SkeletonLine(148, lineHeight: 18, barHeight: 11, relativeTo: .callout)
                            if showsStatus { Capsule().frame(width: 72, height: 20).padding(.top, 2) }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(.horizontal, Metrics.gutter)
                    .padding(.vertical, 9)
                }
            }
        }
    }
}

private struct CompactRow: View {
    let item: Consultation
    let showsStatus: Bool
    let open: () -> Void
    let support: () -> Void
    let more: () -> Void

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            PublicProfileButton(name: item.openedBy, image: item.openedByImage) {
                PersonAvatar(name: item.openedBy, image: item.openedByImage, size: 40)
                    .frame(minWidth: 44, minHeight: 44, alignment: .topLeading)
            }
            VStack(alignment: .leading, spacing: 2) {
                Button(action: open) {
                    VStack(alignment: .leading, spacing: 5) {
                        Text(item.openedBy ?? L10n.Traffic.resident).type(.bodyStrong)
                        Facts([.town(item.municipalityName), .time(item.createdAt.relativeText)])
                            .type(.caption, .ink3)
                        Text(item.title).type(.body).padding(.vertical, 2)
                        Facts([
                            Fact(item.categoryName, symbol: Glyph.symbol(item.categoryIcon, filled: true)),
                            showsStatus ? Fact(item.statusValue.label, symbol: StatusBadge.symbol(item.statusValue)) : nil,
                        ])
                        .type(.caption, .ink2)

                    }
                    .multilineTextAlignment(.leading)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                if let photos = item.photos, let photo = photos.first {
                    RemoteImage(url: photo.url).aspectRatio(1.8, contentMode: .fit)
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                        .opensPhotos(photos.map(\.url))
                        .padding(.top, 4)
                }
                PostActions(supported: item.supported, supportCount: Int(item.supportCount),
                            replies: Int(item.responseCount), slug: item.slug, title: item.title,
                            support: support, reply: open, more: more)
            }
        }
        .padding(.horizontal, Metrics.gutter)
        .padding(.top, 14)
    }
}

/// A case's standing: a glyph for the step it is at, in that step's colour, beside its word.
struct StatusBadge: View {
    let status: ConsultationsBrowseInput.Status
    var solid = false

    var body: some View {
        StatusTag(text: status.label, color: Self.color(status), symbol: Self.symbol(status), solid: solid)
    }

    static func color(_ status: ConsultationsBrowseInput.Status) -> Color {
        switch status {
        case .open: .ink3
        case .inReview: .warning
        case .answered, .resolved: .success
        case .rejected: .danger
        }
    }

    static func symbol(_ status: ConsultationsBrowseInput.Status) -> String {
        switch status {
        case .open: "tray.and.arrow.down.fill"
        case .inReview: "eye.fill"
        case .answered: "bubble.left.fill"
        case .resolved: "checkmark.circle.fill"
        case .rejected: "xmark.circle.fill"
        }
    }
}

/// Photos side by side, each a rounded frame. One photo takes the width and two share it, so
/// the strip keeps the same margin at both ends; more than two scroll and fade at the edges.
struct PhotoStrip: View {
    let urls: [String]
    var height: CGFloat = 210
    /// The room at each end of the strip: the page's gutter, or a card's padding.
    var inset: CGFloat = Metrics.gutter
    var corner: CGFloat = Metrics.radiusCard
    private let spacing: CGFloat = 8

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: spacing) {
                ForEach(Array(urls.enumerated()), id: \.offset) { index, url in
                    RemoteImage(url: url)
                        .frame(height: height)
                        .containerRelativeFrame(.horizontal) { length, _ in width(in: length) }
                        .clipShape(RoundedRectangle(cornerRadius: corner, style: .continuous))
                        .opensPhotos(urls, at: index)
                }
            }
            .padding(.horizontal, inset)
        }
        .scrollIndicators(.hidden)
        .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
        .scrollDisabled(urls.count <= 2)
        .edgeFade(inset)
    }

    private func width(in length: CGFloat) -> CGFloat {
        switch urls.count {
        case 1: length - inset * 2
        case 2: (length - inset * 2 - spacing) / 2
        default: height * 1.25
        }
    }
}

/// A server image that fades in over paper; a quiet tile while it loads or if it fails.
struct RemoteImage: View {
    let url: String

    var body: some View {
        Color.paper3.overlay {
            AsyncImage(url: AppConfig.url(url), transaction: Transaction(animation: .easeOut(duration: 0.3))) { phase in
                if let image = phase.image {
                    image.resizable().scaledToFill().transition(.opacity)
                } else if phase.error != nil || url.isEmpty {
                    Image(systemName: "photo").font(.system(size: 20, weight: .light)).foregroundStyle(Color.ink4)
                } else {
                    Skeleton { Rectangle() }
                }
            }
        }
        .clipped()
        .accessibilityHidden(true)
    }
}

/// Support, replies, share and the overflow: quiet ink until you act.
struct PostActions: View {
    let supported: Bool
    let supportCount: Int
    let replies: Int
    let slug: String
    let title: String
    let support: () -> Void
    let reply: () -> Void
    var more: (() -> Void)?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        HStack(spacing: 4) {
            Button(action: support) {
                HStack(spacing: 6) {
                    Image(systemName: supported ? "heart.fill" : "heart")
                        .foregroundStyle(supported ? Color.heart : Color.ink3)
                        .symbolEffect(.bounce, value: reduceMotion ? false : supported)
                    if supportCount > 0 {
                        Text("\(supportCount)").contentTransition(.numericText(value: Double(supportCount)))
                    }
                }
                .actionCell()
            }
            .accessibilityLabel(supported ? L10n.Consultations.supported : L10n.Consultations.support)
            .accessibilityValue("\(supportCount)")
            .sensoryFeedback(.impact(weight: .light), trigger: supported)

            Button(action: reply) {
                HStack(spacing: 6) {
                    Image(systemName: "bubble.left")
                    if replies > 0 { Text("\(replies)") }
                }
                .actionCell()
            }
            .accessibilityLabel(L10n.Consultations.responses(count: replies))

            Spacer(minLength: 0)

            ShareLink(item: shareURL(slug), subject: Text(title)) {
                Image(systemName: "square.and.arrow.up").actionCell()
            }
            .accessibilityLabel(L10n.Common.share)

            if let more {
                Button(action: more) { Image(systemName: "ellipsis").actionCell() }
                    .accessibilityLabel(L10n.SafetyUi.menuLabel)
            }
        }
        .font(.system(size: 16, weight: .regular))
        .foregroundStyle(Color.ink3)
        .buttonStyle(Pressable(scale: 0.9))
        .animation(reduceMotion ? nil : Motion.quick, value: supportCount)
    }
}

private extension View {
    func actionCell() -> some View {
        self.type(.callout, .ink3).frame(minWidth: 44, minHeight: 44).contentShape(Rectangle())
    }
}
