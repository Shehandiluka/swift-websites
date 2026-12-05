import SwiftUI

/// Draws the board and pieces with Canvas and turns touches into striker placement + slingshot aiming.
struct BoardView: View {
    @ObservedObject var c: GameController
    @State private var dragMode: DragMode = .none

    enum DragMode { case none, aim, slide }

    var body: some View {
        GeometryReader { geo in
            let side = min(geo.size.width, geo.size.height)
            let frameW = side * 0.065
            let scale = (side - frameW * 2) / Board.size
            let origin = CGPoint(x: (geo.size.width - side) / 2 + frameW, y: (geo.size.height - side) / 2 + frameW)
            let flip = c.viewSeat == 1
            let tf = Transform(origin: origin, scale: scale, flip: flip)

            Canvas { ctx, _ in
                _ = c.frame
                drawFrame(ctx, rect: CGRect(x: origin.x - frameW, y: origin.y - frameW, width: side, height: side), frameW: frameW)
                drawSurface(ctx, tf)
                drawAim(ctx, tf)
                drawPieces(ctx, tf)
            }
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { g in touch(g, tf: tf, ended: false) }
                    .onEnded { g in touch(g, tf: tf, ended: true) }
            )
        }
        .aspectRatio(1, contentMode: .fit)
    }

    // MARK: input

    private func touch(_ g: DragGesture.Value, tf: Transform, ended: Bool) {
        guard c.canControl else { dragMode = .none; return }
        let start = tf.board(g.startLocation)
        let now = tf.board(g.location)
        let striker = c.game.strikerPos
        if dragMode == .none {
            if start.distance(striker) < Board.strikerR * 2.6 {
                dragMode = .aim
            } else if abs(start.y - striker.y) < 55 {
                dragMode = .slide
            }
        }
        switch dragMode {
        case .aim:
            let pull = striker - now
            // pulling only a little = still holding; allows a tap on the striker without shooting
            if pull.length < Board.strikerR * 0.9 {
                c.setAim(angle: nil, power: 0)
            } else {
                c.setAim(angle: pull.angle, power: min(1, (pull.length - Board.strikerR * 0.9) / 190))
            }
            if ended { c.shoot() }
        case .slide:
            c.moveStriker(to: now.x)
        case .none: break
        }
        if ended { dragMode = .none }
    }

    // MARK: drawing

    private func drawFrame(_ ctx: GraphicsContext, rect: CGRect, frameW: CGFloat) {
        let outer = Path(roundedRect: rect, cornerRadius: frameW * 0.7)
        ctx.fill(outer, with: .linearGradient(Gradient(colors: [Color(hex: 0x5A2E12), Color(hex: 0x3B1D0B), Color(hex: 0x5C3014)]),
                                              startPoint: rect.origin, endPoint: CGPoint(x: rect.maxX, y: rect.maxY)))
        // grain on the frame
        var grain = Path()
        for i in stride(from: 0.0, to: 1.0, by: 0.045) {
            let y = rect.minY + rect.height * i
            grain.move(to: CGPoint(x: rect.minX, y: y))
            grain.addCurve(to: CGPoint(x: rect.maxX, y: y + 4), control1: CGPoint(x: rect.midX * 0.7, y: y - 5), control2: CGPoint(x: rect.midX * 1.3, y: y + 8))
        }
        ctx.stroke(grain, with: .color(.black.opacity(0.12)), lineWidth: 1)
        let inner = rect.insetBy(dx: frameW, dy: frameW)
        ctx.stroke(Path(roundedRect: inner.insetBy(dx: -frameW * 0.18, dy: -frameW * 0.18), cornerRadius: 4),
                   with: .color(Color(hex: 0xC8924F).opacity(0.55)), lineWidth: frameW * 0.12)
    }

    private func drawSurface(_ ctx: GraphicsContext, _ tf: Transform) {
        let s = tf.scale
        let r = CGRect(origin: tf.origin, size: CGSize(width: Board.size * s, height: Board.size * s))
        ctx.fill(Path(r), with: .linearGradient(Gradient(colors: [Color(hex: 0xF4DDB0), Color(hex: 0xE9C68E), Color(hex: 0xF1D6A2)]),
                                                startPoint: r.origin, endPoint: CGPoint(x: r.maxX, y: r.maxY)))
        // soft wood grain
        var grain = Path()
        for i in 0..<26 {
            let y = r.minY + r.height * CGFloat(i) / 26
            grain.move(to: CGPoint(x: r.minX, y: y))
            grain.addCurve(to: CGPoint(x: r.maxX, y: y + 3), control1: CGPoint(x: r.minX + r.width * 0.3, y: y + CGFloat((i % 3) - 1) * 6),
                           control2: CGPoint(x: r.minX + r.width * 0.7, y: y - CGFloat((i % 4) - 1) * 5))
        }
        ctx.stroke(grain, with: .color(Color(hex: 0xB9884E).opacity(0.18)), lineWidth: 1)

        let ink = Color(hex: 0x3A2414).opacity(0.85)
        let red = Color(hex: 0xB3261E)
        let lw = max(1, 1.6 * s)

        // baselines (4 sides): two lines 31.8 mm apart, red-filled circles at the ends
        for side in 0..<4 {
            let len = 470.0, inset = 101.5, gap = 31.8
            let a = (Board.size - len) / 2
            func pt(_ along: Double, _ depth: Double) -> Vec {
                switch side {
                case 0: return Vec(a + along, Board.size - depth)
                case 1: return Vec(a + along, depth)
                case 2: return Vec(depth, a + along)
                default: return Vec(Board.size - depth, a + along)
                }
            }
            var p = Path()
            p.move(to: tf.screen(pt(gap / 2, inset))); p.addLine(to: tf.screen(pt(len - gap / 2, inset)))
            p.move(to: tf.screen(pt(gap / 2, inset + gap))); p.addLine(to: tf.screen(pt(len - gap / 2, inset + gap)))
            ctx.stroke(p, with: .color(ink), lineWidth: lw)
            for along in [gap / 2, len - gap / 2] {
                let cp = tf.screen(pt(along, inset + gap / 2))
                let cr = gap / 2 * s
                let circle = Path(ellipseIn: CGRect(x: cp.x - cr, y: cp.y - cr, width: cr * 2, height: cr * 2))
                ctx.fill(circle, with: .color(red))
                ctx.stroke(circle, with: .color(ink), lineWidth: lw)
            }
        }

        // diagonal arrows from the corners
        for k in 0..<4 {
            let pocket = Board.pockets[k]
            let dir = (Board.center - pocket).normalized
            let from = pocket + dir * 62, to = pocket + dir * 300
            var p = Path()
            p.move(to: tf.screen(from)); p.addLine(to: tf.screen(to))
            let side = Vec(-dir.y, dir.x)
            let head = from
            p.move(to: tf.screen(head + dir * 24 + side * 12)); p.addLine(to: tf.screen(head)); p.addLine(to: tf.screen(head + dir * 24 - side * 12))
            ctx.stroke(p, with: .color(ink), lineWidth: lw)
            let arc = Path(ellipseIn: tf.rect(center: to + dir * 14, radius: 14))
            ctx.stroke(arc, with: .color(ink), lineWidth: lw)
        }

        // centre design
        let c = Board.center
        ctx.stroke(Path(ellipseIn: tf.rect(center: c, radius: Board.centerCircleR)), with: .color(ink), lineWidth: lw)
        ctx.stroke(Path(ellipseIn: tf.rect(center: c, radius: Board.centerCircleR - 6)), with: .color(ink.opacity(0.5)), lineWidth: lw * 0.6)
        var star = Path()
        for i in 0..<16 {
            let rr = i % 2 == 0 ? Board.centerCircleR - 10 : 30
            let pt = tf.screen(c + Vec.polar(Double(i) * .pi / 8 - .pi / 2, rr))
            if i == 0 { star.move(to: pt) } else { star.addLine(to: pt) }
        }
        star.closeSubpath()
        ctx.fill(star, with: .color(red.opacity(0.18)))
        ctx.stroke(star, with: .color(red.opacity(0.7)), lineWidth: lw * 0.8)
        let dot = Path(ellipseIn: tf.rect(center: c, radius: Board.coinR + 1))
        ctx.stroke(dot, with: .color(red), lineWidth: lw)

        // pockets
        for p in Board.pockets {
            let rect = tf.rect(center: p, radius: Board.pocketR)
            ctx.fill(Path(ellipseIn: rect.insetBy(dx: -2.5 * s, dy: -2.5 * s)), with: .color(Color(hex: 0x6B4423)))
            ctx.fill(Path(ellipseIn: rect), with: .radialGradient(Gradient(colors: [.black, Color(hex: 0x1D120A)]),
                                                                  center: CGPoint(x: rect.midX, y: rect.midY), startRadius: 0, endRadius: rect.width / 2))
        }
    }

    private func drawPieces(_ ctx: GraphicsContext, _ tf: Transform) {
        let s = tf.scale
        for p in c.game.world.pieces where p.onBoard {
            let center = tf.screen(p.pos)
            let rr = p.radius * s
            let rect = CGRect(x: center.x - rr, y: center.y - rr, width: rr * 2, height: rr * 2)
            // shadow
            ctx.fill(Path(ellipseIn: rect.offsetBy(dx: rr * 0.12, dy: rr * 0.18)), with: .color(.black.opacity(0.28)))
            let colors: [Color]
            let ring: Color
            switch p.kind {
            case .white: colors = [Color(hex: 0xFFFDF4), Color(hex: 0xE9DFC7)]; ring = Color(hex: 0xC9B994)
            case .black: colors = [Color(hex: 0x4A4A4A), Color(hex: 0x121212)]; ring = Color(hex: 0x5E5E5E)
            case .queen: colors = [Color(hex: 0xFF5A4E), Color(hex: 0xA3150C)]; ring = Color(hex: 0xFFB3A8)
            case .striker: colors = [Color(hex: 0xF7F2FF), Color(hex: 0xC9D6F2)]; ring = Color(hex: 0x2F5BD3)
            }
            ctx.fill(Path(ellipseIn: rect), with: .radialGradient(Gradient(colors: colors),
                                                                 center: CGPoint(x: center.x - rr * 0.3, y: center.y - rr * 0.35),
                                                                 startRadius: 0, endRadius: rr * 1.5))
            ctx.stroke(Path(ellipseIn: rect.insetBy(dx: rr * 0.22, dy: rr * 0.22)), with: .color(ring.opacity(0.9)), lineWidth: max(1, rr * 0.1))
            if p.kind == .striker {
                ctx.stroke(Path(ellipseIn: rect.insetBy(dx: rr * 0.45, dy: rr * 0.45)), with: .color(ring), lineWidth: max(1, rr * 0.12))
                let free = c.phase != .aiming || c.strikerFree
                ctx.stroke(Path(ellipseIn: rect), with: .color(free ? Color(hex: 0x1E3A8A) : .red), lineWidth: max(1, rr * (free ? 0.07 : 0.18)))
            } else {
                ctx.stroke(Path(ellipseIn: rect), with: .color(.black.opacity(0.25)), lineWidth: 0.6)
            }
        }
    }

    private func drawAim(_ ctx: GraphicsContext, _ tf: Transform) {
        guard c.phase == .aiming else { return }
        let mine = c.canControl
        let aim: (Double, Double)? = mine ? c.aimAngle.map { ($0, c.aimPower) } : c.oppAim.map { ($0.angle, $0.power) }
        guard let aimValue = aim else {
            if mine {
                // hint ring on the striker
                let pulse = 1 + 0.12 * sin(Double(c.frame) * 0.35)
                ctx.stroke(Path(ellipseIn: tf.rect(center: c.game.strikerPos, radius: Board.strikerR * 1.6 * pulse)),
                           with: .color(.white.opacity(0.7)), lineWidth: 2)
            }
            return
        }
        let (angle, power) = aimValue
        let g = c.guide(angle: angle)
        let s = c.game.strikerPos
        let col = mine ? Color.white : Color.white.opacity(0.55)
        var line = Path()
        line.move(to: tf.screen(s)); line.addLine(to: tf.screen(g.end))
        ctx.stroke(line, with: .color(col), style: StrokeStyle(lineWidth: 2.2, lineCap: .round, dash: [7, 6]))
        ctx.stroke(Path(ellipseIn: tf.rect(center: g.end, radius: Board.strikerR)), with: .color(col.opacity(0.8)), lineWidth: 1.5)
        if let hp = g.hitPos, let hd = g.hitDir {
            var p = Path()
            p.move(to: tf.screen(hp)); p.addLine(to: tf.screen(hp + hd * 110))
            ctx.stroke(p, with: .color(Color(hex: 0xFFD54A)), style: StrokeStyle(lineWidth: 2.4, lineCap: .round))
        }
        // power arc around the striker + pull-back band
        let pr = Board.strikerR * 1.9
        var arc = Path()
        arc.addArc(center: tf.screen(s), radius: pr * tf.scale, startAngle: .degrees(-90), endAngle: .degrees(-90 + 360 * power), clockwise: false)
        let pc = power < 0.5 ? Color.green : (power < 0.8 ? Color.yellow : Color.red)
        ctx.stroke(arc, with: .color(pc), style: StrokeStyle(lineWidth: 5, lineCap: .round))
        if mine {
            var band = Path()
            band.move(to: tf.screen(s)); band.addLine(to: tf.screen(s - Vec.polar(angle, Board.strikerR * 0.9 + power * 190)))
            ctx.stroke(band, with: .color(.black.opacity(0.35)), style: StrokeStyle(lineWidth: 4, lineCap: .round))
        }
    }
}

/// Board ↔ screen mapping (the board is turned 180° for the player sitting at the top).
struct Transform {
    let origin: CGPoint
    let scale: Double
    let flip: Bool
    func screen(_ p: Vec) -> CGPoint {
        let q = flip ? Vec(Board.size - p.x, Board.size - p.y) : p
        return CGPoint(x: origin.x + q.x * scale, y: origin.y + q.y * scale)
    }
    func board(_ pt: CGPoint) -> Vec {
        let q = Vec((pt.x - origin.x) / scale, (pt.y - origin.y) / scale)
        return flip ? Vec(Board.size - q.x, Board.size - q.y) : q
    }
    func rect(center: Vec, radius: Double) -> CGRect {
        let p = screen(center)
        return CGRect(x: p.x - radius * scale, y: p.y - radius * scale, width: radius * 2 * scale, height: radius * 2 * scale)
    }
}

extension Color {
    init(hex: UInt32, alpha: Double = 1) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255, opacity: alpha)
    }
}
