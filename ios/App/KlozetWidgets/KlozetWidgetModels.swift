import Foundation
import WidgetKit
import UIKit
import ImageIO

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

    /// Safely downsamples any image format (WebP, PNG, JPEG, HEIC) directly via ImageIO
    /// to <= maxPixelSize so WidgetKit NEVER hits its 30MB memory limit or maxArea archive freeze.
    static func downsampleImage(data: Data, maxPixelSize: CGFloat = 320) -> UIImage? {
        let cfData = data as CFData
        let sourceOptions: [CFString: Any] = [
            kCGImageSourceShouldCache: false
        ]
        if let imageSource = CGImageSourceCreateWithData(cfData, sourceOptions as CFDictionary) {
            let downsampleOptions: [CFString: Any] = [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceShouldCacheImmediately: true,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceThumbnailMaxPixelSize: maxPixelSize
            ]
            if let cgImage = CGImageSourceCreateThumbnailAtIndex(imageSource, 0, downsampleOptions as CFDictionary) {
                return UIImage(cgImage: cgImage)
            }
        }

        // Fallback via UIImage + UIGraphicsImageRenderer
        guard let original = UIImage(data: data) else { return nil }
        let maxSide = max(original.size.width, original.size.height)
        guard maxSide > maxPixelSize, maxSide > 0 else { return original }
        let scale = maxPixelSize / maxSide
        let newSize = CGSize(width: max(1, floor(original.size.width * scale)), height: max(1, floor(original.size.height * scale)))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = false
        let renderer = UIGraphicsImageRenderer(size: newSize, format: format)
        return renderer.image { _ in
            original.draw(in: CGRect(origin: .zero, size: newSize))
        }
    }

    static func loadCachedImage() -> UIImage? {
        guard let fileURL = widgetImageURL,
              let data = try? Data(contentsOf: fileURL) else { return nil }
        return downsampleImage(data: data, maxPixelSize: 320)
    }

    static func clearCachedImage() {
        guard let fileURL = widgetImageURL else { return }
        try? FileManager.default.removeItem(at: fileURL)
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
        if let encoded = try? JSONEncoder().encode(snapshot) {
            if let defaults = UserDefaults(suiteName: KlozetWidgetShared.appGroupId) {
                defaults.set(encoded, forKey: KlozetWidgetShared.snapshotKey)
            }
            UserDefaults.standard.set(encoded, forKey: KlozetWidgetShared.snapshotKey)
        }
    }

    static func fetchLiveSnapshot(completion: @escaping (KlozetWidgetSnapshot?, UIImage?) -> Void) {
        let formatter = DateFormatter()
        formatter.dateFormat = "yyyy-MM-dd"
        formatter.locale = Locale(identifier: "en_US_POSIX")
        let localDateStr = formatter.string(from: Date())

        var queryItems = [URLQueryItem(name: "date", value: localDateStr)]
        let defaults = UserDefaults(suiteName: KlozetWidgetShared.appGroupId) ?? UserDefaults.standard
        if let userId = defaults.string(forKey: "klozet_user_id"), !userId.isEmpty {
            queryItems.append(URLQueryItem(name: "userId", value: userId))
        }

        var components = URLComponents(string: "https://klozet.es/api/widgets/today")
        components?.queryItems = queryItems

        guard let url = components?.url else {
            completion(nil, nil)
            return
        }

        var request = URLRequest(url: url)
        request.timeoutInterval = 12
        request.cachePolicy = .reloadIgnoringLocalCacheData

        URLSession.shared.dataTask(with: request) { data, _, error in
            guard let data = data, error == nil else {
                completion(nil, nil)
                return
            }

            struct ApiResponse: Decodable {
                let date: String?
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
                completion(nil, nil)
                return
            }

            let currentCached = KlozetWidgetSnapshot.loadFromAppGroup()
            let serverHasOutfit = res.hasOutfit ?? false

            let snapshot = KlozetWidgetSnapshot(
                date: res.date ?? localDateStr,
                city: res.city ?? currentCached.city,
                tempC: res.temp ?? currentCached.tempC,
                hasOutfitToday: serverHasOutfit,
                outfitName: serverHasOutfit ? (res.outfit?.name ?? "Look de hoy") : nil,
                outfitImageUrl: serverHasOutfit ? res.outfit?.image_url : nil,
                itemImageUrls: [],
                updatedAt: Date(),
                condition: res.condition ?? currentCached.condition ?? "sunny"
            )

            KlozetWidgetSnapshot.saveToAppGroup(snapshot)

            if serverHasOutfit,
               let imgUrlStr = res.outfit?.image_url,
               !imgUrlStr.isEmpty,
               let imgUrl = URL(string: imgUrlStr) {
                var imgReq = URLRequest(url: imgUrl)
                imgReq.timeoutInterval = 12
                imgReq.cachePolicy = .reloadIgnoringLocalCacheData
                URLSession.shared.dataTask(with: imgReq) { imgData, _, _ in
                    var loadedImage: UIImage? = nil
                    if let imgData = imgData,
                       let downsampled = KlozetWidgetSnapshot.downsampleImage(data: imgData, maxPixelSize: 320) {
                        loadedImage = downsampled
                        // Persist compact downsampled JPEG so WidgetKit never loads oversized bitmaps from disk
                        if let fileURL = KlozetWidgetSnapshot.widgetImageURL,
                           let compactData = downsampled.jpegData(compressionQuality: 0.86) {
                            try? compactData.write(to: fileURL)
                        }
                    } else {
                        loadedImage = KlozetWidgetSnapshot.loadCachedImage()
                    }
                    completion(snapshot, loadedImage)
                }.resume()
            } else {
                if !serverHasOutfit {
                    KlozetWidgetSnapshot.clearCachedImage()
                }
                completion(snapshot, nil)
            }
        }.resume()
    }
}

struct KlozetTodayEntry: TimelineEntry {
    let date: Date
    let snapshot: KlozetWidgetSnapshot
    let outfitImage: UIImage?
}

struct KlozetTodayProvider: TimelineProvider {
    func placeholder(in context: Context) -> KlozetTodayEntry {
        KlozetTodayEntry(date: Date(), snapshot: .galleryPlaceholder, outfitImage: nil)
    }

    func getSnapshot(in context: Context, completion: @escaping (KlozetTodayEntry) -> Void) {
        if context.isPreview {
            completion(KlozetTodayEntry(date: Date(), snapshot: .galleryPlaceholder, outfitImage: nil))
            return
        }
        let snapshot = KlozetWidgetSnapshot.loadFromAppGroup()
        let img = snapshot.hasOutfitToday ? KlozetWidgetSnapshot.loadCachedImage() : nil
        completion(KlozetTodayEntry(date: Date(), snapshot: snapshot, outfitImage: img))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<KlozetTodayEntry>) -> Void) {
        KlozetWidgetSnapshot.fetchLiveSnapshot { liveSnapshot, liveImage in
            let snapshot = liveSnapshot ?? KlozetWidgetSnapshot.loadFromAppGroup()
            let image = snapshot.hasOutfitToday ? (liveImage ?? KlozetWidgetSnapshot.loadCachedImage()) : nil
            let now = Date()
            let entry = KlozetTodayEntry(date: now, snapshot: snapshot, outfitImage: image)

            // Refresh every 15 minutes
            let nextRefresh = Calendar.current.date(byAdding: .minute, value: 15, to: now) ?? now.addingTimeInterval(900)
            completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
        }
    }
}
