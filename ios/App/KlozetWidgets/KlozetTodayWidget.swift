import SwiftUI
import WidgetKit
import UIKit

private let klozetPink = Color(red: 1.0, green: 102.0 / 255.0, blue: 196.0 / 255.0)

/// Apple WidgetKit Widget styled per Apple HIG & Klozet Brand Kit:
/// - Supports .systemSmall (Cuadrado) and .systemMedium (Alargado)
/// - Single Kloe "K" logo (KloeMascotPink) — never double logos
/// - Crisp single-line weather icon + temperature degrees (no wrapping)
/// - Displays Today's Outfit image or clean empty state
struct KlozetTodayWidgetView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var colorScheme
    let entry: KlozetTodayEntry

    private var snap: KlozetWidgetSnapshot { entry.snapshot }
    private var tempText: String {
        if let t = snap.tempC {
            return "\(t)°"
        }
        return "--°"
    }

    var body: some View {
        let deepLink = snap.hasOutfitToday
            ? URL(string: "klozet://closet?tab=calendar")!
            : URL(string: "klozet://create")!

        Group {
            switch family {
            case .systemMedium:
                mediumLayout
            default:
                smallLayout
            }
        }
        .widgetURL(deepLink)
    }

    // MARK: - Weather Icon Dynamic Resolver
    private var weatherSymbolData: (name: String, color: Color) {
        let cond = snap.condition?.lowercased() ?? "sunny"
        switch cond {
        case "rain", "drizzle", "shower", "thunder":
            return ("cloud.rain.fill", .cyan)
        case "cloudy", "cloud", "overcast", "fog":
            return ("cloud.sun.fill", .gray)
        case "snow":
            return ("snowflake", .blue)
        default: // sunny / clear
            return ("sun.max.fill", .orange)
        }
    }

    @ViewBuilder
    private func weatherIcon(size: CGFloat) -> some View {
        let sym = weatherSymbolData
        Image(systemName: sym.name)
            .font(.system(size: size, weight: .semibold))
            .foregroundStyle(sym.color)
            .symbolRenderingMode(.multicolor)
            .fixedSize()
    }

    // MARK: - Square (2x2 systemSmall)
    private var smallLayout: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Top: Single K Logo + Weather Icon & Temperature (strictly single-line)
            HStack(alignment: .center, spacing: 6) {
                Image("KloeMascotPink")
                    .resizable()
                    .scaledToFit()
                    .frame(height: 22)

                Spacer(minLength: 4)

                HStack(alignment: .center, spacing: 3) {
                    weatherIcon(size: 13)
                    Text(tempText)
                        .font(.system(size: 15, weight: .bold, design: .rounded))
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.85)
                        .fixedSize(horizontal: true, vertical: false)
                }
                .fixedSize(horizontal: true, vertical: false)
            }

            // Location
            HStack(spacing: 3) {
                Image(systemName: "location.fill")
                    .font(.system(size: 7.5, weight: .medium))
                    .foregroundStyle(klozetPink)
                Text(snap.city)
                    .font(.system(size: 10, weight: .semibold))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .truncationMode(.tail)
            }
            .padding(.top, 4)

            Spacer(minLength: 6)

            // Content Hero
            if snap.hasOutfitToday {
                VStack(alignment: .leading, spacing: 3) {
                    outfitPreviewBox
                        .frame(maxWidth: .infinity, maxHeight: .infinity)

                    Text(snap.outfitName ?? "Look de hoy")
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                        .truncationMode(.tail)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                VStack(alignment: .leading, spacing: 3) {
                    Spacer(minLength: 0)

                    Text("¿Qué te pones hoy?")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(.primary)
                        .lineLimit(2)
                        .minimumScaleFactor(0.85)
                        .fixedSize(horizontal: false, vertical: true)

                    Text("Kloe te ayuda a elegir")
                        .font(.system(size: 10.5, weight: .medium))
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)

                    Spacer(minLength: 0)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(13)
        .widgetBackground(Color(.systemBackground))
    }

    // MARK: - Wide / Elongated (4x2 systemMedium)
    private var mediumLayout: some View {
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 0) {
                // Top row: Single K Logo + Location
                HStack(alignment: .center, spacing: 6) {
                    Image("KloeMascotPink")
                        .resizable()
                        .scaledToFit()
                        .frame(height: 24)

                    Spacer(minLength: 4)

                    HStack(spacing: 3) {
                        Image(systemName: "location.fill")
                            .font(.system(size: 8.5, weight: .medium))
                            .foregroundStyle(klozetPink)
                        Text(snap.city)
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .truncationMode(.tail)
                    }
                }

                Spacer(minLength: 4)

                // Center: Weather Icon + Temperature (strictly single-line)
                HStack(alignment: .center, spacing: 7) {
                    weatherIcon(size: 28)

                    Text(tempText)
                        .font(.system(size: 36, weight: .bold, design: .rounded))
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.85)
                        .fixedSize(horizontal: true, vertical: false)
                }
                .fixedSize(horizontal: true, vertical: false)

                Spacer(minLength: 4)

                // Bottom: Status Text
                if snap.hasOutfitToday {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("TU LOOK DE HOY")
                            .font(.system(size: 9, weight: .bold))
                            .foregroundStyle(klozetPink)
                            .lineLimit(1)
                        Text(snap.outfitName ?? "Look de hoy")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(.primary)
                            .lineLimit(1)
                            .truncationMode(.tail)
                    }
                } else {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("¿Qué te pones hoy?")
                            .font(.system(size: 13.5, weight: .bold))
                            .foregroundStyle(.primary)
                            .lineLimit(1)
                            .minimumScaleFactor(0.85)
                        Text("Kloe te ayuda a elegir")
                            .font(.system(size: 11.5, weight: .medium))
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .minimumScaleFactor(0.85)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            // Right side: Outfit Preview or Clean Empty Card (no second logo)
            Group {
                if snap.hasOutfitToday {
                    outfitPreviewBox
                } else {
                    emptyStateBox
                }
            }
            .frame(width: 122, height: 122)
        }
        .padding(14)
        .widgetBackground(Color(.systemBackground))
    }

    // MARK: - Outfit Preview Box
    @ViewBuilder
    private var outfitPreviewBox: some View {
        let resolvedImage: UIImage? = entry.outfitImage ?? {
            if let fileURL = KlozetWidgetSnapshot.widgetImageURL,
               let img = UIImage(contentsOfFile: fileURL.path) {
                return img
            }
            return nil
        }()

        RoundedRectangle(cornerRadius: 16, style: .continuous)
            .fill(Color.white)
            .overlay(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .strokeBorder(Color.primary.opacity(0.08), lineWidth: 0.5)
            )
            .overlay(
                Group {
                    if let uiImage = resolvedImage {
                        Image(uiImage: uiImage)
                            .resizable()
                            .scaledToFit()
                            .padding(6)
                    } else {
                        VStack(spacing: 4) {
                            Image(systemName: "tshirt.fill")
                                .font(.system(size: 26))
                                .foregroundStyle(klozetPink)
                            Text(snap.outfitName ?? "Look de hoy")
                                .font(.system(size: 10, weight: .semibold))
                                .foregroundStyle(.black)
                                .lineLimit(1)
                        }
                        .padding(6)
                    }
                }
            )
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
    }

    // MARK: - Empty State Box (Clean Apple card without duplicate logo)
    @ViewBuilder
    private var emptyStateBox: some View {
        RoundedRectangle(cornerRadius: 18, style: .continuous)
            .fill(Color(.secondarySystemBackground))
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .strokeBorder(Color.primary.opacity(0.06), lineWidth: 0.5)
            )
            .overlay(
                VStack(spacing: 6) {
                    Image(systemName: "tshirt.fill")
                        .font(.system(size: 30, weight: .medium))
                        .foregroundStyle(klozetPink)
                    Text("Elige tu look")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
                .padding(12)
            )
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
    }
}

struct KlozetTodayWidget: Widget {
    let kind: String = "KlozetTodayWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: KlozetTodayProvider()) { entry in
            KlozetTodayWidgetView(entry: entry)
        }
        .configurationDisplayName("Kloe · Outfit y Clima")
        .description("Mira tu look del día con la temperatura y el tiempo de tu ciudad.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

@main
struct KlozetWidgetsBundle: WidgetBundle {
    var body: some Widget {
        KlozetTodayWidget()
    }
}

// MARK: - Compatibility Helper for iOS 15 - 18+
extension View {
    @ViewBuilder
    func widgetBackground(_ color: Color = Color(.systemBackground)) -> some View {
        if #available(iOS 17.0, *) {
            self.containerBackground(for: .widget) {
                color
            }
        } else {
            self.background(color)
        }
    }
}
