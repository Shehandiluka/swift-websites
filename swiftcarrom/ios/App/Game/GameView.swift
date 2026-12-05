import SwiftUI
import UIKit

struct GameView: View {
    @StateObject var c: GameController
    @ObservedObject var online: OnlineClient
    var onExit: () -> Void
    @Environment(\.scenePhase) private var scenePhase
    @State private var confirmExit = false
    @State private var showEmoji = false

    init(controller: GameController, online: OnlineClient, onExit: @escaping () -> Void) {
        _c = StateObject(wrappedValue: controller)
        self.online = online
        self.onExit = onExit
    }

    private var bottomSeat: Int { c.viewSeat }
    private var topSeat: Int { 1 - c.viewSeat }

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0x10131F), Color(hex: 0x1E2540)], startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            VStack(spacing: 10) {
                HStack {
                    Button { confirmExit = true } label: {
                        Image(systemName: "xmark").font(.headline).foregroundStyle(.white.opacity(0.8))
                            .frame(width: 38, height: 38).background(.white.opacity(0.1), in: Circle())
                    }
                    Spacer()
                    if c.mode == .online, let code = online.roomCode {
                        Text("Room \(code)").font(.caption.monospaced()).foregroundStyle(.white.opacity(0.6))
                    }
                    Spacer()
                    Button { showEmoji.toggle() } label: {
                        Image(systemName: "face.smiling").font(.headline).foregroundStyle(.white.opacity(0.8))
                            .frame(width: 38, height: 38).background(.white.opacity(0.1), in: Circle())
                    }
                }
                .padding(.horizontal)

                PlayerBar(c: c, seat: topSeat, top: true)
                    .padding(.horizontal)

                BoardView(c: c)
                    .padding(.horizontal, 6)
                    .animation(.easeInOut(duration: 0.45), value: c.viewSeat)

                StrikerSlider(c: c).padding(.horizontal, 28)

                PlayerBar(c: c, seat: bottomSeat, top: false)
                    .padding(.horizontal)
                Spacer(minLength: 0)
            }

            if showEmoji {
                EmojiPicker { e in c.sendEmoji(e); showEmoji = false }
                    .transition(.scale)
            }
            if let t = c.toast {
                Text(t).font(.headline).multilineTextAlignment(.center).foregroundStyle(.white)
                    .padding(.horizontal, 18).padding(.vertical, 12)
                    .background(.black.opacity(0.75), in: RoundedRectangle(cornerRadius: 16))
                    .transition(.opacity.combined(with: .scale))
                    .allowsHitTesting(false)
            }
            if c.mode == .online { onlineOverlay }
            if c.phase == .over { GameOverCard(c: c, onExit: exit) }
        }
        .animation(.spring(response: 0.35), value: c.toast)
        .animation(.spring(response: 0.3), value: showEmoji)
        .onAppear { c.start() }
        .onChange(of: scenePhase) { p in if p == .active { online.refresh() } }
        .confirmationDialog("Game එකෙන් ඉවත් වෙන්නද?", isPresented: $confirmExit, titleVisibility: .visible) {
            if c.phase != .over && c.mode == .online { Button("අත්හරින්න (Resign)", role: .destructive) { c.resign(); exit() } }
            Button("ඉවත් වෙන්න", role: .destructive) { exit() }
            Button("නැහැ", role: .cancel) {}
        }
        .statusBarHidden()
    }

    private func exit() {
        c.stop()
        onExit()
    }

    @ViewBuilder private var onlineOverlay: some View {
        switch online.status {
        case .searching:
            WaitingCard(title: "Player කෙනෙක් හොයනවා…", subtitle: "Online Quick Match", code: nil, onCancel: exit)
        case .waiting(let code) where c.phase == .waitingStart:
            WaitingCard(title: "යාළුවා එනකම් ඉන්න", subtitle: "මේ code එක යාළුවාට දෙන්න", code: code, onCancel: exit)
        case .failed(let msg):
            WaitingCard(title: "සම්බන්ධ වෙන්න බැහැ", subtitle: msg, code: nil, onCancel: exit)
        case .reconnecting:
            banner("නැවත සම්බන්ධ වෙනවා…")
        default:
            if c.phase == .waitingStart {
                WaitingCard(title: "Game එක පටන් ගන්නවා…", subtitle: "", code: nil, onCancel: exit)
            } else if !c.oppOnline && c.phase != .over {
                banner("Opponent offline – ආපහු එනකම් ඉන්න")
            } else if c.phase == .syncing {
                banner("Sync වෙනවා…")
            }
        }
    }

    private func banner(_ s: String) -> some View {
        VStack {
            Text(s).font(.subheadline.bold()).foregroundStyle(.white)
                .padding(.horizontal, 16).padding(.vertical, 8)
                .background(Color.orange.opacity(0.9), in: Capsule())
                .padding(.top, 54)
            Spacer()
        }
        .allowsHitTesting(false)
    }
}

