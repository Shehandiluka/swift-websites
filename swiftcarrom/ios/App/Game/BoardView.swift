import SwiftUI

/// Draws the board and pieces with Canvas and turns touches into striker placement + slingshot aiming.
struct BoardView: View {
    @ObservedObject var c: GameController
    @State private var dragMode: DragMode = .none

    enum DragMode { case none, aim, slide }

    var body: some View {
        GeometryReader { geo in
            let side = min(geo.size.width, geo.size.height)
            let frameW = side * 0.03
            let scale = (side - frameW * 2) / Board.size
            let origin = CGPoint(x: (geo.size.width - side) / 2 + frameW, y: (geo.size.height - side) / 2 + frameW)
            let flip = c.viewSeat == 1
            let tf = Transform(origin: origin, scale: scale, flip: flip)

            Canvas { ctx, _ in
                _ = c.frame
                drawFrame(ctx, rect: CGRect(x: origin.x - frameW, y: origin.y - frameW, width: side, height: side), frameW: frameW)
                drawSurface(ctx, tf)
                drawPieces(ctx, tf)
                drawAim(ctx, tf)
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

    private var arena: Arena { c.arena }

    private func drawFrame(_ ctx: GraphicsContext, rect: CGRect, frameW: CGFloat) {
        // drop shadow under the whole table
        ctx.fill(Path(roundedRect: rect.offsetBy(dx: 0, dy: frameW * 1.4).insetBy(dx: frameW * 0.4, dy: 0), cornerRadius: frameW * 2),
                 with: .color(.black.opacity(0.45)))
        let outer = Path(roundedRect: rect, cornerRadius: frameW * 1.6)
        let rail = Color(hex: arena.rail)
        ctx.fill(outer, with: .linearGradient(Gradient(colors: [rail.opacity(0.95), rail, Color.black.opacity(0.9)]),
                                              startPoint: CGPoint(x: rect.midX, y: rect.minY), endPoint: CGPoint(x: rect.midX, y: rect.maxY)))
        ctx.stroke(outer, with: .color(.white.opacity(0.12)), lineWidth: 1)
        // gold L-shaped corner caps
        let arm = rect.width * 0.115
        let t = frameW * 1.25
        for (sx, sy) in [(0.0, 0.0), (1.0, 0.0), (0.0, 1.0), (1.0, 1.0)] as [(CGFloat, CGFloat)] {
            let x0 = sx == 0 ? rect.minX : rect.maxX
            let y0 = sy == 0 ? rect.minY : rect.maxY
            let dx: CGFloat = sx == 0 ? 1 : -1, dy: CGFloat = sy == 0 ? 1 : -1
            var cap = Path()
            cap.move(to: CGPoint(x: x0 + dx * arm, y: y0))
            cap.addLine(to: CGPoint(x: x0 + dx * frameW * 1.6, y: y0))
            cap.addQuadCurve(to: CGPoint(x: x0, y: y0 + dy * frameW * 1.6), control: CGPoint(x: x0, y: y0))
            cap.addLine(to: CGPoint(x: x0, y: y0 + dy * arm))
            cap.addLine(to: CGPoint(x: x0 + dx * t, y: y0 + dy * arm))
            cap.addLine(to: CGPoint(x: x0 + dx * t, y: y0 + dy * t))
            cap.addLine(to: CGPoint(x: x0 + dx * arm, y: y0 + dy * t))
            cap.closeSubpath()
            ctx.fill(cap, with: .linearGradient(Gradient(colors: [Gold.light, Gold.mid, Gold.dark]),
                                                startPoint: CGPoint(x: x0, y: y0), endPoint: CGPoint(x: x0 + dx * arm, y: y0 + dy * arm)))
            ctx.stroke(cap, with: .color(Color(hex: 0x8A5200).opacity(0.6)), lineWidth: 1)
        }
    }

    private func drawSurface(_ ctx: GraphicsContext, _ tf: Transform) {
        let s = tf.scale
        let r = CGRect(origin: tf.origin, size: CGSize(width: Board.size * s, height: Board.size * s))
        let wood = arena.wood.map { Color(hex: $0) }
        ctx.fill(Path(r), with: .linearGradient(Gradient(colors: wood), startPoint: r.origin, endPoint: CGPoint(x: r.maxX, y: r.maxY)))
        // wood grain: long soft streaks, deterministic
        var seed: UInt64 = 0x9E3779B97F4A7C15
        func rnd() -> CGFloat { seed = seed &* 6364136223846793005 &+ 1442695040888963407; return CGFloat(seed >> 33) / CGFloat(1 << 31) }
        for _ in 0..<70 {
            let y = r.minY + rnd() * r.height
            var g = Path()
            g.move(to: CGPoint(x: r.minX, y: y))
            g.addCurve(to: CGPoint(x: r.maxX, y: y + (rnd() - 0.5) * 30),
                       control1: CGPoint(x: r.minX + r.width * 0.33, y: y + (rnd() - 0.5) * 40),
                       control2: CGPoint(x: r.minX + r.width * 0.66, y: y + (rnd() - 0.5) * 40))
            ctx.stroke(g, with: .color(Color(hex: 0x8A5A2B).opacity(0.04 + rnd() * 0.08)), lineWidth: 0.6 + rnd() * 1.6)
        }
        // soft vignette
        ctx.fill(Path(r), with: .radialGradient(Gradient(colors: [.clear, .black.opacity(0.16)]),
                                                center: CGPoint(x: r.midX, y: r.midY), startRadius: r.width * 0.3, endRadius: r.width * 0.75))

        let ink = Color(hex: arena.line)
        let accent = Color(hex: arena.accent)
        let lw = max(1, 2.2 * s)

        // lanes on all four sides: capsule outline, centre thread with dots, accent end circles
        for side in 0..<4 {
            let len = 470.0, inset = 101.5, gap = 31.8
            let a = (Board.size - len) / 2
            func pt(_ along: Double, _ depth: Double) -> Vec {
                switch side {
                case 0: return Vec(a + along, Board.size - depth)
                case 1: return Vec(Board.size - a - along, depth)
                case 2: return Vec(depth, a + along)
                default: return Vec(Board.size - depth, Board.size - a - along)
                }
            }
            let p0 = tf.screen(pt(0, inset)), p1 = tf.screen(pt(len, inset + gap))
            let lane = CGRect(x: min(p0.x, p1.x), y: min(p0.y, p1.y), width: abs(p1.x - p0.x), height: abs(p1.y - p0.y))
            let cap = Path(roundedRect: lane, cornerRadius: min(lane.width, lane.height) / 2)
            ctx.fill(cap, with: .color(ink.opacity(0.08)))
            ctx.stroke(cap, with: .color(ink), lineWidth: lw)
            var thread = Path()
            thread.move(to: tf.screen(pt(gap * 2.4, inset + gap / 2))); thread.addLine(to: tf.screen(pt(len - gap * 2.4, inset + gap / 2)))
            ctx.stroke(thread, with: .color(ink.opacity(0.6)), lineWidth: lw * 0.5)
            for along in [gap * 2.4, len - gap * 2.4] {
                ctx.fill(Path(ellipseIn: tf.rect(center: pt(along, inset + gap / 2), radius: 4)), with: .color(ink))
            }
            for along in [gap / 2, len - gap / 2] {
                let cr = tf.rect(center: pt(along, inset + gap / 2), radius: gap / 2 + 2)
                ctx.fill(Path(ellipseIn: cr), with: .radialGradient(Gradient(colors: [accent.opacity(0.85), accent]), center: CGPoint(x: cr.midX, y: cr.midY), startRadius: 0, endRadius: cr.width / 2))
                ctx.stroke(Path(ellipseIn: cr.insetBy(dx: -lw, dy: -lw)), with: .color(Color.white.opacity(0.55)), lineWidth: lw * 1.2)
                ctx.stroke(Path(ellipseIn: cr.insetBy(dx: -lw * 2, dy: -lw * 2)), with: .color(ink), lineWidth: lw * 0.8)
            }
        }

        // diagonal guide lines with dots
        for k in 0..<4 {
            let pocket = Board.pockets[k]
            let dir = (Board.center - pocket).normalized
            let from = pocket + dir * 78, to = pocket + dir * 262
            var p = Path()
            p.move(to: tf.screen(from)); p.addLine(to: tf.screen(to))
            ctx.stroke(p, with: .color(ink.opacity(0.8)), lineWidth: lw * 0.7)
            ctx.fill(Path(ellipseIn: tf.rect(center: from, radius: 4.5)), with: .color(ink))
            ctx.fill(Path(ellipseIn: tf.rect(center: to, radius: 5.5)), with: .color(ink))
        }

        // centre: double ring + mandala petals
        let c = Board.center
        ctx.stroke(Path(ellipseIn: tf.rect(center: c, radius: Board.centerCircleR + 4)), with: .color(ink), lineWidth: lw)
        ctx.stroke(Path(ellipseIn: tf.rect(center: c, radius: Board.centerCircleR - 6)), with: .color(ink.opacity(0.45)), lineWidth: lw * 0.6)
        for i in 0..<12 {
            let a = Double(i) * .pi / 6
            var petal = Path(ellipseIn: CGRect(x: -9 * s, y: -(Board.centerCircleR - 14) * s, width: 18 * s, height: 46 * s))
            petal = petal.applying(CGAffineTransform(rotationAngle: CGFloat(a + (tf.flip ? .pi : 0))))
                .applying(CGAffineTransform(translationX: tf.screen(c).x, y: tf.screen(c).y))
            ctx.stroke(petal, with: .color(ink.opacity(0.55)), lineWidth: lw * 0.6)
        }
        ctx.stroke(Path(ellipseIn: tf.rect(center: c, radius: Board.coinR + 5)), with: .color(ink.opacity(0.8)), lineWidth: lw * 0.7)

        // pockets
        for p in Board.pockets {
            let rect = tf.rect(center: p, radius: Board.pocketR + 2)
            ctx.fill(Path(ellipseIn: rect.insetBy(dx: -2 * s, dy: -2 * s)), with: .color(.black.opacity(0.35)))
            ctx.fill(Path(ellipseIn: rect), with: .radialGradient(Gradient(colors: [Color(hex: 0x2A2A2A), .black]),
                                                                  center: CGPoint(x: rect.midX - rect.width * 0.15, y: rect.midY - rect.width * 0.2), startRadius: 0, endRadius: rect.width * 0.7))
        }
    }

    private func drawPieces(_ ctx: GraphicsContext, _ tf: Transform) {
        let s = tf.scale
        let shooter = c.players.indices.contains(c.game.turn) ? c.players[c.game.turn] : nil
        // striker trail
        if c.trail.count > 1 {
            let col = Color(hex: 0x7FE7FF)
            for (i, p) in c.trail.enumerated() {
                let f = Double(i + 1) / Double(c.trail.count)
                ctx.fill(Path(ellipseIn: tf.rect(center: p, radius: Board.strikerR * (0.45 + 0.5 * f))), with: .color(col.opacity(0.28 * f)))
            }
        }
        for p in c.game.world.pieces where p.onBoard {
            let center = tf.screen(p.pos)
            let rr = p.radius * s
            let rect = CGRect(x: center.x - rr, y: center.y - rr, width: rr * 2, height: rr * 2)
            ctx.fill(Path(ellipseIn: rect.offsetBy(dx: rr * 0.1, dy: rr * 0.22)), with: .color(.black.opacity(0.35)))
            if p.kind == .striker {
                if c.canControl {
                    let pulse = 1.25 + 0.08 * sin(Double(c.frame) * 0.3)
                    let g = rect.insetBy(dx: -rr * (pulse - 1) * 2, dy: -rr * (pulse - 1) * 2)
                    ctx.fill(Path(ellipseIn: g), with: .radialGradient(Gradient(colors: [Gold.light.opacity(0.9), Gold.mid.opacity(0)]),
                                                                       center: center, startRadius: rr * 0.8, endRadius: g.width / 2))
                }
                SkinPainter.draw(shooter?.skin ?? "classic", in: ctx, rect: rect)
                if c.phase == .aiming && !c.strikerFree {
                    ctx.stroke(Path(ellipseIn: rect.insetBy(dx: -2, dy: -2)), with: .color(.red), lineWidth: 3)
                }
                continue
            }
            let (top, bottom, groove): (UInt32, UInt32, UInt32) = {
                switch p.kind {
                case .white: return (0xFFFBF0, 0xE3D3B4, 0xC9B48D)
                case .black: return (0x5C5C5C, 0x141414, 0x6E6E6E)
                default: return (0xFF5B50, 0xB0170E, 0xFF9D93)
                }
            }()
            // edge (thickness)
            ctx.fill(Path(ellipseIn: rect.offsetBy(dx: 0, dy: rr * 0.1)), with: .color(Color(hex: bottom).opacity(0.95)))
            ctx.fill(Path(ellipseIn: rect), with: .radialGradient(Gradient(colors: [Color(hex: top), Color(hex: bottom)]),
                                                                 center: CGPoint(x: center.x - rr * 0.35, y: center.y - rr * 0.4), startRadius: 0, endRadius: rr * 1.7))
            ctx.stroke(Path(ellipseIn: rect.insetBy(dx: rr * 0.28, dy: rr * 0.28)), with: .color(Color(hex: groove)), lineWidth: max(1, rr * 0.09))
            ctx.stroke(Path(ellipseIn: rect.insetBy(dx: rr * 0.5, dy: rr * 0.5)), with: .color(Color(hex: groove).opacity(0.6)), lineWidth: max(0.6, rr * 0.05))
            var gloss = Path()
            gloss.addArc(center: center, radius: rr * 0.78, startAngle: .degrees(195), endAngle: .degrees(275), clockwise: false)
            ctx.stroke(gloss, with: .color(.white.opacity(p.kind == .black ? 0.35 : 0.7)), style: StrokeStyle(lineWidth: rr * 0.12, lineCap: .round))
        }
    }

    private func drawAim(_ ctx: GraphicsContext, _ tf: Transform) {
        guard c.phase == .aiming else { return }
        let mine = c.canControl
        let aim: (Double, Double)? = mine ? c.aimAngle.map { ($0, c.aimPower) } : c.oppAim.map { ($0.angle, $0.power) }
        guard let aimValue = aim else { return }
        let (angle, power) = aimValue
        let g = c.guide(angle: angle)
        let s = c.game.strikerPos
        let col = Color.white.opacity(mine ? 0.95 : 0.6)
        // dotted path
        let len = s.distance(g.end)
        var t = Board.strikerR + 6
        while t < len {
            ctx.fill(Path(ellipseIn: tf.rect(center: s + Vec.polar(angle, t), radius: 3.2)), with: .color(col))
            t += 15
        }
        ctx.stroke(Path(ellipseIn: tf.rect(center: g.end, radius: Board.strikerR)), with: .color(col), style: StrokeStyle(lineWidth: 2, dash: [5, 4]))
        if let hp = g.hitPos, let hd = g.hitDir {
            var p = Path()
            p.move(to: tf.screen(hp)); p.addLine(to: tf.screen(hp + hd * 120))
            ctx.stroke(p, with: .color(Gold.light), style: StrokeStyle(lineWidth: 3, lineCap: .round))
            let tip = hp + hd * 120, side = Vec(-hd.y, hd.x)
            var head = Path()
            head.move(to: tf.screen(tip + hd * 10)); head.addLine(to: tf.screen(tip - hd * 6 + side * 8)); head.addLine(to: tf.screen(tip - hd * 6 - side * 8)); head.closeSubpath()
            ctx.fill(head, with: .color(Gold.light))
        }
        // power: ring around the striker + pull band behind it
        let pr = Board.strikerR * 1.75
        let pc = power < 0.45 ? Color(hex: 0x7CFF6B) : (power < 0.8 ? Color(hex: 0xFFD23F) : Color(hex: 0xFF4D4D))
        var bg = Path()
        bg.addArc(center: tf.screen(s), radius: pr * tf.scale, startAngle: .degrees(0), endAngle: .degrees(360), clockwise: false)
        ctx.stroke(bg, with: .color(.black.opacity(0.35)), lineWidth: 6)
        var arc = Path()
        arc.addArc(center: tf.screen(s), radius: pr * tf.scale, startAngle: .degrees(-90), endAngle: .degrees(-90 + 360 * power), clockwise: false)
        ctx.stroke(arc, with: .color(pc), style: StrokeStyle(lineWidth: 6, lineCap: .round))
        if mine {
            let back = s - Vec.polar(angle, Board.strikerR * 0.9 + power * 190)
            var band = Path()
            band.move(to: tf.screen(s)); band.addLine(to: tf.screen(back))
            ctx.stroke(band, with: .color(pc.opacity(0.55)), style: StrokeStyle(lineWidth: 8, lineCap: .round))
            ctx.fill(Path(ellipseIn: tf.rect(center: back, radius: 9)), with: .color(.white.opacity(0.85)))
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
