import RutaKit
import SwiftUI

/// The province to browse without the map: a shortcut per kind of place, the eco routes, and
/// shelves of cards for what you would go out for. Every card opens its place on the map.
struct DiscoverScreen: View {
    var body: some View {
        Host(make: { $0.discover() }, flow: { $0.state }) { model in
            DiscoverBody(model: model)
        }
    }
}

private struct CategoryRoute: Hashable {
    let id: String
}

private struct DiscoverBody: View {
    let model: Screen<DiscoverViewModel, DiscoverUiState>
    @Environment(DeepLinks.self) private var links
    @Environment(AppChrome.self) private var chrome: AppChrome?
    @State private var path: [CategoryRoute] = []

    private var state: DiscoverUiState { model.state }

    var body: some View {
        NavigationStack(path: $path) {
            content
                .rootHeader(L10n.Discover.title) {
                    HeaderFilters {
                        Chip(title: L10n.Discover.all, selected: state.municipalityId == nil, onBrand: true) { model.vm.selectMunicipality(id: nil) }
                        ForEach(state.municipalities, id: \.id) { town in
                            Chip(title: town.name, selected: state.municipalityId == town.id, onBrand: true) { model.vm.selectMunicipality(id: town.id) }
                        }
                    }
                }
                .paperBackground()
                .navigationDestination(for: CategoryRoute.self) { route in
                    if let category = state.categories.first(where: { $0.id == route.id }) {
                        CategoryPage(model: model, category: category, open: open)
                    }
                }
        }
    }

    @ViewBuilder private var content: some View {
        if state.loading && state.shelves.isEmpty && state.routes.isEmpty {
            DiscoverSkeleton()
        } else if let error = state.error, state.shelves.isEmpty {
            StateView(error: error) { model.vm.refresh() }
                .toolbarVisibility(error == .offline ? .hidden : .automatic, for: .tabBar)
        } else if state.isEmpty {
            StateView(symbol: "square.grid.2x2", title: L10n.Discover.empty, message: L10n.Discover.emptyBody, actionTitle: nil, action: nil)
        } else {
            ScrollView {
                VStack(alignment: .leading, spacing: 30) {
                    if !state.categories.isEmpty { categories.rise(0) }
                    if !state.routes.isEmpty { routes.rise(1) }
                    ForEach(Array(state.shelves.enumerated()), id: \.element.id) { index, shelf in
                        ShelfView(shelf: shelf, open: open).rise(min(index + 2, 5))
                    }
                }
                .padding(.top, 18)
                .padding(.bottom, 32)
            }
            .refreshable { model.vm.refresh() }
        }
    }

    private func open(_ place: DiscoverPlace) {
        path.removeAll()
        chrome?.tab = .map
        links.go(.place(slug: place.slug))
    }

    private func openRoute(_ route: RoutesBrowseOutput.Item) {
        path.removeAll()
        chrome?.tab = .map
        links.go(.route(id: route.id))
    }

    // MARK: Shortcuts

    private var categories: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle(title: L10n.Discover.categories)
            ScrollView(.horizontal) {
                HStack(alignment: .top, spacing: 6) {
                    ForEach(state.categories, id: \.id) { category in
                        Button { path.append(CategoryRoute(id: category.id)) } label: {
                            CategoryTile(name: category.name, icon: category.icon, color: category.color)
                        }
                        .buttonStyle(Pressable())
                    }
                }
                .padding(.horizontal, Metrics.gutter)
            }
            .scrollIndicators(.hidden)
        }
    }

    // MARK: Routes

    private var routes: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle(title: L10n.Discover.routes, symbol: "figure.hiking", model: .adventure, subtitle: L10n.Discover.routesBody)
            ScrollView(.horizontal) {
                HStack(spacing: 12) {
                    ForEach(state.routes, id: \.id) { route in
                        Button { openRoute(route) } label: { RouteCard(route: route) }
                            .buttonStyle(Pressable(scale: 0.98))
                    }
                }
                .padding(.horizontal, Metrics.gutter)
                .padding(.top, 6)
                .padding(.bottom, 18)
                .scrollTargetLayout()
            }
            .scrollTargetBehavior(.viewAligned)
            .modifier(CardShelfEdges())
            .padding(.top, -6)
            .padding(.bottom, -18)
        }
    }
}

