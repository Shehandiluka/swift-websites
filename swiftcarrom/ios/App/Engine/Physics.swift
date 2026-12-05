import Foundation

/// Board geometry in millimetres of a real tournament carrom board (74 × 74 cm playing surface).
/// The simulation is a pure, fixed-step, deterministic function of its inputs, so two phones that
/// apply the same shot end up in the same place (the shooter also sends a final snapshot to be safe).
enum Board {
    static let size: Double = 740
    static let coinR: Double = 15.9
    static let strikerR: Double = 20.6
    static let pocketR: Double = 22.5
    static let pocketCapture: Double = 23.5
    static let pocketInset: Double = 22.5
    /// Striker centre line distance from the frame (middle of the 3.18 cm baseline band, 10.15 cm in).
    static let baselineInset: Double = 117.4
    static let baselineMinX: Double = 151
    static let baselineMaxX: Double = 589
    static let centerCircleR: Double = 85
    static var center: Vec { Vec(size / 2, size / 2) }
    static var pockets: [Vec] {
        [Vec(pocketInset, pocketInset), Vec(size - pocketInset, pocketInset),
         Vec(pocketInset, size - pocketInset), Vec(size - pocketInset, size - pocketInset)]
    }
    /// Seat 0 shoots from the bottom baseline, seat 1 from the top one.
    static func baselineY(seat: Int) -> Double { seat == 0 ? size - baselineInset : baselineInset }
    static let maxSpeed: Double = 2900   // mm/s at full power
}

struct Vec: Equatable, Codable {
    var x: Double
    var y: Double
    init(_ x: Double, _ y: Double) { self.x = x; self.y = y }
    static let zero = Vec(0, 0)
    static func + (a: Vec, b: Vec) -> Vec { Vec(a.x + b.x, a.y + b.y) }
    static func - (a: Vec, b: Vec) -> Vec { Vec(a.x - b.x, a.y - b.y) }
    static func * (a: Vec, s: Double) -> Vec { Vec(a.x * s, a.y * s) }
    static func += (a: inout Vec, b: Vec) { a = a + b }
    static func -= (a: inout Vec, b: Vec) { a = a - b }
    func dot(_ o: Vec) -> Double { x * o.x + y * o.y }
    var length: Double { (x * x + y * y).squareRoot() }
    var lengthSq: Double { x * x + y * y }
    var normalized: Vec { let l = length; return l > 1e-9 ? Vec(x / l, y / l) : Vec(0, 0) }
    var angle: Double { atan2(y, x) }
    static func polar(_ angle: Double, _ len: Double) -> Vec { Vec(cos(angle) * len, sin(angle) * len) }
    func distance(_ o: Vec) -> Double { (self - o).length }
}

enum PieceKind: Int, Codable { case white = 0, black = 1, queen = 2, striker = 3 }

struct Piece: Codable, Equatable {
    var id: Int
    var kind: PieceKind
    var pos: Vec
    var vel: Vec = .zero
    var onBoard: Bool = true
    var radius: Double { kind == .striker ? Board.strikerR : Board.coinR }
    var mass: Double { kind == .striker ? 15.0 : 5.5 }
}

/// Things that happened during one shot – used by the rules, sounds and haptics.
enum PhysicsEvent: Equatable {
    case hit(strength: Double, striker: Bool)
    case wall(strength: Double)
    case pocketed(id: Int, kind: PieceKind)
}

struct World {
    static let dt: Double = 1.0 / 480.0
    var pieces: [Piece]
    var steps: Int = 0

    var moving: Bool { pieces.contains { $0.onBoard && $0.vel.lengthSq > 0 } }
    var strikerIndex: Int { pieces.firstIndex { $0.kind == .striker }! }