// MARK: - pieces of the HUD

struct PlayerBar: View {
    @ObservedObject var c: GameController
    let seat: Int
    let top: Bool

    var body: some View {
        let active = c.game.turn == seat && c.game.winner == nil
        let kind = CarromGame.color(of: seat)
        HStack(spacing: 12) {
            ZStack {
                Circle().fill(kind == .white ? Color(hex: 0xF3EBD6) : Color(hex: 0x1C1C1C))
                Text(String(c.names[seat].prefix(1)).uppercased())
                    .font(.title3.bold()).foregroundStyle(kind == .white ? .black : .white)
                if active && c.phase == .aiming {
                    TimerRing(deadline: c.deadline, frame: c.frame)
                }
            }
            .frame(width: 48, height: 48)
            .overlay(alignment: .topTrailing) {
                if let e = c.emoji, e.seat == seat {
                    Text(e.text).font(.system(size: 34)).offset(x: 26, y: -20)
                        .transition(.scale).id(e.id)
                }
            }
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(c.names[seat]).font(.headline).foregroundStyle(.white).lineLimit(1)
                    if case .covered(let s) = c.game.queen, s == seat { Text("👑") }
                    if case .pending(let s) = c.game.queen, s == seat { Text("👑?").font(.caption) }
                }
                HStack(spacing: 3) {
                    ForEach(0..<9, id: \.self) { i in
                        Circle()
                            .fill(i < c.game.pocketed[seat] ? (kind == .white ? Color(hex: 0xF3EBD6) : Color(hex: 0x111111)) : Color.white.opacity(0.12))
                            .overlay(Circle().stroke(.white.opacity(0.25), lineWidth: 0.5))
                            .frame(width: 11, height: 11)
                    }
                }
            }
            Spacer()
            if active {
                Text(c.isMyTurn ? (c.mode == .local ? "Turn" : "ඔබේ Turn") : "Turn")
                    .font(.caption.bold()).padding(.horizontal, 10).padding(.vertical, 5)
                    .background(Color(hex: 0x3B6CFF), in: Capsule()).foregroundStyle(.white)
            }
        }
        .padding(10)
        .background(RoundedRectangle(cornerRadius: 16).fill(.white.opacity(active ? 0.13 : 0.05)))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(active ? Color(hex: 0x3B6CFF) : .clear, lineWidth: 1.5))
        .animation(.easeInOut, value: active)
    }
}

struct TimerRing: View {
    let deadline: Date
    let frame: Int
    var body: some View {
        let left = max(0, deadline.timeIntervalSinceNow) / GameController.turnSeconds
        Circle()
            .trim(from: 0, to: left)
            .stroke(left > 0.33 ? Color.green : Color.red, style: StrokeStyle(lineWidth: 4, lineCap: .round))
            .rotationEffect(.degrees(-90))
            .padding(-4)
    }
}

