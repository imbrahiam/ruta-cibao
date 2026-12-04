import SwiftUI

/// Status bar styling without reparenting `UIWindow.rootViewController`.
/// Replacing the window's root controller mid-mount tears down SwiftUI's hosting hierarchy and
/// causes UIKit presentation crashes when opening sheets, `NavigationStack`s, or pickers.
/// SwiftUI applies `.toolbarColorScheme` cleanly when navigation bars are visible, and adapts
/// status bar legibility automatically for light and dark appearance.
enum StatusBar {
    struct Anchor: View {
        var body: some View { EmptyView() }
    }
}

extension View {
    /// Marks a view whose top chrome uses the dark brand fill so any system bar content stays light.
    func lightStatusBar() -> some View {
        toolbarColorScheme(.dark, for: .navigationBar)
    }

    /// Marks an overlay or standard page using the system appearance.
    func darkStatusBar() -> some View {
        self
    }
}
