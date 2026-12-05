import Foundation

/// A shot is fully described by where the striker sits on the baseline, the direction and the power.
struct Shot: Codable, Equatable {
    var x: Double        // striker x on the shooter's baseline (board mm)
    var angle: Double    // radians, board coordinates
    var power: Double    // 0…1
}

enum QueenState: Codable, Equatable {
    case onBoard
    case pending(seat: Int)   // pocketed, must be covered on the next own pocket
    case covered(seat: Int)
}

/// What the rules decided after a shot – shown as a toast.
struct ShotResult: Equatable {
    var continueTurn = false
    var foul = false
    var messages: [String] = []
    var pocketedOwn = 0
    var pocketedOpp = 0
}

/// Complete serialisable game state. This is what goes over the network as the authoritative snapshot.
struct GameSnapshot: Codable, Equatable {
    var pieces: [Piece]
    var turn: Int
    var turnNo: Int
    var pocketed: [Int]          // coins pocketed by seat 0 (white) and seat 1 (black)
    var queen: QueenState
    var winner: Int?             // seat
    var points: [Int]
}

struct CarromGame {
    private(set) var world: World
    private(set) var turn = 0
    private(set) var turnNo = 1
    private(set) var pocketed = [0, 0]
    private(set) var queen: QueenState = .onBoard
    private(set) var winner: Int?
    private(set) var points = [0, 0]

    static func color(of seat: Int) -> PieceKind { seat == 0 ? .white : .black }

    init() {
        world = World(pieces: CarromGame.rack())
    }

    // MARK: setup

    static func rack() -> [Piece] {
        var ps: [Piece] = []
        let c = Board.center
        let d = Board.coinR * 2 + 0.2
        ps.append(Piece(id: 0, kind: .queen, pos: c))
        var id = 1
        // inner ring: 6 coins touching the queen, alternating
        for k in 0..<6 {
            let a = Double(k) * .pi / 3 + .pi / 6
            ps.append(Piece(id: id, kind: k % 2 == 0 ? .white : .black, pos: c + Vec.polar(a, d))); id += 1
        }
        // outer ring: hexagon corners (same colour as the inner coin on that ray) + edge midpoints
        for k in 0..<6 {
            let a = Double(k) * .pi / 3 + .pi / 6
            ps.append(Piece(id: id, kind: k % 2 == 0 ? .white : .black, pos: c + Vec.polar(a, d * 2))); id += 1
        }
        for k in 0..<6 {
            let a = Double(k) * .pi / 3
            ps.append(Piece(id: id, kind: k % 2 == 0 ? .black : .white, pos: c + Vec.polar(a, d * 3.0.squareRoot()))); id += 1
        }
        ps.append(Piece(id: 99, kind: .striker, pos: Vec(Board.size / 2, Board.baselineY(seat: 0)), onBoard: true))
        return ps
    }

    // MARK: snapshot

    var snapshot: GameSnapshot {
        GameSnapshot(pieces: world.pieces, turn: turn, turnNo: turnNo, pocketed: pocketed, queen: queen, winner: winner, points: points)
    }
    mutating func apply(_ s: GameSnapshot) {
        world = World(pieces: s.pieces)
        turn = s.turn; turnNo = s.turnNo; pocketed = s.pocketed; queen = s.queen; winner = s.winner; points = s.points
    }

    // MARK: striker placement

    var strikerPos: Vec { world.pieces[world.strikerIndex].pos }

    /// Puts the striker on the current shooter's baseline; returns whether the spot is free.
    @discardableResult
    mutating func placeStriker(x: Double) -> Bool {
        let i = world.strikerIndex
        let cx = min(max(x, Board.baselineMinX), Board.baselineMaxX)
        world.pieces[i].pos = Vec(cx, Board.baselineY(seat: turn))
        world.pieces[i].vel = .zero
        world.pieces[i].onBoard = true
        return strikerSpotFree()
    }

    func strikerSpotFree() -> Bool {
        let s = world.pieces[world.strikerIndex]
        return !world.pieces.contains { $0.kind != .striker && $0.onBoard && $0.pos.distance(s.pos) < $0.radius + s.radius }
    }

    /// Nearest free striker x to the wanted one (so the player is never stuck).
    func nearestFreeX(_ x: Double) -> Double {
        var g = self
        for off in stride(from: 0.0, through: 440, by: 4) {
            for sx in [x + off, x - off] where sx >= Board.baselineMinX && sx <= Board.baselineMaxX {
                if g.placeStriker(x: sx) { return sx }
            }
        }
        return x
    }

    // MARK: shooting

    mutating func launch(_ shot: Shot) {
        placeStriker(x: shot.x)
        let i = world.strikerIndex
        world.pieces[i].vel = Vec.polar(shot.angle, max(0.05, min(1, shot.power)) * Board.maxSpeed)
    }

    var moving: Bool { world.moving }

    mutating func stepPhysics(_ count: Int, events: inout [PhysicsEvent]) {
        for _ in 0..<count where world.moving { world.step(events: &events) }
    }

