import CoreLocation
import MapKit
import RutaKit
import SwiftUI

/// A stop along an eco route: where it starts, the places it passes, and where it ends.
///
/// The API gives a route its path but no named stops, so the stops are the route's own start and
/// end plus the app's places that lie on the way (within `reach` of the path), in the order the
/// walk reaches them.
struct TrailStop: Identifiable, Equatable {
    enum Kind: Equatable { case start, place, end }

    let id: String
    let kind: Kind
    let name: String
    let coordinate: CLLocationCoordinate2D
    /// Metres along the path from the start.
    let along: CLLocationDistance
    var symbol: String = "mappin"
    var tint: Color = PinTone.trail.color
    var placeId: String?

    static func == (a: TrailStop, b: TrailStop) -> Bool { a.id == b.id && a.along == b.along }
}

enum TrailStops {
    /// How far off the path a place may stand and still count as a stop.
    static let reach: CLLocationDistance = 160
    /// Two stops closer than this along the path are one stop: the nearer to the path stays.
    static let spacing: CLLocationDistance = 200
    /// A place this close to the start or the end along the path names that end instead.
    static let ends: CLLocationDistance = 150
    /// The kinds of place a walker stops at. Banks, offices and workshops on the way are not stops.
    static let stopKinds: Set<String> = ["comedor", "colmado", "cultura", "hospedaje", "parque", "farmacia", "salud"]

    static func of(_ route: EcoRoute, places: [MapPlace]) -> [TrailStop] {
        let path = route.coordinates
        guard let first = path.first, let last = path.last, path.count > 1 else { return [] }
        let total = TrailPath(path).length
        var stops = [TrailStop(id: "start-" + route.id, kind: .start, name: L10n.Routes.start, coordinate: first, along: 0, symbol: "flag.fill")]
        let line = TrailPath(path)
        let near = places.compactMap { place -> (stop: TrailStop, offset: CLLocationDistance)? in
            guard stopKinds.contains(place.categoryId) else { return nil }
            let point = line.project(place.coordinate)
            guard point.offset <= reach, point.along > 40, point.along < total - 40 else { return nil }
            return (TrailStop(id: "place-" + place.id, kind: .place, name: place.name, coordinate: place.coordinate, along: point.along,
                              symbol: Glyph.symbol(place.icon, filled: true), tint: place.tint, placeId: place.id), point.offset)
        }
        // Nearest to the path first, then each keeps its stretch of the walk to itself.
        var kept: [TrailStop] = []
        for candidate in near.sorted(by: { $0.offset < $1.offset }) where !kept.contains(where: { abs($0.along - candidate.stop.along) < spacing }) {
            kept.append(candidate.stop)
        }
        // A place right at either end is that end: the trail starts at the shop, ends at the dam.
        var end = TrailStop(id: "end-" + route.id, kind: .end, name: L10n.Routes.end, coordinate: last, along: total, symbol: "flag.checkered")
        if let index = kept.firstIndex(where: { $0.along < ends }) {
            let place = kept.remove(at: index)
            stops[0] = TrailStop(id: stops[0].id, kind: .start, name: place.name, coordinate: first, along: 0, symbol: "flag.fill", placeId: place.placeId)
        }
        if let index = kept.firstIndex(where: { total - $0.along < ends }) {
            let place = kept.remove(at: index)
            end = TrailStop(id: end.id, kind: .end, name: place.name, coordinate: last, along: total, symbol: "flag.checkered", placeId: place.placeId)
        }
        stops += kept.sorted { $0.along < $1.along }
        stops.append(end)
        return stops
    }
}

/// A walking path as segments, for distances along it and the nearest point to a position.
struct TrailPath {
    let points: [CLLocationCoordinate2D]
    /// Cumulative metres at each point.
    let cumulative: [CLLocationDistance]

