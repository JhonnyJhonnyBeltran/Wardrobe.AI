import UIKit
import Capacitor
import UserNotifications
import ImageIO
import AuthenticationServices
import CryptoKit
import CoreLocation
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
        CAPPluginMethod(name: "updateWidgetSnapshot", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveOfflineCache", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getOfflineCache", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearOfflineCache", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "presentPhotoSourceSheet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readLocalImages", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "signInWithApple", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getNativeLocation", returnType: CAPPluginReturnPromise)
    ]

    private static let offlineQueue = DispatchQueue(label: "es.klozet.offlineVaultQueue", qos: .utility)
    private var pendingAppleSignInCall: CAPPluginCall?
    private var pendingAppleRawNonce: String?
    private var locationManager: CLLocationManager?
    private var pendingLocationCalls: [CAPPluginCall] = []

    private static var offlineVaultURL: URL? {
        guard let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else {
            return nil
        }
        try? FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
        return base.appendingPathComponent("klozet_offline_vault.json")
    }

    private static var offlineImagesDir: URL? {
        guard let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else {
            return nil
        }
        let dir = base.appendingPathComponent("klozet_offline_imgs", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private static func stableImageKey(for urlStr: String) -> String {
        var hash: UInt64 = 14695981039346656037
        for byte in urlStr.utf8 {
            hash ^= UInt64(byte)
            hash = hash &* 1099511628211
        }
        return String(format: "%016llx", hash)
    }

    private static func cacheOfflineImages(_ urls: [String]) {
        guard let dir = offlineImagesDir else { return }
        let uniqueUrls = Array(Set(urls.filter { $0.hasPrefix("http") })).prefix(48)
        for urlStr in uniqueUrls {
            let fileURL = dir.appendingPathComponent("\(stableImageKey(for: urlStr)).jpg")
            if FileManager.default.fileExists(atPath: fileURL.path) { continue }
            guard let url = URL(string: urlStr) else { continue }
            var req = URLRequest(url: url)
            req.timeoutInterval = 10
            URLSession.shared.dataTask(with: req) { data, _, _ in
                guard let data = data, data.count > 64 else { return }
                if let source = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary) {
                    let opts: [CFString: Any] = [
                        kCGImageSourceCreateThumbnailFromImageAlways: true,
                        kCGImageSourceShouldCacheImmediately: true,
                        kCGImageSourceCreateThumbnailWithTransform: true,
                        kCGImageSourceThumbnailMaxPixelSize: 360
                    ]
                    if let cgImg = CGImageSourceCreateThumbnailAtIndex(source, 0, opts as CFDictionary),
                       let jpeg = UIImage(cgImage: cgImg).jpegData(compressionQuality: 0.78),
                       jpeg.count > 64 {
                        try? jpeg.write(to: fileURL)
                    }
                }
            }.resume()
        }
    }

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
            let streakLost: Bool?
            let daysSinceLastOutfit: Int?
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
        let incomingStreakLost = call.getBool("streakLost")
        let incomingDaysSinceLastOutfit = call.getInt("daysSinceLastOutfit")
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
        let resolvedStreakLost = incomingStreakLost ?? (hasOutfit ? false : existing?.streakLost)
        let resolvedDaysSinceLastOutfit = hasOutfit ? 0 : (incomingDaysSinceLastOutfit ?? existing?.daysSinceLastOutfit)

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
            streakActiveToday: resolvedStreakActiveToday,
            streakLost: resolvedStreakLost,
            daysSinceLastOutfit: resolvedDaysSinceLastOutfit
        )

        if let encoded = try? JSONEncoder().encode(snap) {
            if let groupDefaults = UserDefaults(suiteName: appGroupId) {
                groupDefaults.set(encoded, forKey: snapshotKey)
            }
            UserDefaults.standard.set(encoded, forKey: snapshotKey)
        }

        let widgetImageURL: URL? = {
            if let containerURL = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroupId) {
                return containerURL.appendingPathComponent("widget_outfit_today_v2.png")
            }
            return FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?.appendingPathComponent("widget_outfit_today_v2.png")
        }()

        if !hasOutfit, let fileURL = widgetImageURL {
            try? FileManager.default.removeItem(at: fileURL)
        }
        if #available(iOS 14.0, *) {
            WidgetCenter.shared.reloadAllTimelines()
        }

        call.resolve(["success": true])
    }

    @objc func saveOfflineCache(_ call: CAPPluginCall) {
        let section = call.getString("section") ?? ""
        let payloadStr = call.getString("payload") ?? ""
        let imageUrls = (call.getArray("imageUrls", String.self) ?? [])

        guard !section.isEmpty, !payloadStr.isEmpty else {
            call.resolve(["success": false])
            return
        }

        Self.offlineQueue.async {
            if let vaultURL = Self.offlineVaultURL {
                var vault: [String: Any] = [:]
                if let existingData = try? Data(contentsOf: vaultURL),
                   let existingObj = try? JSONSerialization.jsonObject(with: existingData) as? [String: Any] {
                    vault = existingObj
                }
                if let sectionData = payloadStr.data(using: .utf8),
                   let parsedSection = try? JSONSerialization.jsonObject(with: sectionData) {
                    vault[section] = parsedSection
                    vault["updatedAt"] = ISO8601DateFormatter().string(from: Date())
                    if let outData = try? JSONSerialization.data(withJSONObject: vault) {
                        try? outData.write(to: vaultURL)
                    }
                }
            }
            if !imageUrls.isEmpty {
                Self.cacheOfflineImages(imageUrls)
            }
        }

        call.resolve(["success": true])
    }

    @objc func getOfflineCache(_ call: CAPPluginCall) {
        Self.offlineQueue.async {
            var vault: [String: Any] = [:]
            if let vaultURL = Self.offlineVaultURL,
               let data = try? Data(contentsOf: vaultURL),
               let parsed = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
                vault = parsed
            }

            // Collect referenced URLs from vault and resolve locally cached thumbnails as base64 data URIs
            var referencedUrls = Set<String>()
            func collectUrls(from obj: Any) {
                if let dict = obj as? [String: Any] {
                    for (_, val) in dict { collectUrls(from: val) }
                } else if let arr = obj as? [Any] {
                    for item in arr { collectUrls(from: item) }
                } else if let str = obj as? String, str.hasPrefix("http") {
                    referencedUrls.insert(str)
                }
            }
            collectUrls(from: vault)

            var imagesMap: [String: String] = [:]
            if let dir = Self.offlineImagesDir {
                for urlStr in referencedUrls.prefix(48) {
                    let fileURL = dir.appendingPathComponent("\(Self.stableImageKey(for: urlStr)).jpg")
                    if let imgData = try? Data(contentsOf: fileURL), imgData.count > 64 {
                        imagesMap[urlStr] = "data:image/jpeg;base64,\(imgData.base64EncodedString())"
                    }
                }
            }

            DispatchQueue.main.async {
                call.resolve([
                    "vault": vault,
                    "images": imagesMap
                ])
            }
        }
    }

    /// Completely wipes the native iOS Offline Vault, cached garment thumbnails,
    /// WKWebView URLCache, and App Group widget snapshot (used on sign-out / account deletion).
    @objc func clearOfflineCache(_ call: CAPPluginCall) {
        Self.offlineQueue.async {
            if let vaultURL = Self.offlineVaultURL {
                try? FileManager.default.removeItem(at: vaultURL)
            }
            if let dir = Self.offlineImagesDir {
                try? FileManager.default.removeItem(at: dir)
            }
            URLCache.shared.removeAllCachedResponses()

            if let sharedDefaults = UserDefaults(suiteName: "group.es.klozet.app") {
                sharedDefaults.removeObject(forKey: "klozet_user_id")
                sharedDefaults.removeObject(forKey: "klozet_widget_snapshot")
                sharedDefaults.removeObject(forKey: "klozet_widget_outfit_image")
                sharedDefaults.synchronize()
            }

            DispatchQueue.main.async {
                #if canImport(WidgetKit)
                if #available(iOS 14.0, *) {
                    WidgetCenter.shared.reloadAllTimelines()
                }
                #endif
                call.resolve(["cleared": true])
            }
        }
    }

    /// Presents Apple's real native iOS UIAlertController(.actionSheet):
    /// - "Fototeca" resolves choice="library" so JS opens official @capacitor/camera multi-select PHPicker.
    /// - "Hacer foto" resolves choice="camera" so JS opens Klozet's floating CameraModal.
    @objc func presentPhotoSourceSheet(_ call: CAPPluginCall) {
        let libraryLabel = call.getString("libraryLabel") ?? "Fototeca"
        let cameraLabel = call.getString("cameraLabel") ?? "Hacer foto"
        let cancelLabel = call.getString("cancelLabel") ?? "Cancelar"

        DispatchQueue.main.async { [weak self] in
            guard let self = self, let vc = self.bridge?.viewController else {
                call.resolve(["choice": "library"])
                return
            }

            let sheet = UIAlertController(title: nil, message: nil, preferredStyle: .actionSheet)

            sheet.addAction(UIAlertAction(title: libraryLabel, style: .default) { _ in
                call.resolve(["choice": "library"])
            })
            sheet.addAction(UIAlertAction(title: cameraLabel, style: .default) { _ in
                call.resolve(["choice": "camera"])
            })
            sheet.addAction(UIAlertAction(title: cancelLabel, style: .cancel) { _ in
                call.resolve(["choice": "cancel"])
            })

            if let popover = sheet.popoverPresentationController {
                popover.sourceView = vc.view
                popover.sourceRect = CGRect(
                    x: vc.view.bounds.midX,
                    y: vc.view.bounds.midY,
                    width: 1,
                    height: 1
                )
                popover.permittedArrowDirections = []
            }

            vc.present(sheet, animated: true)
        }
    }

    /// Reads local temporary image file paths returned by @capacitor/camera pickImages()
    /// directly from disk and returns resized JPEG data URLs over the Capacitor bridge.
    /// Avoids WKWebView remote server.url (_capacitor_file_) 404/CORS failures.
    @objc func readLocalImages(_ call: CAPPluginCall) {
        let paths = call.getArray("paths", String.self) ?? []
        if paths.isEmpty {
            call.resolve(["images": []])
            return
        }

        DispatchQueue.global(qos: .userInitiated).async {
            var dataUrls: [String] = []
            let maxDimension: CGFloat = 1400

            for rawPath in paths {
                let filePath: String
                if rawPath.hasPrefix("file://"), let url = URL(string: rawPath) {
                    filePath = url.path
                } else {
                    filePath = rawPath
                }

                guard let image = UIImage(contentsOfFile: filePath) else { continue }
                let size = image.size
                guard size.width > 0, size.height > 0 else { continue }

                let scale = min(1.0, maxDimension / max(size.width, size.height))
                let targetSize = CGSize(width: round(size.width * scale), height: round(size.height * scale))
                let format = UIGraphicsImageRendererFormat()
                format.scale = 1.0
                let renderer = UIGraphicsImageRenderer(size: targetSize, format: format)
                let rendered = renderer.image { _ in
                    image.draw(in: CGRect(origin: .zero, size: targetSize))
                }
                if let jpegData = rendered.jpegData(compressionQuality: 0.86) {
                    dataUrls.append("data:image/jpeg;base64,\(jpegData.base64EncodedString())")
                }
            }

            DispatchQueue.main.async {
                call.resolve(["images": dataUrls])
            }
        }
    }
}

