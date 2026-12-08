import UIKit
import Capacitor
import UserNotifications
import ImageIO
#if canImport(WidgetKit)
import WidgetKit
#endif

@objc(KlozetWidgetBridge)
public class KlozetWidgetBridge: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "KlozetWidgetBridge"
    public let jsName = "KlozetWidgetBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "syncUser", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reloadWidget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "updateWidgetSnapshot", returnType: CAPPluginReturnPromise)
    ]

    @objc func syncUser(_ call: CAPPluginCall) {
        if let userId = call.getString("userId"), !userId.isEmpty {
            if let defaults = UserDefaults(suiteName: "group.es.klozet.app") {
                defaults.set(userId, forKey: "klozet_user_id")
            }
            UserDefaults.standard.set(userId, forKey: "klozet_user_id")
        }
        if #available(iOS 14.0, *) {
            WidgetCenter.shared.reloadAllTimelines()
        }
        call.resolve(["success": true])
    }

    @objc func reloadWidget(_ call: CAPPluginCall) {
        if #available(iOS 14.0, *) {
            WidgetCenter.shared.reloadAllTimelines()
        }
        call.resolve(["success": true])
    }

    @objc func updateWidgetSnapshot(_ call: CAPPluginCall) {
        let appGroupId = "group.es.klozet.app"
        let snapshotKey = "klozet_today_widget_snapshot_v1"
        let defaults = UserDefaults(suiteName: appGroupId) ?? UserDefaults.standard

        struct BridgeWidgetSnapshot: Codable {
            let date: String
            let city: String
            let tempC: Int?
            let hasOutfitToday: Bool
            let outfitName: String?
            let outfitImageUrl: String?
            let itemImageUrls: [String]
            let updatedAt: Date
            let condition: String?
            let isDay: Bool?
            let streak: Int?
            let streakActiveToday: Bool?
        }

        let existing: BridgeWidgetSnapshot? = {
            if let data = defaults.data(forKey: snapshotKey) {
                return try? JSONDecoder().decode(BridgeWidgetSnapshot.self, from: data)
            }
            return nil
        }()

        let incomingCity = call.getString("city")?.trimmingCharacters(in: .whitespacesAndNewlines)
        let incomingTempC = call.getInt("tempC")
        let incomingCondition = call.getString("condition")?.trimmingCharacters(in: .whitespacesAndNewlines)
        let incomingIsDay = call.getBool("isDay")
        let incomingStreak = call.getInt("streak")
        let incomingStreakActiveToday = call.getBool("streakActiveToday")
        let incomingLat = call.getDouble("lat")
        let incomingLon = call.getDouble("lon")
        let incomingHasOutfit = call.getBool("hasOutfit")
        let hasOutfit = incomingHasOutfit ?? (existing?.hasOutfitToday ?? false)
        let outfitName = incomingHasOutfit != nil ? call.getString("outfitName") : existing?.outfitName
        let outfitImageUrl = incomingHasOutfit != nil ? call.getString("outfitImageUrl") : existing?.outfitImageUrl
        let date = call.getString("date") ?? existing?.date ?? ""

        let resolvedCity = (incomingCity?.isEmpty == false ? incomingCity : nil) ?? existing?.city ?? "Madrid"
        let resolvedTempC = incomingTempC ?? existing?.tempC
        let resolvedCondition = (incomingCondition?.isEmpty == false ? incomingCondition : nil) ?? existing?.condition ?? "sunny"
        let resolvedIsDay = incomingIsDay ?? existing?.isDay
        let resolvedStreak = incomingStreak ?? existing?.streak
        let resolvedStreakActiveToday = incomingStreakActiveToday ?? (incomingHasOutfit != nil ? hasOutfit : existing?.streakActiveToday)

        // Persist latest GPS/city in App Group so the 15-min background WidgetKit refresh queries exact location
        if let c = incomingCity, !c.isEmpty {
            defaults.set(c, forKey: "klozet_widget_city")
            UserDefaults.standard.set(c, forKey: "klozet_widget_city")
        }
        if let lat = incomingLat, let lon = incomingLon {
            defaults.set(lat, forKey: "klozet_widget_lat")
            defaults.set(lon, forKey: "klozet_widget_lon")
            UserDefaults.standard.set(lat, forKey: "klozet_widget_lat")
            UserDefaults.standard.set(lon, forKey: "klozet_widget_lon")
        }

        let snap = BridgeWidgetSnapshot(
            date: date,
            city: resolvedCity,
            tempC: resolvedTempC,
            hasOutfitToday: hasOutfit,
            outfitName: outfitName,
            outfitImageUrl: outfitImageUrl,
            itemImageUrls: existing?.itemImageUrls ?? [],
            updatedAt: Date(),
            condition: resolvedCondition,
            isDay: resolvedIsDay,
            streak: resolvedStreak,
            streakActiveToday: resolvedStreakActiveToday
        )

        if let encoded = try? JSONEncoder().encode(snap) {
            if let groupDefaults = UserDefaults(suiteName: appGroupId) {
                groupDefaults.set(encoded, forKey: snapshotKey)
            }
            UserDefaults.standard.set(encoded, forKey: snapshotKey)
        }

        let widgetImageURL: URL? = {
            if let containerURL = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroupId) {
                return containerURL.appendingPathComponent("widget_outfit_today.jpg")
            }
            return FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?.appendingPathComponent("widget_outfit_today.jpg")
        }()

        if hasOutfit, let imgUrlStr = outfitImageUrl, let imgUrl = URL(string: imgUrlStr) {
            var req = URLRequest(url: imgUrl)
            req.timeoutInterval = 10
            URLSession.shared.dataTask(with: req) { data, _, _ in
                if let data = data, data.count > 64, let fileURL = widgetImageURL,
                   let source = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary) {
                    // Downsample to <= 320px JPEG before writing so WidgetKit never stalls on oversized or 0-byte images
                    let opts: [CFString: Any] = [
                        kCGImageSourceCreateThumbnailFromImageAlways: true,
                        kCGImageSourceShouldCacheImmediately: true,
                        kCGImageSourceCreateThumbnailWithTransform: true,
                        kCGImageSourceThumbnailMaxPixelSize: 320
                    ]
                    if let cgImg = CGImageSourceCreateThumbnailAtIndex(source, 0, opts as CFDictionary),
                       let compact = UIImage(cgImage: cgImg).jpegData(compressionQuality: 0.86),
                       compact.count > 64 {
                        try? compact.write(to: fileURL)
                    }
                }
                if #available(iOS 14.0, *) {
                    WidgetCenter.shared.reloadAllTimelines()
                }
            }.resume()
        } else {
            if !hasOutfit, let fileURL = widgetImageURL {
                try? FileManager.default.removeItem(at: fileURL)
            }
            if #available(iOS 14.0, *) {
                WidgetCenter.shared.reloadAllTimelines()
            }
        }

        call.resolve(["success": true])
    }
}

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Configure UNUserNotificationCenter delegate so iOS displays banners while app is in foreground
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    // Called when a notification arrives while the app is in the FOREGROUND
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        if #available(iOS 14.0, *) {
            completionHandler([.banner, .sound, .badge, .list])
        } else {
            completionHandler([.alert, .sound, .badge])
        }
    }

    // Called when the user taps on a notification banner
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
        completionHandler()
    }

    // APNs Device Token Registration Forwarding for @capacitor/push-notifications
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

    func applicationWillResignActive(_ application: UIApplication) {
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        if #available(iOS 14.0, *) {
            WidgetCenter.shared.reloadAllTimelines()
        }
    }

    func applicationWillTerminate(_ application: UIApplication) {
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}
