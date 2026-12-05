import SwiftUI

/// A table/arena: colours of the room around the board, the lane accent, and the stakes.
struct Arena: Identifiable, Equatable {
    let id: String
    let name: String
    let place: String
    let entry: Int
    let bgTop: UInt32
    let bgBottom: UInt32
    let glow: UInt32
    let accent: UInt32      // lane end circles
    let line: UInt32        // board markings
    let rail: UInt32        // frame between the gold corners
    let wood: [UInt32]      // board surface gradient
    var prize: Int { entry * 2 }

    static let all: [Arena] = [
        Arena(id: "galle", name: "Galle Fort", place: "Practice table", entry: 100,
              bgTop: 0x1D5C5A, bgBottom: 0x113A3B, glow: 0x4FC2B8, accent: 0x59B27A, line: 0x6FB3A4, rail: 0x1E4E50,
              wood: [0xF3D9A8, 0xE9C58E, 0xF0D29C]),
        Arena(id: "kandy", name: "Kandy Lake", place: "Club table", entry: 500,
              bgTop: 0x1C2F6E, bgBottom: 0x0E1A44, glow: 0x3E6FE0, accent: 0xC2553D, line: 0x7A4A2A, rail: 0x22336A,
              wood: [0xC9955E, 0xB98450, 0xC38D57]),
        Arena(id: "colombo", name: "Colombo Arena", place: "City champions", entry: 2_500,
              bgTop: 0x4A1564, bgBottom: 0x2A0B3B, glow: 0x9C3FC4, accent: 0xF2B632, line: 0xA0643A, rail: 0x3E1554,
              wood: [0xD9A877, 0xC8935F, 0xD39E6A]),
        Arena(id: "sigiriya", name: "Sigiriya Rock", place: "Masters only", entry: 10_000,
              bgTop: 0x5A1A16, bgBottom: 0x2E0B09, glow: 0xC0452C, accent: 0xE8822E, line: 0x6B3A1E, rail: 0x4A1F14,
              wood: [0xC48A57, 0xB27748, 0xBD8251]),
    ]
    static func find(_ id: String?) -> Arena { all.first { $0.id == id } ?? all[0] }
}

/// Gold used for corners, buttons and highlights.
enum Gold {
    static let light = Color(hex: 0xFFE27A)
    static let mid = Color(hex: 0xF7B92C)
    static let dark = Color(hex: 0xC27C0E)
    static var gradient: LinearGradient { LinearGradient(colors: [light, mid, dark], startPoint: .top, endPoint: .bottom) }
}

/// The local player: coins, XP and cosmetics. Kept in UserDefaults.
@MainActor
final class Profile: ObservableObject {
    static let shared = Profile()
    private let d = UserDefaults.standard

    @Published var name: String { didSet { d.set(name, forKey: "name") } }
    @Published var avatar: String { didSet { d.set(avatar, forKey: "avatar") } }
    @Published var avatarColor: Int { didSet { d.set(avatarColor, forKey: "avatarColor") } }
    @Published var coins: Int { didSet { d.set(coins, forKey: "coins") } }
    @Published var xp: Int { didSet { d.set(xp, forKey: "xp") } }
    @Published var wins: Int { didSet { d.set(wins, forKey: "wins") } }
    @Published var games: Int { didSet { d.set(games, forKey: "games") } }
    @Published var striker: String { didSet { d.set(striker, forKey: "striker") } }
    @Published var owned: [String] { didSet { d.set(owned, forKey: "owned") } }
    @Published var arena: String { didSet { d.set(arena, forKey: "arena") } }

    static let avatars = ["😎", "🦁", "🐯", "🦊", "🐼", "🐵", "🦅", "🐲", "👑", "🔥", "⚡️", "🎯", "🐘", "🦈", "🤠", "🥷"]
    static let avatarColors: [UInt32] = [0x3B6CFF, 0xE3802B, 0x14A38B, 0x8E44EC, 0xC0392B, 0xD4A017, 0x2C3E50, 0xE84393]

