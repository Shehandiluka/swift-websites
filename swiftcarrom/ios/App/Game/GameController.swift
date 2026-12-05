import Foundation
import QuartzCore
import SwiftUI

enum GameMode: Equatable {
    case bot(BotLevel)
    case local
    case online
}

/// Drives one match: animation loop, input, rules, bot and network sync.
@MainActor
final class GameController: ObservableObject {
    enum Phase: Equatable { case waitingStart, aiming, moving, syncing, over }

    let mode: GameMode
    @Published private(set) var game = CarromGame()
    @Published var phase: Phase = .aiming
    @Published var strikerX: Double = Board.size / 2
    @Published var aimAngle: Double? = nil
    @Published var aimPower: Double = 0
    @Published var oppAim: (angle: Double, power: Double)? = nil
    @Published var toast: String?
    @Published var names = ["ඔබ", "Computer"]
    @Published var mySeat = 0
    @Published var deadline = Date().addingTimeInterval(GameController.turnSeconds)
    @Published var oppOnline = true
    @Published var emoji: (seat: Int, text: String, id: UUID)?
    @Published var rematchRequested = false
    @Published var frame = 0

    static let turnSeconds: Double = 30

    let online: OnlineClient?
    private var link: CADisplayLink?
    private var lastTime: CFTimeInterval = 0
    private var accumulator: Double = 0
    private var shotEvents: [PhysicsEvent] = []
    private var shooterIsLocal = true
    private var pendingState: [String: Any]?
    private var bot: Bot?
    private var botWorking = false
    private var lastAimSent = Date.distantPast
    private var toastTask: Task<Void, Never>?
    private var ticks = 0

    init(mode: GameMode, playerName: String, online: OnlineClient? = nil) {
        self.mode = mode
        self.online = online
        switch mode {
        case .bot(let level):
            bot = Bot(level: level)
            names = [playerName, "Computer (\(level.title))"]
        case .local:
            names = ["Player 1", "Player 2"]
        case .online:
            names = [playerName, "…"]
            phase = .waitingStart
        }
        online?.onMessage = { [weak self] m in self?.receive(m) }
        resetStriker()
    }

    // MARK: lifecycle

