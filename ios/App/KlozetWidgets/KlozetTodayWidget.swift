import SwiftUI
import WidgetKit
import UIKit

private let klozetPink = Color(red: 1.0, green: 102.0 / 255.0, blue: 196.0 / 255.0)

/// Apple WidgetKit Widget styled per Apple HIG & Klozet Brand Kit:
/// - Supports .systemSmall (Cuadrado) and .systemMedium (Alargado)
/// - Single prominent Kloe "K" logo (KloeMascotPink)
/// - Large non-breaking temperature with properly aligned superscript °
/// - Displays Today's Outfit image or punchy Duolingo-style short prompt (no subtext)
struct KlozetTodayWidgetView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var colorScheme
    let entry: KlozetTodayEntry

    private var snap: KlozetWidgetSnapshot { entry.snapshot }

    private var tempNumberText: String {
        if let t = snap.tempC {
            return "\(t)"
        }
        return "--"
    }

    /// Duolingo-style short punchy prompt rotating gently through the day (zero subtext, no repeated emojis)
    private var duolingoPrompt: String {
        let lang = Locale.preferredLanguages.first?.prefix(2).lowercased() ?? "es"
        let promptsByLang: [String: [String]] = [
            "en": ["👀 Come back soon!", "Add clothes now!", "Your closet awaits", "Pick today’s outfit", "Save time today"],
            "fr": ["👀 Reviens vite !", "Ajoute tes pièces !", "Ton dressing t’attend", "Choisis ta tenue", "Gagne du temps"],
            "de": ["👀 Komm bald zurück!", "Teile hinzufügen!", "Dein Schrank wartet", "Wähl dein Outfit", "Spar heute Zeit"],
            "it": ["👀 Torna presto!", "Carica capi ora!", "L’armadio ti aspetta", "Scegli il tuo look", "Risparmia tempo"],
            "pt": ["👀 Volta em breve!", "Adiciona peças já!", "O armário espera", "Escolhe o teu look", "Poupa tempo hoje"],
        ]
        let prompts = promptsByLang[String(lang)] ?? [
            "👀 ¡Regresa pronto!",
            "¡Añade prendas ya!",
            "Tu armario te espera",
            "Añade tu outfit hoy",
            "Ahorra tiempo hoy"
        ]
        let hour = Calendar.current.component(.hour, from: entry.date)
        let day = Calendar.current.component(.day, from: entry.date)
        let idx = abs((day * 3 + hour / 4)) % prompts.count
        return prompts[idx]
    }

    var body: some View {
        let deepLink = snap.hasOutfitToday
            ? URL(string: "klozet://closet?tab=calendar")!
            : URL(string: "klozet://closet")!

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

    /// Bulletproof horizontal temperature display: number + superscript ° side-by-side.
    /// Physically impossible for ° to wrap below the digits on any iPhone screen width.
    @ViewBuilder
    private func temperatureView(numberSize: CGFloat, degreeSize: CGFloat, iconSize: CGFloat) -> some View {
        HStack(alignment: .center, spacing: 4) {
            weatherIcon(size: iconSize)

            HStack(alignment: .top, spacing: 0) {
                Text(tempNumberText)
                    .font(.system(size: numberSize, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .lineLimit(1)
                Text("°")
                    .font(.system(size: degreeSize, weight: .bold, design: .rounded))
                    .lineLimit(1)
                    .padding(.top, 1)
            }
            .foregroundStyle(.primary)
            .fixedSize(horizontal: true, vertical: false)
        }
        .fixedSize(horizontal: true, vertical: false)
        .layoutPriority(10)
    }

    // MARK: - Square (2x2 systemSmall)
    private var smallLayout: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Top: Prominent Single K Logo + Large Single-Line Temp & Weather Icon
            HStack(alignment: .center, spacing: 4) {
                Image("KloeMascotPink")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 36, height: 36)

                Spacer(minLength: 2)

                temperatureView(numberSize: 25, degreeSize: 17, iconSize: 17)
            }

            // Location
            HStack(spacing: 3) {
                Image(systemName: "location.fill")
                    .font(.system(size: 8, weight: .semibold))
                    .foregroundStyle(klozetPink)
                Text(snap.city)
                    .font(.system(size: 10.5, weight: .semibold))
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
                        .font(.system(size: 10.5, weight: .bold))
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                        .truncationMode(.tail)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                // Punchy Duolingo-style headline ONLY (zero subtext)
                VStack(alignment: .leading, spacing: 0) {
                    Spacer(minLength: 0)

                    Text(duolingoPrompt)
                        .font(.system(size: 16, weight: .bold, design: .rounded))
                        .foregroundStyle(.primary)
                        .lineLimit(2)
                        .minimumScaleFactor(0.8)
                        .fixedSize(horizontal: false, vertical: true)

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
                // Top row: Prominent Single K Logo + Location
                HStack(alignment: .center, spacing: 6) {
                    Image("KloeMascotPink")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 38, height: 38)

                    Spacer(minLength: 4)

                    HStack(spacing: 3) {
                        Image(systemName: "location.fill")
                            .font(.system(size: 9, weight: .semibold))
                            .foregroundStyle(klozetPink)
                        Text(snap.city)
                            .font(.system(size: 11.5, weight: .semibold))
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .truncationMode(.tail)
                    }
                }

                Spacer(minLength: 4)

                // Center: Large Weather Icon + Temperature with superscript °
                temperatureView(numberSize: 40, degreeSize: 24, iconSize: 28)

                Spacer(minLength: 4)

                // Bottom: Status Text (no subtext on empty state)
                if snap.hasOutfitToday {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("TU LOOK DE HOY")
                            .font(.system(size: 9, weight: .bold))
                            .foregroundStyle(klozetPink)
                            .lineLimit(1)
                        Text(snap.outfitName ?? "Look de hoy")
                            .font(.system(size: 13.5, weight: .bold))
                            .foregroundStyle(.primary)
                            .lineLimit(1)
                            .truncationMode(.tail)
                    }
                } else {
                    Text(duolingoPrompt)
                        .font(.system(size: 16, weight: .bold, design: .rounded))
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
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
                Image(systemName: "tshirt.fill")
                    .font(.system(size: 34, weight: .medium))
                    .foregroundStyle(klozetPink)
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
