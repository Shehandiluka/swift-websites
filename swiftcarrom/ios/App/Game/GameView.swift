import SwiftUI
import UIKit

struct GameView: View {
    @StateObject var c: GameController
    @ObservedObject var online: OnlineClient
    var onExit: () -> Void
    @Environment(\.scenePhase) private var scenePhase
    @State private var showMenu = false
    @State private var showEmoji = false
    @State private var showVS = false

    init(controller: GameController, online: OnlineClient, onExit: @escaping () -> Void) {
        _c = StateObject(wrappedValue: controller)
        self.online = online
        self.onExit = onExit
    }

    /// Left card = the player at the bottom of the board (you), right card = the one at the top.
    private var leftSeat: Int { c.viewSeat }
    private var rightSeat: Int { 1 - c.viewSeat }

    var body: some View {
        ZStack {
            ArenaBackground(arena: c.arena)
            VStack(spacing: 0) {
                hud.padding(.horizontal, 14).padding(.top, 6)
                Spacer(minLength: 8)
                BoardView(c: c).padding(.horizontal, 8)
                Spacer(minLength: 8)
                StrikerTray(c: c).padding(.horizontal, 44)
                Spacer(minLength: 10)
                HStack {
                    GoldRoundButton(icon: "ellipsis.bubble.fill") { showEmoji.toggle() }
                    Spacer()
                    if c.mode.isOnline, let code = online.roomCode {
                        Text("ROOM \(code)").font(.caption.monospaced().bold()).foregroundStyle(.white.opacity(0.45))
                    }
                    Spacer()
                    GoldRoundButton(icon: "line.3.horizontal") { showMenu = true }
                }
                .padding(.horizontal, 22).padding(.bottom, 8)
            }

            if showEmoji {
                EmojiPicker { e in c.sendEmoji(e); showEmoji = false }
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
            if let t = c.toast {
                Text(t).font(.system(size: 17, weight: .bold, design: .rounded)).multilineTextAlignment(.center).foregroundStyle(.white)
                    .padding(.horizontal, 20).padding(.vertical, 12)
                    .background(Capsule().fill(.black.opacity(0.78)))
                    .overlay(Capsule().strokeBorder(Gold.gradient, lineWidth: 2))
                    .transition(.scale.combined(with: .opacity))
                    .allowsHitTesting(false)
            }
            if c.mode.isOnline { onlineOverlay }
            if showVS { VSIntro(left: c.players[leftSeat], right: c.players[rightSeat], pot: c.pot).transition(.opacity) }
            if c.phase == .over { GameOverCard(c: c, onExit: exit).transition(.scale.combined(with: .opacity)) }
        }
        .animation(.spring(response: 0.35), value: c.toast)
        .animation(.spring(response: 0.3), value: showEmoji)
        .animation(.easeInOut(duration: 0.35), value: showVS)
        .animation(.spring(response: 0.4), value: c.phase == .over)
        .onAppear {
            c.start()
            if !c.mode.isOnline && !c.isDemo { playVS() }
        }
        .onChange(of: c.phase) { p in if p == .aiming && c.mode.isOnline && c.game.turnNo == 1 { playVS() } }
        .onChange(of: scenePhase) { p in if p == .active { online.refresh() } }
        .confirmationDialog("Menu", isPresented: $showMenu, titleVisibility: .hidden) {
            Button(SoundFX.shared.enabled ? "Sound off 🔇" : "Sound on 🔊") { SoundFX.shared.enabled.toggle() }
            if c.phase != .over && c.mode.isOnline { Button("Resign (අත්හරින්න)", role: .destructive) { c.resign() } }
            Button("Game එකෙන් ඉවත් වෙන්න", role: .destructive) { exit() }
            Button("Cancel", role: .cancel) {}
        }
        .statusBarHidden()
    }

    private func playVS() {
        showVS = true
        Task { try? await Task.sleep(nanoseconds: 1_700_000_000); showVS = false }
    }

    private func exit() {
        c.stop()
        onExit()
    }

    // MARK: HUD

    private var hud: some View {
        HStack(alignment: .top) {
            PlayerCorner(c: c, seat: leftSeat, alignLeft: true)
            Spacer()
            VStack(spacing: 2) {
                CoinStack(size: 58)
                Text(c.pot > 0 ? formatCoins(c.pot) : "FREE")
                    .font(.system(size: 26, weight: .heavy, design: .rounded)).foregroundStyle(.white)
                    .shadow(color: .black.opacity(0.4), radius: 2, y: 1)
            }
            .padding(.top, 4)
            Spacer()
            PlayerCorner(c: c, seat: rightSeat, alignLeft: false)
        }
    }

    @ViewBuilder private var onlineOverlay: some View {
        switch online.status {
        case .searching:
            WaitingCard(title: "Opponent කෙනෙක් හොයනවා…", subtitle: "\(c.arena.name) · Entry \(formatCoins(c.arena.entry))", code: nil, onCancel: exit)
        case .waiting(let code) where c.phase == .waitingStart:
            WaitingCard(title: "යාළුවා එනකම් ඉන්න", subtitle: "මේ code එක යාළුවාට යවන්න", code: code, onCancel: exit)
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
            Spacer()
            Text(s).font(.subheadline.bold()).foregroundStyle(.white)
                .padding(.horizontal, 16).padding(.vertical, 8)
                .background(Color.orange.opacity(0.92), in: Capsule())
                .padding(.bottom, 110)
        }
        .allowsHitTesting(false)
    }
}

// MARK: - HUD pieces

struct PlayerCorner: View {
    @ObservedObject var c: GameController
    let seat: Int
    let alignLeft: Bool