private struct DiscoverSkeleton: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 30) {
                VStack(alignment: .leading, spacing: 12) {
                    SectionTitle(title: L10n.Discover.categories)
                    row(spacing: 6) {
                        ForEach(0..<6) { _ in
                            VStack(spacing: 7) {
                                Circle().frame(width: CategoryTile.iconSize, height: CategoryTile.iconSize)
                                SkeletonLine(50, lineHeight: 15, barHeight: 9, relativeTo: .caption)
                                    .frame(height: CategoryTile.labelHeight, alignment: .top)
                            }
                            .frame(width: CategoryTile.width)
                        }
                    }
                }
                VStack(alignment: .leading, spacing: 12) {
                    SectionTitle(title: L10n.Discover.routes, symbol: "figure.hiking", model: .adventure, subtitle: L10n.Discover.routesBody)
                    row(fades: true) {
                        ForEach(0..<2) { _ in
                            RoundedRectangle(cornerRadius: RouteCard.radius, style: .continuous)
                                .frame(width: RouteCard.width, height: RouteCard.height)
                                .overlay(alignment: .bottomLeading) {
                                    VStack(alignment: .leading, spacing: 5) {
                                        SkeletonLine(164, lineHeight: 20, barHeight: 13, relativeTo: .headline)
                                        SkeletonLine(142, lineHeight: 16, barHeight: 10, relativeTo: .caption)
                                        SkeletonLine(96, lineHeight: 16, barHeight: 10, relativeTo: .caption)
                                    }
                                    .foregroundStyle(Color.paper2)
                                    .padding(16)
                                }
                        }
                    }
                }
                VStack(alignment: .leading, spacing: 12) {
                    SectionTitle(title: L10n.Discover.todo, symbol: "sparkles")
                    row(fades: true) {
                        ForEach(0..<2) { _ in
                            RoundedRectangle(cornerRadius: DiscoverCard.radius, style: .continuous)
                                .frame(width: DiscoverCard.width, height: DiscoverCard.height)
                                .overlay(alignment: .bottomLeading) {
                                    VStack(alignment: .leading, spacing: 5) {
                                        SkeletonLine(160, lineHeight: 20, barHeight: 13, relativeTo: .headline)
                                        SkeletonLine(94, lineHeight: 16, barHeight: 10, relativeTo: .caption)
                                        SkeletonLine(82, lineHeight: 16, barHeight: 10, relativeTo: .caption)
                                    }
                                    .foregroundStyle(Color.paper2)
                                    .padding(16)
                                }
                        }
                    }
                }
            }
            .padding(.top, 18)
            .padding(.bottom, 32)
        }
    }

    private func row<Content: View>(spacing: CGFloat = 12, fades: Bool = false, @ViewBuilder content: () -> Content) -> some View {
        let placeholders = content()
        return ScrollView(.horizontal) {
            Skeleton {
                HStack(alignment: .top, spacing: spacing) { placeholders }
                    .padding(.horizontal, Metrics.gutter)
            }
        }
        .scrollIndicators(.hidden)
        .scrollDisabled(true)
        .modifier(CardShelfEdges(enabled: fades))
    }
}

// MARK: - Pieces

/// A section's title: its glyph in the brand's ink, the title, and a line on what is in it.
private struct SectionTitle: View {
    let title: String
    var symbol: String?
    var model: PlaceModel?
    var subtitle: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack(spacing: 8) {
                if let symbol {
                    CategoryArtwork(model: model, symbol: symbol, size: 26, tone: model == nil ? PinTone.ochre.color : nil)
                }
                Text(title).type(.title).accessibilityAddTraits(.isHeader)
            }
            if let subtitle { Text(subtitle).type(.callout, .ink3) }
        }
        .padding(.horizontal, Metrics.gutter)
    }
}

