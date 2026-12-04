import SwiftUI

/// The three contribution forms available from Aportes.
struct ContributeSheet: View {
    let choose: (ContributeAction) -> Void
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        VStack(spacing: 0) {
            SheetBar(title: L10n.Contributions.contribute) { dismiss() }
            VStack(spacing: 10) {
                ForEach(Array(ContributeAction.allCases.enumerated()), id: \.element) { index, item in
                    let accent = item.accentColor
                    Button { choose(item) } label: {
                        HStack(spacing: 14) {
                            Image(systemName: item.symbol)
                                .font(.system(size: 20, weight: .semibold))
                                .foregroundStyle(colorScheme == .dark ? accent.mix(with: .white, by: 0.3) : accent)
                                .frame(width: 48, height: 48)
                                .background(accent.opacity(colorScheme == .dark ? 0.22 : 0.13), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                                        .strokeBorder(accent.opacity(0.22), lineWidth: 1)
                                )
                            VStack(alignment: .leading, spacing: 3) {
                                Text(item.title).type(.bodyStrong)
                                Text(item.detail).type(.callout, .ink3).lineLimit(2).multilineTextAlignment(.leading)
                            }
                            Spacer(minLength: 8)
                            Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(Color.ink4)
                        }
                        .padding(14)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 20, style: .continuous)
                                .strokeBorder(Color.line, lineWidth: 1)
                        )
                        .shadow(color: colorScheme == .light ? .black.opacity(0.04) : .clear, radius: 8, y: 2)
                        .contentShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                    }
                    .buttonStyle(Pressable(scale: 0.98))
                    .rise(index)
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            Spacer(minLength: 0)
        }
        .paperBackground()
        .presentationDetents([.height(392), .large])
        .presentationCornerRadius(Metrics.radiusPanel)
    }
}

extension ContributeAction {
    var accentColor: Color {
        switch self {
        case .consultation: Color.brand
        case .traffic: Color.warning
        case .place: PinTone.sky.color
        }
    }
}