    /// One fixed simulation step. Returns events produced in this step.
    mutating func step(events: inout [PhysicsEvent]) {
        steps += 1
        let dt = World.dt
        let n = pieces.count

        // integrate + rolling friction (constant + speed-proportional part)
        for i in 0..<n where pieces[i].onBoard {
            var v = pieces[i].vel
            let sp = v.length
            if sp == 0 { continue }
            let decel = pieces[i].kind == .striker ? 380.0 + 0.55 * sp : 420.0 + 0.6 * sp
            let ns = sp - decel * dt
            if ns <= 1.5 { v = .zero } else { v = v * (ns / sp) }
            pieces[i].vel = v
            pieces[i].pos += v * dt
        }

        // piece ↔ piece collisions
        for i in 0..<n where pieces[i].onBoard {
            let iStill = pieces[i].vel.x == 0 && pieces[i].vel.y == 0
            for j in (i + 1)..<n where pieces[j].onBoard {
                // two resting pieces can't start a collision
                if iStill && pieces[j].vel.x == 0 && pieces[j].vel.y == 0 { continue }
                let d = pieces[j].pos - pieces[i].pos
                let minD = pieces[i].radius + pieces[j].radius
                let distSq = d.lengthSq
                if distSq >= minD * minD || distSq == 0 { continue }
                let dist = distSq.squareRoot()
                let nrm = d * (1 / dist)
                let mi = pieces[i].mass, mj = pieces[j].mass
                // push apart proportionally to inverse mass
                let overlap = minD - dist
                let wi = mj / (mi + mj), wj = mi / (mi + mj)
                pieces[i].pos -= nrm * (overlap * wi)
                pieces[j].pos += nrm * (overlap * wj)
                let rel = (pieces[i].vel - pieces[j].vel).dot(nrm)
                if rel <= 0 { continue }
                let striker = pieces[i].kind == .striker || pieces[j].kind == .striker
                let e = striker ? 0.86 : 0.92
                let jImp = (1 + e) * rel / (1 / mi + 1 / mj)
                pieces[i].vel -= nrm * (jImp / mi)
                pieces[j].vel += nrm * (jImp / mj)
                events.append(.hit(strength: rel, striker: striker))
            }
        }

        // pockets, then cushions
        let pockets = Board.pockets
        for i in 0..<n where pieces[i].onBoard {
            for p in pockets where pieces[i].pos.distance(p) < Board.pocketCapture {
                pieces[i].onBoard = false
                pieces[i].vel = .zero
                pieces[i].pos = p
                events.append(.pocketed(id: pieces[i].id, kind: pieces[i].kind))
                break
            }
            guard pieces[i].onBoard else { continue }
            let r = pieces[i].radius
            var hit = 0.0
            if pieces[i].pos.x < r { pieces[i].pos.x = r; if pieces[i].vel.x < 0 { hit = -pieces[i].vel.x; pieces[i].vel.x = -pieces[i].vel.x * 0.78 } }
            if pieces[i].pos.x > Board.size - r { pieces[i].pos.x = Board.size - r; if pieces[i].vel.x > 0 { hit = pieces[i].vel.x; pieces[i].vel.x = -pieces[i].vel.x * 0.78 } }
            if pieces[i].pos.y < r { pieces[i].pos.y = r; if pieces[i].vel.y < 0 { hit = -pieces[i].vel.y; pieces[i].vel.y = -pieces[i].vel.y * 0.78 } }
            if pieces[i].pos.y > Board.size - r { pieces[i].pos.y = Board.size - r; if pieces[i].vel.y > 0 { hit = pieces[i].vel.y; pieces[i].vel.y = -pieces[i].vel.y * 0.78 } }
            if hit > 0 { events.append(.wall(strength: hit)) }
        }
    }

    /// Runs until everything stops (or a safety cap of 30 simulated seconds).
    mutating func settle() -> [PhysicsEvent] {
        var ev: [PhysicsEvent] = []
        var guardSteps = 0
        while moving && guardSteps < 480 * 30 { step(events: &ev); guardSteps += 1 }
        if moving { for i in pieces.indices { pieces[i].vel = .zero } }
        return ev
    }
}