/// A kind of place: its glyph on a soft wash of its own colour, and its name.
private struct CategoryTile: View {
    static let width: CGFloat = 80
    static let iconSize: CGFloat = 58
    static let labelHeight: CGFloat = 30

    let name: String
    let icon: String
    let color: String

    var body: some View {
        let tone = PinTone.of(hex: color).color
        VStack(spacing: 7) {
            CategoryArtwork(icon: icon, size: Self.iconSize, tone: tone)
            Text(name)
                .font(.system(size: 12.5, weight: .medium))
                .foregroundStyle(Color.ink)
                .multilineTextAlignment(.center)
                .lineLimit(2)
                .frame(width: 76, height: Self.labelHeight, alignment: .top)
        }
        .frame(width: Self.width)
        .accessibilityElement(children: .combine)
    }
}

private extension ShelfId {
    var title: String {
        switch self {
        case .todo: L10n.Discover.todo
        case .eat: L10n.Discover.eat
        case .shop: L10n.Discover.shop
        case .stay: L10n.Discover.stay
        case .services: L10n.Discover.services
        }
    }

    var symbol: String {
        switch self {
        case .todo: "sparkles"
        case .eat: "fork.knife"
        case .shop: "basket.fill"
        case .stay: "bed.double.fill"
        case .services: "wrench.and.screwdriver.fill"
        }
    }

    var artwork: PlaceModel? {
        switch self {
        case .todo: nil
        case .eat: .food
        case .shop: .market
        case .stay: .lodging
        case .services: .repair
        }
    }
}

private struct ShelfView: View {
    let shelf: Shelf
    let open: (DiscoverPlace) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle(title: shelf.id.title, symbol: shelf.id.symbol, model: shelf.id.artwork)
            ScrollView(.horizontal) {
                HStack(alignment: .top, spacing: 12) {
                    ForEach(shelf.places, id: \.id) { place in
                        Button { open(place) } label: { DiscoverCard(place: place) }
                            .buttonStyle(Pressable(scale: 0.98))
                    }
                }
                .padding(.horizontal, Metrics.gutter)
                .padding(.top, 6)
                .padding(.bottom, 18)
                .scrollTargetLayout()
            }
            .scrollTargetBehavior(.viewAligned)
            .modifier(CardShelfEdges())
            .padding(.top, -6)
            .padding(.bottom, -18)
        }
    }
}

private struct CardShelfEdges: ViewModifier {
    var enabled = true

    private struct HiddenEdges: Equatable {
        var leading = false
        var trailing = false
    }

    @State private var edges = HiddenEdges()

    func body(content: Content) -> some View {
        content
            .scrollIndicators(.hidden)
            .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
            .onScrollGeometryChange(for: HiddenEdges.self) { geometry in
                HiddenEdges(
                    leading: geometry.visibleRect.minX > 1,
                    trailing: geometry.visibleRect.maxX < geometry.contentSize.width - 1
                )
            } action: { _, value in
                edges = value
            }
            .edgeFade(leading: enabled && edges.leading, trailing: enabled && edges.trailing)
    }
}

/// Place photos take precedence over labeled category references in discovery cards.
private struct PlacePicture: View {
    let place: DiscoverPlace
    /// Framed full-bleed cards get a deep tonal backdrop when photo-less so white text reads crisply.
    var framed = false

    private static let referenceCategories: Set<String> = ["comedor", "bar", "hospedaje", "colmado", "farmacia"]

    var body: some View {
        backdrop
            .accessibilityHidden(true)
            .overlay {
                if let image = place.imageUrl, let url = URL(string: image) {
                    AsyncImage(url: url) { phase in
                        switch phase {
                        case .success(let picture):
                            picture.resizable().scaledToFill().accessibilityHidden(true)
                        case .failure: referencePicture
                        case .empty: Skeleton { Rectangle() }.accessibilityHidden(true)
                        @unknown default: EmptyView()
                        }
                    }
                } else {
                    referencePicture
                }
            }
            .clipped()
    }

