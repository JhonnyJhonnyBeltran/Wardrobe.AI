import SwiftUI
import WidgetKit
import UIKit

private let klozetPink = Color(red: 1.0, green: 102.0 / 255.0, blue: 196.0 / 255.0)
private let streakRed = Color(red: 1.0, green: 59.0 / 255.0, blue: 48.0 / 255.0)
private let streakGreen = Color(red: 34.0 / 255.0, green: 197.0 / 255.0, blue: 94.0 / 255.0)
private let streakBlue = Color(red: 0.0, green: 122.0 / 255.0, blue: 1.0)
private let streakGold = Color(red: 245.0 / 255.0, green: 158.0 / 255.0, blue: 11.0 / 255.0)

/// Apple WidgetKit Widget styled per Apple HIG & Klozet Brand Kit:
/// - Full-bleed layout (.contentMarginsDisabled)
/// - Empty state: top-left K, top-right horizontal [weather icon + temp] with location right underneath,
///   large centered streak flame with number inside, and crisp centered prompt respecting margins.
/// - Active outfit state: top-left K, bottom-left compact horizontal [weather icon + temp] (icon always left of temp),
///   large borderless vertical outfit on the right with streak flame + number overlaid in its bottom-left corner.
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

    private var streakDays: Int {
        max(0, snap.streak ?? 0)
    }

    private var isStreakLit: Bool {
        let active = snap.streakActiveToday ?? snap.hasOutfitToday
        return active && streakDays > 0
    }

    /// 6-tier progressive streak colors matching web app 1:1:
    /// 0/inactive = gray disabled, 1+ pink, 7+ red, 30+ green (glow), 50+ blue (glow), 100+ gold (glow)
    private var streakStyle: (color: Color, hasGlow: Bool) {
        guard isStreakLit else {
            let disabledGray = colorScheme == .dark
                ? Color(white: 0.44)
                : Color(white: 0.66)
            return (disabledGray, false)
        }
        if streakDays >= 100 { return (streakGold, true) }
        if streakDays >= 50 { return (streakBlue, true) }
        if streakDays >= 30 { return (streakGreen, true) }
        if streakDays >= 7 { return (streakRed, false) }
        return (klozetPink, false)
    }

    /// Adaptive high-contrast number inside the flame (white in light mode, black in dark mode)
    private var flameNumberColor: Color {
        colorScheme == .dark ? Color.black : Color.white
    }

    /// Sharp, punchy, localized short prompts (zero weak clichés, always centered cleanly)
    private var widgetPrompt: String {
        let lang = Locale.preferredLanguages.first?.prefix(2).lowercased() ?? "es"
        let promptsByLang: [String: [String]] = [
            "en": ["What’s the fit today?", "Keep your streak alive", "Pick today’s look", "Plan your outfit", "Save time getting dressed"],
            "fr": ["Quel look aujourd’hui ?", "Garde ta série intacte", "Choisis ta tenue", "Prépare ton outfit", "Gagne du temps ce matin"],
            "de": ["Was ziehst du an?", "Halt deine Serie aktiv", "Wähl dein Outfit", "Plan deinen Look", "Spar heute Zeit"],
            "it": ["Che look scegli oggi?", "Non rompere la serie", "Scegli il tuo outfit", "Pianifica il tuo look", "Risparmia tempo oggi"],
            "pt": ["Qual é o look de hoje?", "Mantém a tua série", "Escolhe o teu outfit", "Planeia o teu look", "Poupa tempo hoje"],
        ]
        let prompts = promptsByLang[String(lang)] ?? [
            "¿Qué te pones hoy?",
            "No rompas la racha",
            "Elige tu look hoy",
            "Hoy toca estilazo",
            "Planea tu outfit"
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

    /// Always-horizontal weather icon (left, compact) + temperature number + superscript ° (never stacked!)
    @ViewBuilder
    private func temperatureView(numberSize: CGFloat, degreeSize: CGFloat, iconSize: CGFloat) -> some View {
        HStack(alignment: .center, spacing: 3) {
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

    /// Reusable Streak Flame with plain number centered inside the flame belly (zero "d")
    @ViewBuilder
    private func streakFlameView(flameSize: CGFloat, numberSize: CGFloat) -> some View {
        let style = streakStyle
        let digitsCount = "\(streakDays)".count
        let adaptiveNumberSize: CGFloat = digitsCount >= 3 ? numberSize * 0.78 : (digitsCount == 2 ? numberSize * 0.88 : numberSize)

        ZStack {
            if style.hasGlow {
                Image(systemName: "flame.fill")
                    .font(.system(size: flameSize, weight: .bold))
                    .foregroundStyle(style.color.opacity(0.45))
                    .blur(radius: flameSize * 0.16)
            }

            Image(systemName: "flame.fill")
                .font(.system(size: flameSize, weight: .bold))
                .foregroundStyle(style.color)
                .shadow(color: style.hasGlow ? style.color.opacity(0.65) : .clear, radius: style.hasGlow ? 6 : 0, x: 0, y: 0)

            Text("\(streakDays)")
                .font(.system(size: adaptiveNumberSize, weight: .heavy, design: .rounded))
                .monospacedDigit()
                .foregroundStyle(flameNumberColor)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .offset(y: flameSize * 0.12)
        }
        .fixedSize()
    }

    // MARK: - Square (2x2 systemSmall) — Full-bleed expanded layout
    @ViewBuilder
    private var smallLayout: some View {
        if snap.hasOutfitToday {
            // ACTIVE OUTFIT:
            // Left = K top-left + compact horizontal [icon + temp] bottom-left
            // Right = Large borderless vertical outfit with streak flame + number overlaid at bottom-left corner
            HStack(alignment: .center, spacing: 4) {
                VStack(alignment: .leading, spacing: 0) {
                    Image("KloeMascotPink")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 34, height: 34)

                    Spacer(minLength: 4)

                    temperatureView(numberSize: 22, degreeSize: 14, iconSize: 13)
                }
                .frame(maxHeight: .infinity, alignment: .leading)
                .layoutPriority(2)

                // Right: Large borderless outfit + streak flame overlaid in bottom-left corner
                outfitPreviewBox(cornerRadius: 16, innerPadding: 0)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .overlay(alignment: .bottomLeading) {
                        streakFlameView(flameSize: 32, numberSize: 11.5)
                            .padding(.leading, 3)
                            .padding(.bottom, 3)
                    }
            }
            .padding(.top, 9)
            .padding(.bottom, 9)
            .padding(.leading, 10)
            .padding(.trailing, 7)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .widgetBackground(Color(.systemBackground))
        } else {
            // EMPTY STATE:
            // Top-left K | Top-right horizontal [icon + temp] + location right underneath
            // Middle: centered big flame with streak number inside
            // Bottom: centered crisp prompt respecting margins
            VStack(alignment: .center, spacing: 0) {
                HStack(alignment: .top, spacing: 4) {
                    Image("KloeMascotPink")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 34, height: 34)

                    Spacer(minLength: 4)

                    VStack(alignment: .trailing, spacing: 2) {
                        temperatureView(numberSize: 22, degreeSize: 14, iconSize: 13)

                        HStack(spacing: 2.5) {
                            Image(systemName: "location.fill")
                                .font(.system(size: 8, weight: .semibold))
                                .foregroundStyle(klozetPink)
                            Text(snap.city)
                                .font(.system(size: 10, weight: .semibold))
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                                .truncationMode(.tail)
                        }
                    }
                }

                Spacer(minLength: 2)

                streakFlameView(flameSize: 48, numberSize: 16)

                Spacer(minLength: 2)

                Text(widgetPrompt)
                    .font(.system(size: 13.5, weight: .bold, design: .rounded))
                    .foregroundStyle(.primary)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .minimumScaleFactor(0.82)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.horizontal, 4)
            }
            .padding(.horizontal, 11)
            .padding(.vertical, 10)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .widgetBackground(Color(.systemBackground))
        }
    }

    // MARK: - Wide / Elongated (4x2 systemMedium) — Full-bleed expanded layout
    private var mediumLayout: some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .top, spacing: 6) {
                    Image("KloeMascotPink")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 38, height: 38)

                    Spacer(minLength: 4)

                    VStack(alignment: .trailing, spacing: 2) {
                        temperatureView(numberSize: 28, degreeSize: 18, iconSize: 18)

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
                }

                Spacer(minLength: 6)

                if !snap.hasOutfitToday {
                    Text(widgetPrompt)
                        .font(.system(size: 16, weight: .bold, design: .rounded))
                        .foregroundStyle(.primary)
                        .multilineTextAlignment(.center)
                        .lineLimit(2)
                        .minimumScaleFactor(0.85)
                        .frame(maxWidth: .infinity, alignment: .center)
                        .padding(.horizontal, 4)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)

            // Right side: Large borderless outfit (with bottom-left flame overlay) or centered streak flame
            Group {
                if snap.hasOutfitToday {
                    outfitPreviewBox(cornerRadius: 16, innerPadding: 0)
                        .overlay(alignment: .bottomLeading) {
                            streakFlameView(flameSize: 36, numberSize: 13)
                                .padding(.leading, 4)
                                .padding(.bottom, 4)
                        }
                } else {
                    ZStack {
                        RoundedRectangle(cornerRadius: 18, style: .continuous)
                            .fill(Color(.secondarySystemBackground))
                        streakFlameView(flameSize: 58, numberSize: 20)
                    }
                }
            }
            .frame(width: 124)
            .frame(maxHeight: .infinity)
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .widgetBackground(Color(.systemBackground))
    }

    // MARK: - Borderless Outfit Preview Box (Maximized size, zero border)
    @ViewBuilder
    private func outfitPreviewBox(cornerRadius: CGFloat = 16, innerPadding: CGFloat = 0) -> some View {
        let resolvedImage: UIImage? = entry.outfitImage ?? KlozetWidgetSnapshot.loadCachedImage()

        ZStack {
            Color.white
            if let uiImage = resolvedImage {
                Image(uiImage: uiImage)
                    .resizable()
                    .scaledToFit()
                    .padding(innerPadding)
            } else {
                Image(systemName: "tshirt.fill")
                    .font(.system(size: 28))
                    .foregroundStyle(klozetPink)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
    }
}

struct KlozetTodayWidget: Widget {
    let kind: String = "KlozetTodayWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: KlozetTodayProvider()) { entry in
            KlozetTodayWidgetView(entry: entry)
        }
        .configurationDisplayName("Kloe · Outfit y Clima")
        .description("Mira tu look del día, tu racha y el tiempo de tu ciudad.")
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