    private init() {
        name = d.string(forKey: "name") ?? ""
        avatar = d.string(forKey: "avatar") ?? Profile.avatars.randomElement()!
        avatarColor = d.object(forKey: "avatarColor") as? Int ?? Int.random(in: 0..<Profile.avatarColors.count)
        coins = d.object(forKey: "coins") as? Int ?? 1_000
        xp = d.integer(forKey: "xp")
        wins = d.integer(forKey: "wins")
        games = d.integer(forKey: "games")
        striker = d.string(forKey: "striker") ?? "classic"
        owned = d.stringArray(forKey: "owned") ?? ["classic", "star"]
        arena = d.string(forKey: "arena") ?? "galle"
        // persist first-launch random choices (didSet doesn't run inside init)
        d.set(avatar, forKey: "avatar"); d.set(avatarColor, forKey: "avatarColor"); d.set(coins, forKey: "coins")
    }

    var displayName: String { name.trimmingCharacters(in: .whitespaces).isEmpty ? "Player" : name }
    var level: Int { Profile.level(xp: xp) }
    var levelProgress: Double {
        let a = Profile.xpFor(level: level), b = Profile.xpFor(level: level + 1)
        return Double(xp - a) / Double(max(1, b - a))
    }
    var title: String { Profile.title(level: level) }

    static func xpFor(level: Int) -> Int { 60 * (level - 1) * level }
    static func level(xp: Int) -> Int { var l = 1; while xpFor(level: l + 1) <= xp { l += 1 }; return l }
    static func title(level: Int) -> String {
        switch level {
        case ..<4: return "Beginner"
        case 4..<8: return "Skilled"
        case 8..<14: return "Professional"
        case 14..<22: return "Veteran"
        case 22..<32: return "King"
        default: return "Legend"
        }
    }

    func ensureName() { if name.trimmingCharacters(in: .whitespaces).isEmpty { name = "Player\(Int.random(in: 100...999))" } }

    /// Records a finished game and returns the coins won.
    @discardableResult
    func finish(won: Bool, prize: Int) -> Int {
        games += 1
        xp += won ? 40 : 12
        if won { wins += 1; coins += prize }
        Leaderboard.report(self)
        return won ? prize : 0
    }
}

/// Small avatar card used in the HUD, lobby and leaderboard: rounded square, gold frame, level star.
struct AvatarCard: View {
    let emoji: String
    let color: UInt32
    var level: Int? = nil
    var size: CGFloat = 64
    var progress: Double? = nil      // turn timer around the frame
    var glow = false

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: size * 0.2)
                .fill(LinearGradient(colors: [Color(hex: color).opacity(0.95), Color(hex: color).opacity(0.55)], startPoint: .topLeading, endPoint: .bottomTrailing))
            Text(emoji).font(.system(size: size * 0.55))
            RoundedRectangle(cornerRadius: size * 0.2)
                .strokeBorder(Gold.gradient, lineWidth: size * 0.06)
            if let p = progress {
                RoundedRectangle(cornerRadius: size * 0.2)
                    .trim(from: 0, to: max(0, min(1, p)))
                    .stroke(p > 0.3 ? Color(hex: 0x7CFF6B) : Color(hex: 0xFF4D4D), style: StrokeStyle(lineWidth: size * 0.08, lineCap: .round))
                    .padding(-size * 0.02)
            }
        }
        .frame(width: size, height: size)
        .shadow(color: glow ? Gold.light.opacity(0.8) : .black.opacity(0.4), radius: glow ? 10 : 4, y: glow ? 0 : 3)
        .overlay(alignment: .topLeading) {
            if let level {
                LevelStar(level: level, size: size * 0.42).offset(x: -size * 0.16, y: -size * 0.16)
            }
        }
    }
}

struct LevelStar: View {
    let level: Int
    let size: CGFloat
    var body: some View {
        ZStack {
            StarShape().fill(Gold.gradient)
            StarShape().stroke(Gold.dark, lineWidth: 1)
            Text("\(level)").font(.system(size: size * 0.36, weight: .heavy, design: .rounded)).foregroundStyle(Color(hex: 0x5A3A00))
        }
        .frame(width: size, height: size)
        .shadow(color: .black.opacity(0.35), radius: 2, y: 1)
    }
}