struct StrikerSlider: View {
    @ObservedObject var c: GameController
    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let flip = c.viewSeat == 1
            let minX = Board.baselineMinX, maxX = Board.baselineMaxX
            let viewX = flip ? Board.size - c.strikerX : c.strikerX
            let t = (viewX - minX) / (maxX - minX)
            ZStack(alignment: .leading) {
                Capsule().fill(.white.opacity(0.12)).frame(height: 10)
                Capsule().fill(Color(hex: 0x3B6CFF).opacity(c.canControl ? 0.8 : 0.3)).frame(width: max(10, w * t), height: 10)
                Circle().fill(.white).frame(width: 30, height: 30)
                    .overlay(Circle().stroke(Color(hex: 0x2F5BD3), lineWidth: 3))
                    .shadow(radius: 3)
                    .offset(x: w * t - 15)
            }
            .frame(height: 34)
            .contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance: 0).onChanged { g in
                let tt = min(1, max(0, g.location.x / w))
                let vx = minX + (maxX - minX) * tt
                c.moveStriker(to: flip ? Board.size - vx : vx)
            })
            .opacity(c.canControl ? 1 : 0.5)
        }
        .frame(height: 34)
    }
}

struct EmojiPicker: View {
    let pick: (String) -> Void
    let list = ["👍", "😂", "😮", "😡", "🔥", "👏", "🙏", "😎"]
    var body: some View {
        VStack {
            HStack(spacing: 8) {
                ForEach(list, id: \.self) { e in
                    Button { pick(e) } label: { Text(e).font(.system(size: 30)) }
                }
            }
            .padding(12)
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 20))
            .padding(.top, 60)
            Spacer()
        }
    }
}

struct WaitingCard: View {
    let title: String
    let subtitle: String
    let code: String?
    let onCancel: () -> Void
    var body: some View {
        ZStack {
            Color.black.opacity(0.6).ignoresSafeArea()
            VStack(spacing: 16) {
                ProgressView().tint(.white).scaleEffect(1.3)
                Text(title).font(.title3.bold()).foregroundStyle(.white)
                if !subtitle.isEmpty { Text(subtitle).font(.subheadline).foregroundStyle(.white.opacity(0.7)).multilineTextAlignment(.center) }
                if let code {
                    Text(code).font(.system(size: 40, weight: .heavy, design: .monospaced)).foregroundStyle(.white)
                        .padding(.horizontal, 20).padding(.vertical, 8)
                        .background(.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 12))
                    HStack {
                        Button { UIPasteboard.general.string = code } label: { Label("Copy", systemImage: "doc.on.doc") }
                            .buttonStyle(.bordered).tint(.white)
                        ShareLink(item: "Swift Carrom එකේ මාත් එක්ක සෙල්ලම් කරන්න! Room code: \(code)") {
                            Label("Share", systemImage: "square.and.arrow.up")
                        }
                        .buttonStyle(.borderedProminent)
                    }
                }
                Button("Cancel", role: .cancel, action: onCancel).foregroundStyle(.white.opacity(0.8)).padding(.top, 6)
            }
            .padding(28)
            .background(RoundedRectangle(cornerRadius: 24).fill(Color(hex: 0x1E2540)))
            .padding(30)
        }
    }
}

struct GameOverCard: View {
    @ObservedObject var c: GameController
    let onExit: () -> Void
    var body: some View {
        let w = c.game.winner ?? 0
        let iWon = c.mode == .local || w == c.mySeat
        ZStack {
            Color.black.opacity(0.55).ignoresSafeArea()
            VStack(spacing: 14) {
                Text(iWon ? "🏆" : "😔").font(.system(size: 64))
                Text(c.mode == .local ? "\(c.names[w]) දිනුවා!" : (iWon ? "ඔබ දිනුවා!" : "\(c.names[w]) දිනුවා"))
                    .font(.title.bold()).foregroundStyle(.white)
                Text("Points: \(c.game.points[0]) – \(c.game.points[1])").foregroundStyle(.white.opacity(0.7))
                Button {
                    c.requestRematch()
                } label: {
                    Text(c.rematchRequested ? "Opponent එනකම්…" : "නැවත සෙල්ලම් කරන්න")
                        .bold().frame(maxWidth: .infinity).padding(.vertical, 12)
                }
                .buttonStyle(.borderedProminent).disabled(c.rematchRequested)
                Button("Home", action: onExit).foregroundStyle(.white.opacity(0.85))
            }
            .padding(28)
            .background(RoundedRectangle(cornerRadius: 24).fill(Color(hex: 0x1E2540)))
            .padding(36)
        }
    }
}