    @ViewBuilder private var referencePicture: some View {
        if Self.referenceCategories.contains(place.categoryId),
           let url = AppConfig.url("/media/categories/\(place.categoryId).webp") {
            AsyncImage(url: url) { phase in
                if let picture = phase.image {
                    Color.clear
                        .overlay { picture.resizable().scaledToFill().accessibilityHidden(true) }
                        .clipped()
                        .overlay(alignment: framed ? .topLeading : .bottomLeading) {
                            Text(L10n.Discover.referenceImage)
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(.white)
                                .multilineTextAlignment(.leading)
                                .padding(.horizontal, framed ? 7 : 4)
                                .padding(.vertical, 3)
                                .background(.black.opacity(0.76), in: RoundedRectangle(cornerRadius: 5))
                                .padding(framed ? 10 : 4)
                        }
                }
            }
        }
    }

    private var backdrop: some View {
        let tone = PinTone.of(hex: place.categoryColor).color
        return ZStack {
            if framed {
                LinearGradient(
                    colors: [tone.mix(with: .white, by: 0.08), tone.mix(with: .black, by: 0.34)],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                )
                RadialGradient(
                    colors: [Color.white.opacity(0.22), .clear],
                    center: UnitPoint(x: 0.5, y: 0.34),
                    startRadius: 4,
                    endRadius: 96
                )
                Image(systemName: Glyph.symbol(place.categoryIcon, filled: true))
                    .font(.system(size: 40, weight: .medium))
                    .foregroundStyle(Color.white.opacity(0.9))
                    .offset(y: -26)
            } else {
                tone.opacity(0.14)
                Image(systemName: Glyph.symbol(place.categoryIcon, filled: true))
                    .font(.system(size: 28, weight: .medium))
                    .foregroundStyle(tone.opacity(0.82))
            }
        }
    }
}

/// The category and its glyph beside the place details (used in list rows).
private struct KindChip: View {
    let place: DiscoverPlace

    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: Glyph.symbol(place.categoryIcon, filled: true))
                .font(.system(size: 11.5, weight: .semibold))
                .foregroundStyle(PinTone.of(hex: place.categoryColor).color)
            Text(place.categoryName).font(.system(size: 12.5, weight: .semibold)).foregroundStyle(Color.ink2).lineLimit(1)
        }
    }
}

/// An editorial place card: full-bleed photo with progressive bottom blur and scrim so the
/// place's name, inline category, and municipality sit cleanly inside the frame.
private struct DiscoverCard: View {
    static let width: CGFloat = 238
    static let height: CGFloat = 244
    static let radius: CGFloat = 22

    let place: DiscoverPlace
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        let tone = PinTone.of(hex: place.categoryColor).color
        ZStack(alignment: .bottomLeading) {
            PlacePicture(place: place, framed: true)
                .frame(width: Self.width, height: Self.height)
            MediaCaptionScrim(blurStart: 0.42, scrimStart: 0.28, peakOpacity: 0.86)
            VStack(alignment: .leading, spacing: 4) {
                Text(place.name)
                    .font(.system(size: 17.5, weight: .semibold))
                    .tracking(-0.25)
                    .foregroundStyle(.white)
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
                HStack(spacing: 5) {
                    Image(systemName: Glyph.symbol(place.categoryIcon, filled: true))
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundStyle(tone.mix(with: .white, by: 0.45))
                    Text(place.categoryName)
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(.white.opacity(0.92))
                        .lineLimit(1)
                }
                HStack(spacing: 4) {
                    Image(systemName: Glyph.location)
                        .font(.system(size: 11, weight: .medium))
                    Text(place.municipalityName)
                        .font(.system(size: 12.5, weight: .medium))
                        .lineLimit(1)
                }
                .foregroundStyle(.white.opacity(0.76))
                .padding(.top, 1)
            }
            .padding(16)
        }
        .frame(width: Self.width, height: Self.height)
        .clipShape(RoundedRectangle(cornerRadius: Self.radius, style: .continuous))
        .overlay(MediaCardRim(radius: Self.radius))
        .shadow(color: colorScheme == .light ? Color.black.opacity(0.07) : .clear, radius: 10, y: 4)
        .accessibilityElement(children: .combine)
    }
}

