import SwiftUI
import WidgetKit
import UIKit

private let klozetPink = Color(red: 1.0, green: 102.0 / 255.0, blue: 196.0 / 255.0)
private let streakOrange = Color(red: 1.0, green: 122.0 / 255.0, blue: 0.0)
private let streakRed = Color(red: 1.0, green: 59.0 / 255.0, blue: 48.0 / 255.0)
private let streakGreen = Color(red: 34.0 / 255.0, green: 197.0 / 255.0, blue: 94.0 / 255.0)
private let streakBlue = Color(red: 0.0, green: 122.0 / 255.0, blue: 1.0)
private let streakGold = Color(red: 245.0 / 255.0, green: 158.0 / 255.0, blue: 11.0 / 255.0)

/// 1:1 Klozet Small Widget built with real 3D shaded PNG assets (zero weather/temp/city):
/// 1. Active Outfit Light — soft white→blush BG, 3D flame + streak, KloePinkSurprised (built-in rays), full-height outfit.
///    Active Outfit Pink  — #FF66C4 BG, solid white flame (no inner cutout) + white streak, KloeMascotWhite, full-height outfit.
/// 2. Empty Today — "¿Qué te pones hoy?" (NO flame, blush-pink gradient, KloeBlushSparkle centered, dark-navy title).
/// 3. Urgent / Recover — "Recupera tu racha" (coral-orange gradient, high-contrast white title, KloeBlackCrying, white-outlined 3D flame).
/// 4. Sad >2 days A — "Te acuerdas de mí?" (midnight purple gradient, KloeBlackCrying + 3D WidgetBrokenHeart).
/// 5. Sad >2 days B — "hola?" (midnight purple gradient, KloePinkCrying + 3D WidgetQuestionMark).
struct KlozetTodayWidgetView: View {
    @Environment(\.colorScheme) private var colorScheme
    let entry: KlozetTodayEntry

    private var snap: KlozetWidgetSnapshot { entry.snapshot }

    private var streakDays: Int {
        max(0, snap.streak ?? 0)
    }

    private var isStreakLit: Bool {
        let active = snap.streakActiveToday ?? snap.hasOutfitToday
        return active && streakDays > 0
    }

    private var isLongInactiveLost: Bool {
        !snap.hasOutfitToday && (snap.streakLost ?? false) && (snap.daysSinceLastOutfit ?? 0) > 2
    }

    private var recoverStreakPrompt: String {
        let lang = Locale.preferredLanguages.first?.prefix(2).lowercased() ?? "es"
        switch String(lang) {
        case "en": return "Recover your streak"
        case "fr": return "Récupère ta série"
        case "de": return "Rette deine Serie"
        case "it": return "Recupera la serie"
        case "pt": return "Recupera a série"
        default: return "Recupera tu racha"
        }
    }

    private var whatToWearPrompt: String {
        let lang = Locale.preferredLanguages.first?.prefix(2).lowercased() ?? "es"
        switch String(lang) {
        case "en": return "What’s the fit today?"
        case "fr": return "Tu mets quoi hoy ?"
        case "de": return "Was ziehst du an?"
        case "it": return "Cosa metti oggi?"
        case "pt": return "O que vestes hoje?"
        default: return "¿Qué te pones hoy?"
        }
    }

    private var sadHolaPrompt: String {
        let lang = Locale.preferredLanguages.first?.prefix(2).lowercased() ?? "es"
        switch String(lang) {
        case "en": return "hello?"
        case "fr": return "coucou?"
        case "de": return "hallo?"
        case "it": return "ciao?"
        case "pt": return "olá?"
        default: return "hola?"
        }
    }

    private var sadRememberMePrompt: String {
        let lang = Locale.preferredLanguages.first?.prefix(2).lowercased() ?? "es"
        switch String(lang) {
        case "en": return "Remember me?"
        case "fr": return "Tu te souviens de moi ?"
        case "de": return "Erinnerst du dich?"
        case "it": return "Ti ricordi di me?"
        case "pt": return "Lembras-te de mim?"
        default: return "Te acuerdas de mí?"
        }
    }

    /// Alternates continuously every 30 minutes between the two variants of each state.
    private var shouldShowAlternateVariant: Bool {
        let comps = Calendar.current.dateComponents([.hour, .minute], from: entry.date)
        let slot = (comps.hour ?? 0) * 2 + ((comps.minute ?? 0) / 30)
        return slot % 2 == 1
    }

    /// Progressive streak accent color (defaults to vibrant warm orange matching the 3D flame mockups)
    private var streakAccentColor: Color {
        guard isStreakLit else { return streakOrange }
        if streakDays >= 100 { return streakGold }
        if streakDays >= 50 { return streakBlue }
        if streakDays >= 30 { return streakGreen }
        if streakDays >= 7 { return streakRed }
        return streakOrange
    }

