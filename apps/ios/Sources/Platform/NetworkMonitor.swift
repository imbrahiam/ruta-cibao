import Foundation
import Network
import RutaKit

/// Observes live device network connectivity via `NWPathMonitor` and gates the entire app shell
/// when there is no internet connection. Also respects the debug offline hook so simulator runs
/// can test and verify the offline gate deterministically.
@MainActor @Observable
final class NetworkMonitor {
    private(set) var isConnected: Bool
    private(set) var checking = false
    private(set) var retryFailed = false
    private(set) var retryCount = 0

    @ObservationIgnored private let monitor = NWPathMonitor()
    @ObservationIgnored private let queue = DispatchQueue(label: "do.rutacibao.network-monitor", qos: .utility)
    @ObservationIgnored private var pathSatisfied = true
    @ObservationIgnored private var debugOffline: Bool

    init() {
        #if DEBUG
        let forced = DebugNetwork.shared.offline || DebugHook.value("RUTA_DEBUG_OFFLINE") == "1"
        #else
        let forced = false
        #endif
        debugOffline = forced
        isConnected = !forced

        monitor.pathUpdateHandler = { [weak self] path in
            let satisfied = path.status == .satisfied
            Task { @MainActor [weak self] in
                guard let self else { return }
                self.pathSatisfied = satisfied
                self.recompute()
            }
        }
        monitor.start(queue: queue)
    }

    deinit {
        monitor.cancel()
    }

    #if DEBUG
    func setDebugOffline(_ offline: Bool) {
        DebugNetwork.shared.offline = offline
        debugOffline = offline
        if !offline { retryFailed = false }
        recompute()
    }
    #endif

    /// Explicitly verifies connectivity when the user taps Retry on the offline screen.
    func retry() async {
        guard !checking else { return }
        checking = true
        retryFailed = false

        let start = ContinuousClock.now
        var reachable = false

        if !debugOffline && pathSatisfied {
            if let url = AppConfig.url("/api/health") {
                var request = URLRequest(url: url)
                request.httpMethod = "HEAD"
                request.cachePolicy = .reloadIgnoringLocalAndRemoteCacheData
                request.timeoutInterval = 4
                do {
                    let (_, response) = try await URLSession.shared.data(for: request)
                    if let http = response as? HTTPURLResponse {
                        reachable = (200..<500).contains(http.statusCode)
                    } else {
                        reachable = true
                    }
                } catch {
                    reachable = false
                }
            } else {
                reachable = true
            }
        }

        // Keep checking visible for a short beat so tapping Retry always feels honest and responsive.
        let elapsed = ContinuousClock.now - start
        if elapsed < .milliseconds(420) {
            try? await Task.sleep(for: .milliseconds(420) - elapsed)
        }

        checking = false
        if reachable {
            retryFailed = false
            isConnected = true
        } else {
            retryFailed = true
            retryCount += 1
            isConnected = false
        }
    }

    private func recompute() {
        let next = !debugOffline && pathSatisfied
        if next { retryFailed = false }
        isConnected = next
    }
}
