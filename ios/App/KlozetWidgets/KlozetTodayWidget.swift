import SwiftUI
import WidgetKit

private let klozetPink = Color(red: 1.0, green: 102.0 / 255.0, blue: 196.0 / 255.0)

/// Apple WidgetKit Widget styled per Apple HIG & Klozet Brand Kit:
/// - Supports .systemSmall (Cuadrado) and .systemMedium (Alargado)
/// - Shows Kloe Logo, location, weather icon and temperature
/// - Displays Today's Outfit or clean Kloe Mascot empty state
/// - Minimalist aesthetic without colored borders or non-functional buttons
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
    }

    // MARK: - Square (2x2 systemSmall)
    private var smallLayout: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Top: Kloe Logo + Temp & Weather Icon
            HStack(alignment: .center, spacing: 4) {
                Image("KloeLogo")
                    .resizable()
                    .scaledToFit()
                    .frame(height: 18)

                Spacer(minLength: 4)

                HStack(spacing: 3) {
                    weatherIcon(size: 13)
                    Text(tempText)
                        .font(.system(size: 15, weight: .bold, design: .rounded))
                        .foregroundStyle(.primary)
                }
            }

            // Location
            HStack(spacing: 2) {
                Image(systemName: "location.fill")
                    .font(.system(size: 7, weight: .medium))
                    .foregroundStyle(klozetPink)
                Text(snap.city)
                    .font(.system(size: 9.5, weight: .semibold))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
            .padding(.top, 2)

            Spacer(minLength: 6)

            // Content Hero
            if snap.hasOutfitToday {
                VStack(alignment: .leading, spacing: 3) {
                    outfitPreviewBox
                        .frame(maxWidth: .infinity, maxHeight: .infinity)

                    Text(snap.outfitName ?? "Look de hoy")
                        .font(.system(size: 9.5, weight: .semibold))
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                        .truncationMode(.tail)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                VStack(spacing: 3) {
                    Spacer(minLength: 0)

                    Image("KloeMascotPink")
                        .resizable()
                        .scaledToFit()
                        .frame(height: 38)

                    VStack(spacing: 1.5) {
                        Text("¿Qué te pones hoy?")
                            .font(.system(size: 11, weight: .bold))
                            .foregroundStyle(.primary)
                            .lineLimit(1)
                            .minimumScaleFactor(0.85)

                        Text("Kloe te ayuda a elegir")
                            .font(.system(size: 9, weight: .medium))
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }

                    Spacer(minLength: 0)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .padding(13)
        .widgetBackground(Color(.systemBackground))
    }

    // MARK: - Wide / Elongated (4x2 systemMedium)
    private var mediumLayout: some View {
        HStack(spacing: 16) {
            VStack(alignment: .leading, spacing: 0) {
                // Top row: Kloe Logo + Location
                HStack(alignment: .center, spacing: 6) {
                    Image("KloeLogo")
                        .resizable()
                        .scaledToFit()
                        .frame(height: 20)

                    Spacer(minLength: 4)

                    HStack(spacing: 3) {
                        Image(systemName: "location.fill")
                            .font(.system(size: 8.5, weight: .medium))
                            .foregroundStyle(klozetPink)
                        Text(snap.city)
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                }

                Spacer()

                // Center: Weather Icon + Temperature
                HStack(alignment: .center, spacing: 8) {
                    weatherIcon(size: 30)

                    Text(tempText)
                        .font(.system(size: 38, weight: .bold, design: .rounded))
                        .foregroundStyle(.primary)
                }

                Spacer()

                // Bottom: Status Text
                if snap.hasOutfitToday {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("TU LOOK DE HOY")
                            .font(.system(size: 9, weight: .bold))
                            .foregroundStyle(klozetPink)
                        Text(snap.outfitName ?? "Outfit asignado")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(.primary)
                            .lineLimit(1)
                    }
                } else {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("¿Qué te pones hoy?")
                            .font(.system(size: 13.5, weight: .bold))
                            .foregroundStyle(.primary)
                        Text("Kloe te ayuda a elegir")
                            .font(.system(size: 11.5, weight: .medium))
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            // Right side: Visual Card without any pink border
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
        RoundedRectangle(cornerRadius: 18, style: .continuous)
            .fill(Color(.secondarySystemBackground))
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .strokeBorder(Color.primary.opacity(0.06), lineWidth: 0.5)
            )
            .overlay(
                Group {
                    if let fileURL = KlozetWidgetSnapshot.widgetImageURL,
                       let uiImage = UIImage(contentsOfFile: fileURL.path) {
                        Image(uiImage: uiImage)
                            .resizable()
                            .scaledToFit()
                            .padding(8)
                    } else if let urlString = snap.outfitImageUrl,
                              let url = URL(string: urlString),
                              let data = try? Data(contentsOf: url),
                              let uiImage = UIImage(data: data) {
                        Image(uiImage: uiImage)
                            .resizable()
                            .scaledToFit()
                            .padding(8)
                    } else {
                        VStack(spacing: 4) {
                            Image(systemName: "tshirt.fill")
                                .font(.system(size: 26))
                                .foregroundStyle(klozetPink)
                            Text(snap.outfitName ?? "Look listo")
                                .font(.system(size: 10, weight: .semibold))
                                .foregroundStyle(.primary)
                                .lineLimit(1)
                        }
                        .padding(6)
                    }
                }
            )
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    // MARK: - Empty State Box (No pink border, clean Apple card)
    @ViewBuilder
    private var emptyStateBox: some View {
        RoundedRectangle(cornerRadius: 18, style: .continuous)
            .fill(Color(.secondarySystemBackground))
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .strokeBorder(Color.primary.opacity(0.06), lineWidth: 0.5)
            )
            .overlay(
                Image("KloeMascotPink")
                    .resizable()
                    .scaledToFit()
                    .padding(18)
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