// MARK: - Native Sign in with Apple (ASAuthorizationAppleIDProvider)
extension KlozetWidgetBridge: ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    private static func randomNonceString(length: Int = 32) -> String {
        precondition(length > 0)
        var randomBytes = [UInt8](repeating: 0, count: length)
        let errorCode = SecRandomCopyBytes(kSecRandomDefault, randomBytes.count, &randomBytes)
        if errorCode != errSecSuccess {
            return UUID().uuidString.replacingOccurrences(of: "-", with: "")
        }
        let charset: [Character] = Array("0123456789ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvwxyz-._")
        return String(randomBytes.map { byte in charset[Int(byte) % charset.count] })
    }

    private static func sha256Hex(_ input: String) -> String {
        let inputData = Data(input.utf8)
        let hashed = SHA256.hash(data: inputData)
        return hashed.compactMap { String(format: "%02x", $0) }.joined()
    }

    @objc func signInWithApple(_ call: CAPPluginCall) {
        let rawNonce = Self.randomNonceString()
        let hashedNonce = Self.sha256Hex(rawNonce)

        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.reject("Bridge unavailable")
                return
            }
            self.pendingAppleSignInCall = call
            self.pendingAppleRawNonce = rawNonce

            let provider = ASAuthorizationAppleIDProvider()
            let request = provider.createRequest()
            request.requestedScopes = [.fullName, .email]
            request.nonce = hashedNonce

            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        if let window = self.bridge?.viewController?.view.window {
            return window
        }
        return UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap { $0.windows }
            .first { $0.isKeyWindow } ?? ASPresentationAnchor()
    }

    public func authorizationController(
        controller: ASAuthorizationController,
        didCompleteWithAuthorization authorization: ASAuthorization
    ) {
        guard let call = pendingAppleSignInCall else { return }
        let rawNonce = pendingAppleRawNonce ?? ""
        pendingAppleSignInCall = nil
        pendingAppleRawNonce = nil

        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let tokenData = credential.identityToken,
              let identityToken = String(data: tokenData, encoding: .utf8) else {
            call.reject("No se pudo obtener el token de Apple.")
            return
        }

        var result: [String: Any] = [
            "identityToken": identityToken,
            "rawNonce": rawNonce
        ]
        if let email = credential.email {
            result["email"] = email
        }
        if let given = credential.fullName?.givenName {
            result["givenName"] = given
        }
        if let family = credential.fullName?.familyName {
            result["familyName"] = family
        }
        call.resolve(result)
    }

    public func authorizationController(
        controller: ASAuthorizationController,
        didCompleteWithError error: Error
    ) {
        guard let call = pendingAppleSignInCall else { return }
        pendingAppleSignInCall = nil
        pendingAppleRawNonce = nil

        if let authError = error as? ASAuthorizationError, authError.code == .canceled {
            call.resolve(["canceled": true])
            return
        }
        call.reject(error.localizedDescription)
    }

    // MARK: - Native CoreLocation (uses real iOS "Allow While Using App" prompt once, never WKWebView repeat alerts)
    @objc func getNativeLocation(_ call: CAPPluginCall) {
        let shouldRequestPermission = call.getBool("requestPermission") ?? false

        DispatchQueue.main.async {
            if self.locationManager == nil {
                let mgr = CLLocationManager()
                mgr.desiredAccuracy = kCLLocationAccuracyKilometer
                mgr.delegate = self
                self.locationManager = mgr
            }
            guard let mgr = self.locationManager else {
                call.resolve(["ok": false, "status": "unavailable"])
                return
            }

            let status: CLAuthorizationStatus
            if #available(iOS 14.0, *) {
                status = mgr.authorizationStatus
            } else {
                status = CLLocationManager.authorizationStatus()
            }

            switch status {
            case .authorizedWhenInUse, .authorizedAlways:
                if let cached = mgr.location,
                   abs(cached.timestamp.timeIntervalSinceNow) < 600 {
                    call.resolve([
                        "ok": true,
                        "lat": cached.coordinate.latitude,
                        "lon": cached.coordinate.longitude,
                        "status": "granted"
                    ])
                    return
                }
                self.pendingLocationCalls.append(call)
                mgr.requestLocation()

            case .notDetermined:
                if shouldRequestPermission {
                    self.pendingLocationCalls.append(call)
                    mgr.requestWhenInUseAuthorization()
                } else {
                    call.resolve(["ok": false, "status": "not_determined"])
                }

            case .denied, .restricted:
                call.resolve(["ok": false, "status": "denied"])

            @unknown default:
                call.resolve(["ok": false, "status": "unknown"])
            }
        }
    }
}

