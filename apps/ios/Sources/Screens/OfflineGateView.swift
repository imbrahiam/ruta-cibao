import SwiftUI

struct OfflineGateView: View {
    let network: NetworkMonitor

    var body: some View {
        VStack(spacing: 0) {
            Spacer(minLength: 24)

            VStack(alignment: .leading, spacing: 16) {
                Image(systemName: "wifi.slash")
                    .font(.system(size: 34, weight: .light))
                    .foregroundStyle(Color.ink2)
                    .accessibilityHidden(true)

                VStack(alignment: .leading, spacing: 8) {
                    Text(L10n.Offline.gateTitle)
                        .type(.display)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityAddTraits(.isHeader)
                    Text(L10n.Offline.gateBody)
                        .type(.body, .ink2)
                        .lineSpacing(3)
                        .fixedSize(horizontal: false, vertical: true)
                }

                VStack(alignment: .leading, spacing: 10) {
                    check(L10n.Offline.gateCheckWifi)
                    check(L10n.Offline.gateCheckAirplane)
                    check(L10n.Offline.gateCheckAuto)
                }
                .padding(.top, 4)
            }
            .frame(maxWidth: 480, alignment: .leading)
            .padding(.horizontal, Metrics.gutter)
            .readable(520)

            Spacer(minLength: 24)

            VStack(spacing: 10) {
                if network.retryFailed {
                    Label(L10n.Offline.gateStillOffline, systemImage: "exclamationmark.circle")
                        .type(.callout, .warning)
                        .multilineTextAlignment(.center)
                        .transition(.opacity.combined(with: .offset(y: 4)))
                }

                Button {
                    Task { await network.retry() }
                } label: {
                    HStack(spacing: 10) {
                        if network.checking {
                            ProgressView().tint(.onInk)
                            Text(L10n.Offline.gateChecking)
                        } else {
                            Image(systemName: "arrow.clockwise")
                                .font(.system(size: 15, weight: .semibold))
                            Text(L10n.Common.retry)
                        }
                    }
                }
                .buttonStyle(.ink)
                .disabled(network.checking)
            }
            .padding(.horizontal, Metrics.gutter)
            .padding(.bottom, 16)
            .readable(520)
        }
        .paperBackground()
        .sensoryFeedback(.error, trigger: network.retryCount)
    }

    private func check(_ text: String) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: "checkmark")
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(Color.ink3)
                .frame(width: 18, height: 18)
            Text(text)
                .type(.callout, .ink2)
                .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
    }
}
