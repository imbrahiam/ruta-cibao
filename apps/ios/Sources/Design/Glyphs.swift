import SwiftUI

/// Categories are database rows with a Lucide icon name and a hex colour. The app maps the
/// name to an SF Symbol; the colour is used only where colour carries meaning (map pins).
enum Glyph {
    /// "Where": an address, a location field, a town. A plain pin; `mappin.and.ellipse` draws a
    /// pin on a disc that reads as a joystick at small sizes on iOS 27.
    static let location = "mappin"

    /// Outline symbols, like the landing's thin icons. The map's pins ask for the filled ones.
    static func symbol(_ lucide: String, filled: Bool = false) -> String {
        let name = table[lucide] ?? "mappin"
        return filled || !name.hasSuffix(".fill") ? name : String(name.dropLast(5))
    }

    private static let table: [String: String] = [
        "utensils": "fork.knife",
        "coffee": "cup.and.saucer.fill",
        "bed-double": "bed.double.fill",
        "fuel": "fuelpump.fill",
        "car": "car.fill",
        "bus": "bus.fill",
        "bike": "bicycle",
        "route": "road.lanes",
        "footprints": "figure.hiking",
        "trees": "tree.fill",
        "wheat": "leaf.fill",
        "waves": "water.waves",
        "droplets": "drop.fill",
        "cloud-rain": "cloud.rain.fill",
        "graduation-cap": "graduationcap.fill",
        "building-2": "building.2.fill",
        "landmark": "building.columns.fill",
        "church": "building.columns.fill",
        "pill": "pills.fill",
        "cross": "cross.case.fill",
        "shopping-basket": "basket.fill",
        "lightbulb": "lightbulb.fill",
        "trash-2": "trash.fill",
        "wrench": "wrench.and.screwdriver.fill",
        "triangle-alert": "exclamationmark.triangle.fill",
        "flag": "flag.fill",
        "image": "photo.fill",
        "store": "storefront.fill",
        "trophy": "trophy.fill",
        "shield-alert": "exclamationmark.shield.fill",
        "messages-square": "bubble.left.and.bubble.right.fill",
        "octagon-x": "xmark.octagon.fill",
    ]
}

/// A kind of place, of route, of consultation or of staff work, whatever the database row that
/// names it. Each kind has one symbol and one tone, so it looks the same on a chip, in a list and
/// on a tile.
enum PlaceModel: String {
    case swimming, medical, school, civic, park, bus, sports, church, farm, market
    case food, lodging, pharmacy, fuel, buildings, repair, car, coffee, hiker, bike, flag, finishFlag, placeCheck
    /// Eco routes as a whole: a peak with a flag on top and a pine at its foot.
    case adventure
    /// A shop with a striped awning: stores, and a business's ownership.
    case store
    /// Kinds of work rather than of places, for the staff desk's sections.
    case camera, cone, chat, chart
    /// Places and businesses as a whole: a marker on a square of map.
    case places
    /// Consultation topics: drinking water, streets, rubbish, street lighting.
    case water, road, trash, bulb
    /// Corrections residents ask for on a place: its card, with a pencil on it.
    case correction

    init?(icon: String) {
        switch icon {
        // A drop is drinking water (a consultation topic), not a swimming spot.
        case "waves": self = .swimming
        case "cross": self = .medical
        case "graduation-cap": self = .school
        case "landmark": self = .civic
        case "trees": self = .park
        case "bus": self = .bus
        case "trophy": self = .sports
        case "church": self = .church
        case "wheat": self = .farm
        case "shopping-basket": self = .market
        case "droplets": self = .water
        case "route": self = .road
        case "trash-2": self = .trash
        case "lightbulb": self = .bulb
        case "store": self = .store
        case "utensils": self = .food
        case "bed-double": self = .lodging
        case "pill": self = .pharmacy
        case "fuel": self = .fuel
        case "building-2": self = .buildings
        case "wrench": self = .repair
        case "car": self = .car
        case "coffee": self = .coffee
        case "footprints": self = .hiker
        case "bike": self = .bike
        case "flag": self = .flag
        default: return nil
        }
    }