extension KlozetWidgetBridge: CLLocationManagerDelegate {
    private func resolvePendingLocationCalls(with payload: [String: Any]) {
        let calls = pendingLocationCalls
        pendingLocationCalls.removeAll()
        for call in calls {
            call.resolve(payload)
        }
    }

    public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard !pendingLocationCalls.isEmpty else { return }
        let status: CLAuthorizationStatus
        if #available(iOS 14.0, *) {
            status = manager.authorizationStatus
        } else {
            status = CLLocationManager.authorizationStatus()
        }
        switch status {
        case .authorizedWhenInUse, .authorizedAlways:
            manager.requestLocation()
        case .denied, .restricted:
            resolvePendingLocationCalls(with: ["ok": false, "status": "denied"])
        case .notDetermined:
            break
        @unknown default:
            resolvePendingLocationCalls(with: ["ok": false, "status": "unknown"])
        }
    }

    public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let loc = locations.last else {
            resolvePendingLocationCalls(with: ["ok": false, "status": "no_location"])
            return
        }
        resolvePendingLocationCalls(with: [
            "ok": true,
            "lat": loc.coordinate.latitude,
            "lon": loc.coordinate.longitude,
            "status": "granted"
        ])
    }

    public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        resolvePendingLocationCalls(with: ["ok": false, "status": "error"])
    }
}

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Configure generous persistent disk/memory cache so WKWebView retains pages, JS chunks & wardrobe photos across launches
        URLCache.shared = URLCache(
            memoryCapacity: 32 * 1024 * 1024,
            diskCapacity: 180 * 1024 * 1024,
            directory: nil
        )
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

    func application(_ application: UIApplication, supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask {
        return .portrait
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
