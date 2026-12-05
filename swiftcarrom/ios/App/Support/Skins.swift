import SwiftUI

/// Striker designs (all drawn in code). Cosmetic only – every striker plays the same.
struct StrikerSkin: Identifiable, Equatable {
    let id: String
    let name: String
    let price: Int

    static let all: [StrikerSkin] = [
        StrikerSkin(id: "classic", name: "Classic", price: 0),
        StrikerSkin(id: "star", name: "Red Star", price: 0),
        StrikerSkin(id: "bolt", name: "Thunder", price: 1_500),
        StrikerSkin(id: "compass", name: "Compass", price: 2_500),
        StrikerSkin(id: "sunburst", name: "Sunburst", price: 3_000),
        StrikerSkin(id: "atom", name: "Atom", price: 5_000),
        StrikerSkin(id: "crown", name: "Royal", price: 8_000),
        StrikerSkin(id: "lotus", name: "Lotus", price: 10_000),
        StrikerSkin(id: "moon", name: "Moonlight", price: 15_000),
        StrikerSkin(id: "galaxy", name: "Galaxy", price: 25_000),
        StrikerSkin(id: "lion", name: "Lion Flag", price: 40_000),
        StrikerSkin(id: "neon", name: "Neon", price: 60_000),
    ]
    static func find(_ id: String?) -> StrikerSkin { all.first { $0.id == id } ?? all[0] }
}

