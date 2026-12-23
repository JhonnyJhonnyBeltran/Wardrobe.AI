import SwiftUI
import WidgetKit
import UIKit

private let klozetPink = Color(red: 1.0, green: 102.0 / 255.0, blue: 196.0 / 255.0)
private let streakRed = Color(red: 1.0, green: 59.0 / 255.0, blue: 48.0 / 255.0)
private let streakGreen = Color(red: 34.0 / 255.0, green: 197.0 / 255.0, blue: 94.0 / 255.0)
private let streakBlue = Color(red: 0.0, green: 122.0 / 255.0, blue: 1.0)
private let streakGold = Color(red: 245.0 / 255.0, green: 158.0 / 255.0, blue: 11.0 / 255.0)

/// Small-only Klozet Widget replicating the exact final launch mockups:
/// - Empty state (no outfit today):
///   Top-left weather icon + temp + city underneath;
///   Bottom-left oversized pink K mascot peeking from the corner;
///   Center-right large Flame PNG + streak number + crisp short prompt below.
/// - Active state (outfit assigned today):
///   Top-left weather icon + temp + city underneath;
///   Middle-left colored Flame PNG + streak number;
///   Bottom-left oversized monochrome K mascot (black in light mode, white in dark mode) peeking from the corner;
///   Right half full-height borderless transparent composed outfit.
struct KlozetTodayWidgetView: View {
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