    func start() {
        guard link == nil else { return }
        let l = CADisplayLink(target: DisplayTarget { [weak self] t in self?.tick(t) }, selector: #selector(DisplayTarget.fire(_:)))
        l.add(to: .main, forMode: .common)
        link = l
    }

    func stop() {
        link?.invalidate(); link = nil
        online?.disconnect()
    }

    // MARK: who controls what

    /// Seat shown at the bottom of the screen.
    var viewSeat: Int {
        switch mode {
        case .online: return mySeat
        case .bot: return 0
        case .local: return game.turn
        }
    }
    var isMyTurn: Bool {
        guard game.winner == nil else { return false }
        switch mode {
        case .local: return true
        case .bot: return game.turn == 0
        case .online: return game.turn == mySeat
        }
    }
    var canControl: Bool { phase == .aiming && isMyTurn }
    var strikerFree: Bool { game.strikerSpotFree() }

    // MARK: input

    func moveStriker(to x: Double) {
        guard canControl else { return }
        let cx = min(max(x, Board.baselineMinX), Board.baselineMaxX)
        if abs(cx - strikerX) > 18 && Int(cx / 18) != Int(strikerX / 18) { SoundFX.shared.tick() }
        strikerX = cx
        var g = game
        g.placeStriker(x: cx)
        game = g
        sendAim()
    }

    func setAim(angle: Double?, power: Double) {
        guard canControl else { return }
        aimAngle = angle
        aimPower = power
        sendAim()
    }

    func shoot() {
        guard canControl, let a = aimAngle, aimPower > 0.06, strikerFree else { aimAngle = nil; return }
        let shot = Shot(x: strikerX, angle: a, power: aimPower)
        aimAngle = nil
        if mode == .online {
            online?.send(["t": "shot", "x": shot.x, "angle": shot.angle, "power": shot.power, "turnNo": game.turnNo])
        }
        begin(shot, local: true)
    }

    private func sendAim(force: Bool = false) {
        guard mode == .online, force || Date().timeIntervalSince(lastAimSent) > 0.1 else { return }
        lastAimSent = Date()
        online?.send(["t": "aim", "x": strikerX, "angle": aimAngle ?? 0, "power": aimAngle == nil ? -1 : aimPower])
    }

    func sendEmoji(_ e: String) {
        emoji = (viewSeat == mySeat ? mySeat : game.turn, e, UUID())
        if mode == .online { online?.send(["t": "emoji", "e": e]) }
    }

    func resign() {
        let seat = mode == .local ? game.turn : mySeat
        var g = game; g.resign(seat: seat); game = g
        if mode == .online { online?.send(["t": "resign"]) }
        gameOver()
    }

    func requestRematch() {
        switch mode {
        case .online:
            rematchRequested = true
            online?.send(["t": "rematch"])
        default:
            newGame()
        }
    }

    private func newGame() {
        game = CarromGame()
        rematchRequested = false
        phase = .aiming
        afterTurn(result: nil)
    }

    // MARK: shot lifecycle

    private func begin(_ shot: Shot, local: Bool) {
        var g = game
        g.launch(shot)
        game = g
        strikerX = shot.x
        shotEvents = []
        shooterIsLocal = local
        oppAim = nil
        phase = .moving
        lastTime = 0
    }

    private func tick(_ t: CFTimeInterval) {
        if phase == .moving {
            let dt = lastTime == 0 ? 1.0 / 60 : min(0.05, t - lastTime)
            accumulator += dt
            let steps = Int(accumulator / World.dt)
            accumulator -= Double(steps) * World.dt
            var ev: [PhysicsEvent] = []
            var g = game
            g.stepPhysics(steps, events: &ev)
            game = g
            if !ev.isEmpty { shotEvents += ev; SoundFX.shared.handle(ev) }
            if !g.moving { finishShot() }
        } else {
            accumulator = 0
            checkTimer()
        }
        lastTime = t
        ticks &+= 1
        if phase == .moving || ticks % 6 == 0 { frame &+= 1 }
    }

    private func finishShot() {
        if mode == .online && !shooterIsLocal {
            // the shooter's phone decides; wait for its snapshot
            if let s = pendingState { pendingState = nil; applyState(s) } else { phase = .syncing }
            return
        }
        var g = game
        let r = g.resolve(events: shotEvents)
        game = g
        if !r.messages.isEmpty { showToast(r.messages.joined(separator: "\n")) }
        if mode == .online { sendState(messages: r.messages) }
        afterTurn(result: r)
    }

    private func afterTurn(result: ShotResult?) {
        resetStriker()
        deadline = Date().addingTimeInterval(GameController.turnSeconds)
        if game.winner != nil { gameOver(); return }
        phase = .aiming
        if case .bot = mode, game.turn == 1 { runBot() }
    }

    private func resetStriker() {
        strikerX = game.strikerPos.x
        aimAngle = nil
    }

    private func gameOver() {
        phase = .over
        if let w = game.winner, w == mySeat || mode == .local { SoundFX.shared.win() }
    }

    private func checkTimer() {
        guard phase == .aiming, game.winner == nil else { return }
        let late = Date().timeIntervalSince(deadline)
        if case .bot = mode, game.turn == 1 { return }
        if late > 0 && isMyTurn {
            var g = game; g.passTurn(); game = g
            showToast("කාලය ඉවරයි – turn එක මාරු වුණා")
            if mode == .online { sendState(messages: ["කාලය ඉවරයි"], type: "pass") }
            afterTurn(result: nil)
        } else if late > 10 && mode == .online && !oppOnline {
            // opponent is gone: take the turn over so the game can continue when they return
            var g = game; g.passTurn(); game = g
            sendState(messages: ["Opponent offline – turn මාරු වුණා"], type: "pass")
            afterTurn(result: nil)
        }
    }

    // MARK: bot

    private func runBot() {
        guard let level = bot?.level, !botWorking else { return }
        botWorking = true
        let snapshot = game
        Task.detached(priority: .userInitiated) {
            let started = Date()
            var b = Bot(level: level)
            let shot = b.chooseShot(for: snapshot)
            let wait = max(0, 1.1 - Date().timeIntervalSince(started))
            try? await Task.sleep(nanoseconds: UInt64(wait * 1_000_000_000))
            await MainActor.run {
                self.botWorking = false
                guard self.phase == .aiming, self.game.turn == 1, self.game.turnNo == snapshot.turnNo else { return }
                self.animateBotAim(shot)
            }
        }
    }

    private func animateBotAim(_ shot: Shot) {
        // slide the striker and show the aim briefly so the player can follow the shot
        let from = strikerX
        Task {
            for i in 1...20 {
                let t = Double(i) / 20
                strikerX = from + (shot.x - from) * t
                var g = game; g.placeStriker(x: strikerX); game = g
                try? await Task.sleep(nanoseconds: 22_000_000)
            }
            oppAim = (shot.angle, shot.power)
            try? await Task.sleep(nanoseconds: 450_000_000)
            guard phase == .aiming, game.turn == 1 else { return }
            begin(shot, local: true)
        }
    }

    // MARK: network

    private func sendState(messages: [String], type: String = "state") {
        guard let data = try? JSONEncoder().encode(game.snapshot),
              let obj = try? JSONSerialization.jsonObject(with: data) else { return }
        online?.send(["t": type, "snapshot": obj, "msg": messages])
    }

    private func decodeSnapshot(_ any: Any?) -> GameSnapshot? {
        guard let any, JSONSerialization.isValidJSONObject(any),
              let data = try? JSONSerialization.data(withJSONObject: any) else { return nil }
        return try? JSONDecoder().decode(GameSnapshot.self, from: data)
    }

    private func applyState(_ m: [String: Any]) {
        guard let s = decodeSnapshot(m["snapshot"]) else { return }
        guard s.turnNo >= game.turnNo || phase == .syncing else { return }
        var g = game; g.apply(s); game = g
        if let msgs = m["msg"] as? [String], !msgs.isEmpty { showToast(msgs.joined(separator: "\n")) }
        afterTurn(result: nil)
    }

    private func receive(_ m: [String: Any]) {
        switch (m["t"] as? String) ?? "" {
        case "start":
            mySeat = m["seat"] as? Int ?? 0
            let opp = m["oppName"] as? String ?? "Player"
            let me = UserDefaults.standard.string(forKey: "name") ?? "ඔබ"
            names = mySeat == 0 ? [me, opp] : [opp, me]
            oppOnline = true
            rematchRequested = false
            let resumed = m["resumed"] as? Bool ?? false
            if resumed {
                if let s = decodeSnapshot(m["snapshot"]), s.turnNo >= game.turnNo, phase != .moving {
                    var g = game; g.apply(s); game = g
                    afterTurn(result: nil)
                } else if phase == .waitingStart { afterTurn(result: nil) }
            } else {
                newGame()
            }
        case "shot":
            guard let x = m["x"] as? Double, let a = m["angle"] as? Double, let p = m["power"] as? Double else { return }
            if let tn = m["turnNo"] as? Int, tn != game.turnNo { return }
            begin(Shot(x: x, angle: a, power: p), local: false)
        case "state", "pass":
            if phase == .moving && !shooterIsLocal { pendingState = m } else { applyState(m) }
        case "aim":
            guard !isMyTurn, phase == .aiming, let x = m["x"] as? Double else { return }
            strikerX = x
            var g = game; g.placeStriker(x: x); game = g
            let p = m["power"] as? Double ?? -1
            oppAim = p < 0 ? nil : (m["angle"] as? Double ?? 0, p)
        case "emoji":
            if let e = m["e"] as? String { emoji = (1 - mySeat, String(e.prefix(4)), UUID()) }
        case "resign":
            var g = game; g.resign(seat: 1 - mySeat); game = g
            showToast("Opponent game එක අත්හැරියා")
            gameOver()
        case "opp_left": oppOnline = false
        case "opp_back": oppOnline = true
        case "rematch_req": showToast("Opponent නැවත සෙල්ලම් කරන්න කැමතියි")
        default: break
        }
    }

    // MARK: helpers

    func showToast(_ s: String) {
        toast = s
        toastTask?.cancel()
        toastTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 2_400_000_000)
            if !Task.isCancelled { self?.toast = nil }
        }
    }

    /// Straight guide line from the striker to the first thing it touches, plus where the hit coin goes.
    func guide(angle: Double) -> (end: Vec, hitPos: Vec?, hitDir: Vec?) {
        let s = game.strikerPos
        let d = Vec.polar(angle, 1)
        var best = Double.infinity
        var hit: Piece?
        for p in game.world.pieces where p.onBoard && p.kind != .striker {
            let R = p.radius + Board.strikerR
            let m = s - p.pos
            let b = m.dot(d)
            let c = m.lengthSq - R * R
            let disc = b * b - c
            if disc < 0 { continue }
            let t = -b - disc.squareRoot()
            if t > 0 && t < best { best = t; hit = p }
        }
        // walls
        let r = Board.strikerR
        var tw = Double.infinity
        if d.x > 0 { tw = min(tw, (Board.size - r - s.x) / d.x) } else if d.x < 0 { tw = min(tw, (r - s.x) / d.x) }
        if d.y > 0 { tw = min(tw, (Board.size - r - s.y) / d.y) } else if d.y < 0 { tw = min(tw, (r - s.y) / d.y) }
        if let h = hit, best < tw {
            let contact = s + d * best
            return (contact, h.pos, (h.pos - contact).normalized)
        }
        return (s + d * tw, nil, nil)
    }
}

/// CADisplayLink needs an NSObject target; this keeps the controller free of @objc.
@MainActor
private final class DisplayTarget: NSObject {
    let cb: @MainActor (CFTimeInterval) -> Void
    init(_ cb: @escaping @MainActor (CFTimeInterval) -> Void) { self.cb = cb }
    @objc func fire(_ l: CADisplayLink) { cb(l.timestamp) }
}
