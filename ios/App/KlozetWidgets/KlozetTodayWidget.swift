import SwiftUI
import WidgetKit
import UIKit

private let klozetPink = Color(red: 1.0, green: 102.0 / 255.0, blue: 196.0 / 255.0)
private let klozetPinkDeep = Color(red: 217.0 / 255.0, green: 50.0 / 255.0, blue: 138.0 / 255.0)

private let streakRedOuter = Color(red: 229.0 / 255.0, green: 57.0 / 255.0, blue: 53.0 / 255.0)
private let streakRedInner = Color(red: 1.0, green: 138.0 / 255.0, blue: 128.0 / 255.0)

private let streakGreenOuter = Color(red: 22.0 / 255.0, green: 163.0 / 255.0, blue: 74.0 / 255.0)
private let streakGreenInner = Color(red: 134.0 / 255.0, green: 239.0 / 255.0, blue: 172.0 / 255.0)

private let streakBlueOuter = Color(red: 0.0, green: 102.0 / 255.0, blue: 230.0 / 255.0)
private let streakBlueInner = Color(red: 124.0 / 255.0, green: 196.0 / 255.0, blue: 1.0)

private let streakGoldOuter = Color(red: 217.0 / 255.0, green: 119.0 / 255.0, blue: 6.0 / 255.0)
private let streakGoldInner = Color(red: 253.0 / 255.0, green: 214.0 / 255.0, blue: 102.0 / 255.0)

/// Custom two-tone flame silhouette matching the app's StreakFlameButton SVG 1:1
struct KlozetOuterFlameShape: Shape {
    func path(in rect: CGRect) -> Path {
        let w = rect.width
        let h = rect.height
        var p = Path()
        p.move(to: CGPoint(x: w * 0.52, y: h * 0.04))
        p.addCurve(
            to: CGPoint(x: w * 0.14, y: h * 0.62),
            control1: CGPoint(x: w * 0.36, y: h * 0.25),
            control2: CGPoint(x: w * 0.14, y: h * 0.40)
        )
        p.addCurve(
            to: CGPoint(x: w * 0.50, y: h * 0.96),
            control1: CGPoint(x: w * 0.14, y: h * 0.82),
            control2: CGPoint(x: w * 0.30, y: h * 0.96)
        )
        p.addCurve(
            to: CGPoint(x: w * 0.86, y: h * 0.62),
            control1: CGPoint(x: w * 0.70, y: h * 0.96),
            control2: CGPoint(x: w * 0.86, y: h * 0.82)
        )
        p.addCurve(
            to: CGPoint(x: w * 0.52, y: h * 0.04),
            control1: CGPoint(x: w * 0.86, y: h * 0.38),
            control2: CGPoint(x: w * 0.68, y: h * 0.20)
        )
        p.closeSubpath()
        return p
    }
}

struct KlozetInnerFlameShape: Shape {
    func path(in rect: CGRect) -> Path {
        let w = rect.width
        let h = rect.height
        var p = Path()
        p.move(to: CGPoint(x: w * 0.51, y: h * 0.34))
        p.addCurve(
            to: CGPoint(x: w * 0.28, y: h * 0.68),
            control1: CGPoint(x: w * 0.42, y: h * 0.46),
            control2: CGPoint(x: w * 0.28, y: h * 0.56)
        )
        p.addCurve(
            to: CGPoint(x: w * 0.50, y: h * 0.88),
            control1: CGPoint(x: w * 0.28, y: h * 0.80),
            control2: CGPoint(x: w * 0.38, y: h * 0.88)
        )
        p.addCurve(
            to: CGPoint(x: w * 0.72, y: h * 0.68),
            control1: CGPoint(x: w * 0.62, y: h * 0.88),
            control2: CGPoint(x: w * 0.72, y: h * 0.80)
        )
        p.addCurve(
            to: CGPoint(x: w * 0.51, y: h * 0.34),
            control1: CGPoint(x: w * 0.72, y: h * 0.54),
            control2: CGPoint(x: w * 0.60, y: h * 0.44)
        )
        p.closeSubpath()
        return p
    }
}