    init(_ points: [CLLocationCoordinate2D]) {
        self.points = points
        var sums: [CLLocationDistance] = [0]
        for index in points.indices.dropFirst() {
            sums.append(sums[index - 1] + Self.metres(points[index - 1], points[index]))
        }
        cumulative = sums
    }

    var length: CLLocationDistance { cumulative.last ?? 0 }

    /// Where `point` falls on the path: metres from the start, and how far off the path it is.
    func project(_ point: CLLocationCoordinate2D) -> (along: CLLocationDistance, offset: CLLocationDistance) {
        guard points.count > 1 else { return (0, points.first.map { Self.metres($0, point) } ?? .infinity) }
        var best: (along: CLLocationDistance, offset: CLLocationDistance) = (0, .infinity)
        // Flat-earth projection is plenty over a few kilometres.
        let scale = cos(point.latitude * .pi / 180) * 111_320
        for index in points.indices.dropLast() {
            let a = points[index], b = points[index + 1]
            let ax = (a.longitude - point.longitude) * scale, ay = (a.latitude - point.latitude) * 110_540
            let bx = (b.longitude - point.longitude) * scale, by = (b.latitude - point.latitude) * 110_540
            let dx = bx - ax, dy = by - ay
            let lengthSquared = dx * dx + dy * dy
            let t = lengthSquared > 0 ? min(max(-(ax * dx + ay * dy) / lengthSquared, 0), 1) : 0
            let px = ax + t * dx, py = ay + t * dy
            let offset = (px * px + py * py).squareRoot()
            if offset < best.offset {
                best = (cumulative[index] + t * (cumulative[index + 1] - cumulative[index]), offset)
            }
        }
        return best
    }

    /// The path cut into pieces of `length` metres; every other piece, starting with the first.
    /// A closure's red bars are these, drawn solid, so they keep their size when the map tilts.
    func alternate(every length: CLLocationDistance) -> [[CLLocationCoordinate2D]] {
        guard points.count > 1, length > 0 else { return [] }
        var pieces: [[CLLocationCoordinate2D]] = []
        var from: CLLocationDistance = 0
        while from < self.length {
            let to = min(from + length, self.length)
            pieces.append(slice(from, to))
            from += length * 2
        }
        return pieces
    }

    /// The path as a wave that rides along it: offset to either side by `amplitude` metres,
    /// one full swing every `wavelength` metres. Water on a flooded street.
    func wave(amplitude: CLLocationDistance, wavelength: CLLocationDistance) -> [CLLocationCoordinate2D] {
        guard points.count > 1, wavelength > 0, length > 0 else { return points }
        let step = wavelength / 12
        var out: [CLLocationCoordinate2D] = []
        var along: CLLocationDistance = 0
        while along <= length {
            let here = point(at: along)
            let ahead = point(at: min(along + step, length))
            let behind = point(at: max(along - step, 0))
            // The direction of travel in metres, turned a quarter to find "sideways".
            let metresPerLon = 111_320 * cos(here.latitude * .pi / 180)
            let dx = (ahead.longitude - behind.longitude) * metresPerLon
            let dy = (ahead.latitude - behind.latitude) * 111_320
            let norm = max(hypot(dx, dy), 0.0001)
            let side = amplitude * sin(along / wavelength * 2 * .pi)
            out.append(CLLocationCoordinate2D(
                latitude: here.latitude + (dx / norm) * side / 111_320,
                longitude: here.longitude - (dy / norm) * side / metresPerLon
            ))
            along += step
        }
        return out
    }

    private func point(at distance: CLLocationDistance) -> CLLocationCoordinate2D {
        guard let index = cumulative.lastIndex(where: { $0 <= distance }), index < points.count - 1 else { return points.last ?? CLLocationCoordinate2D() }
        let span = cumulative[index + 1] - cumulative[index]
        let t = span > 0 ? (distance - cumulative[index]) / span : 0
        let a = points[index], b = points[index + 1]
        return CLLocationCoordinate2D(latitude: a.latitude + (b.latitude - a.latitude) * t, longitude: a.longitude + (b.longitude - a.longitude) * t)
    }

