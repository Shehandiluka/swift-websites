import Foundation

/// Computer opponent: builds "ghost ball" shots for every own coin × pocket from several baseline
/// spots, simulates the most promising ones with the real engine and picks the best outcome.
enum BotLevel: String, CaseIterable, Identifiable {
    case easy, normal, hard
    var id: String { rawValue }
    var title: String { switch self { case .easy: return "Easy"; case .normal: return "Normal"; case .hard: return "Hard" } }
    var simulations: Int { switch self { case .easy: return 10; case .normal: return 30; case .hard: return 70 } }
    var angleNoise: Double { switch self { case .easy: return 0.05; case .normal: return 0.018; case .hard: return 0.004 } }
}

struct Bot {
    var level: BotLevel
    var rng = SystemRandomNumberGenerator()

    mutating func chooseShot(for game: CarromGame) -> Shot {
        let seat = game.turn
        let mine = CarromGame.color(of: seat)
        let pieces = game.world.pieces
        let striker = pieces.first { $0.kind == .striker }!
        let pendingQueen: Bool = { if case .pending(let s) = game.queen, s == seat { return true }; return false }()
        var targets = pieces.filter { $0.onBoard && ($0.kind == mine || $0.kind == .queen) }
        if targets.isEmpty { targets = pieces.filter { $0.onBoard && $0.kind != .striker } }

        struct Cand { var shot: Shot; var pre: Double }
        var cands: [Cand] = []
        let y = Board.baselineY(seat: seat)
        let towardBoard: Double = seat == 0 ? -1 : 1
        for sx in stride(from: Board.baselineMinX, through: Board.baselineMaxX, by: 27.375) {
            var g = game
            guard g.placeStriker(x: sx) else { continue }
            let sp = Vec(sx, y)
            for t in targets {
                for pocket in Board.pockets {
                    let toPocket = (pocket - t.pos).normalized
                    let ghost = t.pos - toPocket * (t.radius + striker.radius)
                    let aim = ghost - sp
                    // must actually hit the coin's back side, and not shoot straight backwards
                    let cut = aim.normalized.dot(toPocket)
                    guard cut > 0.25 else { continue }
                    let dist = aim.length + t.pos.distance(pocket)
                    let power = min(1, 0.28 + dist / 2600 / max(cut, 0.4))
                    var pre = cut * 2 - dist / 900
                    if t.kind == .queen { pre += pendingQueen ? -1 : 0.4 }
                    if aim.y * towardBoard < -40 { pre -= 0.6 }      // backwards shots are rarely good
                    cands.append(Cand(shot: Shot(x: sx, angle: aim.angle, power: power), pre: pre))
                    cands.append(Cand(shot: Shot(x: sx, angle: aim.angle, power: min(1, power + 0.18)), pre: pre - 0.15))
                }
            }
        }
        cands.sort { $0.pre > $1.pre }
        var best: (Shot, Double)? = nil
        for c in cands.prefix(level.simulations) {
            var g = game
            let before = g.pocketed
            let r = g.playInstant(c.shot)
            var score = Double(r.pocketedOwn) * 100 - Double(r.pocketedOpp) * 70 + c.pre * 4
            if r.foul { score -= 160 }
            if r.continueTurn { score += 30 }
            if g.winner == seat { score += 1000 }
            if case .covered(let s) = g.queen, s == seat, game.queen != g.queen { score += 80 }
            _ = before
            if best == nil || score > best!.1 { best = (c.shot, score) }
        }
        var shot = best?.0 ?? Shot(x: Board.size / 2, angle: towardBoard > 0 ? .pi / 2 : -.pi / 2, power: 0.75)
        if best == nil { shot.x = game.nearestFreeX(shot.x) }
        shot.angle += Double.random(in: -level.angleNoise...level.angleNoise, using: &rng)
        shot.power = min(1, max(0.1, shot.power * Double.random(in: 0.97...1.03, using: &rng)))
        return shot
    }
}