    /// The filled symbol that stands for this kind.
    var symbol: String {
        switch self {
        case .swimming: "figure.pool.swim"
        case .medical: "cross.case.fill"
        case .school: "graduationcap.fill"
        case .civic: "building.columns.fill"
        case .park: "tree.fill"
        case .bus: "bus.fill"
        case .sports: "trophy.fill"
        case .church: "cross.fill"
        case .farm: "leaf.fill"
        case .market: "basket.fill"
        case .food: "fork.knife"
        case .lodging: "bed.double.fill"
        case .pharmacy: "pills.fill"
        case .fuel: "fuelpump.fill"
        case .buildings: "building.2.fill"
        case .repair: "wrench.and.screwdriver.fill"
        case .car: "car.fill"
        case .coffee: "cup.and.saucer.fill"
        case .hiker: "figure.hiking"
        case .bike: "bicycle"
        case .flag: "flag.fill"
        case .finishFlag: "flag.checkered"
        case .placeCheck: "checkmark.seal.fill"
        case .adventure: "mountain.2.fill"
        case .store: "storefront.fill"
        case .camera: "camera.fill"
        case .cone: "cone.fill"
        case .chat: "bubble.left.and.bubble.right.fill"
        case .chart: "chart.bar.fill"
        case .places: "map.fill"
        case .water: "drop.fill"
        case .road: "road.lanes"
        case .trash: "trash.fill"
        case .bulb: "lightbulb.fill"
        case .correction: "square.and.pencil"
        }
    }

    /// Its tone when no category colour is at hand, from the map's own pin palette.
    var tone: PinTone {
        switch self {
        case .swimming, .water, .bus, .chat: .sky
        case .medical, .pharmacy, .food: .clay
        case .school, .lodging, .church, .chart: .plum
        case .park, .farm, .sports, .market: .moss
        case .hiker, .bike, .adventure, .flag, .placeCheck, .places: .trail
        case .fuel, .store, .coffee, .bulb, .cone: .ochre
        case .civic, .buildings, .repair, .car, .road, .trash, .camera, .correction, .finishFlag: .slate
        }
    }
}

/// A category colour as a badge's ink and its wash. The palette is tuned for paper; on a dark page
/// the ink lifts toward white and the wash deepens so the glyph still reads.
struct BadgeColors {
    let ink: Color
    let wash: Color

    init(_ tone: Color, dark: Bool) {
        ink = dark ? tone.mix(with: .white, by: 0.45) : tone
        wash = tone.opacity(dark ? 0.3 : 0.14)
    }
}

/// A kind's symbol in its own colour on a soft wash of that colour. An unknown kind (a category an
/// admin just added) draws the symbol it was given, on the same tile when it has a colour.
struct CategoryArtwork: View {
    let model: PlaceModel?
    let symbol: String
    let size: CGFloat
    /// The category's own colour from the admin panel, when the caller has it.
    var tone: Color?
    /// On the green header a wash of colour disappears; the tile is white there.
    var onBrand = false

    init(model: PlaceModel?, symbol: String, size: CGFloat, tone: Color? = nil, onBrand: Bool = false) {
        self.model = model
        self.symbol = symbol
        self.size = size
        self.tone = tone
        self.onBrand = onBrand
    }

    init(icon: String, size: CGFloat, tone: Color? = nil) {
        self.init(model: PlaceModel(icon: icon), symbol: Glyph.symbol(icon, filled: true), size: size, tone: tone)
    }

    @Environment(\.colorScheme) private var scheme

    var body: some View {
        Group {
            if model != nil || tone != nil {
                let colors = BadgeColors(tone ?? model?.tone.color ?? PinTone.slate.color, dark: scheme == .dark && !onBrand)
                Image(systemName: model?.symbol ?? symbol)
                    .symbolRenderingMode(.hierarchical)
                    .font(.system(size: size * 0.52, weight: .semibold))
                    .foregroundStyle(colors.ink)
                    .frame(width: size, height: size)
                    .background(
                        onBrand ? Color.white.opacity(0.94) : colors.wash,
                        in: RoundedRectangle(cornerRadius: size * 0.3, style: .continuous)
                    )
            } else {
                Image(systemName: symbol).font(.system(size: size * 0.82, weight: .medium))
                    .frame(width: size, height: size)
            }
        }
        .accessibilityHidden(true)
    }
}

extension Color {
    var markerTint: Color { mix(with: .white, by: 0.16) }

    /// `#RRGGBB` from the admin panel; nil when malformed.
    init?(hex: String) {
        var value = hex.trimmingCharacters(in: .whitespaces)
        if value.hasPrefix("#") { value.removeFirst() }
        guard value.count == 6, let rgb = UInt32(value, radix: 16) else { return nil }
        self.init(red: Double((rgb >> 16) & 0xFF) / 255, green: Double((rgb >> 8) & 0xFF) / 255, blue: Double(rgb & 0xFF) / 255)
    }
}
