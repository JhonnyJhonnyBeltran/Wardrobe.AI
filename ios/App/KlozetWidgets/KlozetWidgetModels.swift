import Foundation
import WidgetKit

/// Shared App Group identifier linking main Capacitor app (es.klozet.app) & WidgetKit extension
enum KlozetWidgetShared {
    static let appGroupId = "group.es.klozet.app"
    static let snapshotKey = "klozet_today_widget_snapshot_v1"
}

struct KlozetWidgetSnapshot: Codable {
    let date: String
    let city: String
    let tempC: Int?
    let hasOutfitToday: Bool
    let outfitName: String?
    let outfitImageUrl: String?
    let itemImageUrls: [String]
    let updatedAt: Date
    let condition: String?

    static let emptyFallback = KlozetWidgetSnapshot(
        date: "",
        city: "Sevilla",
        tempC: nil,
        hasOutfitToday: false,
        outfitName: nil,
        outfitImageUrl: nil,
        itemImageUrls: [],
        updatedAt: Date(),
        condition: "sunny"
    )

    static let galleryPlaceholder = KlozetWidgetSnapshot(
        date: "",
        city: "Sevilla",
        tempC: 21,
        hasOutfitToday: true,
        outfitName: "Look de hoy",
        outfitImageUrl: nil,
        itemImageUrls: [],
        updatedAt: Date(),
        condition: "sunny"
    )

    static var widgetImageURL: URL? {
        if let containerURL = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: KlozetWidgetShared.appGroupId) {
            return containerURL.appendingPathComponent("widget_outfit_today.jpg")
        }
        return FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?.appendingPathComponent("widget_outfit_today.jpg")
    }

    static func loadFromAppGroup() -> KlozetWidgetSnapshot {
        if let defaults = UserDefaults(suiteName: KlozetWidgetShared.appGroupId),
           let data = defaults.data(forKey: KlozetWidgetShared.snapshotKey),
           let decoded = try? JSONDecoder().decode(KlozetWidgetSnapshot.self, from: data) {
            return decoded
        }
        if let data = UserDefaults.standard.data(forKey: KlozetWidgetShared.snapshotKey),
           let decoded = try? JSONDecoder().decode(KlozetWidgetSnapshot.self, from: data) {
            return decoded
        }
        return .emptyFallback
    }

    static func saveToAppGroup(_ snapshot: KlozetWidgetSnapshot) {
        if let defaults = UserDefaults(suiteName: KlozetWidgetShared.appGroupId),
           let encoded = try? JSONEncoder().encode(snapshot) {
            defaults.set(encoded, forKey: KlozetWidgetShared.snapshotKey)
        }
        if let encoded = try? JSONEncoder().encode(snapshot) {
            UserDefaults.standard.set(encoded, forKey: KlozetWidgetShared.snapshotKey)
        }
        WidgetCenter.shared.reloadAllTimelines()
    }

    static func fetchLiveSnapshot(completion: @escaping (KlozetWidgetSnapshot?) -> Void) {
        var urlString = "https://klozet.es/api/widgets/today"
        let defaults = UserDefaults(suiteName: KlozetWidgetShared.appGroupId) ?? UserDefaults.standard
        if let userId = defaults.string(forKey: "klozet_user_id"), !userId.isEmpty {
            urlString += "?userId=\(userId)"
        }

        guard let url = URL(string: urlString) else {
            completion(nil)
            return
        }

        var request = URLRequest(url: url)
        request.timeoutInterval = 10
        request.cachePolicy = .reloadIgnoringLocalCacheData

        URLSession.shared.dataTask(with: request) { data, _, error in
            guard let data = data, error == nil else {
                completion(nil)
                return
            }

            struct ApiResponse: Decodable {
                let city: String?
                let temp: Int?
                let condition: String?
                let hasOutfit: Bool?
                let outfit: OutfitData?

                struct OutfitData: Decodable {
                    let name: String?
                    let image_url: String?
                }
            }

            guard let res = try? JSONDecoder().decode(ApiResponse.self, from: data) else {
                completion(nil)
                return
            }

            let currentCached = KlozetWidgetSnapshot.loadFromAppGroup()
            let serverHasOutfit = res.hasOutfit ?? false
            let effectiveHasOutfit = serverHasOutfit || (currentCached.hasOutfitToday && currentCached.outfitName != nil)
            let effectiveOutfitName = serverHasOutfit ? res.outfit?.name : (currentCached.outfitName ?? res.outfit?.name)
            let effectiveOutfitImageUrl = serverHasOutfit ? res.outfit?.image_url : (currentCached.outfitImageUrl ?? res.outfit?.image_url)

            let snapshot = KlozetWidgetSnapshot(
                date: "",
                city: res.city ?? currentCached.city,
                tempC: res.temp ?? currentCached.tempC,
                hasOutfitToday: effectiveHasOutfit,
                outfitName: effectiveOutfitName,
                outfitImageUrl: effectiveOutfitImageUrl,
                itemImageUrls: [],
                updatedAt: Date(),
                condition: res.condition ?? currentCached.condition ?? "sunny"
            )

            // Cache snapshot for instant offline access
            KlozetWidgetSnapshot.saveToAppGroup(snapshot)

            // If outfit has an image, download it locally so WidgetKit renders it instantly offline
            if let imgUrlStr = res.outfit?.image_url,
               let imgUrl = URL(string: imgUrlStr) {
                var imgReq = URLRequest(url: imgUrl)
                imgReq.timeoutInterval = 10
                URLSession.shared.dataTask(with: imgReq) { imgData, _, _ in
                    if let imgData = imgData, let fileURL = KlozetWidgetSnapshot.widgetImageURL {
                        try? imgData.write(to: fileURL)
                    }
                    completion(snapshot)
                }.resume()
            } else {
                completion(snapshot)
            }
        }.resume()
    }
}

struct KlozetTodayEntry: TimelineEntry {
    let date: Date
    let snapshot: KlozetWidgetSnapshot
}

struct KlozetTodayProvider: TimelineProvider {
    func placeholder(in context: Context) -> KlozetTodayEntry {
        KlozetTodayEntry(date: Date(), snapshot: .galleryPlaceholder)
    }

    func getSnapshot(in context: Context, completion: @escaping (KlozetTodayEntry) -> Void) {
        let snapshot = context.isPreview ? KlozetWidgetSnapshot.galleryPlaceholder : KlozetWidgetSnapshot.loadFromAppGroup()
        completion(KlozetTodayEntry(date: Date(), snapshot: snapshot))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<KlozetTodayEntry>) -> Void) {
        KlozetWidgetSnapshot.fetchLiveSnapshot { liveSnapshot in
            let snapshot = liveSnapshot ?? KlozetWidgetSnapshot.loadFromAppGroup()
            let now = Date()
            let entry = KlozetTodayEntry(date: now, snapshot: snapshot)

            // Refresh every 30 minutes
            let nextRefresh = Calendar.current.date(byAdding: .minute, value: 30, to: now) ?? now.addingTimeInterval(1800)
            completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
        }
    }
}
