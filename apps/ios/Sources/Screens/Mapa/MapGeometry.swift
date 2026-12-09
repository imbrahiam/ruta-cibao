import CoreLocation

/// A mark on the map: its place, its name, its glyph and the tone of its kind.
struct MapPin: Equatable {
    let key: String
    let latitude: Double
    let longitude: Double
    let title: String
    let symbol: String
    let tone: PinTone
    /// A road notice: drawn as its traffic sign instead of a balloon.
    var sign: TrafficSignKind?
    /// What picking it selects, when that is another pin's key (a closure's end markers pick
    /// the notice itself).
    var selects: String?
    /// Keeps its full tone while something else is selected (a route's own stops).
    var prominent = false
}

/// A stroke on the map: a reported stretch, an eco route, the way you were given.
struct MapLine: Equatable {
    let id: String
    let path: [GeoPoint]
    let color: String
    let width: Double
    /// Gaps along the line (a road closure's white dashes), in points.
    var dash: [Double] = []
    /// A white edge under the line so it reads over any street.
    var casing = false
    /// Drawn as a barrier: a dark edge, white, and red bars this many metres long along it.
    var stripeMetres: Double?
    /// Drawn as water over the road: a wide translucent band, a deep channel, and a white wave
    /// riding along it this many metres from crest to crest.
    var waveMetres: Double?
}

struct GeoPoint: Hashable {
    let latitude: Double
    let longitude: Double

    init(_ coordinate: CLLocationCoordinate2D) {
        latitude = coordinate.latitude
        longitude = coordinate.longitude
    }

    var coordinate: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: latitude, longitude: longitude) }
}

/// Where the screen wants the map to look. A new `id` is a new request; the map stays where the
/// person left it otherwise.
struct CameraRequest: Equatable {
    enum Move: Equatable {
        case region(center: GeoPoint, latitudeSpan: Double, longitudeSpan: Double)
        case user
    }

    var id = 0
    var move: Move
    var animated = false
}

/// What the map shows, in degrees.
struct Viewport: Equatable {
    let west: Double, south: Double, east: Double, north: Double
    var latitudeSpan: Double { north - south }
}