struct StarShape: Shape {
    var points = 5
    func path(in r: CGRect) -> Path {
        var p = Path()
        let c = CGPoint(x: r.midX, y: r.midY)
        let R = min(r.width, r.height) / 2, rr = R * 0.5
        for i in 0..<(points * 2) {
            let a = Double(i) * .pi / Double(points) - .pi / 2
            let rad = i % 2 == 0 ? R : rr
            let pt = CGPoint(x: c.x + CGFloat(cos(a)) * rad, y: c.y + CGFloat(sin(a)) * rad)
            if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
        }
        p.closeSubpath()
        return p
    }
}

/// Stack of gold coins (pot / wallet icon) drawn with shapes.
struct CoinStack: View {
    var size: CGFloat = 60
    var body: some View {
        ZStack {
            ForEach(0..<4) { i in
                Ellipse().fill(Gold.gradient).overlay(Ellipse().stroke(Gold.dark, lineWidth: 1))
                    .frame(width: size * 0.62, height: size * 0.22)
                    .offset(x: -size * 0.12, y: size * 0.22 - CGFloat(i) * size * 0.11)
            }
            Circle().fill(Gold.gradient).overlay(Circle().stroke(Gold.dark, lineWidth: 1.5))
                .overlay(Image(systemName: "crown.fill").font(.system(size: size * 0.2)).foregroundStyle(Gold.dark))
                .frame(width: size * 0.5, height: size * 0.5)
                .offset(x: size * 0.18, y: size * 0.1)
        }
        .frame(width: size, height: size)
        .shadow(color: Gold.mid.opacity(0.5), radius: 10)
    }
}

/// Round glossy gold button (chat / menu) like a game HUD.
struct GoldRoundButton: View {
    let icon: String
    var size: CGFloat = 58
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            ZStack {
                Circle().fill(Gold.light.opacity(0.18)).frame(width: size * 1.22, height: size * 1.22)
                Circle().fill(Gold.gradient)
                Circle().stroke(Color.white.opacity(0.6), lineWidth: 2).padding(3)
                Image(systemName: icon).font(.system(size: size * 0.38, weight: .bold)).foregroundStyle(Color(hex: 0x7A4300))
            }
            .frame(width: size, height: size)
            .shadow(color: Gold.mid.opacity(0.7), radius: 10)
        }
        .buttonStyle(.plain)
    }
}

/// Big glossy pill button.
struct GlossyButton: View {
    let title: String
    var icon: String? = nil
    var colors: [Color] = [Color(hex: 0x6FD34B), Color(hex: 0x2E9B23)]
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                if let icon { Image(systemName: icon) }
                Text(title)
            }
            .font(.system(size: 19, weight: .heavy, design: .rounded))
            .foregroundStyle(.white)
            .shadow(color: .black.opacity(0.35), radius: 1, y: 1)
            .frame(maxWidth: .infinity).padding(.vertical, 14)
            .background(
                ZStack {
                    Capsule().fill(LinearGradient(colors: colors, startPoint: .top, endPoint: .bottom))
                    Capsule().fill(LinearGradient(colors: [.white.opacity(0.35), .clear], startPoint: .top, endPoint: .center)).padding(3)
                }
            )
            .overlay(Capsule().stroke(.black.opacity(0.25), lineWidth: 1))
            .shadow(color: colors.last!.opacity(0.6), radius: 8, y: 4)
        }
        .buttonStyle(.plain)
    }
}

/// Theme backdrop: vertical gradient with a soft glow behind the board.
struct ArenaBackground: View {
    let arena: Arena
    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: arena.bgTop), Color(hex: arena.bgBottom)], startPoint: .top, endPoint: .bottom)
            RadialGradient(colors: [Color(hex: arena.glow).opacity(0.75), .clear], center: UnitPoint(x: 0.5, y: 0.36), startRadius: 0, endRadius: 330)
        }
        .ignoresSafeArea()
    }
}

func formatCoins(_ n: Int) -> String {
    if n >= 1_000_000 { return String(format: "%.2fM", Double(n) / 1_000_000) }
    if n >= 10_000 { return String(format: "%.1fK", Double(n) / 1_000) }
    let f = NumberFormatter(); f.numberStyle = .decimal; f.groupingSeparator = " "
    return f.string(from: NSNumber(value: n)) ?? "\(n)"
}