    var body: some View {
        let info = c.players[seat]
        let active = c.game.turn == seat && c.game.winner == nil && c.phase != .waitingStart
        let kind = CarromGame.color(of: seat)
        let progress: Double? = (active && c.phase == .aiming) ? max(0, c.deadline.timeIntervalSinceNow) / GameController.turnSeconds : nil
        VStack(alignment: alignLeft ? .leading : .trailing, spacing: 8) {
            HStack(alignment: .top, spacing: 8) {
                if !alignLeft { name(info.name) }
                AvatarCard(emoji: info.avatar, color: Profile.avatarColors[info.color % Profile.avatarColors.count],
                           level: info.level, size: 72, progress: progress, glow: active)
                    .overlay(alignment: alignLeft ? .bottomTrailing : .bottomLeading) {
                        if let e = c.emoji, e.seat == seat {
                            Text(e.text).font(.system(size: 40))
                                .padding(6).background(Circle().fill(.white))
                                .offset(x: alignLeft ? 34 : -34, y: 20)
                                .transition(.scale).id(e.id)
                        }
                    }
                if alignLeft { name(info.name) }
            }
            HStack(spacing: 8) {
                if !alignLeft { pieces(kind: kind, seat: seat) }
                Text("\(c.game.pocketed[seat])").font(.system(size: 30, weight: .heavy, design: .rounded)).foregroundStyle(.white)
                if alignLeft { pieces(kind: kind, seat: seat) }
            }
            .padding(.horizontal, 6)
        }
    }

    private func name(_ s: String) -> some View {
        Text(s).font(.system(size: 17, weight: .semibold, design: .rounded)).foregroundStyle(.white)
            .lineLimit(1).frame(maxWidth: 90, alignment: alignLeft ? .leading : .trailing).padding(.top, 10)
    }