    private var isStreakLost: Bool {
        !snap.hasOutfitToday && (snap.streakLost ?? false)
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

    private var dontBreakStreakPrompt: String {
        let lang = Locale.preferredLanguages.first?.prefix(2).lowercased() ?? "es"
        switch String(lang) {
        case "en": return "Don't break your streak"
        case "fr": return "Ne casse pas ta série"
        case "de": return "Brich deine Serie nicht"
        case "it": return "Non rompere la serie"
        case "pt": return "Não quebres a série"
        default: return "No rompas la racha"
        }
    }

    private var isLongInactiveLost: Bool {
        !snap.hasOutfitToday && (snap.streakLost ?? false) && (snap.daysSinceLastOutfit ?? 0) > 2
    }

    private var sadHolaPrompt: String {
        let lang = Locale.preferredLanguages.first?.prefix(2).lowercased() ?? "es"
        switch String(lang) {
        case "en": return "Hello?"
        case "fr": return "Coucou ?"
        case "de": return "Hallo?"
        case "it": return "Ciao?"
        case "pt": return "Olá?"
        default: return "Hola?"
        }
    }

    private var sadRememberMePrompt: String {
        let lang = Locale.preferredLanguages.first?.prefix(2).lowercased() ?? "es"
        switch String(lang) {
        case "en": return "Remember me?"
        case "fr": return "Tu te souviens de moi ?"
        case "de": return "Erinnerst du dich an mich?"
        case "it": return "Ti ricordi di me?"
        case "pt": return "Lembras-te de mim?"
        default: return "Te acuerdas de mí?"
        }
    }

    /// Alternates continuously throughout the day (every 30 minutes) between
    /// the two active empty/sad widget variants.
    private var shouldShowUrgentStreakVariant: Bool {
        let comps = Calendar.current.dateComponents([.hour, .minute], from: entry.date)
        let slot = (comps.hour ?? 0) * 2 + ((comps.minute ?? 0) / 30)
        return slot % 2 == 1
    }

    /// 6-tier progressive streak colors matching the web app 1:1:
    /// 0/inactive = gray disabled, 1+ pink, 7+ red, 30+ green (glow), 50+ blue (glow), 100+ gold (glow)
    private var streakStyle: (color: Color, hasGlow: Bool) {
        guard isStreakLit else {
            let disabledGray = colorScheme == .dark
                ? Color(white: 0.48)
                : Color(white: 0.68)
            return (disabledGray, false)
        }
        if streakDays >= 100 { return (streakGold, true) }
        if streakDays >= 50 { return (streakBlue, true) }
        if streakDays >= 30 { return (streakGreen, true) }
        if streakDays >= 7 { return (streakRed, false) }
        return (klozetPink, false)
    }

    /// Sharp localized short prompts
    private var widgetPrompt: String {
        let lang = Locale.preferredLanguages.first?.prefix(2).lowercased() ?? "es"
        let promptsByLang: [String: [String]] = [
            "en": ["What’s the fit today?", "Keep your streak", "Pick today’s look", "Plan your outfit"],
            "fr": ["Quel look aujourd’hui ?", "Garde ta série", "Choisis ta tenue", "Prépare ton look"],
            "de": ["Was ziehst du an?", "Halt deine Serie", "Wähl dein Outfit", "Plan deinen Look"],
            "it": ["Che look scegli oggi?", "Salva la serie", "Scegli il tuo look", "Pianifica l’outfit"],
            "pt": ["Qual o look de hoje?", "Mantém a série", "Escolhe o teu look", "Planeia o outfit"],
        ]
        let prompts = promptsByLang[String(lang)] ?? [
            "¿Qué te pones hoy?",
            "No rompas la racha",
            "Elige tu look hoy",
            "Planea tu outfit"
        ]
        let hour = Calendar.current.component(.hour, from: entry.date)
        let day = Calendar.current.component(.day, from: entry.date)
        let idx = abs((day * 3 + hour / 4)) % prompts.count
        return prompts[idx]
    }

    var body: some View {
        let deepLink = URL(string: "klozet://closet?tab=calendar&day=today")!

        Group {
            if snap.hasOutfitToday {
                activeOutfitView(pinkVariant: shouldShowUrgentStreakVariant)
            } else if isLongInactiveLost {
                if shouldShowUrgentStreakVariant {
                    sadRememberMeLayout
                } else {
                    sadHolaLayout
                }
            } else if shouldShowUrgentStreakVariant {
                urgentStreakLayout
            } else {
                recoverStreakLayout
            }
        }
        .widgetURL(deepLink)
    }

    // MARK: - Live Weather Symbol Resolver (day & night, high-contrast in Light & Dark Mode)
    private var weatherSymbolData: (name: String, primary: Color, secondary: Color?) {
        let cond = snap.condition?.lowercased() ?? "sunny"
        let isDay = snap.isDay ?? true
        let cloudColor = colorScheme == .dark ? Color(white: 0.78) : Color(white: 0.55)
        let sunColor = Color(red: 1.0, green: 0.76, blue: 0.12)
        let moonColor = Color(red: 0.36, green: 0.42, blue: 0.88)
        let rainColor = Color(red: 0.16, green: 0.66, blue: 0.96)

        switch cond {
        case "storm", "thunder", "thunderstorm":
            return ("cloud.bolt.rain.fill", cloudColor, sunColor)
        case "rain", "drizzle", "shower":
            return ("cloud.rain.fill", cloudColor, rainColor)
        case "snow":
            return ("snowflake", rainColor, nil)
        case "partly_cloudy":
            return isDay
                ? ("cloud.sun.fill", cloudColor, sunColor)
                : ("cloud.moon.fill", cloudColor, moonColor)
        case "cloudy", "cloud", "overcast", "fog":
            return ("cloud.fill", cloudColor, nil)
        case "clear_night":
            return ("moon.stars.fill", moonColor, nil)
        default:
            return isDay
                ? ("sun.max.fill", sunColor, nil)
                : ("moon.stars.fill", moonColor, nil)
        }
    }

    /// Top-left Weather + Temp (icon always compact & visible on the left) + City directly underneath
    @ViewBuilder
    private func weatherHeaderBlock(
        iconSize: CGFloat,
        tempSize: CGFloat,
        degreeSize: CGFloat,
        citySize: CGFloat,
        onVibrantBackground: Bool = false,
        allWhite: Bool = false
    ) -> some View {
        let sym = weatherSymbolData
        let primaryIconColor: Color = allWhite
            ? .white
            : (onVibrantBackground && sym.name.contains("sun")
                ? Color(red: 1.0, green: 0.88, blue: 0.28)
                : (onVibrantBackground && sym.name.contains("cloud") ? .white : sym.primary))
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .center, spacing: 4) {
                Group {
                    if !allWhite, let secondary = sym.secondary {
                        Image(systemName: sym.name)
                            .symbolRenderingMode(.palette)
                            .foregroundStyle(primaryIconColor, onVibrantBackground ? Color(red: 1.0, green: 0.88, blue: 0.28) : secondary)
                    } else {
                        Image(systemName: sym.name)
                            .symbolRenderingMode(.monochrome)
                            .foregroundStyle(primaryIconColor)
                    }
                }
                .font(.system(size: iconSize, weight: .medium))
                .frame(width: iconSize + 4, height: iconSize + 4, alignment: .center)
                .fixedSize()

                HStack(alignment: .top, spacing: 0) {
                    Text(tempNumberText)
                        .font(.system(size: tempSize, weight: .regular, design: .rounded))
                        .monospacedDigit()
                        .lineLimit(1)
                    Text("°")
                        .font(.system(size: degreeSize, weight: .regular, design: .rounded))
                        .lineLimit(1)
                        .padding(.top, 1)
                }
                .foregroundStyle((onVibrantBackground || allWhite) ? Color.white : Color.primary)
                .fixedSize(horizontal: true, vertical: false)
            }
            .fixedSize(horizontal: true, vertical: false)

            Text(snap.city)
                .font(.system(size: citySize, weight: .regular, design: .rounded))
                .foregroundStyle((onVibrantBackground || allWhite) ? Color.white.opacity(0.95) : Color.primary.opacity(0.82))
                .lineLimit(1)
                .truncationMode(.tail)
                .padding(.leading, iconSize * 0.75)
                .offset(y: -2)
        }
    }

    /// Exact PNG Flame silhouette + side-by-side plain streak number (zero "d")
    @ViewBuilder
    private func flameWithNumberRow(
        flameW: CGFloat,
        flameH: CGFloat,
        numberSize: CGFloat,
        spacing: CGFloat,
        overrideColor: Color? = nil
    ) -> some View {
        let style = streakStyle
        let effectiveColor = overrideColor ?? style.color
        let effectiveGlow = overrideColor == nil && style.hasGlow
        HStack(alignment: .center, spacing: spacing) {
            ZStack {
                if effectiveGlow {
                    Image("StreakFlame")
                        .renderingMode(.template)
                        .resizable()
                        .scaledToFit()
                        .frame(width: flameW * 1.1, height: flameH * 1.1)
                        .foregroundStyle(effectiveColor.opacity(0.45))
                        .blur(radius: 5)
                }

                Image("StreakFlame")
                    .renderingMode(.template)
                    .resizable()
                    .scaledToFit()
                    .frame(width: flameW, height: flameH)
                    .foregroundStyle(effectiveColor)
                    .shadow(color: effectiveGlow ? effectiveColor.opacity(0.55) : .clear, radius: effectiveGlow ? 5 : 0)
            }

            Text("\(streakDays)")
                .font(.system(size: numberSize, weight: .bold, design: .rounded))
                .monospacedDigit()
                .foregroundStyle(effectiveColor)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .fixedSize(horizontal: true, vertical: false)
    }

    // MARK: - 1. RECOVER STREAK STATE ("Recupera tu racha" — soft white→pink gradient + pink Kloe + grey flame & number)
    private var recoverStreakLayout: some View {
        let softPinkGradient = LinearGradient(
            gradient: Gradient(colors: colorScheme == .dark
                ? [
                    Color(red: 0.13, green: 0.11, blue: 0.14),
                    Color(red: 0.22, green: 0.12, blue: 0.19),
                    Color(red: 0.30, green: 0.13, blue: 0.24)
                ]
                : [
                    Color.white,
                    Color(red: 1.0, green: 0.92, blue: 0.97),
                    Color(red: 1.0, green: 0.80, blue: 0.92)
                ]
            ),
            startPoint: .top,
            endPoint: .bottom
        )
        let mutedGray = colorScheme == .dark
            ? Color(white: 0.62)
            : Color(red: 0.67, green: 0.65, blue: 0.67)

        return GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height

            ZStack(alignment: .topLeading) {
                // Bottom-left giant peeking Pink K mascot
                Image("KloeMascotPink")
                    .resizable()
                    .scaledToFit()
                    .frame(width: w * 0.64, height: h * 0.68)
                    .rotationEffect(.degrees(-8))
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                    .offset(x: -w * 0.14, y: h * 0.16)

                // Top-left Weather + Temp + City
                weatherHeaderBlock(iconSize: 19, tempSize: 24, degreeSize: 16, citySize: 11)
                    .padding(.top, 9)
                    .padding(.leading, 10)

                // Center-right large Grey Flame + Grey Streak Number + "Recupera tu racha" underneath
                VStack(alignment: .trailing, spacing: 5) {
                    Spacer(minLength: h * 0.24)

                    HStack(alignment: .center, spacing: 4) {
                        Image("StreakFlame")
                            .renderingMode(.template)
                            .resizable()
                            .scaledToFit()
                            .frame(width: w * 0.31, height: w * 0.36)
                            .foregroundStyle(mutedGray)

                        Text("\(streakDays)")
                            .font(.system(size: w * 0.30, weight: .bold, design: .rounded))
                            .monospacedDigit()
                            .foregroundStyle(mutedGray)
                            .lineLimit(1)
                            .minimumScaleFactor(0.6)
                    }
                    .fixedSize(horizontal: true, vertical: false)
                    .padding(.trailing, 8)

                    Text(recoverStreakPrompt)
                        .font(.system(size: 11.5, weight: .bold, design: .rounded))
                        .foregroundStyle(.primary)
                        .multilineTextAlignment(.trailing)
                        .lineLimit(2)
                        .minimumScaleFactor(0.8)
                        .frame(maxWidth: w * 0.62, alignment: .trailing)
                        .padding(.trailing, 8)

                    Spacer(minLength: 8)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .widgetBackground {
            softPinkGradient
        }
    }

    // MARK: - 2. ACTIVE STATE (Outfit assigned today — rotates between classic white/dark and Klozet Pink + all-white)
    @ViewBuilder
    private func activeOutfitView(pinkVariant: Bool) -> some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            let resolvedImage: UIImage? = entry.outfitImage ?? KlozetWidgetSnapshot.loadCachedImage()
            let mascotAssetName = (pinkVariant || colorScheme == .dark) ? "KloeMascotWhite" : "KloeMascotBlack"

            ZStack(alignment: .topLeading) {
                // Bottom-left giant peeking K mascot (White on pink/dark, Black on light)
                Image(mascotAssetName)
                    .resizable()
                    .scaledToFit()
                    .frame(width: w * 0.64, height: h * 0.68)
                    .rotationEffect(.degrees(-8))
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                    .offset(x: -w * 0.08, y: h * 0.21)

                // Left column: Top-left Weather + City, then Flame + Streak Number
                VStack(alignment: .leading, spacing: 5) {
                    weatherHeaderBlock(
                        iconSize: 17,
                        tempSize: 22,
                        degreeSize: 15,
                        citySize: 10.5,
                        allWhite: pinkVariant
                    )

                    flameWithNumberRow(
                        flameW: 25,
                        flameH: 30,
                        numberSize: 26,
                        spacing: 3,
                        overrideColor: pinkVariant ? .white : nil
                    )
                    .padding(.leading, 4)

                    Spacer(minLength: 0)
                }
                .padding(.top, 9)
                .padding(.leading, 9)
                .frame(width: w * 0.54, height: h, alignment: .topLeading)

                // Right side: Balanced borderless transparent composed outfit
                Group {
                    if let uiImage = resolvedImage {
                        Image(uiImage: uiImage)
                            .resizable()
                            .scaledToFit()
                    } else {
                        Image(systemName: "tshirt.fill")
                            .font(.system(size: 32))
                            .foregroundStyle(pinkVariant ? Color.white : klozetPink)
                    }
                }
                .frame(width: w * 0.42, height: h - 26, alignment: .center)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
                .padding(.trailing, 8)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .widgetBackground(pinkVariant ? klozetPink : Color(.systemBackground))
    }

    // MARK: - 3. URGENT STREAK STATE ("No rompas la racha" red-orange gradient + sweating black Kloe)
    private var urgentStreakLayout: some View {
        let sweatBlue = Color(red: 0.30, green: 0.65, blue: 1.0)
        let mutedFlame = Color(red: 0.68, green: 0.31, blue: 0.16)
        let gradient = LinearGradient(
            gradient: Gradient(colors: [
                Color(red: 1.0, green: 0.18, blue: 0.18),
                Color(red: 1.0, green: 0.40, blue: 0.24),
                Color(red: 1.0, green: 0.60, blue: 0.28)
            ]),
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )

        return GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height

            ZStack(alignment: .topLeading) {
                // Bottom-left giant peeking Black Kloe mascot with 2 blue sweat drops
                ZStack {
                    Image("KloeMascotBlack")
                        .resizable()
                        .scaledToFit()
                        .frame(width: w * 0.66, height: h * 0.74)
                        .rotationEffect(.degrees(10))

                    // Top cleft sweat drop
                    SweatDropShape()
                        .fill(sweatBlue)
                        .frame(width: w * 0.06, height: h * 0.088)
                        .rotationEffect(.degrees(6))
                        .offset(x: w * 0.01, y: -h * 0.25)

                    // Right cheek sweat drop
                    SweatDropShape()
                        .fill(sweatBlue)
                        .frame(width: w * 0.055, height: h * 0.082)
                        .rotationEffect(.degrees(12))
                        .offset(x: w * 0.20, y: -h * 0.05)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                .offset(x: -w * 0.16, y: h * 0.14)

                // Top-left Weather + White Temp + White City
                weatherHeaderBlock(
                    iconSize: 19,
                    tempSize: 25,
                    degreeSize: 17,
                    citySize: 11,
                    onVibrantBackground: true
                )
                .padding(.top, 9)
                .padding(.leading, 10)

                // Right side: Large muted burnt-orange Flame + "Recupera tu racha" in crisp white
                VStack(alignment: .center, spacing: 6) {
                    Spacer(minLength: h * 0.26)

                    Image("StreakFlame")
                        .renderingMode(.template)
                        .resizable()
                        .scaledToFit()
                        .frame(width: w * 0.34, height: h * 0.38)
                        .foregroundStyle(mutedFlame)

                    Text(dontBreakStreakPrompt)
                        .font(.system(size: 11.5, weight: .heavy, design: .rounded))
                        .foregroundStyle(.white)
                        .multilineTextAlignment(.center)
                        .lineLimit(2)
                        .minimumScaleFactor(0.8)
                        .frame(maxWidth: w * 0.56)

                    Spacer(minLength: 10)
                }
                .padding(.trailing, 8)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .widgetBackground {
            gradient
        }
    }

    // MARK: - 4. SAD >2 DAYS VARIANT A ("Hola?" deep navy→black + crying Pink Kloe centered)
    private var sadHolaLayout: some View {
        let tearBlue = Color(red: 0.30, green: 0.67, blue: 1.0)
        let navyGradient = LinearGradient(
            gradient: Gradient(colors: [
                Color(red: 0.01, green: 0.09, blue: 0.44),
                Color(red: 0.01, green: 0.05, blue: 0.24),
                Color(red: 0.005, green: 0.01, blue: 0.05)
            ]),
            startPoint: .top,
            endPoint: .bottom
        )

        return GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height

            ZStack(alignment: .topLeading) {
                // Top-left Weather + White Temp + White City
                weatherHeaderBlock(
                    iconSize: 19,
                    tempSize: 25,
                    degreeSize: 17,
                    citySize: 11,
                    onVibrantBackground: true
                )
                .padding(.top, 9)
                .padding(.leading, 10)

                // Center bold white "Hola?"
                Text(sadHolaPrompt)
                    .font(.system(size: 13, weight: .heavy, design: .rounded))
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.top, h * 0.22)

                // Bottom-center crying Pink Kloe with 2 blue teardrops
                ZStack {
                    Image("KloeMascotPink")
                        .resizable()
                        .scaledToFit()
                        .frame(width: w * 0.72, height: h * 0.72)

                    // Left eye tear
                    SweatDropShape()
                        .fill(tearBlue)
                        .frame(width: w * 0.06, height: h * 0.088)
                        .offset(x: -w * 0.16, y: -h * 0.08)

                    // Right eye tear
                    SweatDropShape()
                        .fill(tearBlue)
                        .frame(width: w * 0.06, height: h * 0.088)
                        .offset(x: w * 0.16, y: -h * 0.04)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                .offset(y: h * 0.12)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .widgetBackground {
            navyGradient
        }
    }

    // MARK: - 5. SAD >2 DAYS VARIANT B ("Te acuerdas de mí?" black→pink + crying Black Kloe + broken heart)
    private var sadRememberMeLayout: some View {
        let tearBlue = Color(red: 0.30, green: 0.67, blue: 1.0)
        let darkPinkGradient = LinearGradient(
            gradient: Gradient(colors: [
                Color(red: 0.03, green: 0.03, blue: 0.04),
                Color(red: 0.37, green: 0.27, blue: 0.35),
                Color(red: 0.96, green: 0.65, blue: 0.92)
            ]),
            startPoint: .top,
            endPoint: .bottom
        )

        return GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height

            ZStack(alignment: .topLeading) {
                // Bottom-left crying Black Kloe with 2 blue teardrops
                ZStack {
                    Image("KloeMascotBlack")
                        .resizable()
                        .scaledToFit()
                        .frame(width: w * 0.62, height: h * 0.70)
                        .rotationEffect(.degrees(8))

                    // Left eye tear
                    SweatDropShape()
                        .fill(tearBlue)
                        .frame(width: w * 0.055, height: h * 0.082)
                        .offset(x: -w * 0.14, y: -h * 0.06)

                    // Right eye tear
                    SweatDropShape()
                        .fill(tearBlue)
                        .frame(width: w * 0.055, height: h * 0.082)
                        .offset(x: w * 0.10, y: -h * 0.01)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                .offset(x: -w * 0.08, y: h * 0.12)

                // Top-left Weather + White Temp + White City
                weatherHeaderBlock(
                    iconSize: 19,
                    tempSize: 25,
                    degreeSize: 17,
                    citySize: 11,
                    onVibrantBackground: true
                )
                .padding(.top, 9)
                .padding(.leading, 10)

                // Center bold white "Te acuerdas de mí?"
                Text(sadRememberMePrompt)
                    .font(.system(size: 12.5, weight: .heavy, design: .rounded))
                    .foregroundStyle(.white)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
                    .frame(maxWidth: w * 0.88)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.top, h * 0.28)

                // Bottom-right Black Broken Heart
                BrokenHeartShape()
                    .fill(Color.black)
                    .frame(width: w * 0.34, height: h * 0.28)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
                    .padding(.trailing, 14)
                    .padding(.bottom, 22)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .widgetBackground {
            darkPinkGradient
        }
    }
}

/// Crisp broken heart vector shape for the "Te acuerdas de mí?" widget
private struct BrokenHeartShape: Shape {
    func path(in rect: CGRect) -> Path {
        let w = rect.width
        let h = rect.height
        var path = Path()

        // Left half of heart with jagged crack
        path.move(to: CGPoint(x: w * 0.47, y: h * 0.25))
        path.addCurve(
            to: CGPoint(x: w * 0.02, y: h * 0.36),
            control1: CGPoint(x: w * 0.35, y: h * 0.02),
            control2: CGPoint(x: w * 0.02, y: h * 0.06)
        )
        path.addCurve(
            to: CGPoint(x: w * 0.48, y: h * 0.96),
            control1: CGPoint(x: w * 0.02, y: h * 0.64),
            control2: CGPoint(x: w * 0.30, y: h * 0.82)
        )
        path.addLine(to: CGPoint(x: w * 0.43, y: h * 0.68))
        path.addLine(to: CGPoint(x: w * 0.51, y: h * 0.50))
        path.addLine(to: CGPoint(x: w * 0.40, y: h * 0.36))
        path.closeSubpath()

        // Right half of heart with matching jagged crack
        path.move(to: CGPoint(x: w * 0.54, y: h * 0.25))
        path.addLine(to: CGPoint(x: w * 0.48, y: h * 0.36))
        path.addLine(to: CGPoint(x: w * 0.58, y: h * 0.50))
        path.addLine(to: CGPoint(x: w * 0.50, y: h * 0.68))
        path.addLine(to: CGPoint(x: w * 0.53, y: h * 0.96))
        path.addCurve(
            to: CGPoint(x: w * 0.98, y: h * 0.36),
            control1: CGPoint(x: w * 0.72, y: h * 0.82),
            control2: CGPoint(x: w * 0.98, y: h * 0.64)
        )
        path.addCurve(
            to: CGPoint(x: w * 0.54, y: h * 0.25),
            control1: CGPoint(x: w * 0.98, y: h * 0.06),
            control2: CGPoint(x: w * 0.65, y: h * 0.02)
        )
        path.closeSubpath()

        return path
    }
}

/// Crisp teardrop vector shape for Kloe's sweat drops in the lost-streak widget
private struct SweatDropShape: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        let w = rect.width
        let h = rect.height
        path.move(to: CGPoint(x: w * 0.5, y: 0))
        path.addCurve(
            to: CGPoint(x: w, y: h * 0.65),
            control1: CGPoint(x: w * 0.72, y: h * 0.25),
            control2: CGPoint(x: w, y: h * 0.45)
        )
        path.addArc(
            center: CGPoint(x: w * 0.5, y: h * 0.65),
            radius: w * 0.5,
            startAngle: .degrees(0),
            endAngle: .degrees(180),
            clockwise: false
        )
        path.addCurve(
            to: CGPoint(x: w * 0.5, y: 0),
            control1: CGPoint(x: 0, y: h * 0.45),
            control2: CGPoint(x: w * 0.28, y: h * 0.25)
        )
        path.closeSubpath()
        return path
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