    var body: some View {
        let deepLink = URL(string: "klozet://closet?tab=calendar&day=today")!

        Group {
            if snap.hasOutfitToday {
                activeOutfitView(pinkVariant: shouldShowAlternateVariant)
            } else if isLongInactiveLost {
                if shouldShowAlternateVariant {
                    sadHolaLayout
                } else {
                    sadRememberMeLayout
                }
            } else if shouldShowAlternateVariant {
                recoverStreakUrgentLayout
            } else {
                whatToWearPromptLayout
            }
        }
        .widgetURL(deepLink)
    }

    // MARK: - 1. ACTIVE OUTFIT STATE (Light & Pink variants rotating every 30m)
    @ViewBuilder
    private func activeOutfitView(pinkVariant: Bool) -> some View {
        let lightBg = LinearGradient(
            gradient: Gradient(colors: colorScheme == .dark
                ? [
                    Color(red: 0.10, green: 0.10, blue: 0.12),
                    Color(red: 0.13, green: 0.11, blue: 0.14)
                ]
                : [
                    Color(red: 0.96, green: 0.97, blue: 1.0),
                    Color.white,
                    Color(red: 1.0, green: 0.94, blue: 0.98)
                ]
            ),
            startPoint: .top,
            endPoint: .bottom
        )

        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            let resolvedImage: UIImage? = entry.outfitImage ?? KlozetWidgetSnapshot.loadCachedImage()

            ZStack(alignment: .topLeading) {
                // Top-left Flame + Streak Number (solid white flame on pink, 3D flame on light)
                HStack(alignment: .center, spacing: 5) {
                    Image(pinkVariant ? "WidgetFlameWhite" : "WidgetFlame3D")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 28, height: 34)

                    Text("\(streakDays)")
                        .font(.system(size: 31, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(pinkVariant ? Color.white : streakAccentColor)
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                }
                .padding(.top, 11)
                .padding(.leading, 14)

                // Bottom-left 3D Kloe mascot (KloePinkSurprised has built-in clean rays + sweat drop)
                Image(pinkVariant ? "KloeMascotWhite" : "KloePinkSurprised")
                    .resizable()
                    .scaledToFit()
                    .frame(
                        width: pinkVariant ? w * 0.58 : w * 0.66,
                        height: pinkVariant ? h * 0.62 : h * 0.70
                    )
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                    .offset(x: pinkVariant ? 2 : 0, y: h * 0.11)

                // Right half: Full-height borderless transparent composed outfit
                Group {
                    if let uiImage = resolvedImage {
                        Image(uiImage: uiImage)
                            .resizable()
                            .scaledToFit()
                    } else {
                        Image(systemName: "tshirt.fill")
                            .font(.system(size: 34))
                            .foregroundStyle(pinkVariant ? Color.white : klozetPink)
                    }
                }
                .frame(width: w * 0.45, height: h - 14, alignment: .center)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
                .padding(.trailing, 7)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .widgetBackground {
            if pinkVariant {
                klozetPink
            } else {
                lightBg
            }
        }
    }

    // MARK: - 2. EMPTY TODAY STATE — "¿Qué te pones hoy?" (NO flame, blushing Kloe with gold sparkles)
    private var whatToWearPromptLayout: some View {
        let blushGradient = LinearGradient(
            gradient: Gradient(colors: [
                Color(red: 1.0, green: 0.94, blue: 0.98),
                Color(red: 1.0, green: 0.85, blue: 0.94),
                Color(red: 1.0, green: 0.72, blue: 0.88)
            ]),
            startPoint: .top,
            endPoint: .bottom
        )
        let darkInk = Color(red: 0.11, green: 0.06, blue: 0.22)

        return GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height

            VStack(spacing: 4) {
                Image("KloeBlushSparkle")
                    .resizable()
                    .scaledToFit()
                    .frame(width: w * 0.76, height: h * 0.68)
                    .padding(.top, 8)

                Text(whatToWearPrompt)
                    .font(.system(size: 14.5, weight: .heavy, design: .rounded))
                    .foregroundStyle(darkInk)
                    .multilineTextAlignment(.center)
                    .lineLimit(1)
                    .minimumScaleFactor(0.72)
                    .padding(.horizontal, 10)
                    .padding(.bottom, 10)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .widgetBackground {
            blushGradient
        }
    }

    // MARK: - 3. URGENT / RECOVER STREAK STATE — "Recupera tu racha" (Crying Black Kloe + White-Outlined 3D Flame)
    private var recoverStreakUrgentLayout: some View {
        let coralGradient = LinearGradient(
            gradient: Gradient(colors: [
                Color(red: 1.0, green: 0.16, blue: 0.14),
                Color(red: 1.0, green: 0.36, blue: 0.18),
                Color(red: 1.0, green: 0.56, blue: 0.25)
            ]),
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )

        return GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height

            ZStack(alignment: .top) {
                // Top-center high-contrast white "Recupera tu racha"
                Text(recoverStreakPrompt)
                    .font(.system(size: 15, weight: .heavy, design: .rounded))
                    .foregroundStyle(.white)
                    .shadow(color: Color(red: 0.45, green: 0.04, blue: 0.0).opacity(0.38), radius: 3, y: 1.5)
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
                    .padding(.horizontal, 8)
                    .padding(.top, 13)

                // Bottom-left real 3D crying Black Kloe with glossy blue tears
                Image("KloeBlackCrying")
                    .resizable()
                    .scaledToFit()
                    .frame(width: w * 0.68, height: h * 0.76)
                    .rotationEffect(.degrees(3))
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                    .offset(x: -w * 0.08, y: h * 0.10)

                // Center-right crisp white-outlined 3D Orange-Gold Flame
                Image("WidgetFlame3DOutlined")
                    .resizable()
                    .scaledToFit()
                    .frame(width: w * 0.39, height: h * 0.44)
                    .shadow(color: Color.black.opacity(0.16), radius: 5, y: 2)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
                    .padding(.trailing, 10)
                    .offset(y: h * 0.07)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .widgetBackground {
            coralGradient
        }
    }

    // MARK: - 4. SAD >2 DAYS VARIANT A — "Te acuerdas de mí?" (Crying Black Kloe + 3D Broken Heart)
    private var sadRememberMeLayout: some View {
        let midnightPurpleGradient = LinearGradient(
            gradient: Gradient(colors: [
                Color(red: 0.16, green: 0.06, blue: 0.30),
                Color(red: 0.28, green: 0.11, blue: 0.49),
                Color(red: 0.43, green: 0.17, blue: 0.67)
            ]),
            startPoint: .top,
            endPoint: .bottom
        )

        return GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height

            ZStack(alignment: .top) {
                // Top-center bold white "Te acuerdas de mí?"
                Text(sadRememberMePrompt)
                    .font(.system(size: 15, weight: .heavy, design: .rounded))
                    .foregroundStyle(.white)
                    .shadow(color: Color.black.opacity(0.30), radius: 3, y: 1.5)
                    .multilineTextAlignment(.center)
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
                    .padding(.horizontal, 8)
                    .padding(.top, h * 0.16)

                // Bottom-left real 3D crying Black Kloe tilted slightly
                Image("KloeBlackCrying")
                    .resizable()
                    .scaledToFit()
                    .frame(width: w * 0.62, height: h * 0.70)
                    .rotationEffect(.degrees(8))
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                    .offset(x: -w * 0.08, y: h * 0.11)

                // Bottom-right large real 3D Glossy Pink-Purple Broken Heart
                Image("WidgetBrokenHeart")
                    .resizable()
                    .scaledToFit()
                    .frame(width: w * 0.39, height: h * 0.34)
                    .shadow(color: Color(red: 1.0, green: 0.25, blue: 0.70).opacity(0.35), radius: 7, y: 3)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
                    .padding(.trailing, 10)
                    .padding(.bottom, 20)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .widgetBackground {
            midnightPurpleGradient
        }
    }

    // MARK: - 5. SAD >2 DAYS VARIANT B — "hola?" (Crying Pink Kloe + 3D Blue Question Mark)
    private var sadHolaLayout: some View {
        let purpleGradient = LinearGradient(
            gradient: Gradient(colors: [
                Color(red: 0.09, green: 0.03, blue: 0.19),
                Color(red: 0.16, green: 0.06, blue: 0.30),
                Color(red: 0.27, green: 0.10, blue: 0.46)
            ]),
            startPoint: .top,
            endPoint: .bottom
        )

        return GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height

            ZStack(alignment: .top) {
                // Top-center big bold white lowercase "hola?"
                Text(sadHolaPrompt)
                    .font(.system(size: 27, weight: .heavy, design: .rounded))
                    .foregroundStyle(.white)
                    .shadow(color: Color.black.opacity(0.28), radius: 3, y: 2)
                    .padding(.top, 9)

                // Bottom-left real 3D crying Pink Kloe
                Image("KloePinkCrying")
                    .resizable()
                    .scaledToFit()
                    .frame(width: w * 0.64, height: h * 0.72)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                    .offset(x: w * 0.03, y: h * 0.10)

                // Right side: real 3D glossy blue "?" with teardrop dot
                Image("WidgetQuestionMark")
                    .resizable()
                    .scaledToFit()
                    .frame(width: w * 0.36, height: h * 0.52)
                    .shadow(color: Color(red: 0.30, green: 0.80, blue: 1.0).opacity(0.42), radius: 7, y: 0)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
                    .padding(.trailing, 8)
                    .offset(y: h * 0.10)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .widgetBackground {
            purpleGradient
        }
    }
}

struct KlozetTodayWidget: Widget {
    let kind: String = "KlozetTodayWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: KlozetTodayProvider()) { entry in
            KlozetTodayWidgetView(entry: entry)
        }
        .configurationDisplayName("Kloe · Tu look y racha")
        .description("Mira tu outfit del día y mantén tu racha viva.")
        .supportedFamilies([.systemSmall])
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

    @ViewBuilder
    func widgetBackground<Background: View>(@ViewBuilder _ background: () -> Background) -> some View {
        if #available(iOS 17.0, *) {
            self.containerBackground(for: .widget) {
                background()
            }
        } else {
            self.background(background())
        }
    }
}