enum SkinPainter {
    /// Draws a striker design into `rect` (a circle).
    static func draw(_ id: String, in ctx: GraphicsContext, rect: CGRect) {
        let c = CGPoint(x: rect.midX, y: rect.midY)
        let r = rect.width / 2
        func circle(_ rad: CGFloat) -> Path { Path(ellipseIn: CGRect(x: c.x - rad, y: c.y - rad, width: rad * 2, height: rad * 2)) }
        func fillGrad(_ rad: CGFloat, _ a: UInt32, _ b: UInt32) {
            ctx.fill(circle(rad), with: .radialGradient(Gradient(colors: [Color(hex: a), Color(hex: b)]),
                                                        center: CGPoint(x: c.x - rad * 0.35, y: c.y - rad * 0.4), startRadius: 0, endRadius: rad * 1.6))
        }
        func star(_ points: Int, _ outer: CGFloat, _ inner: CGFloat, rot: Double = -.pi / 2) -> Path {
            var p = Path()
            for i in 0..<(points * 2) {
                let a = Double(i) * .pi / Double(points) + rot
                let rad = i % 2 == 0 ? outer : inner
                let pt = CGPoint(x: c.x + CGFloat(cos(a)) * rad, y: c.y + CGFloat(sin(a)) * rad)
                if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
            }
            p.closeSubpath(); return p
        }
        let lw = max(1, r * 0.08)

        switch id {
        case "star":
            fillGrad(r, 0xE04343, 0x8E1212)
            ctx.fill(circle(r * 0.68), with: .color(.white))
            ctx.fill(circle(r * 0.56), with: .color(Color(hex: 0xC42626)))
            ctx.fill(star(5, r * 0.42, r * 0.18), with: .color(.white))
        case "bolt":
            fillGrad(r, 0x253B78, 0x0D1A3F)
            var lower = Path()
            lower.addArc(center: c, radius: r, startAngle: .degrees(20), endAngle: .degrees(160), clockwise: false)
            lower.closeSubpath()
            ctx.fill(lower, with: .color(Color(hex: 0xF4F4F4)))
            ctx.stroke(circle(r * 0.62), with: .color(Color(hex: 0xF29A1F)), lineWidth: r * 0.13)
            var b = Path()
            let s = r * 0.5
            b.move(to: CGPoint(x: c.x + s * 0.25, y: c.y - s))
            b.addLine(to: CGPoint(x: c.x - s * 0.45, y: c.y + s * 0.12))
            b.addLine(to: CGPoint(x: c.x - s * 0.02, y: c.y + s * 0.12))
            b.addLine(to: CGPoint(x: c.x - s * 0.25, y: c.y + s))
            b.addLine(to: CGPoint(x: c.x + s * 0.45, y: c.y - s * 0.15))
            b.addLine(to: CGPoint(x: c.x + s * 0.02, y: c.y - s * 0.15))
            b.closeSubpath()
            ctx.fill(b, with: .linearGradient(Gradient(colors: [Color(hex: 0xFFE45C), Color(hex: 0xF5A200)]), startPoint: CGPoint(x: c.x, y: c.y - s), endPoint: CGPoint(x: c.x, y: c.y + s)))
        case "compass":
            fillGrad(r, 0x2A4064, 0x101D33)
            ctx.stroke(circle(r * 0.9), with: .color(.white.opacity(0.9)), style: StrokeStyle(lineWidth: r * 0.06, dash: [r * 0.08, r * 0.06]))
            ctx.stroke(circle(r * 0.5), with: .color(.white.opacity(0.4)), lineWidth: r * 0.03)
            ctx.fill(star(8, r * 0.8, r * 0.16, rot: -.pi / 2), with: .color(.white))
            ctx.fill(star(4, r * 0.8, r * 0.12), with: .color(Color(hex: 0xDCE3EE)))
        case "sunburst":
            fillGrad(r, 0xFFFFFF, 0xE9E3DA)
            for i in 0..<16 {
                let a1 = Double(i) * .pi / 8, a2 = a1 + .pi / 16
                var w = Path(); w.move(to: c)
                w.addArc(center: c, radius: r * 0.96, startAngle: .radians(a1), endAngle: .radians(a2), clockwise: false)
                w.closeSubpath()
                ctx.fill(w, with: .color(Color(hex: 0xD93A2B)))
            }
            ctx.fill(circle(r * 0.44), with: .color(.white))
            ctx.stroke(circle(r * 0.32), with: .color(Color(hex: 0xD93A2B)), lineWidth: r * 0.1)
            ctx.fill(circle(r * 0.12), with: .color(Color(hex: 0xD93A2B)))
        case "atom":
            fillGrad(r, 0x1E4FA8, 0x0A1C4A)
            let glow = Color(hex: 0x8FD3FF)
            for k in 0..<3 {
                var e = Path(ellipseIn: CGRect(x: -r * 0.78, y: -r * 0.28, width: r * 1.56, height: r * 0.56))
                e = e.applying(CGAffineTransform(rotationAngle: CGFloat(k) * .pi / 3)).applying(CGAffineTransform(translationX: c.x, y: c.y))
                ctx.stroke(e, with: .color(glow), lineWidth: r * 0.07)
            }
            ctx.fill(circle(r * 0.13), with: .color(.white))
        case "crown":
            fillGrad(r, 0x1E2230, 0x07080C)
            ctx.stroke(circle(r * 0.8), with: .color(Gold.mid), lineWidth: r * 0.12)
            ctx.stroke(circle(r * 0.6), with: .color(Gold.light.opacity(0.7)), lineWidth: r * 0.04)
            var cr = Path()
            let w = r * 0.42, h = r * 0.32
            cr.move(to: CGPoint(x: c.x - w, y: c.y + h * 0.6))
            cr.addLine(to: CGPoint(x: c.x - w, y: c.y - h * 0.5))
            cr.addLine(to: CGPoint(x: c.x - w * 0.45, y: c.y))
            cr.addLine(to: CGPoint(x: c.x, y: c.y - h))
            cr.addLine(to: CGPoint(x: c.x + w * 0.45, y: c.y))
            cr.addLine(to: CGPoint(x: c.x + w, y: c.y - h * 0.5))
            cr.addLine(to: CGPoint(x: c.x + w, y: c.y + h * 0.6))
            cr.closeSubpath()
            ctx.fill(cr, with: .linearGradient(Gradient(colors: [Gold.light, Gold.dark]), startPoint: CGPoint(x: c.x, y: c.y - h), endPoint: CGPoint(x: c.x, y: c.y + h)))
        case "lotus":
            fillGrad(r, 0x4B2BB8, 0x22106A)
            for i in 0..<12 {
                let a = Double(i) * .pi / 6
                let dx: CGFloat = CGFloat(cos(a)) * r * 0.78
                let dy: CGFloat = CGFloat(sin(a)) * r * 0.78
                let dot = CGRect(x: c.x + dx - r * 0.06, y: c.y + dy - r * 0.06, width: r * 0.12, height: r * 0.12)
                ctx.fill(Path(ellipseIn: dot), with: .color(Gold.light))
            }
            for i in 0..<8 {
                var petal = Path(ellipseIn: CGRect(x: -r * 0.12, y: -r * 0.58, width: r * 0.24, height: r * 0.5))
                petal = petal.applying(CGAffineTransform(rotationAngle: CGFloat(i) * .pi / 4)).applying(CGAffineTransform(translationX: c.x, y: c.y))
                ctx.stroke(petal, with: .color(Gold.mid), lineWidth: r * 0.06)
            }
            ctx.fill(circle(r * 0.16), with: .color(Gold.light))
        case "moon":
            fillGrad(r, 0xFFFFFF, 0xDADDE3)
            var veins = Path()
            veins.move(to: CGPoint(x: c.x - r * 0.9, y: c.y - r * 0.2)); veins.addQuadCurve(to: CGPoint(x: c.x + r * 0.3, y: c.y - r * 0.85), control: CGPoint(x: c.x - r * 0.1, y: c.y - r * 0.2))
            veins.move(to: CGPoint(x: c.x + r * 0.2, y: c.y + r * 0.9)); veins.addQuadCurve(to: CGPoint(x: c.x + r * 0.9, y: c.y + r * 0.1), control: CGPoint(x: c.x + r * 0.6, y: c.y + r * 0.6))
            ctx.stroke(veins, with: .color(.gray.opacity(0.35)), lineWidth: r * 0.03)
            ctx.fill(circle(r * 0.5), with: .color(Gold.mid))
            var cut = ctx
            cut.clip(to: circle(r * 0.5))
            cut.fill(Path(ellipseIn: CGRect(x: c.x - r * 0.28, y: c.y - r * 0.62, width: r * 1.0, height: r * 1.0)), with: .color(Color(hex: 0xF1F2F5)))
            ctx.stroke(circle(r * 0.78), with: .color(Gold.mid.opacity(0.7)), style: StrokeStyle(lineWidth: r * 0.04, dash: [r * 0.12, r * 0.05]))
        case "galaxy":
            fillGrad(r, 0x1E2C5E, 0x050914)
            for (x, y, s) in [(-0.4, -0.35, 0.16), (0.35, -0.1, 0.2), (-0.1, 0.4, 0.12), (0.45, 0.45, 0.1), (-0.5, 0.15, 0.08), (0.1, -0.6, 0.08)] as [(CGFloat, CGFloat, CGFloat)] {
                let p = CGPoint(x: c.x + x * r, y: c.y + y * r)
                var sp = Path()
                let ss = s * r
                sp.move(to: CGPoint(x: p.x, y: p.y - ss)); sp.addLine(to: CGPoint(x: p.x + ss * 0.25, y: p.y)); sp.addLine(to: CGPoint(x: p.x, y: p.y + ss)); sp.addLine(to: CGPoint(x: p.x - ss * 0.25, y: p.y)); sp.closeSubpath()
                sp.move(to: CGPoint(x: p.x - ss, y: p.y)); sp.addLine(to: CGPoint(x: p.x, y: p.y + ss * 0.25)); sp.addLine(to: CGPoint(x: p.x + ss, y: p.y)); sp.addLine(to: CGPoint(x: p.x, y: p.y - ss * 0.25)); sp.closeSubpath()
                ctx.fill(sp, with: .color(Color(hex: 0xCFE6FF)))
            }
        case "lion":
            // maroon field, gold border with bo-leaf corners – a nod to Sri Lanka without copying the flag
            fillGrad(r, 0xA6192E, 0x5E0A17)
            ctx.stroke(circle(r * 0.86), with: .color(Gold.mid), lineWidth: r * 0.1)
            for i in 0..<4 {
                let a = Double(i) * .pi / 2 + .pi / 4
                var leaf = Path()
                let p = CGPoint(x: c.x + CGFloat(cos(a)) * r * 0.58, y: c.y + CGFloat(sin(a)) * r * 0.58)
                leaf.move(to: CGPoint(x: p.x, y: p.y - r * 0.12))
                leaf.addQuadCurve(to: CGPoint(x: p.x, y: p.y + r * 0.14), control: CGPoint(x: p.x + r * 0.14, y: p.y))
                leaf.addQuadCurve(to: CGPoint(x: p.x, y: p.y - r * 0.12), control: CGPoint(x: p.x - r * 0.14, y: p.y))
                ctx.fill(leaf, with: .color(Gold.light))
            }
            ctx.fill(star(6, r * 0.34, r * 0.2), with: .color(Gold.light))
        case "neon":
            fillGrad(r, 0x16122E, 0x05040D)
            ctx.stroke(circle(r * 0.8), with: .color(Color(hex: 0xFF2BD6)), lineWidth: r * 0.09)
            ctx.stroke(circle(r * 0.55), with: .color(Color(hex: 0x2BF3FF)), lineWidth: r * 0.09)
            ctx.fill(star(5, r * 0.3, r * 0.13), with: .color(Color(hex: 0xFFF35C)))
        default: // classic
            fillGrad(r, 0xF7F2FF, 0xC9D6F2)
            ctx.stroke(circle(r * 0.74), with: .color(Color(hex: 0x2F5BD3)), lineWidth: r * 0.12)
            ctx.fill(circle(r * 0.5), with: .color(Color(hex: 0x2F5BD3)))
            ctx.fill(star(5, r * 0.34, r * 0.15), with: .color(.white))
        }
        // rim + gloss
        ctx.stroke(circle(r - lw / 2), with: .color(.white.opacity(0.85)), lineWidth: lw)
        ctx.stroke(circle(r), with: .color(.black.opacity(0.35)), lineWidth: 1)
        var gloss = Path()
        gloss.addArc(center: c, radius: r * 0.82, startAngle: .degrees(200), endAngle: .degrees(290), clockwise: false)
        ctx.stroke(gloss, with: .color(.white.opacity(0.45)), style: StrokeStyle(lineWidth: r * 0.1, lineCap: .round))
    }
}

/// A striker drawn as a SwiftUI view (slider thumb, shop grid).
struct StrikerIcon: View {
    let skin: String
    var size: CGFloat = 44
    var body: some View {
        Canvas { ctx, s in
            let rect = CGRect(origin: .zero, size: s).insetBy(dx: 1, dy: 1)
            SkinPainter.draw(skin, in: ctx, rect: rect)
        }
        .frame(width: size, height: size)
        .shadow(color: .black.opacity(0.45), radius: 3, y: 2)
    }
}
