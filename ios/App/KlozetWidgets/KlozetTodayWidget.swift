import SwiftUI
import WidgetKit
import UIKit

private let klozetPink = Color(red: 1.0, green: 102.0 / 255.0, blue: 196.0 / 255.0)

/// Apple WidgetKit Widget styled per Apple HIG & Klozet Brand Kit:
/// - Full-bleed layout (.contentMarginsDisabled on iOS 17+) so content uses the whole widget area cleanly
/// - When today's outfit is set (small): K + temperature snugly on the left, large vertical outfit image on the right, NO outfit name
/// - When empty: Single prominent K logo, large superscript temperature, and localized Duolingo-style short prompt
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
        // Tapping the widget always opens the Calendar directly with today selected
        let deepLink = URL(string: "klozet://closet?tab=calendar&day=today")!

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

    // MARK: - Weather Icon Dynamic Resolver (live day/night + condition)
    private var weatherSymbolData: (name: String, color: Color) {
        let cond = snap.condition?.lowercased() ?? "sunny"
        let isDay = snap.isDay ?? true
        switch cond {
        case "storm", "thunder", "thunderstorm":
            return ("cloud.bolt.rain.fill", .indigo)
        case "rain", "drizzle", "shower":
            return ("cloud.rain.fill", .cyan)
        case "snow":
            return ("snowflake", .blue)
        case "partly_cloudy":
            return isDay ? ("cloud.sun.fill", .orange) : ("cloud.moon.fill", .indigo)
        case "cloudy", "cloud", "overcast", "fog":
            return ("cloud.fill", .gray)
        case "clear_night":
            return ("moon.stars.fill", .indigo)
        default: // sunny / clear
            return isDay ? ("sun.max.fill", .orange) : ("moon.stars.fill", .indigo)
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

    // MARK: - Square (2x2 systemSmall) — Full-bleed expanded layout
    @ViewBuilder
    private var smallLayout: some View {
        if snap.hasOutfitToday {
            // ACTIVE OUTFIT: Left = K logo + weather/temp | Right = Large vertical outfit card (NO outfit name)
            HStack(alignment: .center, spacing: 8) {
                VStack(alignment: .leading, spacing: 0) {
                    Image("KloeMascotPink")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 38, height: 38)

                    Spacer(minLength: 4)

                    VStack(alignment: .leading, spacing: 2) {
                        weatherIcon(size: 20)

                        HStack(alignment: .top, spacing: 0) {
                            Text(tempNumberText)
                                .font(.system(size: 30, weight: .bold, design: .rounded))
                                .monospacedDigit()
                                .lineLimit(1)
                            Text("°")
                                .font(.system(size: 20, weight: .bold, design: .rounded))
                                .lineLimit(1)
                                .padding(.top, 2)
                        }
                        .foregroundStyle(.primary)
                        .fixedSize(horizontal: true, vertical: false)
                    }
                    .fixedSize(horizontal: true, vertical: false)
                }
                .frame(maxHeight: .infinity, alignment: .leading)
                .layoutPriority(2)

                // Right: Large vertical full-height outfit card filling ~60% of the widget width
                outfitPreviewBox(cornerRadius: 18, innerPadding: 2)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            .padding(10)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .widgetBackground(Color(.systemBackground))
        } else {
            // EMPTY STATE: Full-bleed expanded K + big temp + city + short Duolingo prompt
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .center, spacing: 4) {
                    Image("KloeMascotPink")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 40, height: 40)

                    Spacer(minLength: 4)

                    temperatureView(numberSize: 28, degreeSize: 19, iconSize: 19)
                }

                HStack(spacing: 3) {
                    Image(systemName: "location.fill")
                        .font(.system(size: 8.5, weight: .semibold))
                        .foregroundStyle(klozetPink)
                    Text(snap.city)
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .truncationMode(.tail)
                }
                .padding(.top, 5)

                Spacer(minLength: 6)

                Text(duolingoPrompt)
                    .font(.system(size: 17, weight: .bold, design: .rounded))
                    .foregroundStyle(.primary)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(13)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .widgetBackground(Color(.systemBackground))
        }
    }

    // MARK: - Wide / Elongated (4x2 systemMedium) — Full-bleed expanded layout
    private var mediumLayout: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .center, spacing: 6) {
                    Image("KloeMascotPink")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 40, height: 40)

                    Spacer(minLength: 4)

                    HStack(spacing: 3) {
                        Image(systemName: "location.fill")
                            .font(.system(size: 9.5, weight: .semibold))
                            .foregroundStyle(klozetPink)
                        Text(snap.city)
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .truncationMode(.tail)
                    }
                }

                Spacer(minLength: 4)

                temperatureView(numberSize: 44, degreeSize: 26, iconSize: 30)

                Spacer(minLength: 4)

                if !snap.hasOutfitToday {
                    Text(duolingoPrompt)
                        .font(.system(size: 17, weight: .bold, design: .rounded))
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)

            // Right side: Large vertical outfit card filling full height
            Group {
                if snap.hasOutfitToday {
                    outfitPreviewBox(cornerRadius: 18, innerPadding: 3)
                } else {
                    emptyStateBox
                }
            }
            .frame(width: 118)
            .frame(maxHeight: .infinity)
        }
        .padding(12)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .widgetBackground(Color(.systemBackground))
    }

    // MARK: - Outfit Preview Box
    @ViewBuilder
    private func outfitPreviewBox(cornerRadius: CGFloat = 18, innerPadding: CGFloat = 2) -> some View {
        let resolvedImage: UIImage? = entry.outfitImage ?? KlozetWidgetSnapshot.loadCachedImage()

        RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
            .fill(Color.white)
            .overlay(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .strokeBorder(Color.primary.opacity(0.08), lineWidth: 0.5)
            )
            .overlay(
                Group {
                    if let uiImage = resolvedImage {
                        Image(uiImage: uiImage)
                            .resizable()
                            .scaledToFit()
                            .padding(innerPadding)
                    } else {
                        Image(systemName: "tshirt.fill")
                            .font(.system(size: 26))
                            .foregroundStyle(klozetPink)
                    }
                }
            )
            .clipShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
    }

    // MARK: - Empty State Box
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
        .contentMarginsDisabled()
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
