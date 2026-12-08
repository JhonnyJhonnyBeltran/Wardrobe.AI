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
        let city = call.getString("city") ?? "Sevilla"
        let tempC = call.getInt("tempC")
        let condition = call.getString("condition") ?? "sunny"
        let hasOutfit = call.getBool("hasOutfit") ?? false
        let outfitName = call.getString("outfitName")
        let outfitImageUrl = call.getString("outfitImageUrl")
        let date = call.getString("date") ?? ""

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
        }

        let snap = BridgeWidgetSnapshot(
            date: date,
            city: city,
            tempC: tempC,
            hasOutfitToday: hasOutfit,
            outfitName: outfitName,
            outfitImageUrl: outfitImageUrl,
            itemImageUrls: [],
            updatedAt: Date(),
            condition: condition
        )

        let appGroupId = "group.es.klozet.app"
        let snapshotKey = "klozet_today_widget_snapshot_v1"

        if let encoded = try? JSONEncoder().encode(snap) {
            if let defaults = UserDefaults(suiteName: appGroupId) {
                defaults.set(encoded, forKey: snapshotKey)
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
                if let data = data, let fileURL = widgetImageURL {
                    // Downsample to <= 320px JPEG before writing so WidgetKit never stalls on oversized images
                    var dataToWrite = data
                    if let source = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary) {
                        let opts: [CFString: Any] = [
                            kCGImageSourceCreateThumbnailFromImageAlways: true,
                            kCGImageSourceShouldCacheImmediately: true,
                            kCGImageSourceCreateThumbnailWithTransform: true,
                            kCGImageSourceThumbnailMaxPixelSize: 320
                        ]
                        if let cgImg = CGImageSourceCreateThumbnailAtIndex(source, 0, opts as CFDictionary),
                           let compact = UIImage(cgImage: cgImg).jpegData(compressionQuality: 0.86) {
                            dataToWrite = compact
                        }
                    }
                    try? dataToWrite.write(to: fileURL)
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