/// Apple WidgetKit Widget styled per Apple HIG & Klozet Brand Kit:
/// - Full-bleed layout (.contentMarginsDisabled)
/// - Two-tone custom FlameShape matching the app (pink + second pink, or tier colors) with crisp high-contrast streak number
/// - Empty state: top-left K, top-right horizontal [weather icon + temp] + location right below,
///   centered two-tone flame with readable number inside, and centered crisp prompt respecting margins.
/// - Active outfit state: top-left K, bottom-left compact horizontal [weather icon + temp] (icon always left of temp),
///   large borderless vertical outfit on the right with two-tone flame + readable number overlaid at bottom-left corner.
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

    /// 6-tier two-tone progressive streak colors matching the web app 1:1:
    /// 0/inactive = two-tone gray disabled, 1+ two-tone pink, 7+ red, 30+ green (glow), 50+ blue (glow), 100+ gold (glow)
    private var streakStyle: (outer: Color, inner: Color, hasGlow: Bool) {
        guard isStreakLit else {
            if colorScheme == .dark {
                return (Color(white: 0.40), Color(white: 0.56), false)
            } else {
                return (Color(white: 0.62), Color(white: 0.78), false)
            }
        }
        if streakDays >= 100 { return (streakGoldOuter, streakGoldInner, true) }
        if streakDays >= 50 { return (streakBlueOuter, streakBlueInner, true) }
        if streakDays >= 30 { return (streakGreenOuter, streakGreenInner, true) }
        if streakDays >= 7 { return (streakRedOuter, streakRedInner, false) }
        // 1-6 days: Klozet two-tone pink (signature pink outer + deep rose inner core for crisp number contrast)
        return (klozetPink, klozetPinkDeep, false)
    }

    /// High-contrast number inside the flame (crisp white on rich colored core; white/black adaptive when disabled)
    private var flameNumberColor: Color {
        if !isStreakLit {
            return colorScheme == .dark ? Color.black : Color.white
        }
        return Color.white
    }

    private var flameNumberShadow: Color {
        if !isStreakLit && colorScheme == .dark {
            return Color.white.opacity(0.25)
        }
        return Color.black.opacity(isStreakLit ? 0.38 : 0.22)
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

    /// Two-tone custom Flame matching the app with clearly visible centered streak number (zero "d")
    @ViewBuilder
    private func streakFlameView(flameSize: CGFloat, numberSize: CGFloat) -> some View {
        let style = streakStyle
        let digitsCount = "\(streakDays)".count
        let adaptiveNumberSize: CGFloat = digitsCount >= 3 ? numberSize * 0.76 : (digitsCount == 2 ? numberSize * 0.88 : numberSize)

        ZStack {
            if style.hasGlow {
                KlozetOuterFlameShape()
                    .fill(style.outer.opacity(0.5))
                    .frame(width: flameSize * 1.08, height: flameSize * 1.16)
                    .blur(radius: flameSize * 0.16)
            }

            // Outer flame (solid brand/tier tone)
            KlozetOuterFlameShape()
                .fill(style.outer)
                .frame(width: flameSize, height: flameSize * 1.08)
                .shadow(color: style.hasGlow ? style.outer.opacity(0.6) : .clear, radius: style.hasGlow ? 6 : 0, x: 0, y: 0)

            // Inner two-tone flame core (matching app SVG)
            KlozetInnerFlameShape()
                .fill(style.inner)
                .frame(width: flameSize, height: flameSize * 1.08)

            // Crisp, unmistakably readable streak number centered in the flame belly
            Text("\(streakDays)")
                .font(.system(size: adaptiveNumberSize, weight: .black, design: .rounded))
                .monospacedDigit()
                .foregroundStyle(flameNumberColor)
                .shadow(color: flameNumberShadow, radius: 1.8, x: 0, y: 0.8)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .offset(y: flameSize * 0.14)
        }
        .frame(width: flameSize, height: flameSize * 1.08)
    }

    // MARK: - Square (2x2 systemSmall) — Full-bleed expanded layout
    @ViewBuilder
    private var smallLayout: some View {
        if snap.hasOutfitToday {
            // ACTIVE OUTFIT:
            // Left = K top-left + compact horizontal [icon + temp] bottom-left
            // Right = Large borderless vertical outfit with two-tone streak flame + readable number overlaid at bottom-left corner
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

                // Right: Large borderless outfit + two-tone streak flame overlaid in bottom-left corner
                outfitPreviewBox(cornerRadius: 16, innerPadding: 0)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .overlay(alignment: .bottomLeading) {
                        streakFlameView(flameSize: 36, numberSize: 14.5)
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
            // Middle: centered big two-tone flame with readable streak number inside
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

                streakFlameView(flameSize: 52, numberSize: 19)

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
                            streakFlameView(flameSize: 40, numberSize: 16)
                                .padding(.leading, 4)
                                .padding(.bottom, 4)
                        }
                } else {
                    ZStack {
                        RoundedRectangle(cornerRadius: 18, style: .continuous)
                            .fill(Color(.secondarySystemBackground))
                        streakFlameView(flameSize: 60, numberSize: 22)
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