    @ViewBuilder private func pieces(kind: PieceKind, seat: Int) -> some View {
        HStack(spacing: -6) {
            CoinIcon(kind: kind)
            if case .covered(let s) = c.game.queen, s == seat { CoinIcon(kind: .queen) }
            if case .pending(let s) = c.game.queen, s == seat { CoinIcon(kind: .queen).opacity(0.55) }
        }
    }
}

struct CoinIcon: View {
    let kind: PieceKind
    var size: CGFloat = 32
    var body: some View {
        let colors: (Color, Color) = {
            switch kind {
            case .white: return (Color(hex: 0xFFFBF0), Color(hex: 0xD9C8A6))
            case .black: return (Color(hex: 0x6A6A6A), Color(hex: 0x111111))
            default: return (Color(hex: 0xFF6B60), Color(hex: 0xA5150D))
            }
        }()
        ZStack {
            Circle().fill(colors.1).offset(y: size * 0.07)
            Circle().fill(RadialGradient(colors: [colors.0, colors.1], center: UnitPoint(x: 0.35, y: 0.3), startRadius: 0, endRadius: size * 0.8))
            Circle().stroke(colors.1.opacity(0.8), lineWidth: size * 0.07).padding(size * 0.22)
        }
        .frame(width: size, height: size)
        .shadow(color: .black.opacity(0.4), radius: 2, y: 2)
    }
}

/// Wooden tray under the board: drag the striker left/right.
struct StrikerTray: View {
    @ObservedObject var c: GameController
    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let thumb: CGFloat = 50
            let flip = c.viewSeat == 1
            let minX = Board.baselineMinX, maxX = Board.baselineMaxX
            let viewX = flip ? Board.size - c.strikerX : c.strikerX
            let t = (viewX - minX) / (maxX - minX)
            let skin = c.players.indices.contains(c.game.turn) ? c.players[c.game.turn].skin : "classic"
            ZStack(alignment: .leading) {
                Capsule().fill(Color.black.opacity(0.35)).frame(height: 46).offset(y: 3)
                Capsule()
                    .fill(LinearGradient(colors: [Color(hex: 0xE2B27A), Color(hex: 0xC48A4E), Color(hex: 0xA86F38)], startPoint: .top, endPoint: .bottom))
                    .overlay(Capsule().fill(LinearGradient(colors: [.white.opacity(0.3), .clear], startPoint: .top, endPoint: .center)).padding(3))
                    .overlay(Capsule().strokeBorder(Color(hex: c.arena.rail), lineWidth: 5))
                    .overlay(Capsule().strokeBorder(Color.black.opacity(0.35), lineWidth: 1))
                    .frame(height: 46)
                StrikerIcon(skin: skin, size: thumb)
                    .offset(x: (w - thumb) * t)
                    .shadow(color: c.canControl ? Gold.light.opacity(0.8) : .clear, radius: 8)
            }
            .frame(height: 52)
            .contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance: 0).onChanged { g in
                let tt = min(1, max(0, (g.location.x - thumb / 2) / (w - thumb)))
                let vx = minX + (maxX - minX) * tt
                c.moveStriker(to: flip ? Board.size - vx : vx)
            })
            .opacity(c.canControl ? 1 : 0.6)
        }
        .frame(height: 52)
    }
}

struct EmojiPicker: View {
    let pick: (String) -> Void
    let list = ["👍", "😂", "😮", "😡", "🔥", "👏", "🙏", "😎", "😭", "🎯"]
    var body: some View {
        VStack {
            Spacer()
            LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 5), spacing: 10) {
                ForEach(list, id: \.self) { e in
                    Button { pick(e) } label: { Text(e).font(.system(size: 34)) }
                }
            }
            .padding(16)
            .background(RoundedRectangle(cornerRadius: 24).fill(Color.black.opacity(0.8)))
            .overlay(RoundedRectangle(cornerRadius: 24).strokeBorder(Gold.gradient, lineWidth: 2))
            .padding(.horizontal, 24).padding(.bottom, 96)
        }
    }
}

struct VSIntro: View {
    let left: PlayerInfo
    let right: PlayerInfo
    let pot: Int
    @State private var slam = false
    var body: some View {
        ZStack {
            Color.black.opacity(0.65).ignoresSafeArea()
            RadialGradient(colors: [Color(hex: 0xFFB13B).opacity(0.85), Color(hex: 0xD2361B).opacity(0.5), .clear], center: .center, startRadius: 0, endRadius: 260)
                .ignoresSafeArea()
            VStack(spacing: 22) {
                HStack(spacing: -8) {
                    side(left).offset(x: slam ? 0 : -260)
                    Text("VS").font(.system(size: 64, weight: .black, design: .rounded)).foregroundStyle(Gold.gradient)
                        .shadow(color: .black.opacity(0.6), radius: 4, y: 3).scaleEffect(slam ? 1 : 3).opacity(slam ? 1 : 0).zIndex(1)
                    side(right).offset(x: slam ? 0 : 260)
                }
                if pot > 0 {
                    HStack { CoinStack(size: 40); Text(formatCoins(pot)).font(.system(size: 30, weight: .heavy, design: .rounded)).foregroundStyle(.white) }
                }
            }
        }
        .onAppear { withAnimation(.spring(response: 0.45, dampingFraction: 0.7)) { slam = true } }
    }
    private func side(_ p: PlayerInfo) -> some View {
        VStack(spacing: 8) {
            AvatarCard(emoji: p.avatar, color: Profile.avatarColors[p.color % Profile.avatarColors.count], level: p.level, size: 128)
            Text(p.name).font(.system(size: 18, weight: .bold, design: .rounded)).foregroundStyle(.white).lineLimit(1).frame(maxWidth: 140)
        }
    }
}

