import SwiftUI
import WidgetKit
import UIKit

private let klozetPink = Color(red: 1.0, green: 102.0 / 255.0, blue: 196.0 / 255.0)
private let streakOrange = Color(red: 1.0, green: 122.0 / 255.0, blue: 0.0)
private let streakRed = Color(red: 1.0, green: 59.0 / 255.0, blue: 48.0 / 255.0)
private let streakGreen = Color(red: 34.0 / 255.0, green: 197.0 / 255.0, blue: 94.0 / 255.0)
private let streakBlue = Color(red: 0.0, green: 122.0 / 255.0, blue: 1.0)
private let streakGold = Color(red: 245.0 / 255.0, green: 158.0 / 255.0, blue: 11.0 / 255.0)

/// 1:1 Klozet Small Widget matching the final 3D shaded mockups (zero weather/temp/city):
/// 1. Active Outfit (white/soft-pink gradient + 3D flame & streak + 3D Pink Kloe with 4 pink rays + full-height outfit;
///    rotates every 30m with Klozet Pink + white variant).
/// 2. Empty Today — "¿Qué te pones hoy?" (soft blush-pink gradient + white-outlined 3D flame & streak + peeking 3D Pink Kloe with sparkle & motion arcs).
/// 3. Urgent / Recover — "Recupera tu racha" (vibrant coral-orange gradient + crying 3D Black Kloe + glowing 3D orange-gold flame).
/// 4. Sad >2 days A — "Te acuerdas de mí?" (deep midnight purple gradient + crying 3D Black Kloe + glossy 3D pink broken heart).
/// 5. Sad >2 days B — "Hola?" (deep navy gradient + crying 3D Pink Kloe centered).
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

    // MARK: - Reusable Glossy 3D Flame View (matches mockup orange-red outer + bright golden inner core)
    @ViewBuilder
    private func glossyFlame(width: CGFloat, height: CGFloat, allWhite: Bool = false, stickerOutline: Bool = false) -> some View {
        ZStack {
            if stickerOutline {
                Image("StreakFlame")
                    .renderingMode(.template)
                    .resizable()
                    .scaledToFit()
                    .frame(width: width + 6, height: height + 6)
                    .foregroundStyle(.white)
                    .shadow(color: Color.black.opacity(0.08), radius: 2, y: 1)
            }

            if allWhite {
                Image("StreakFlame")
                    .renderingMode(.template)
                    .resizable()
                    .scaledToFit()
                    .frame(width: width, height: height)
                    .foregroundStyle(.white)
            } else {
                // Outer rich fiery orange-red gradient flame
                Image("StreakFlame")
                    .renderingMode(.template)
                    .resizable()
                    .scaledToFit()
                    .frame(width: width, height: height)
                    .foregroundStyle(
                        LinearGradient(
                            colors: [
                                Color(red: 1.0, green: 0.24, blue: 0.14),
                                Color(red: 1.0, green: 0.48, blue: 0.04),
                                Color(red: 1.0, green: 0.66, blue: 0.06)
                            ],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    )
                    .shadow(color: Color(red: 1.0, green: 0.45, blue: 0.0).opacity(0.35), radius: 5, y: 2)

                // Inner glowing golden core
                Image("StreakFlame")
                    .renderingMode(.template)
                    .resizable()
                    .scaledToFit()
                    .frame(width: width * 0.48, height: height * 0.48)
                    .foregroundStyle(
                        LinearGradient(
                            colors: [
                                Color(red: 1.0, green: 0.86, blue: 0.16),
                                Color(red: 1.0, green: 0.96, blue: 0.56)
                            ],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    )
                    .offset(y: height * 0.18)
            }
        }
    }

    /// Sticker-outlined bold rounded number (matches "¿Qué te pones hoy?" white-outlined orange number)
    @ViewBuilder
    private func outlinedStreakNumber(_ value: Int, size: CGFloat, color: Color) -> some View {
        let text = "\(value)"
        ZStack {
            ForEach([-1.6, 1.6], id: \.self) { dx in
                ForEach([-1.6, 1.6], id: \.self) { dy in
                    Text(text)
                        .font(.system(size: size, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(.white)
                        .offset(x: dx, y: dy)
                }
            }
            Text(text)
                .font(.system(size: size, weight: .heavy, design: .rounded))
                .monospacedDigit()
                .foregroundStyle(color)
        }
        .shadow(color: Color.black.opacity(0.06), radius: 2, y: 1)
    }

    // MARK: - 1. ACTIVE OUTFIT STATE (1:1 Mockup 4: soft icy-white→blush BG, 3D flame+number, 3D Pink Kloe + 4 pink rays, full-height outfit)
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
            let mascotAssetName = pinkVariant ? "KloeMascotWhite" : "KloeMascotPink"
            let raysColor: Color = pinkVariant ? .white : Color(red: 1.0, green: 0.24, blue: 0.71)

            ZStack(alignment: .topLeading) {
                // Top-left 3D Flame + Streak Number
                HStack(alignment: .center, spacing: 5) {
                    glossyFlame(width: 28, height: 34, allWhite: pinkVariant)

                    Text("\(streakDays)")
                        .font(.system(size: 31, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(pinkVariant ? Color.white : streakAccentColor)
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                }
                .padding(.top, 11)
                .padding(.leading, 14)

                // 4 Excitement Rays radiating above Kloe's head (exact mockup signature)
                ExcitementRaysView(color: raysColor)
                    .frame(width: w * 0.34, height: h * 0.14)
                    .offset(x: w * 0.06, y: h * 0.35)

                // Bottom-left giant peeking 3D Kloe mascot
                Image(mascotAssetName)
                    .resizable()
                    .scaledToFit()
                    .frame(width: w * 0.64, height: h * 0.68)
                    .rotationEffect(.degrees(-4))
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                    .offset(x: -w * 0.02, y: h * 0.14)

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

    // MARK: - 2. EMPTY TODAY STATE — "¿Qué te pones hoy?" (1:1 Mockup 2)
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

            ZStack(alignment: .top) {
                // Top-center: White-outlined 3D Flame + White-outlined Orange Streak Number
                HStack(alignment: .center, spacing: 6) {
                    glossyFlame(width: 26, height: 32, stickerOutline: true)
                    outlinedStreakNumber(streakDays, size: 28, color: streakOrange)
                }
                .padding(.top, 11)

                // Cute white sparkle star & motion arcs top-left of Kloe
                ZStack {
                    SparkleStarShape()
                        .fill(Color.white.opacity(0.95))
                        .frame(width: 11, height: 11)
                        .offset(x: 4, y: -14)

                    Circle()
                        .fill(Color.white.opacity(0.9))
                        .frame(width: 4, height: 4)
                        .offset(x: -11, y: -3)

                    // 2 subtle motion arcs
                    Circle()
                        .trim(from: 0.56, to: 0.74)
                        .stroke(Color.white.opacity(0.75), style: StrokeStyle(lineWidth: 2, lineCap: .round))
                        .frame(width: 26, height: 26)
                        .offset(x: 6, y: 12)

                    Circle()
                        .trim(from: 0.56, to: 0.73)
                        .stroke(Color.white.opacity(0.65), style: StrokeStyle(lineWidth: 1.8, lineCap: .round))
                        .frame(width: 18, height: 18)
                        .offset(x: 8, y: 14)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                .offset(x: w * 0.15, y: h * 0.36)

                // Center-bottom giant peeking 3D Pink Kloe
                Image("KloeMascotPink")
                    .resizable()
                    .scaledToFit()
                    .frame(width: w * 0.74, height: h * 0.76)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                    .offset(x: w * 0.02, y: h * 0.16)

                // Bottom-center bold dark-navy "¿Qué te pones hoy?"
                Text(whatToWearPrompt)
                    .font(.system(size: 13.5, weight: .heavy, design: .rounded))
                    .foregroundStyle(darkInk)
                    .multilineTextAlignment(.center)
                    .lineLimit(1)
                    .minimumScaleFactor(0.72)
                    .padding(.horizontal, 10)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                    .padding(.bottom, 12)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .widgetBackground {
            blushGradient
        }
    }

    // MARK: - 3. URGENT / RECOVER STREAK STATE — "Recupera tu racha" (1:1 Mockup 3)
    private var recoverStreakUrgentLayout: some View {
        let tearBlue = Color(red: 0.32, green: 0.70, blue: 1.0)
        let coralGradient = LinearGradient(
            gradient: Gradient(colors: [
                Color(red: 1.0, green: 0.18, blue: 0.14),
                Color(red: 1.0, green: 0.37, blue: 0.21),
                Color(red: 1.0, green: 0.56, blue: 0.28)
            ]),
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )

        return GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height

            ZStack(alignment: .top) {
                // Top-center bold white "Recupera tu racha"
                Text(recoverStreakPrompt)
                    .font(.system(size: 14.5, weight: .heavy, design: .rounded))
                    .foregroundStyle(.white)
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
                    .padding(.horizontal, 8)
                    .padding(.top, 14)

                // Bottom-left giant peeking 3D Black Kloe with 2 blue teardrops
                ZStack {
                    Image("KloeMascotBlack")
                        .resizable()
                        .scaledToFit()
                        .frame(width: w * 0.68, height: h * 0.76)
                        .rotationEffect(.degrees(3))

                    // Left eye teardrop
                    SweatDropShape()
                        .fill(tearBlue)
                        .frame(width: w * 0.062, height: h * 0.092)
                        .offset(x: -w * 0.16, y: -h * 0.03)

                    // Right eye teardrop
                    SweatDropShape()
                        .fill(tearBlue)
                        .frame(width: w * 0.062, height: h * 0.092)
                        .offset(x: w * 0.20, y: -h * 0.01)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                .offset(x: -w * 0.10, y: h * 0.10)

                // Center-right large glowing 3D Orange-Gold Flame
                glossyFlame(width: w * 0.34, height: h * 0.40)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
                    .padding(.trailing, 13)
                    .offset(y: h * 0.06)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .widgetBackground {
            coralGradient
        }
    }

    // MARK: - 4. SAD >2 DAYS VARIANT A — "Te acuerdas de mí?" (1:1 Mockup 1)
    private var sadRememberMeLayout: some View {
        let tearBlue = Color(red: 0.42, green: 0.76, blue: 1.0)
        let midnightPurpleGradient = LinearGradient(
            gradient: Gradient(colors: [
                Color(red: 0.09, green: 0.03, blue: 0.18),
                Color(red: 0.18, green: 0.06, blue: 0.33),
                Color(red: 0.29, green: 0.09, blue: 0.48)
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
                    .font(.system(size: 14.5, weight: .heavy, design: .rounded))
                    .foregroundStyle(.white)
                    .multilineTextAlignment(.center)
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
                    .padding(.horizontal, 8)
                    .padding(.top, h * 0.21)

                // Bottom-left crying 3D Black Kloe tilted slightly with watery blue tear drops
                ZStack {
                    Image("KloeMascotBlack")
                        .resizable()
                        .scaledToFit()
                        .frame(width: w * 0.62, height: h * 0.70)
                        .rotationEffect(.degrees(10))

                    // Left eye tear
                    SweatDropShape()
                        .fill(tearBlue)
                        .frame(width: w * 0.058, height: h * 0.085)
                        .offset(x: -w * 0.14, y: -h * 0.04)

                    // Right eye tear
                    SweatDropShape()
                        .fill(tearBlue)
                        .frame(width: w * 0.058, height: h * 0.085)
                        .offset(x: w * 0.11, y: h * 0.03)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                .offset(x: -w * 0.08, y: h * 0.12)

                // Bottom-right Glossy 3D Pink Broken Heart
                ZStack {
                    BrokenHeartShape()
                        .fill(
                            LinearGradient(
                                colors: [
                                    Color(red: 1.0, green: 0.52, blue: 0.84),
                                    Color(red: 0.92, green: 0.16, blue: 0.62),
                                    Color(red: 0.54, green: 0.04, blue: 0.34)
                                ],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            )
                        )
                        .shadow(color: Color(red: 1.0, green: 0.25, blue: 0.70).opacity(0.35), radius: 6, y: 3)

                    // Soft specular gloss highlights on top lobes
                    Ellipse()
                        .fill(Color.white.opacity(0.45))
                        .frame(width: w * 0.08, height: h * 0.035)
                        .rotationEffect(.degrees(-25))
                        .offset(x: -w * 0.08, y: -h * 0.06)

                    Ellipse()
                        .fill(Color.white.opacity(0.40))
                        .frame(width: w * 0.075, height: h * 0.032)
                        .rotationEffect(.degrees(25))
                        .offset(x: w * 0.08, y: -h * 0.06)
                }
                .frame(width: w * 0.33, height: h * 0.27)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
                .padding(.trailing, 13)
                .padding(.bottom, 22)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .widgetBackground {
            midnightPurpleGradient
        }
    }

    // MARK: - 5. SAD >2 DAYS VARIANT B — "hola?" (1:1 Mockup: deep purple BG, bold lowercase "hola?", crying 3D Pink Kloe with streaming blue tears + glowing blue 3D "?" with teardrop dot)
    private var sadHolaLayout: some View {
        let tearGradient = LinearGradient(
            colors: [
                Color(red: 0.45, green: 0.88, blue: 1.0),
                Color(red: 0.20, green: 0.65, blue: 1.0),
                Color(red: 0.14, green: 0.46, blue: 0.96)
            ],
            startPoint: .top,
            endPoint: .bottom
        )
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

                // Bottom-left crying 3D Pink Kloe with glossy streaming blue tears
                ZStack {
                    Image("KloeMascotPink")
                        .resizable()
                        .scaledToFit()
                        .frame(width: w * 0.64, height: h * 0.72)

                    // Left eye long glossy streaming tear
                    Capsule()
                        .fill(tearGradient)
                        .frame(width: w * 0.055, height: h * 0.36)
                        .rotationEffect(.degrees(-4))
                        .offset(x: -w * 0.14, y: h * 0.10)
                        .shadow(color: Color.cyan.opacity(0.35), radius: 3)

                    // Left eye tear pool
                    Capsule()
                        .fill(tearGradient)
                        .frame(width: w * 0.13, height: h * 0.042)
                        .offset(x: -w * 0.15, y: -h * 0.05)

                    // Right eye medium streaming tear
                    Capsule()
                        .fill(tearGradient)
                        .frame(width: w * 0.05, height: h * 0.20)
                        .rotationEffect(.degrees(-5))
                        .offset(x: w * 0.14, y: h * 0.03)
                        .shadow(color: Color.cyan.opacity(0.35), radius: 3)

                    // Right eye tear pool
                    Capsule()
                        .fill(tearGradient)
                        .frame(width: w * 0.13, height: h * 0.042)
                        .offset(x: w * 0.12, y: -h * 0.05)

                    // Cute splash teardrop
                    SweatDropShape()
                        .fill(tearGradient)
                        .frame(width: w * 0.04, height: h * 0.058)
                        .rotationEffect(.degrees(-35))
                        .offset(x: w * 0.27, y: h * 0.04)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                .offset(x: w * 0.04, y: h * 0.10)

                // Right side: Glowing 3D cyan-blue "?" with teardrop dot
                VStack(spacing: 3) {
                    Text("?")
                        .font(.system(size: w * 0.34, weight: .heavy, design: .rounded))
                        .foregroundStyle(tearGradient)
                        .shadow(color: Color(red: 0.35, green: 0.85, blue: 1.0).opacity(0.55), radius: 8, y: 0)
                        .mask(
                            // Mask out the default dot of "?" so our glossy teardrop replaces it cleanly
                            Rectangle()
                                .frame(height: w * 0.26)
                                .offset(y: -w * 0.045)
                        )

                    SweatDropShape()
                        .fill(tearGradient)
                        .frame(width: w * 0.085, height: h * 0.11)
                        .shadow(color: Color(red: 0.35, green: 0.85, blue: 1.0).opacity(0.5), radius: 5)
                        .offset(x: -w * 0.03, y: -w * 0.065)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
                .padding(.trailing, 10)
                .offset(y: h * 0.12)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .widgetBackground {
            purpleGradient
        }
    }
}

/// 4 crisp radiating pink/white excitement rays above Kloe's head (Mockup 4)
private struct ExcitementRaysView: View {
    let color: Color

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            ZStack {
                Capsule()
                    .fill(color)
                    .frame(width: 3.2, height: h * 0.65)
                    .rotationEffect(.degrees(-38))
                    .position(x: w * 0.16, y: h * 0.76)

                Capsule()
                    .fill(color)
                    .frame(width: 3.4, height: h * 0.85)
                    .rotationEffect(.degrees(-18))
                    .position(x: w * 0.40, y: h * 0.50)

                Capsule()
                    .fill(color)
                    .frame(width: 3.4, height: h * 0.88)
                    .rotationEffect(.degrees(-2))
                    .position(x: w * 0.66, y: h * 0.42)

                Capsule()
                    .fill(color)
                    .frame(width: 3.2, height: h * 0.76)
                    .rotationEffect(.degrees(16))
                    .position(x: w * 0.90, y: h * 0.54)
            }
        }
    }
}

/// Crisp 4-point sparkle star shape for "¿Qué te pones hoy?"
private struct SparkleStarShape: Shape {
    func path(in rect: CGRect) -> Path {
        let cx = rect.midX
        let cy = rect.midY
        let rx = rect.width * 0.5
        let ry = rect.height * 0.5
        var p = Path()
        p.move(to: CGPoint(x: cx, y: cy - ry))
        p.addQuadCurve(to: CGPoint(x: cx + rx, y: cy), control: CGPoint(x: cx + rx * 0.18, y: cy - ry * 0.18))
        p.addQuadCurve(to: CGPoint(x: cx, y: cy + ry), control: CGPoint(x: cx + rx * 0.18, y: cy + ry * 0.18))
        p.addQuadCurve(to: CGPoint(x: cx - rx, y: cy), control: CGPoint(x: cx - rx * 0.18, y: cy + ry * 0.18))
        p.addQuadCurve(to: CGPoint(x: cx, y: cy - ry), control: CGPoint(x: cx - rx * 0.18, y: cy - ry * 0.18))
        p.closeSubpath()
        return p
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

/// Crisp teardrop vector shape for Kloe's tears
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