    /// Simulates the whole shot instantly (bot + tests).
    mutating func playInstant(_ shot: Shot) -> ShotResult {
        launch(shot)
        let ev = world.settle()
        return resolve(events: ev)
    }

    // MARK: rules (applied once everything has stopped)

    mutating func resolve(events: [PhysicsEvent]) -> ShotResult {
        var r = ShotResult()
        guard winner == nil else { return r }
        let me = turn, opp = 1 - turn
        let mine = CarromGame.color(of: me)
        var ownIds: [Int] = [], queenIn = false, strikerIn = false
        for e in events {
            guard case let .pocketed(id, kind) = e else { continue }
            switch kind {
            case .striker: strikerIn = true
            case .queen: queenIn = true
            default:
                if kind == mine { ownIds.append(id); pocketed[me] += 1 } else { pocketed[opp] += 1; r.pocketedOpp += 1 }
            }
        }
        r.pocketedOwn = ownIds.count
        if r.pocketedOpp > 0 { r.messages.append("විරුද්ධ කෑල්ලක් වැටුණා") }

        if strikerIn {
            r.foul = true
            r.messages.append("Foul! Striker එක වැටුණා")
            // own coins of this shot come back, plus one penalty coin
            for id in ownIds { returnToCenter(id: id) }
            pocketed[me] -= ownIds.count
            if pocketed[me] > 0, let id = pocketedPieceId(of: mine) { returnToCenter(id: id); pocketed[me] -= 1 }
            if queenIn { returnToCenter(id: 0) }
            if case .pending(let s) = queen, s == me { returnToCenter(id: 0); queen = .onBoard }
            if queenIn { queen = .onBoard }
        } else {
            if queenIn {
                if !ownIds.isEmpty { queen = .covered(seat: me); r.messages.append("Queen cover කළා! 👑") }
                else { queen = .pending(seat: me); r.messages.append("Queen! දැන් cover කරන්න") }
            } else if case .pending(let s) = queen, s == me {
                if !ownIds.isEmpty { queen = .covered(seat: me); r.messages.append("Queen cover කළා! 👑") }
                else { queen = .onBoard; returnToCenter(id: 0); r.messages.append("Cover කළේ නැහැ – Queen ආපහු මැදට") }
            }
            r.continueTurn = !ownIds.isEmpty || (queenIn && ownIds.isEmpty)
        }

        // a side may not finish its coins while the queen is still uncovered
        for s in 0..<2 where pocketed[s] >= 9 && !queenIsCovered {
            if let id = pocketedPieceId(of: CarromGame.color(of: s)) {
                returnToCenter(id: id); pocketed[s] -= 1
                if s == me { r.continueTurn = false; r.foul = true; r.messages.append("Queen නැතුව අන්තිම කෑල්ල දාන්න බැහැ") }
            }
        }
        // the game is over when one colour is cleared (queen is always covered by then)
        for s in [me, opp] where pocketed[s] >= 9 && winner == nil {
            winner = s
            var pts = 9 - pocketed[1 - s]
            if case .covered(let qs) = queen, qs == s { pts += 3 }
            points[s] += pts
        }

        if winner == nil && !r.continueTurn { turn = opp }
        turnNo += 1
        let sx = world.pieces[world.strikerIndex].onBoard ? world.pieces[world.strikerIndex].pos.x : Board.size / 2
        placeStriker(x: nearestFreeX(winner == nil ? Board.size / 2 : sx))
        return r
    }

    /// Turn timed out: no foul, turn passes.
    mutating func passTurn() {
        guard winner == nil else { return }
        turn = 1 - turn
        turnNo += 1
        placeStriker(x: nearestFreeX(Board.size / 2))
    }

    mutating func resign(seat: Int) {
        guard winner == nil else { return }
        winner = 1 - seat
        turnNo += 1
    }

    private func pocketedPieceId(of kind: PieceKind) -> Int? {
        world.pieces.first { $0.kind == kind && !$0.onBoard }?.id
    }

    /// Puts a piece back on the board as close to the centre as possible without overlaps.
    private mutating func returnToCenter(id: Int) {
        guard let i = world.pieces.firstIndex(where: { $0.id == id }) else { return }
        let c = Board.center
        let r = world.pieces[i].radius
        var spot = c
        search: for ring in 0..<12 {
            let rad = Double(ring) * Board.coinR
            let count = ring == 0 ? 1 : ring * 8
            for k in 0..<count {
                let p = c + Vec.polar(Double(k) / Double(count) * 2 * .pi, rad)
                let free = !world.pieces.enumerated().contains { j, o in
                    j != i && o.onBoard && o.kind != .striker && o.pos.distance(p) < o.radius + r + 0.5
                }
                if free { spot = p; break search }
            }
        }
        world.pieces[i].pos = spot
        world.pieces[i].vel = .zero
        world.pieces[i].onBoard = true
    }

    var remaining: [Int] { [9 - pocketed[0], 9 - pocketed[1]] }

    var queenIsCovered: Bool {
        if case .covered = queen { return true }
        return false
    }
}