private extension RoutesBrowseOutput.Item {
    var difficultyTitle: String {
        switch difficulty {
        case .easy: L10n.Discover.Difficulty.easy
        case .moderate: L10n.Discover.Difficulty.moderate
        case .hard: L10n.Discover.Difficulty.hard
        }
    }

    var difficultyTint: Color {
        switch difficulty {
        case .easy: Color.success
        case .moderate: Color.adaptive(light: 0xB87503, dark: 0xE6A73C)
        case .hard: Color.adaptive(light: 0xC05532, dark: 0xE88263)
        }
    }
}

private struct RouteCard: View {
    static let width: CGFloat = 260
    static let traceHeight: CGFloat = 92
    static let height: CGFloat = 206
    static let radius: CGFloat = 16
    let route: RoutesBrowseOutput.Item

    var body: some View {
        let trail = BadgeColors(PinTone.trail.color, dark: scheme == .dark)
        VStack(alignment: .leading, spacing: 0) {
            RouteTrace(points: route.path.map { CGPoint(x: $0.lng, y: $0.lat) }, color: trail.ink)
                .padding(.horizontal, 22)
                .padding(.vertical, 16)
                .frame(maxWidth: .infinity)
                .frame(height: Self.traceHeight)
                .background(trail.wash)
            VStack(alignment: .leading, spacing: 6) {
                Text(route.name).type(.heading).multilineTextAlignment(.leading).lineLimit(2)
                Facts([
                    Fact(route.difficultyTitle, symbol: "chart.bar.fill"),
                    .time(L10n.Discover.minutes(minutes: "\(Int(route.durationMinutes))")),
                    Fact(L10n.Discover.km(km: (route.distanceMeters / 1000).formatted(.number.precision(.fractionLength(1)))), symbol: "ruler"),
                ])
                .type(.caption, .ink2).lineLimit(1)
                Facts([.town(route.municipalityName)]).type(.caption, .ink3).lineLimit(1)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            .frame(maxHeight: .infinity, alignment: .topLeading)
        }
        .frame(width: Self.width, height: Self.height, alignment: .topLeading)
        .background(Color.card)
        .clipShape(RoundedRectangle(cornerRadius: Self.radius, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Self.radius, style: .continuous).strokeBorder(Color.line))
        .accessibilityElement(children: .combine)
    }

    @Environment(\.colorScheme) private var scheme
}

/// A route's own shape, drawn small: the line it follows on the map fitted to the frame, a ring
/// where it starts and a filled mark where it ends.
private struct RouteTrace: View {
    /// Longitude and latitude, as x and y.
    let points: [CGPoint]
    let color: Color

    var body: some View {
        Canvas { context, size in
            let line = Self.fit(points, in: CGRect(origin: .zero, size: size).insetBy(dx: 6, dy: 6))
            guard line.count > 1, let start = line.first, let end = line.last else { return }
            var path = Path()
            path.addLines(line)
            context.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
            let ring = Path(ellipseIn: CGRect(x: start.x - 4.5, y: start.y - 4.5, width: 9, height: 9))
            context.fill(ring, with: .color(.card))
            context.stroke(ring, with: .color(color), lineWidth: 2.5)
            context.fill(Path(ellipseIn: CGRect(x: end.x - 6, y: end.y - 6, width: 12, height: 12)), with: .color(color))
        }
        .accessibilityHidden(true)
    }