struct WaitingCard: View {
    let title: String
    let subtitle: String
    let code: String?
    let onCancel: () -> Void
    @State private var spin = false
    var body: some View {
        ZStack {
            Color.black.opacity(0.65).ignoresSafeArea()
            VStack(spacing: 16) {
                StrikerIcon(skin: Profile.shared.striker, size: 70)
                    .rotationEffect(.degrees(spin ? 360 : 0))
                    .animation(.linear(duration: 1.6).repeatForever(autoreverses: false), value: spin)
                    .onAppear { spin = true }
                Text(title).font(.system(size: 22, weight: .heavy, design: .rounded)).foregroundStyle(.white)
                if !subtitle.isEmpty { Text(subtitle).font(.subheadline).foregroundStyle(.white.opacity(0.75)).multilineTextAlignment(.center) }
                if let code {
                    Text(code).font(.system(size: 42, weight: .black, design: .monospaced)).foregroundStyle(Gold.gradient)
                        .padding(.horizontal, 22).padding(.vertical, 8)
                        .background(RoundedRectangle(cornerRadius: 14).fill(.black.opacity(0.4)))
                    HStack(spacing: 12) {
                        Button { UIPasteboard.general.string = code } label: { Label("Copy", systemImage: "doc.on.doc") }
                            .buttonStyle(.bordered).tint(.white)
                        ShareLink(item: "Swift Carrom එකේ මාත් එක්ක සෙල්ලම් කරන්න! Room code: \(code)") {
                            Label("Share", systemImage: "square.and.arrow.up")
                        }
                        .buttonStyle(.borderedProminent).tint(Color(hex: 0x2E9B23))
                    }
                }
                Button("Cancel", action: onCancel).font(.headline).foregroundStyle(.white.opacity(0.8)).padding(.top, 4)
            }
            .padding(28)
            .frame(maxWidth: .infinity)
            .background(RoundedRectangle(cornerRadius: 28).fill(LinearGradient(colors: [Color(hex: 0x3A1A55), Color(hex: 0x1C0B2B)], startPoint: .top, endPoint: .bottom)))
            .overlay(RoundedRectangle(cornerRadius: 28).strokeBorder(Gold.gradient, lineWidth: 2))
            .padding(28)
        }
    }
}

struct GameOverCard: View {
    @ObservedObject var c: GameController
    let onExit: () -> Void
    var body: some View {
        let w = c.game.winner ?? 0
        let iWon = c.mode == .local || w == c.mySeat
        let winner = c.players[w]
        ZStack {
            Color.black.opacity(0.7).ignoresSafeArea()
            if iWon {
                RadialGradient(colors: [Gold.light.opacity(0.55), .clear], center: .center, startRadius: 0, endRadius: 300).ignoresSafeArea()
            }
            VStack(spacing: 16) {
                Text(c.mode == .local ? "WINNER" : (iWon ? "YOU WIN!" : "YOU LOSE"))
                    .font(.system(size: 44, weight: .black, design: .rounded))
                    .foregroundStyle(iWon ? AnyShapeStyle(Gold.gradient) : AnyShapeStyle(Color.white.opacity(0.85)))
                    .shadow(color: .black.opacity(0.5), radius: 3, y: 3)
                AvatarCard(emoji: winner.avatar, color: Profile.avatarColors[winner.color % Profile.avatarColors.count], level: winner.level, size: 110, glow: true)
                Text(winner.name).font(.title2.bold()).foregroundStyle(.white)
                if c.coinsWon > 0 {
                    HStack { CoinStack(size: 44); Text("+\(formatCoins(c.coinsWon))").font(.system(size: 32, weight: .heavy, design: .rounded)).foregroundStyle(Gold.light) }
                }
                Text("Points  \(c.game.points[0]) – \(c.game.points[1])").font(.subheadline).foregroundStyle(.white.opacity(0.7))
                GlossyButton(title: c.rematchRequested ? "Opponent එනකම්…" : "Rematch", icon: "arrow.clockwise") { c.requestRematch() }
                    .disabled(c.rematchRequested)
                GlossyButton(title: "Lobby", icon: "house.fill", colors: [Color(hex: 0x5B8CFF), Color(hex: 0x2A4FC9)], action: onExit)
            }
            .padding(26)
            .background(RoundedRectangle(cornerRadius: 30).fill(LinearGradient(colors: [Color(hex: c.arena.bgTop), Color(hex: c.arena.bgBottom)], startPoint: .top, endPoint: .bottom)))
            .overlay(RoundedRectangle(cornerRadius: 30).strokeBorder(Gold.gradient, lineWidth: 3))
            .padding(30)
        }
    }
}
