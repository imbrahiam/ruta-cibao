import MapKit
import SwiftUI

/// Opens the selected place in a navigation app while preserving the route or place sheet.
struct ExternalDirectionsButton: View {
    let title: String
    let name: String
    let coordinate: CLLocationCoordinate2D

    @Environment(\.openURL) private var openURL
    @State private var choosing = false

    private var destination: String { "\(coordinate.latitude),\(coordinate.longitude)" }

    /// `MKPlacemark` is deprecated from iOS 26, where the location initializer replaces it.
    private func mapItem() -> MKMapItem {
        if #available(iOS 26.0, *) {
            MKMapItem(location: CLLocation(latitude: coordinate.latitude, longitude: coordinate.longitude), address: nil)
        } else {
            MKMapItem(placemark: MKPlacemark(coordinate: coordinate))
        }
    }

    var body: some View {
        Button { choosing = true } label: {
            Label(title, systemImage: "arrow.triangle.turn.up.right.diamond")
        }
        .buttonStyle(.ink)
        .confirmationDialog(title, isPresented: $choosing) {
            Button(L10n.Directions.openMaps) {
                Task {
                    // iOS forwards this scheme to the user's default navigation app where supported.
                    if let url = URL(string: "geo-navigation:///directions?destination=\(destination)"),
                       await UIApplication.shared.open(url) { return }
                    let item = mapItem()
                    item.name = name
                    _ = item.openInMaps(launchOptions: [MKLaunchOptionsDirectionsModeKey: MKLaunchOptionsDirectionsModeDefault])
                }
            }
            Button(L10n.Place.openGoogleMaps) {
                if let url = URL(string: "https://www.google.com/maps/dir/?api=1&destination=\(destination)") { openURL(url) }
            }
            Button(L10n.Common.cancel, role: .cancel) {}
        }
    }
}