    /// The path scaled to fill the frame, keeping its proportions. A long path is thinned first;
    /// at this size a few dozen points draw the same line.
    static func fit(_ points: [CGPoint], in frame: CGRect) -> [CGPoint] {
        guard points.count > 1 else { return [] }
        let step = max(1, points.count / 160)
        var thin = stride(from: 0, to: points.count, by: step).map { points[$0] }
        if let last = points.last, thin.last != last { thin.append(last) }
        let xs = thin.map(\.x), ys = thin.map(\.y)
        guard let west = xs.min(), let east = xs.max(), let south = ys.min(), let north = ys.max() else { return [] }
        // A degree of longitude is shorter than one of latitude away from the equator.
        let squash = cos((south + north) / 2 * .pi / 180)
        let width = max((east - west) * squash, 1e-9), height = max(north - south, 1e-9)
        let scale = min(frame.width / width, frame.height / height)
        let left = frame.midX - width * scale / 2, top = frame.midY - height * scale / 2
        return thin.map { CGPoint(x: left + ($0.x - west) * squash * scale, y: top + (north - $0.y) * scale) }
    }
}

/// Every place of one kind, as a list of cards.
private struct CategoryPage: View {
    static let imageSize: CGFloat = 84

    let model: Screen<DiscoverViewModel, DiscoverUiState>
    let category: PlacesCategoriesItem
    let open: (DiscoverPlace) -> Void

    var body: some View {
        let places = model.state.category?.id == category.id ? model.state.categoryPlaces : nil
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 12) {
                if let places {
                    Text(L10n.Discover.count(count: places.count)).type(.callout, .ink3)
                    ForEach(places, id: \.id) { place in
                        Button { open(place) } label: {
                            HStack(spacing: 14) {
                                PlacePicture(place: place)
                                    .frame(width: Self.imageSize, height: Self.imageSize)
                                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                                            .strokeBorder(Color.ink.opacity(0.06), lineWidth: 0.75)
                                    )
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(place.name).type(.bodyStrong).lineLimit(2).multilineTextAlignment(.leading)
                                    KindChip(place: place)
                                    Label(place.municipalityName, systemImage: Glyph.location).type(.caption, .ink3)
                                }
                                Spacer(minLength: 0)
                                Image(systemName: "chevron.right").font(.system(size: 12, weight: .medium)).foregroundStyle(Color.ink4)
                            }
                            .padding(10)
                            .background(Color.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 20, style: .continuous)
                                    .strokeBorder(Color.line, lineWidth: 1)
                            )
                        }
                        .buttonStyle(Pressable(scale: 0.98))
                        .accessibilityHint(L10n.Discover.openMap)
                    }
                    if places.isEmpty {
                        StateView(symbol: Glyph.symbol(category.icon), model: PlaceModel(icon: category.icon), title: L10n.Discover.empty, message: L10n.Discover.emptyBody, actionTitle: nil, action: nil).frame(height: 300)
                    }
                } else if let error = model.state.categoryError {
                    StateView(error: error) { model.vm.openCategory(category: category) }.frame(minHeight: 240)
                } else {
                    Skeleton {
                        VStack(spacing: 12) {
                            ForEach(0..<4) { _ in
                                HStack(spacing: 14) {
                                    RoundedRectangle(cornerRadius: 14).frame(width: Self.imageSize, height: Self.imageSize)
                                    VStack(alignment: .leading, spacing: 4) {
                                        SkeletonLine(158)
                                        SkeletonLine(108, lineHeight: 16, barHeight: 10, relativeTo: .caption)
                                    }
                                    Spacer(minLength: 0)
                                    SkeletonLine(10, lineHeight: 14, barHeight: 8)
                                }
                                .padding(10)
                                .background(Color.paper2, in: RoundedRectangle(cornerRadius: Metrics.radiusCard))
                            }
                        }
                    }
                }
            }
            .padding(.horizontal, Metrics.gutter)
            .padding(.vertical, 16)
        }
        .paperBackground()
        .navigationTitle(category.name)
        .navigationBarTitleDisplayMode(.large)
        .onAppear { model.vm.openCategory(category: category) }
        .onDisappear { model.vm.closeCategory() }
    }
}
