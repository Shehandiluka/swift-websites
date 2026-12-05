import XCTest

final class EngineTests: XCTestCase {
    func testRackHasNoOverlapsAndRightCounts() {
        let g = CarromGame()
        let ps = g.world.pieces
        XCTAssertEqual(ps.filter { $0.kind == .white }.count, 9)
        XCTAssertEqual(ps.filter { $0.kind == .black }.count, 9)
        XCTAssertEqual(ps.filter { $0.kind == .queen }.count, 1)
        for i in ps.indices { for j in ps.indices where j > i {
            XCTAssertGreaterThanOrEqual(ps[i].pos.distance(ps[j].pos), ps[i].radius + ps[j].radius - 0.01, "\(i)-\(j) overlap")
        } }
        XCTAssertTrue(g.strikerSpotFree())
    }

    func testBreakShotSettlesAndKeepsPiecesOnBoard() {
        var g = CarromGame()
        let r = g.playInstant(Shot(x: Board.size / 2, angle: -.pi / 2, power: 1))
        XCTAssertFalse(g.moving)
        for p in g.world.pieces where p.onBoard {
            XCTAssertTrue(p.pos.x >= p.radius - 0.01 && p.pos.x <= Board.size - p.radius + 0.01)
            XCTAssertTrue(p.pos.y >= p.radius - 0.01 && p.pos.y <= Board.size - p.radius + 0.01)
        }
        // the striker always comes back on the baseline of whoever shoots next
        XCTAssertEqual(g.strikerPos.y, Board.baselineY(seat: g.turn), accuracy: 0.001)
        _ = r
    }

    func testSettlesInReasonableTime() {
        var g = CarromGame()
        g.launch(Shot(x: 300, angle: -1.3, power: 1))
        var w = g.world
        var ev: [PhysicsEvent] = []
        var n = 0
        while w.moving && n < 480 * 30 { w.step(events: &ev); n += 1 }
        XCTAssertLessThan(n, 480 * 14, "full power shot should stop within ~14 s")
    }

    func testDeterministic() {
        var a = CarromGame(), b = CarromGame()
        let s = Shot(x: 333.3, angle: -1.47, power: 0.93)
        _ = a.playInstant(s); _ = b.playInstant(s)
        XCTAssertEqual(a.snapshot, b.snapshot)
    }

    func testStraightShotPocketsLoneCoin() {
        let base = CarromGame()
        let wi = base.world.pieces.firstIndex { $0.kind == .white }!
        let sp = Vec(500, Board.baselineY(seat: 0))
        let pocket = Board.pockets[0]
        let coin = sp + (pocket - sp) * 0.75          // coin on the straight line striker → pocket
        var success = false
        for p in stride(from: 0.25, through: 0.7, by: 0.025) {
            var g = base
            var snap = g.snapshot
            for i in snap.pieces.indices where snap.pieces[i].kind != .striker { snap.pieces[i].onBoard = false }
            snap.pieces[wi].onBoard = true
            snap.pieces[wi].pos = coin
            snap.pocketed = [8, 0]
            snap.queen = .covered(seat: 0)
            g.apply(snap)
            let r = g.playInstant(Shot(x: sp.x, angle: (coin - sp).angle, power: p))
            if !g.world.pieces[wi].onBoard && !r.foul { success = true; XCTAssertEqual(g.winner, 0); break }
        }
        XCTAssertTrue(success, "some power must pot a straight coin without the striker following it in")
    }

    func testStrikerFoulReturnsCoinAndPassesTurn() {
        var g = CarromGame()
        var snap = g.snapshot
        // pretend white already pocketed one coin
        let wi = snap.pieces.firstIndex { $0.kind == .white }!
        snap.pieces[wi].onBoard = false
        snap.pocketed = [1, 0]
        g.apply(snap)
        let r = g.resolve(events: [.pocketed(id: 99, kind: .striker)])
        XCTAssertTrue(r.foul)
        XCTAssertEqual(g.pocketed[0], 0)
        XCTAssertTrue(g.world.pieces[wi].onBoard)
        XCTAssertEqual(g.turn, 1)
    }

    func testQueenMustBeCovered() {
        var g = CarromGame()
        var r = g.resolve(events: [.pocketed(id: 0, kind: .queen)])
        XCTAssertTrue(r.continueTurn)
        XCTAssertEqual(g.queen, .pending(seat: 0))
        r = g.resolve(events: [])
        XCTAssertEqual(g.queen, .onBoard)
        XCTAssertTrue(g.world.pieces.first { $0.kind == .queen }!.onBoard)
        XCTAssertEqual(g.turn, 1)
    }

    func testSnapshotRoundTrip() throws {
        var g = CarromGame()
        _ = g.playInstant(Shot(x: 400, angle: -1.6, power: 0.7))
        let data = try JSONEncoder().encode(g.snapshot)
        let obj = try JSONSerialization.jsonObject(with: data)
        let back = try JSONDecoder().decode(GameSnapshot.self, from: JSONSerialization.data(withJSONObject: obj))
        XCTAssertEqual(back, g.snapshot)
    }

    func testBotFindsAShotQuickly() {
        var b = Bot(level: .hard)
        let g = CarromGame()
        let t = Date()
        let s = b.chooseShot(for: g)
        XCTAssertLessThan(Date().timeIntervalSince(t), 8)
        XCTAssertTrue(s.power > 0 && s.power <= 1)
    }
}