    private func slice(_ from: CLLocationDistance, _ to: CLLocationDistance) -> [CLLocationCoordinate2D] {
        var piece = [point(at: from)]
        for index in points.indices where cumulative[index] > from && cumulative[index] < to { piece.append(points[index]) }
        piece.append(point(at: to))
        return piece
    }

    static func metres(_ a: CLLocationCoordinate2D, _ b: CLLocationCoordinate2D) -> CLLocationDistance {
        CLLocation(latitude: a.latitude, longitude: a.longitude).distance(from: CLLocation(latitude: b.latitude, longitude: b.longitude))
    }
}

/// A route's service by its name (the list reaches Swift as Kotlin enum objects).
enum RouteService {
    static func symbol(_ name: String) -> String {
        switch name.lowercased() {
        case "water": "drop"
        case "food": "fork.knife"
        case "lodging": "bed.double"
        case "guide": "figure.hiking"
        case "parking": "parkingsign"
        default: "figure.stand"
        }
    }

    static func label(_ name: String) -> String {
        switch name.lowercased() {
        case "water": L10n.Routes.Service.water
        case "food": L10n.Routes.Service.food
        case "lodging": L10n.Routes.Service.lodging
        case "guide": L10n.Routes.Service.guide
        case "parking": L10n.Routes.Service.parking
        default: L10n.Routes.Service.restrooms
        }
    }
}

/// An eco route on its own page: the whole trail on a map with its numbered stops, the facts,
/// every stop in order, and the walk's start.
struct RoutePage: View {
    let route: EcoRoute
    let stops: [TrailStop]
    let openPlace: (String) -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                TrailMap(route: route, stops: stops)
                    .frame(height: 260)
                    .clipShape(RoundedRectangle(cornerRadius: Metrics.radiusCard, style: .continuous))
                VStack(alignment: .leading, spacing: 4) {
                    Text(route.name).type(.title)
                    Facts([Fact(route.categoryName), .town(route.municipalityName)]).type(.callout, .ink3)
                }
                if let start = route.start {
                    ExternalDirectionsButton(title: L10n.Routes.toStart, name: route.name, coordinate: start)
                }
                HStack {
                    Text(L10n.Routes.stops).type(.heading)
                    Spacer()
                    if stops.count > 2 { Text(L10n.Routes.stopsCount(count: stops.count - 2)).type(.callout, .ink3) }
                }
                .padding(.top, 4)
                StopTimeline(stops: stops, open: { stop in if let id = stop.placeId { dismiss(); openPlace(id) } })
            }
            .padding(.horizontal, Metrics.gutter)
            .padding(.top, 8)
            .padding(.bottom, 28)
            .readable()
        }
        .safeAreaInset(edge: .top, spacing: 0) { SheetBar(title: L10n.Routes.seeRoute) { dismiss() } }
        .paperBackground()
        .presentationCornerRadius(Metrics.radiusPanel)
    }
}

/// A still map of a whole trail: its line in the trail green, a numbered disc for each stop.
struct TrailMap: View {
    let route: EcoRoute
    let stops: [TrailStop]

    var body: some View {
        Map(initialPosition: .rect(Self.rect(route.coordinates)), interactionModes: [.pan, .zoom]) {
            MapPolyline(coordinates: route.coordinates)
                .stroke(PinTone.trail.color, style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
            ForEach(Array(stops.enumerated()), id: \.element.id) { index, stop in
                Annotation(stop.name, coordinate: stop.coordinate, anchor: .center) {
                    StopDisc(index: index, stop: stop)
                }
                .annotationTitles(.hidden)
            }
        }
        .mapStyle(.standard(elevation: .realistic, emphasis: .muted, pointsOfInterest: .excludingAll))
        .tint(.blue)
    }

    static func rect(_ points: [CLLocationCoordinate2D]) -> MKMapRect {
        let rect = points.map { MKMapRect(origin: MKMapPoint($0), size: MKMapSize(width: 0, height: 0)) }.reduce(MKMapRect.null) { $0.union($1) }
        return rect.insetBy(dx: -rect.width * 0.18 - 300, dy: -rect.height * 0.18 - 300)
    }
}

/// A stop on a map: the trail's green disc with its number, or a flag at either end.
struct StopDisc: View {
    let index: Int
    let stop: TrailStop

