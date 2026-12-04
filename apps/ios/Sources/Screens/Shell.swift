import RutaKit
import SwiftUI

enum AppTab: String, CaseIterable {
    case map, discover, consultations, contributions

    var title: String {
        switch self {
        case .map: L10n.Tabs.map
        case .discover: L10n.Tabs.discover
        case .consultations: L10n.Tabs.consultations
        case .contributions: L10n.Tabs.contributions
        }
    }

    /// The outline; the tab you are on fills it in.
    var symbol: String {
        switch self {
        case .map: "map"
        case .discover: "safari"
        case .consultations: "bubble.left"
        case .contributions: "rectangle.stack"
        }
    }
}

/// What a screen can ask of the shell.
@MainActor @Observable
final class AppChrome {
    var tab: AppTab = AppChrome.startTab
    /// The action chooser on the contributions tab.
    var contributing = false
    /// Triggers a refresh of the resident's history after a form closes.
    var sent = 0
    /// Whether the Account sheet is open (in its own un-nested NavigationStack).
    var showingAccount: Bool = {
        let tab = DebugHook.value("RUTA_DEBUG_TAB")
        return tab == "gestion" || tab == "account"
    }()
    var accountPath: [AccountRoute] = {
        switch DebugHook.value("RUTA_DEBUG_TAB") {
        case "gestion": [.gestion]
        case "account": DebugHook.value("RUTA_DEBUG_COMPOSE") == "offline" ? [.offline] : []
        default: []
        }
    }()

    func openAccount(path: [AccountRoute] = []) {
        accountPath = path
        showingAccount = true
    }

    func closeAccount() {
        showingAccount = false
        accountPath.removeAll()
    }

    private static var startTab: AppTab {
        DebugHook.value("RUTA_DEBUG_TAB").flatMap { AppTab(rawValue: $0) } ?? .map
    }
}

extension View {
    /// Hides the native system tab bar while this pushed view is on screen.
    func hidesTabBar() -> some View {
        toolbarVisibility(.hidden, for: .tabBar)
    }
}

/// The four tabs share an account sheet with its own navigation stack.
struct Shell: View {
    @State private var chrome = AppChrome()
    @State private var welcome = Welcome()
    @State private var action: ContributeAction? = DebugHook.value("RUTA_DEBUG_COMPOSE").flatMap(ContributeAction.init(rawValue:))
    @State private var wanted: ContributeAction?
    @State private var signingIn = false
    @State private var completedProfile = false
    @Environment(\.graph) private var graph
    @Environment(DeepLinks.self) private var links

    var body: some View {
        Host(make: { $0.account() }, flow: { $0.state }) { account in
            ShellContent(
                chrome: chrome,
                welcome: welcome,
                account: account,
                action: $action,
                wanted: $wanted,
                signingIn: $signingIn,
                completedProfile: $completedProfile
            )
        }
    }
}

private struct ShellContent: View {
    @Bindable var chrome: AppChrome
    let welcome: Welcome
    let account: Screen<AccountViewModel, AccountUiState>
    @Binding var action: ContributeAction?
    @Binding var wanted: ContributeAction?
    @Binding var signingIn: Bool
    @Binding var completedProfile: Bool

    @Environment(\.graph) private var graph
    @Environment(DeepLinks.self) private var links

    private var needsProfile: Bool {
        account.state.me?.displayName == "" && !completedProfile
    }

