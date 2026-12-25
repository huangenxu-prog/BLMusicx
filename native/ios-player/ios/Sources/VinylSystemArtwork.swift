import UIKit

/// Square, local 1940s-inspired sleeve for iOS Now Playing. No external image
/// or title rendering: the system already presents the song title beside it.
enum VinylSystemArtwork {
    private static let labelColors: [UInt32] = [
        0xaa8452, 0x6b3433, 0x34494e, 0x89764f,
        0x4b5141, 0x55435a, 0xa79a81, 0x40566a
    ]

    static func paletteIndex(for id: String) -> Int {
        var hash: UInt32 = 2166136261
        for codeUnit in id.utf16 {
            hash = (hash ^ UInt32(codeUnit)) &* 16777619
        }
        return Int(hash % UInt32(labelColors.count))
    }

    private static func color(_ rgb: UInt32, alpha: CGFloat = 1) -> UIColor {
        UIColor(
            red: CGFloat((rgb >> 16) & 255) / 255,
            green: CGFloat((rgb >> 8) & 255) / 255,
            blue: CGFloat(rgb & 255) / 255,
            alpha: alpha
        )
    }

    static func render(palette: Int) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: CGSize(width: 384, height: 384), format: format).image { renderer in
            let context = renderer.cgContext
            context.scaleBy(x: 2.4, y: 2.4)
            func fill(_ rgb: UInt32, _ rect: CGRect) {
                context.setFillColor(color(rgb).cgColor)
                context.fill(rect)
            }
            func disc(_ radius: CGFloat) -> CGRect {
                CGRect(x: 80 - radius, y: 80 - radius, width: radius * 2, height: radius * 2)
            }
            func circle(_ rgb: UInt32, _ radius: CGFloat) {
                context.setFillColor(color(rgb).cgColor)
                context.fillEllipse(in: disc(radius))
            }
            func ring(_ rgb: UInt32, _ radius: CGFloat, _ width: CGFloat, _ alpha: CGFloat = 1) {
                context.setStrokeColor(color(rgb, alpha: alpha).cgColor)
                context.setLineWidth(width)
                context.strokeEllipse(in: disc(radius))
            }
            fill(0x292724, CGRect(x: 0, y: 0, width: 160, height: 160))
            context.setStrokeColor(color(0x8a785c, alpha: 0.65).cgColor)
            context.setLineWidth(0.8)
            context.stroke(CGRect(x: 5.5, y: 5.5, width: 149, height: 149))
            circle(0x0a0b0c, 66)
            ring(0x847259, 66, 0.8, 0.7)
            circle(0x17191c, 63)
            for radius in stride(from: 31, through: 61, by: 2) {
                ring(radius % 4 == 1 ? 0x818183 : 0x525457, CGFloat(radius), 0.6, 0.36)
            }
            circle(labelColors[palette], 29)
            ring(0xdccfba, 25.5, 0.65, 0.7)
            ring(0xdccfba, 22.5, 0.4, 0.4)
            circle(0x141517, 3.6)
            ring(0xdccfba, 3.6, 0.5, 0.7)
        }
    }
}