    var body: some View {
        ZStack {
            Circle().fill(stop.kind == .place ? Color.paper : PinTone.trail.color)
            Circle().strokeBorder(stop.kind == .place ? PinTone.trail.color : Color.paper, lineWidth: 2.5)
            if stop.kind == .place {
                Text("\(index)").font(.system(size: 12, weight: .bold).monospacedDigit()).foregroundStyle(PinTone.trail.color)
            } else {
                Image(systemName: stop.symbol).font(.system(size: 13, weight: .semibold)).foregroundStyle(Color.onInk)
            }
        }
        .frame(width: 26, height: 26)
        .shadow(color: .black.opacity(0.2), radius: 2, y: 1)
        .accessibilityLabel(stop.name)
    }
}

/// The trail's stops as a timeline: a numbered disc for each, joined by a line, with how far
/// into the walk it comes.
struct StopTimeline: View {
    let stops: [TrailStop]
    var open: ((TrailStop) -> Void)?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(stops.enumerated()), id: \.element.id) { index, stop in
                let opens = open != nil && stop.placeId != nil
                Button { if opens { open?(stop) } } label: {
                    HStack(alignment: .top, spacing: 14) {
                        VStack(spacing: 0) {
                            ZStack {
                                Circle().fill(stop.kind != .place ? PinTone.trail.color : Color.paper).frame(width: 30, height: 30)
                                Circle().strokeBorder(PinTone.trail.color, lineWidth: 1.5).frame(width: 30, height: 30)
                                if stop.kind == .place {
                                    Text("\(index)").font(.system(size: 13, weight: .semibold).monospacedDigit()).foregroundStyle(PinTone.trail.color)
                                } else {
                                    Image(systemName: stop.symbol).font(.system(size: 15, weight: .semibold)).foregroundStyle(Color.onInk)
                                }
                            }
                            if index < stops.count - 1 {
                                Rectangle().fill(Color.paper3).frame(width: 2).frame(minHeight: 26, maxHeight: .infinity)
                            }
                        }
                        VStack(alignment: .leading, spacing: 2) {
                            Text(stop.name).type(.bodyStrong).lineLimit(2).multilineTextAlignment(.leading)
                            // The start is where the distances count from: it needs no line of its own.
                            if stop.kind != .start {
                                Text(L10n.Routes.fromStart(distance: stop.along.formattedDistance)).type(.callout, .ink3)
                            } else if stop.name != L10n.Routes.start {
                                Text(L10n.Routes.start).type(.callout, .ink3)
                            }
                        }
                        .padding(.top, 4)
                        .padding(.bottom, index < stops.count - 1 ? 14 : 0)
                        Spacer(minLength: 0)
                        if opens {
                            Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(Color.ink3)
                                .padding(.top, 8)
                        }
                    }
                    .contentShape(Rectangle())
                }
                // Ends that open nothing stay at full strength, never greyed like a disabled row.
                .buttonStyle(.plain)
                .allowsHitTesting(opens)
                .accessibilityElement(children: .combine)
            }
        }
    }
}

private extension CLLocationDistance {
    var formattedDistance: String {
        if self < 1000 { return L10n.Directions.distanceMeters(distance: String(Int((self / 10).rounded() * 10))) }
        return L10n.Directions.distanceKilometers(distance: (self / 1000).formatted(.number.precision(.fractionLength(1))))
    }
}
