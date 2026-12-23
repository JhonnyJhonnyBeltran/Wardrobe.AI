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
    let isDay: Bool?
    let streak: Int?
    let streakActiveToday: Bool?
    let streakLost: Bool?
    let daysSinceLastOutfit: Int?

    static let emptyFallback = KlozetWidgetSnapshot(
        date: "",
        city: "Madrid",
        tempC: nil,
        hasOutfitToday: false,
        outfitName: nil,
        outfitImageUrl: nil,
        itemImageUrls: [],
        updatedAt: Date(),
        condition: "sunny",
        isDay: true,
        streak: 0,
        streakActiveToday: false,
        streakLost: false,
        daysSinceLastOutfit: 0
    )

    static let galleryPlaceholder = KlozetWidgetSnapshot(
        date: "",
        city: "Madrid",
        tempC: 21,
        hasOutfitToday: true,
        outfitName: "Look de hoy",
        outfitImageUrl: nil,
        itemImageUrls: [],
        updatedAt: Date(),
        condition: "sunny",
        isDay: true,
        streak: 7,
        streakActiveToday: true,
        streakLost: false,
        daysSinceLastOutfit: 0
    )

    static var widgetImageURL: URL? {
        if let containerURL = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: KlozetWidgetShared.appGroupId) {
            return containerURL.appendingPathComponent("widget_outfit_today_v2.png")
        }
        return FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?.appendingPathComponent("widget_outfit_today_v2.png")
    }

    /// Safely downsamples any image format (WebP, PNG, JPEG, HEIC) directly via ImageIO
    /// to <= maxPixelSize so WidgetKit NEVER hits its 30MB memory limit or maxArea archive freeze.
    static func downsampleImage(data: Data, maxPixelSize: CGFloat = 320) -> UIImage? {
        guard data.count > 64 else { return nil }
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
        guard let original = UIImage(data: data),
              original.size.width > 1,
              original.size.height > 1 else { return nil }
        let maxSide = max(original.size.width, original.size.height)
        guard maxSide > maxPixelSize else { return original }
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

    private struct ApiOutfitItem: Decodable {
        let name: String?
        let category: String?
        let image_url: String?
        let position_x: Double?
        let position_y: Double?
        let scale: Double?
        let rotation: Double?
        let layer_order: Int?
    }

    private static func verticalCategoryRank(category: String?, name: String?) -> Double {
        let raw = "\(category ?? "") \(name ?? "")".lowercased()
        if raw.contains("hat") || raw.contains("cap") || raw.contains("gorra") || raw.contains("gafa") || raw.contains("sunglass") { return 1.0 }
        if raw.contains("outerwear") || raw.contains("jacket") || raw.contains("coat") || raw.contains("abrigo") || raw.contains("chaqueta") || raw.contains("blazer") { return 2.0 }
        if raw.contains("top") || raw.contains("shirt") || raw.contains("camiseta") || raw.contains("camisa") || raw.contains("sweater") || raw.contains("jersey") || raw.contains("hoodie") || raw.contains("sudadera") { return 2.5 }
        if raw.contains("dress") || raw.contains("vestido") || raw.contains("mono") { return 3.0 }
        if raw.contains("pant") || raw.contains("jean") || raw.contains("vaquero") || raw.contains("short") || raw.contains("falda") || raw.contains("skirt") || raw.contains("bottom") { return 4.0 }
        if raw.contains("shoe") || raw.contains("sneaker") || raw.contains("zapatilla") || raw.contains("bota") || raw.contains("boot") || raw.contains("calzado") || raw.contains("sandal") { return 5.0 }
        return 3.5
    }

    /// Downloads individual garments in parallel and composites them onto a crisp portrait
    /// canvas matching InteractiveOutfitViewer 1:1 (immune to 0-byte outfits.image_url files).
    private static func composeOutfitFromItems(_ items: [ApiOutfitItem], completion: @escaping (UIImage?) -> Void) {
        let validItems = items.filter { ($0.image_url ?? "").hasPrefix("http") }.prefix(8)
        guard !validItems.isEmpty else {
            completion(nil)
            return
        }

        let itemArray = Array(validItems)
        var downloadedImages = [Int: UIImage]()
        let lock = NSLock()
        let group = DispatchGroup()

        for (index, item) in itemArray.enumerated() {
            guard let urlStr = item.image_url, let url = URL(string: urlStr) else { continue }
            group.enter()
            var req = URLRequest(url: url)
            req.timeoutInterval = 10
            URLSession.shared.dataTask(with: req) { data, _, _ in
                if let data = data, let img = downsampleImage(data: data, maxPixelSize: 220) {
                    lock.lock()
                    downloadedImages[index] = img
                    lock.unlock()
                }
                group.leave()
            }.resume()
        }

        group.notify(queue: .global(qos: .userInitiated)) {
            let loadedEntries: [(item: ApiOutfitItem, image: UIImage, originalIndex: Int)] = itemArray.enumerated().compactMap { idx, item in
                guard let img = downloadedImages[idx] else { return nil }
                return (item, img, idx)
            }

            guard !loadedEntries.isEmpty else {
                completion(nil)
                return
            }

            // Detect whether saved canvas coordinates exist (excluding legacy 2x2 grid 33/67 coords)
            let isLegacyGrid = loadedEntries.count >= 2 && loadedEntries.allSatisfy { entry in
                let px = Int((entry.item.position_x ?? 50.0).rounded())
                let py = Int((entry.item.position_y ?? 50.0).rounded())
                return (px == 33 || px == 67 || px == 50) && (py == 33 || py == 67 || py == 50)
            } && loadedEntries.contains { entry in
                let px = Int((entry.item.position_x ?? 50.0).rounded())
                return px == 33 || px == 67
            }

            let hasExplicitLayout = !isLegacyGrid && loadedEntries.contains { entry in
                if let px = entry.item.position_x, let py = entry.item.position_y {
                    return !(px == 0 && py == 0) && !(px == 50 && py == 50)
                }
                return false
            }

            let canvasSize = CGSize(width: 220, height: 380)
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1.0
            format.opaque = false
            let renderer = UIGraphicsImageRenderer(size: canvasSize, format: format)

            let composed = renderer.image { ctx in
                ctx.cgContext.clear(CGRect(origin: .zero, size: canvasSize))

                if hasExplicitLayout {
                    let sorted = loadedEntries.sorted {
                        ($0.item.layer_order ?? $0.originalIndex) < ($1.item.layer_order ?? $1.originalIndex)
                    }
                    for entry in sorted {
                        let px = CGFloat(entry.item.position_x ?? 50.0) / 100.0
                        let py = CGFloat(entry.item.position_y ?? 50.0) / 100.0
                        let scale = max(0.35, min(2.4, CGFloat(entry.item.scale ?? 1.0)))
                        let rotDeg = CGFloat(entry.item.rotation ?? 0.0)

                        let targetBoxW = canvasSize.width * 0.48 * scale
                        let targetBoxH = targetBoxW * (4.0 / 3.0)
                        let imgSize = entry.image.size
                        let aspect = imgSize.width / max(1.0, imgSize.height)
                        let drawW: CGFloat
                        let drawH: CGFloat
                        if targetBoxW / targetBoxH > aspect {
                            drawH = targetBoxH
                            drawW = targetBoxH * aspect
                        } else {
                            drawW = targetBoxW
                            drawH = targetBoxW / max(0.01, aspect)
                        }

                        let center = CGPoint(x: px * canvasSize.width, y: py * canvasSize.height)
                        let cg = ctx.cgContext
                        cg.saveGState()
                        cg.translateBy(x: center.x, y: center.y)
                        cg.rotate(by: rotDeg * .pi / 180.0)
                        entry.image.draw(in: CGRect(x: -drawW / 2, y: -drawH / 2, width: drawW, height: drawH))
                        cg.restoreGState()
                    }
                } else {
                    // Auto head-to-toe vertical stack with transparent background
                    let sorted = loadedEntries.sorted {
                        verticalCategoryRank(category: $0.item.category, name: $0.item.name) <
                        verticalCategoryRank(category: $1.item.category, name: $1.item.name)
                    }
                    let count = sorted.count
                    let padX: CGFloat = 2
                    let padY: CGFloat = 4
                    let availW = canvasSize.width - padX * 2
                    let availH = canvasSize.height - padY * 2
                    let slotH = availH / CGFloat(max(1, count))

                    for (idx, entry) in sorted.enumerated() {
                        let imgSize = entry.image.size
                        let aspect = imgSize.width / max(1.0, imgSize.height)
                        let maxH = slotH * (count == 1 ? 0.96 : 1.14)
                        let maxW = availW * 0.98
                        let drawW: CGFloat
                        let drawH: CGFloat
                        if maxW / maxH > aspect {
                            drawH = maxH
                            drawW = maxH * aspect
                        } else {
                            drawW = maxW
                            drawH = maxW / max(0.01, aspect)
                        }
                        let centerY = padY + slotH * (CGFloat(idx) + 0.5)
                        let rect = CGRect(
                            x: (canvasSize.width - drawW) / 2,
                            y: centerY - drawH / 2,
                            width: drawW,
                            height: drawH
                        )
                        entry.image.draw(in: rect)
                    }
                }
            }

            completion(trimTransparentMargins(composed))
        }
    }

    private static func trimTransparentMargins(_ image: UIImage) -> UIImage {
        guard let cgImage = image.cgImage else { return image }
        let width = cgImage.width
        let height = cgImage.height
        guard width > 0, height > 0 else { return image }

        let bytesPerPixel = 4
        let bytesPerRow = bytesPerPixel * width
        var rawData = [UInt8](repeating: 0, count: height * bytesPerRow)
        guard let ctx = CGContext(
            data: &rawData,
            width: width,
            height: height,
            bitsPerComponent: 8,
            bytesPerRow: bytesPerRow,
            space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ) else {
            return image
        }

        ctx.draw(cgImage, in: CGRect(x: 0, y: 0, width: width, height: height))

        var minX = width
        var minY = height
        var maxX = 0
        var maxY = 0
        var found = false

        for y in 0..<height {
            let rowOffset = y * bytesPerRow
            for x in 0..<width {
                let alpha = rawData[rowOffset + x * bytesPerPixel + 3]
                if alpha > 8 {
                    found = true
                    if x < minX { minX = x }
                    if x > maxX { maxX = x }
                    if y < minY { minY = y }
                    if y > maxY { maxY = y }
                }
            }
        }

        guard found, maxX > minX, maxY > minY else { return image }

        let pad = 2
        let cropX = max(0, minX - pad)
        let cropY = max(0, minY - pad)
        let cropW = min(width - cropX, (maxX - minX + 1) + pad * 2)
        let cropH = min(height - cropY, (maxY - minY + 1) + pad * 2)
        let cropRect = CGRect(x: cropX, y: cropY, width: cropW, height: cropH)

        guard let cropped = cgImage.cropping(to: cropRect) else { return image }
        return UIImage(cgImage: cropped, scale: image.scale, orientation: image.imageOrientation)
    }

    static func loadCachedImage() -> UIImage? {
        guard let fileURL = widgetImageURL,
              let data = try? Data(contentsOf: fileURL),
              data.count > 64,
              let img = downsampleImage(data: data, maxPixelSize: 380) else { return nil }
        return trimTransparentMargins(img)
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
        if let savedCity = defaults.string(forKey: "klozet_widget_city"), !savedCity.isEmpty {
            queryItems.append(URLQueryItem(name: "city", value: savedCity))
        }
        if defaults.object(forKey: "klozet_widget_lat") != nil,
           defaults.object(forKey: "klozet_widget_lon") != nil {
            let lat = defaults.double(forKey: "klozet_widget_lat")
            let lon = defaults.double(forKey: "klozet_widget_lon")
            if lat != 0 || lon != 0 {
                queryItems.append(URLQueryItem(name: "lat", value: String(format: "%.5f", lat)))
                queryItems.append(URLQueryItem(name: "lon", value: String(format: "%.5f", lon)))
            }
        }
        queryItems.append(URLQueryItem(name: "_t", value: String(Int(Date().timeIntervalSince1970))))

        var components = URLComponents(string: "https://klozet.es/api/widgets/today")
        components?.queryItems = queryItems

        guard let url = components?.url else {
            completion(nil, nil)
            return
        }

        var request = URLRequest(url: url)
        request.timeoutInterval = 12
        request.cachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        request.setValue("no-cache", forHTTPHeaderField: "Cache-Control")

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
                let isDay: Bool?
                let hasOutfit: Bool?
                let streak: Int?
                let streakActiveToday: Bool?
                let streakLost: Bool?
                let daysSinceLastOutfit: Int?
                let outfit: OutfitData?

                struct OutfitData: Decodable {
                    let name: String?
                    let image_url: String?
                    let items: [ApiOutfitItem]?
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
                itemImageUrls: (res.outfit?.items ?? []).compactMap { $0.image_url },
                updatedAt: Date(),
                condition: res.condition ?? currentCached.condition ?? "sunny",
                isDay: res.isDay ?? currentCached.isDay ?? true,
                streak: res.streak ?? currentCached.streak ?? 0,
                streakActiveToday: res.streakActiveToday ?? serverHasOutfit,
                streakLost: res.streakLost ?? (serverHasOutfit ? false : (currentCached.streakLost ?? false)),
                daysSinceLastOutfit: serverHasOutfit ? 0 : (res.daysSinceLastOutfit ?? currentCached.daysSinceLastOutfit ?? 0)
            )

            KlozetWidgetSnapshot.saveToAppGroup(snapshot)

            guard serverHasOutfit else {
                KlozetWidgetSnapshot.clearCachedImage()
                completion(snapshot, nil)
                return
            }

            let saveAndFinish: (UIImage?) -> Void = { finalImg in
                if let img = finalImg,
                   let fileURL = KlozetWidgetSnapshot.widgetImageURL,
                   let compactData = img.pngData() {
                    try? compactData.write(to: fileURL)
                }
                completion(snapshot, finalImg ?? KlozetWidgetSnapshot.loadCachedImage())
            }

            // Priority 1: Always compose directly from real garment items (matches app's InteractiveOutfitViewer 1:1)
            if let outfitItems = res.outfit?.items, !outfitItems.isEmpty {
                composeOutfitFromItems(outfitItems) { composedImg in
                    if let composedImg = composedImg {
                        saveAndFinish(composedImg)
                        return
                    }
                    // Fallback to outfit.image_url if items failed to download
                    if let imgUrlStr = res.outfit?.image_url, let imgUrl = URL(string: imgUrlStr) {
                        var imgReq = URLRequest(url: imgUrl)
                        imgReq.timeoutInterval = 10
                        URLSession.shared.dataTask(with: imgReq) { imgData, _, _ in
                            let fallbackImg = imgData.flatMap { downsampleImage(data: $0, maxPixelSize: 320) }
                            saveAndFinish(fallbackImg)
                        }.resume()
                    } else {
                        saveAndFinish(nil)
                    }
                }
                return
            }

            // Priority 2: Direct outfit.image_url if no items array
            if let imgUrlStr = res.outfit?.image_url,
               !imgUrlStr.isEmpty,
               let imgUrl = URL(string: imgUrlStr) {
                var imgReq = URLRequest(url: imgUrl)
                imgReq.timeoutInterval = 12
                imgReq.cachePolicy = .reloadIgnoringLocalCacheData
                URLSession.shared.dataTask(with: imgReq) { imgData, _, _ in
                    let downsampled = imgData.flatMap { downsampleImage(data: $0, maxPixelSize: 320) }
                    saveAndFinish(downsampled)
                }.resume()
            } else {
                saveAndFinish(nil)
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

            // Schedule 30-minute entries for the next 6 hours so empty/sad widget
            // variants alternate automatically all day even between network refreshes.
            var entries: [KlozetTodayEntry] = [
                KlozetTodayEntry(date: now, snapshot: snapshot, outfitImage: image)
            ]
            if !snapshot.hasOutfitToday {
                let cal = Calendar.current
                let currentMin = cal.component(.minute, from: now)
                let minutesToNextHalfHour = currentMin < 30 ? (30 - currentMin) : (60 - currentMin)
                if let firstBoundary = cal.date(byAdding: .minute, value: minutesToNextHalfHour, to: now) {
                    let cleanBoundary = cal.date(bySetting: .second, value: 0, of: firstBoundary) ?? firstBoundary
                    for offset in 0..<12 {
                        if let entryDate = cal.date(byAdding: .minute, value: offset * 30, to: cleanBoundary) {
                            entries.append(KlozetTodayEntry(date: entryDate, snapshot: snapshot, outfitImage: image))
                        }
                    }
                }
            }

            // Refresh live data every 30 minutes
            let nextRefresh = Calendar.current.date(byAdding: .minute, value: 30, to: now) ?? now.addingTimeInterval(1800)
            completion(Timeline(entries: entries, policy: .after(nextRefresh)))
        }
    }
}