    var body: some View {
        TabView(selection: $chrome.tab) {
            Tab(value: AppTab.map) {
                MapScreen().tint(.ink)
            } label: {
                Label(AppTab.map.title, systemImage: AppTab.map.symbol)
                    .environment(\.symbolVariants, .none)
            }
            Tab(value: AppTab.discover) {
                DiscoverScreen().tint(.ink)
            } label: {
                Label(AppTab.discover.title, systemImage: AppTab.discover.symbol)
                    .environment(\.symbolVariants, .none)
            }
            Tab(value: AppTab.consultations) {
                ConsultationsScreen().tint(.ink)
            } label: {
                Label(AppTab.consultations.title, systemImage: AppTab.consultations.symbol)
                    .environment(\.symbolVariants, .none)
            }
            Tab(value: AppTab.contributions) {
                ContributionsScreen().tint(.ink)
            } label: {
                Label(AppTab.contributions.title, systemImage: AppTab.contributions.symbol)
                    .environment(\.symbolVariants, .none)
            }
        }
        // Native Liquid Glass tab bar: brand green on the active tab, recedes on scroll.
        .tint(.brand)
        .tabBarMinimizeBehavior(.onScrollDown)
        .tabViewStyle(.sidebarAdaptable)
        .sensoryFeedback(.selection, trigger: chrome.tab)
        .environment(chrome)
        .environment(\.account, account)
        // Account opens in its own un-nested NavigationStack sheet (matching iOS HIG: App Store,
        // Maps, Health) so no NavigationStack ever wraps the TabView.
        .sheet(isPresented: $chrome.showingAccount, onDismiss: { chrome.accountPath.removeAll() }) {
            AccountSheet(
                model: account,
                path: $chrome.accountPath,
                close: { chrome.closeAccount() }
            )
            .tint(.ink)
            .environment(chrome)
            .environment(\.account, account)
            .environment(links)
        }
        // The choice opens once its sheet has left, so two presentations never overlap.
        .sheet(isPresented: $chrome.contributing, onDismiss: begin) {
            ContributeSheet { choice in
                wanted = choice
                chrome.contributing = false
            }
            .tint(.ink)
        }
        .fullScreenCover(isPresented: $signingIn, onDismiss: begin) { SignInScreen().tint(.ink) }
        .fullScreenCover(item: $action, onDismiss: { chrome.sent += 1 }) { action in
            Group {
                switch action {
                case .consultation: NewConsultationScreen { slug in links.go(.consultation(slug: slug)) }
                case .traffic: TrafficReportScreen()
                case .place: SuggestPlaceScreen()
                }
            }
            .tint(.ink)
        }
        // First run: the welcome stands in front of the app until it is done, then lifts away.
        .allowsHitTesting(!welcome.showing && !needsProfile)
        .accessibilityHidden(welcome.showing || needsProfile)
        .overlay {
            if needsProfile {
                SignInScreen(finishProfile: true) { completedProfile = true; account.vm.refresh() }
                    .tint(.ink)
            }
        }
        .onChange(of: account.state.signedIn) { _, signedIn in
            if !signedIn { completedProfile = false }
        }
        .overlay { if welcome.showing { Onboarding(welcome: welcome).tint(.ink).transition(.opacity) } }
        .onChange(of: links.requestId, initial: true) { _, _ in
            switch links.pending {
            case .consultation:
                chrome.closeAccount()
                chrome.tab = .consultations
            case .place, .route, .traffic:
                chrome.closeAccount()
                chrome.tab = .map
            case .contributions:
                chrome.closeAccount()
                chrome.tab = .contributions
            case .report:
                links.pending = nil
                chrome.openAccount(path: [.gestion])
            case nil: break
            }
        }
    }

    /// Starts what was chosen in the sheet: the form when signed in, signing in first otherwise.
    private func begin() {
        guard let next = wanted else { return }
        if graph?.session.isSignedIn.value == true {
            wanted = nil
            action = next
        } else if signingIn {
            // Came back from signing in without an account: drop the request.
            wanted = nil
        } else {
            signingIn = true
        }
    }
}

private struct AccountModelKey: EnvironmentKey {
    static let defaultValue: Screen<AccountViewModel, AccountUiState>? = nil
}

extension EnvironmentValues {
    /// The one account model, shared by the header's face and the account sheet.
    var account: Screen<AccountViewModel, AccountUiState>? {
        get { self[AccountModelKey.self] }
        set { self[AccountModelKey.self] = newValue }
    }
}
