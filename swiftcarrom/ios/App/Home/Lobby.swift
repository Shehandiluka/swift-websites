import SwiftUI

@main
struct SwiftCarromApp: App {
    var body: some Scene {
        WindowGroup {
            RootView().preferredColorScheme(.dark)
        }
    }
}

/// Which match is on screen. A new id per match gives a fresh GameController.
struct Match: Identifiable {
    let id = UUID()
    let controller: GameController
}

enum Screen: String { case lobby, strikers, leaderboard, profile }

struct RootView: View {
    @StateObject private var online = OnlineClient()
    @StateObject private var profile = Profile.shared
    @State private var match: Match?
    @State private var screen: Screen = .lobby

    var body: some View {
        ZStack {
            if let m = match {
                GameView(controller: m.controller, online: online) { match = nil }
                    .id(m.id)
                    .transition(.move(edge: .trailing))
            } else {
                switch screen {
                case .lobby: LobbyView(profile: profile, screen: $screen) { start($0) }.transition(.opacity)
                case .strikers: StrikerShop(profile: profile) { screen = .lobby }.transition(.move(edge: .bottom))
                case .leaderboard: LeaderboardView(profile: profile) { screen = .lobby }.transition(.move(edge: .bottom))
                case .profile: ProfileEditor(profile: profile) { screen = .lobby }.transition(.move(edge: .bottom))
                }
            }
        }
        .animation(.easeInOut(duration: 0.3), value: match?.id)
        .animation(.easeInOut(duration: 0.3), value: screen)
        .onAppear(perform: runDemoArguments)
    }

    private func start(_ kind: LobbyView.Start) {
        profile.ensureName()
        let arena = Arena.find(profile.arena)
        switch kind {
        case .ranked:
            guard profile.coins >= arena.entry else { return }
            let c = GameController(mode: .online(ranked: true), arena: arena, online: online)
            online.quickMatch(name: profile.displayName, arena: arena.id)
            match = Match(controller: c)
        case .room(let code):
            let c = GameController(mode: .online(ranked: false), arena: arena, online: online)
            online.join(code: code, name: profile.displayName)
            match = Match(controller: c)
        case .bot(let level):
            match = Match(controller: GameController(mode: .bot(level), arena: arena))
        case .local:
            match = Match(controller: GameController(mode: .local, arena: arena))
        }
    }

    /// `-demo game|aim|lobby|strikers|leaderboard|profile` – used by CI to take screenshots.
    private func runDemoArguments() {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: "-demo"), i + 1 < args.count else { return }
        if profile.name.isEmpty { profile.name = "Shehan" }
        if let a = args.firstIndex(of: "-arena"), a + 1 < args.count { profile.arena = args[a + 1] }
        switch args[i + 1] {
        case "game", "aim":
            let c = GameController(mode: .bot(.normal), arena: Arena.find(profile.arena))
            c.demo(aim: args[i + 1] == "aim")
            match = Match(controller: c)
        case "strikers": screen = .strikers
        case "leaderboard": screen = .leaderboard
        case "profile": screen = .profile
        default: break
        }
    }
}

// MARK: - Lobby

struct LobbyView: View {
    enum Start { case ranked, room(String), bot(BotLevel), local }

    @ObservedObject var profile: Profile
    @Binding var screen: Screen
    var onStart: (Start) -> Void
    @AppStorage("botLevel") private var botLevel = BotLevel.normal.rawValue
    @State private var showJoin = false
    @State private var joinCode = ""
    @State private var showSettings = false
    @State private var notEnough = false

    private var arena: Arena { Arena.find(profile.arena) }

    var body: some View {
        ZStack {
            ArenaBackground(arena: arena).animation(.easeInOut, value: arena.id)
            VStack(spacing: 14) {
                topBar
                Text("SWIFT CARROM")
                    .font(.system(size: 30, weight: .black, design: .rounded))
                    .foregroundStyle(Gold.gradient)
                    .shadow(color: .black.opacity(0.5), radius: 3, y: 3)
                    .padding(.top, 2)

                TabView(selection: $profile.arena) {
                    ForEach(Arena.all) { a in
                        ArenaCard(arena: a, profile: profile).tag(a.id).padding(.horizontal, 26)
                    }
                }
                .tabViewStyle(.page(indexDisplayMode: .always))
                .frame(height: 330)

                GlossyButton(title: "PLAY ONLINE", icon: "globe.asia.australia.fill") {
                    if profile.coins >= arena.entry { onStart(.ranked) } else { notEnough = true }
                }
                .padding(.horizontal, 40)

                HStack(spacing: 12) {
                    ModeTile(title: "Friends", icon: "person.2.fill", color: 0x8E44EC) { onStart(.room(OnlineClient.makeCode())) }
                    ModeTile(title: "Join Code", icon: "number", color: 0x14A38B) { showJoin = true }
                    ModeTile(title: "Computer", icon: "cpu.fill", color: 0xE3802B) { onStart(.bot(BotLevel(rawValue: botLevel) ?? .normal)) }
                    ModeTile(title: "2 Players", icon: "iphone", color: 0xC0392B) { onStart(.local) }
                }
                .padding(.horizontal, 16)

                Picker("Computer level", selection: $botLevel) {
                    ForEach(BotLevel.allCases) { Text("Bot: " + $0.title).tag($0.rawValue) }
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, 30)

                Spacer(minLength: 0)
                bottomBar
            }
        }
        .alert("Room code", isPresented: $showJoin) {
            TextField("ABC123", text: $joinCode).textInputAutocapitalization(.characters).autocorrectionDisabled()
            Button("Join") {
                let code = joinCode.uppercased().filter { $0.isLetter || $0.isNumber }
                if code.count >= 4 { onStart(.room(code)) }
                joinCode = ""
            }
            Button("Cancel", role: .cancel) {}
        } message: { Text("යාළුවා දුන්න code එක දාන්න") }
        .alert("Coins මදි", isPresented: $notEnough) {
            Button("OK", role: .cancel) {}
        } message: { Text("\(arena.name) එකට \(formatCoins(arena.entry)) coins ඕන. Computer එක්ක දිනලා coins ගන්න, නැත්නම් අඩු table එකක් තෝරන්න.") }
        .sheet(isPresented: $showSettings) { SettingsView() }
    }

    private var topBar: some View {
        HStack(spacing: 10) {
            Button { screen = .profile } label: {
                HStack(spacing: 10) {
                    AvatarCard(emoji: profile.avatar, color: Profile.avatarColors[profile.avatarColor % Profile.avatarColors.count], level: profile.level, size: 52)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(profile.displayName).font(.system(size: 16, weight: .bold, design: .rounded)).foregroundStyle(.white).lineLimit(1).fixedSize()
                        ZStack(alignment: .leading) {
                            Capsule().fill(.black.opacity(0.4)).frame(width: 86, height: 8)
                            Capsule().fill(Color(hex: 0x7CFF6B)).frame(width: 86 * profile.levelProgress, height: 8)
                        }
                        Text(profile.title).font(.caption2.bold()).foregroundStyle(Gold.light).fixedSize()
                    }
                }
            }
            .buttonStyle(.plain)
            Spacer()
            HStack(spacing: 6) {
                CoinStack(size: 30)
                Text(formatCoins(profile.coins)).font(.system(size: 17, weight: .heavy, design: .rounded)).foregroundStyle(.white)
            }
            .padding(.leading, 4).padding(.trailing, 14).padding(.vertical, 4)
            .background(Capsule().fill(.black.opacity(0.35)))
            .overlay(Capsule().strokeBorder(Gold.mid.opacity(0.6), lineWidth: 1))
            Button { showSettings = true } label: {
                Image(systemName: "gearshape.fill").font(.title3).foregroundStyle(.white.opacity(0.85))
                    .frame(width: 40, height: 40).background(Circle().fill(.black.opacity(0.3)))
            }
        }
        .padding(.horizontal, 16).padding(.top, 8)
    }

    private var bottomBar: some View {
        HStack {
            NavTile(title: "Strikers", icon: "circle.hexagongrid.fill") { screen = .strikers }
            NavTile(title: "Leaderboard", icon: "trophy.fill") { screen = .leaderboard }
            NavTile(title: "Profile", icon: "person.crop.circle.fill") { screen = .profile }
        }
        .padding(.horizontal, 16).padding(.vertical, 10)
        .background(RoundedRectangle(cornerRadius: 26).fill(.black.opacity(0.35)))
        .padding(.horizontal, 14).padding(.bottom, 6)
    }
}

struct ArenaCard: View {
    let arena: Arena
    @ObservedObject var profile: Profile
    var body: some View {
        let locked = profile.coins < arena.entry
        VStack(spacing: 10) {
            MiniBoard(arena: arena).frame(width: 170, height: 170)
            Text(arena.name.uppercased()).font(.system(size: 24, weight: .black, design: .rounded)).foregroundStyle(.white)
                .shadow(color: .black.opacity(0.5), radius: 2, y: 2)
            Text(arena.place).font(.caption.bold()).foregroundStyle(.white.opacity(0.7))
            HStack(spacing: 18) {
                stake("ENTRY", arena.entry)
                stake("PRIZE", arena.prize)
            }
        }
        .padding(.vertical, 16).frame(maxWidth: .infinity)
        .background(
            RoundedRectangle(cornerRadius: 28)
                .fill(LinearGradient(colors: [Color(hex: arena.glow).opacity(0.55), Color(hex: arena.bgBottom).opacity(0.9)], startPoint: .top, endPoint: .bottom))
        )
        .overlay(RoundedRectangle(cornerRadius: 28).strokeBorder(Gold.gradient, lineWidth: 2.5))
        .overlay(alignment: .topTrailing) {
            if locked {
                Image(systemName: "lock.fill").font(.headline).foregroundStyle(.white).padding(10).background(Circle().fill(.black.opacity(0.5))).padding(12)
            }
        }
        .padding(.bottom, 26)
    }
    private func stake(_ label: String, _ v: Int) -> some View {
        VStack(spacing: 2) {
            Text(label).font(.caption2.bold()).foregroundStyle(.white.opacity(0.6))
            HStack(spacing: 4) { CoinStack(size: 22); Text(formatCoins(v)).font(.system(size: 18, weight: .heavy, design: .rounded)).foregroundStyle(.white) }
        }
        .padding(.horizontal, 14).padding(.vertical, 6)
        .background(Capsule().fill(.black.opacity(0.35)))
    }
}

struct MiniBoard: View {
    let arena: Arena
    var body: some View {
        Canvas { ctx, size in
            let r = CGRect(origin: .zero, size: size)
            let fw = size.width * 0.05
            ctx.fill(Path(roundedRect: r, cornerRadius: fw * 2), with: .color(Color(hex: arena.rail)))
            let capS = fw * 3.6
            for (x, y) in [(r.minX, r.minY), (r.maxX - capS, r.minY), (r.minX, r.maxY - capS), (r.maxX - capS, r.maxY - capS)] {
                ctx.fill(Path(roundedRect: CGRect(x: x, y: y, width: capS, height: capS), cornerRadius: fw * 1.5),
                         with: .linearGradient(Gradient(colors: [Gold.light, Gold.dark]), startPoint: CGPoint(x: x, y: y), endPoint: CGPoint(x: x + capS, y: y + capS)))
            }
            let inner = r.insetBy(dx: fw, dy: fw)
            ctx.fill(Path(inner), with: .linearGradient(Gradient(colors: arena.wood.map { Color(hex: $0) }), startPoint: inner.origin, endPoint: CGPoint(x: inner.maxX, y: inner.maxY)))
            let pr = inner.width * 0.06
            for p in [CGPoint(x: inner.minX + pr * 1.1, y: inner.minY + pr * 1.1), CGPoint(x: inner.maxX - pr * 1.1, y: inner.minY + pr * 1.1),
                      CGPoint(x: inner.minX + pr * 1.1, y: inner.maxY - pr * 1.1), CGPoint(x: inner.maxX - pr * 1.1, y: inner.maxY - pr * 1.1)] {
                ctx.fill(Path(ellipseIn: CGRect(x: p.x - pr, y: p.y - pr, width: pr * 2, height: pr * 2)), with: .color(.black))
            }
            let line = Color(hex: arena.line), acc = Color(hex: arena.accent)
            let a = inner.width * 0.2, d = inner.width * 0.14, h = inner.width * 0.045
            let lanes = [CGRect(x: inner.minX + a, y: inner.maxY - d - h, width: inner.width - 2 * a, height: h),
                         CGRect(x: inner.minX + a, y: inner.minY + d, width: inner.width - 2 * a, height: h),
                         CGRect(x: inner.minX + d, y: inner.minY + a, width: h, height: inner.height - 2 * a),
                         CGRect(x: inner.maxX - d - h, y: inner.minY + a, width: h, height: inner.height - 2 * a)]
            for lane in lanes {
                ctx.stroke(Path(roundedRect: lane, cornerRadius: h / 2), with: .color(line), lineWidth: 1)
                let ends = lane.width > lane.height ? [CGPoint(x: lane.minX + h / 2, y: lane.midY), CGPoint(x: lane.maxX - h / 2, y: lane.midY)]
                                                    : [CGPoint(x: lane.midX, y: lane.minY + h / 2), CGPoint(x: lane.midX, y: lane.maxY - h / 2)]
                for e in ends { ctx.fill(Path(ellipseIn: CGRect(x: e.x - h / 2, y: e.y - h / 2, width: h, height: h)), with: .color(acc)) }
            }
            let c = CGPoint(x: r.midX, y: r.midY)
            ctx.stroke(Path(ellipseIn: CGRect(x: c.x - inner.width * 0.12, y: c.y - inner.width * 0.12, width: inner.width * 0.24, height: inner.width * 0.24)), with: .color(line), lineWidth: 1)
            let cr = inner.width * 0.028
            func coin(_ p: CGPoint, _ col: UInt32) { ctx.fill(Path(ellipseIn: CGRect(x: p.x - cr, y: p.y - cr, width: cr * 2, height: cr * 2)), with: .color(Color(hex: col))) }
            coin(c, 0xD7261B)
            for k in 0..<6 {
                let an = Double(k) * .pi / 3 + .pi / 6
                coin(CGPoint(x: c.x + CGFloat(cos(an)) * cr * 2.05, y: c.y + CGFloat(sin(an)) * cr * 2.05), k % 2 == 0 ? 0xFFF8E8 : 0x1A1A1A)
                coin(CGPoint(x: c.x + CGFloat(cos(an)) * cr * 4.1, y: c.y + CGFloat(sin(an)) * cr * 4.1), k % 2 == 0 ? 0xFFF8E8 : 0x1A1A1A)
                let an2 = Double(k) * .pi / 3
                coin(CGPoint(x: c.x + CGFloat(cos(an2)) * cr * 3.55, y: c.y + CGFloat(sin(an2)) * cr * 3.55), k % 2 == 0 ? 0x1A1A1A : 0xFFF8E8)
            }
        }
        .shadow(color: .black.opacity(0.5), radius: 12, y: 8)
    }
}

struct ModeTile: View {
    let title: String
    let icon: String
    let color: UInt32
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            VStack(spacing: 6) {
                Image(systemName: icon).font(.system(size: 22, weight: .bold)).foregroundStyle(.white)
                    .frame(width: 52, height: 52)
                    .background(
                        ZStack {
                            RoundedRectangle(cornerRadius: 16).fill(LinearGradient(colors: [Color(hex: color).opacity(0.95), Color(hex: color).opacity(0.65)], startPoint: .top, endPoint: .bottom))
                            RoundedRectangle(cornerRadius: 16).fill(LinearGradient(colors: [.white.opacity(0.3), .clear], startPoint: .top, endPoint: .center)).padding(2)
                        }
                    )
                    .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(.white.opacity(0.3), lineWidth: 1))
                    .shadow(color: Color(hex: color).opacity(0.6), radius: 6, y: 3)
                Text(title).font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white).lineLimit(1)
            }
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(.plain)
    }
}

struct NavTile: View {
    let title: String
    let icon: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            VStack(spacing: 4) {
                Image(systemName: icon).font(.system(size: 24)).foregroundStyle(Gold.gradient)
                Text(title).font(.system(size: 12, weight: .semibold, design: .rounded)).foregroundStyle(.white.opacity(0.9))
            }
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(.plain)
    }
}

/// Header used by the shop / leaderboard / profile pages.
struct PageHeader: View {
    let title: String
    let onClose: () -> Void
    var body: some View {
        ZStack {
            Text(title).font(.system(size: 30, weight: .black, design: .rounded)).foregroundStyle(.white)
                .shadow(color: .black.opacity(0.5), radius: 2, y: 2)
            HStack {
                Spacer()
                Button(action: onClose) {
                    Image(systemName: "xmark").font(.headline.bold()).foregroundStyle(.white)
                        .frame(width: 42, height: 42).background(Circle().fill(.black.opacity(0.35)))
                }
            }
        }
        .padding(.horizontal, 18).padding(.top, 8)
    }
}

// MARK: - Striker shop

struct StrikerShop: View {
    @ObservedObject var profile: Profile
    let onClose: () -> Void
    @State private var confirm: StrikerSkin?
    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0x3A1D6E), Color(hex: 0x150A2E)], startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            RadialGradient(colors: [Color(hex: 0xB065E0).opacity(0.5), .clear], center: .center, startRadius: 0, endRadius: 360).ignoresSafeArea()
            VStack(spacing: 10) {
                PageHeader(title: "Strikers", onClose: onClose)
                HStack { CoinStack(size: 28); Text(formatCoins(profile.coins)).font(.headline.bold()).foregroundStyle(.white) }
                ScrollView {
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 18) {
                        ForEach(StrikerSkin.all) { s in
                            SkinCell(skin: s, owned: profile.owned.contains(s.id), selected: profile.striker == s.id) {
                                if profile.owned.contains(s.id) { profile.striker = s.id } else { confirm = s }
                            }
                        }
                    }
                    .padding(18)
                }
            }
        }
        .alert(item: $confirm) { s in
            if profile.coins >= s.price {
                return Alert(title: Text("\(s.name) ගන්නද?"), message: Text("\(formatCoins(s.price)) coins"),
                             primaryButton: .default(Text("ගන්න")) {
                                 profile.coins -= s.price
                                 profile.owned.append(s.id)
                                 profile.striker = s.id
                             }, secondaryButton: .cancel())
            }
            return Alert(title: Text("Coins මදි"), message: Text("\(s.name) එකට \(formatCoins(s.price)) coins ඕන."), dismissButton: .default(Text("OK")))
        }
    }
}

struct SkinCell: View {
    let skin: StrikerSkin
    let owned: Bool
    let selected: Bool
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            VStack(spacing: 6) {
                StrikerIcon(skin: skin.id, size: 86)
                    .overlay(Circle().strokeBorder(selected ? Gold.light : .clear, lineWidth: 4).padding(-6))
                    .shadow(color: selected ? Gold.light.opacity(0.8) : .clear, radius: 10)
                    .opacity(owned ? 1 : 0.8)
                Text(skin.name).font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white)
                if selected {
                    Text("IN USE").font(.caption2.bold()).foregroundStyle(Color(hex: 0x7CFF6B))
                } else if owned {
                    Text("USE").font(.caption2.bold()).foregroundStyle(.white.opacity(0.7))
                } else {
                    HStack(spacing: 3) { CoinStack(size: 16); Text(formatCoins(skin.price)).font(.caption.bold()).foregroundStyle(Gold.light) }
                }
            }
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Leaderboard

struct LeaderboardView: View {
    @ObservedObject var profile: Profile
    let onClose: () -> Void
    @State private var rows: [LeaderRow] = []
    @State private var loading = true
    @State private var failed = false

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0x4A2010), Color(hex: 0x220C05)], startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            VStack(spacing: 10) {
                PageHeader(title: "Leaderboard", onClose: onClose)
                if loading {
                    Spacer(); ProgressView().tint(.white); Spacer()
                } else if failed && rows.isEmpty {
                    Spacer()
                    Text("Leaderboard එක load වුණේ නැහැ").foregroundStyle(.white.opacity(0.8))
                    Button("නැවත") { Task { await load() } }.buttonStyle(.borderedProminent)
                    Spacer()
                } else {
                    ScrollView {
                        LazyVStack(spacing: 10) {
                            ForEach(Array(rows.enumerated()), id: \.element.id) { i, r in
                                LeaderRowView(rank: i + 1, row: r, me: r.pid == OnlineClient.pid)
                            }
                        }
                        .padding(.horizontal, 14).padding(.bottom, 20)
                    }
                }
            }
        }
        .task { await load() }
    }

    private func load() async {
        loading = true
        let demo = ProcessInfo.processInfo.arguments.contains("-demo")
        if !demo {
            Leaderboard.report(profile)
            try? await Task.sleep(nanoseconds: 400_000_000)
            do { rows = try await Leaderboard.fetch(); failed = false } catch { failed = true }
        } else {
            rows = LeaderboardView.sample
        }
        loading = false
    }

    static let sample: [LeaderRow] = [
        LeaderRow(pid: "1", name: "Kasun", avatar: "🦁", color: 0, level: 34, coins: 3_600_000, wins: 820),
        LeaderRow(pid: "2", name: "Nimali", avatar: "🦊", color: 7, level: 28, coins: 2_200_000, wins: 640),
        LeaderRow(pid: "3", name: "Ruwan", avatar: "🐯", color: 1, level: 21, coins: 1_900_000, wins: 510),
        LeaderRow(pid: "4", name: "Dilini", avatar: "🐼", color: 3, level: 18, coins: 1_800_000, wins: 470),
        LeaderRow(pid: "5", name: "Shehan", avatar: "😎", color: 2, level: 20, coins: 700_000, wins: 300),
        LeaderRow(pid: "6", name: "Tharindu", avatar: "🦅", color: 4, level: 16, coins: 500_000, wins: 220),
        LeaderRow(pid: "7", name: "Ishara", avatar: "🐲", color: 5, level: 13, coins: 120_000, wins: 90),
    ]
}

struct LeaderRowView: View {
    let rank: Int
    let row: LeaderRow
    let me: Bool
    var body: some View {
        HStack(spacing: 12) {
            if rank <= 3 {
                ZStack {
                    StarShape(points: 12).fill(LinearGradient(colors: medal, startPoint: .top, endPoint: .bottom))
                    Circle().fill(.white.opacity(0.25)).padding(10)
                    Text("\(rank)").font(.system(size: 22, weight: .black, design: .rounded)).foregroundStyle(Color(hex: 0x4A2A00))
                }
                .frame(width: 50, height: 50)
            } else {
                Text("\(rank)").font(.system(size: 20, weight: .heavy, design: .rounded)).foregroundStyle(.white)
                    .frame(width: 50, height: 36).background(RoundedRectangle(cornerRadius: 8).fill(.black.opacity(0.35)))
            }
            AvatarCard(emoji: row.avatar, color: Profile.avatarColors[row.color % Profile.avatarColors.count], level: row.level, size: 50)
            VStack(alignment: .leading, spacing: 3) {
                Text(row.name).font(.system(size: 18, weight: .bold, design: .rounded)).foregroundStyle(.white).lineLimit(1)
                Text(Profile.title(level: row.level)).font(.system(size: 14, weight: .semibold, design: .rounded)).foregroundStyle(Gold.light)
            }
            Spacer()
            VStack(spacing: 2) {
                CoinStack(size: 30)
                Text(formatCoins(row.coins)).font(.caption.bold()).foregroundStyle(.white)
            }
        }
        .padding(10)
        .background(
            RoundedRectangle(cornerRadius: 14)
                .fill(LinearGradient(colors: me ? [Color(hex: 0x3FA866), Color(hex: 0x1E6E3C)] : [Color(hex: 0xB0683A), Color(hex: 0x7E4320)], startPoint: .top, endPoint: .bottom))
        )
        .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(.black.opacity(0.3), lineWidth: 1))
        .shadow(color: .black.opacity(0.4), radius: 3, y: 3)
    }
    private var medal: [Color] {
        switch rank {
        case 1: return [Gold.light, Gold.mid, Gold.dark]
        case 2: return [Color(hex: 0xF2F2F2), Color(hex: 0x9EA3AA)]
        default: return [Color(hex: 0xF0A774), Color(hex: 0xA8572A)]
        }
    }
}

// MARK: - Profile

struct ProfileEditor: View {
    @ObservedObject var profile: Profile
    let onClose: () -> Void
    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0x1C2F6E), Color(hex: 0x0E1A44)], startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            ScrollView {
                VStack(spacing: 18) {
                    PageHeader(title: "Profile", onClose: onClose)
                    AvatarCard(emoji: profile.avatar, color: Profile.avatarColors[profile.avatarColor % Profile.avatarColors.count], level: profile.level, size: 120, glow: true)
                    TextField("ඔබේ නම", text: $profile.name)
                        .font(.title3.bold()).multilineTextAlignment(.center)
                        .padding(12).background(RoundedRectangle(cornerRadius: 14).fill(.black.opacity(0.3)))
                        .padding(.horizontal, 40)
                    HStack(spacing: 22) {
                        stat("Level", "\(profile.level)")
                        stat("Wins", "\(profile.wins)")
                        stat("Games", "\(profile.games)")
                        stat("Rank", profile.title)
                    }
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 8), spacing: 10) {
                        ForEach(Profile.avatars, id: \.self) { a in
                            Button { profile.avatar = a } label: {
                                Text(a).font(.system(size: 28))
                                    .frame(width: 40, height: 40)
                                    .background(RoundedRectangle(cornerRadius: 10).fill(profile.avatar == a ? Gold.mid.opacity(0.6) : .white.opacity(0.08)))
                            }
                        }
                    }
                    .padding(.horizontal, 16)
                    HStack(spacing: 10) {
                        ForEach(Profile.avatarColors.indices, id: \.self) { i in
                            Button { profile.avatarColor = i } label: {
                                Circle().fill(Color(hex: Profile.avatarColors[i])).frame(width: 32, height: 32)
                                    .overlay(Circle().strokeBorder(.white, lineWidth: profile.avatarColor == i ? 3 : 0))
                            }
                        }
                    }
                }
                .padding(.bottom, 30)
            }
        }
    }
    private func stat(_ t: String, _ v: String) -> some View {
        VStack(spacing: 2) {
            Text(v).font(.system(size: 20, weight: .heavy, design: .rounded)).foregroundStyle(.white)
            Text(t).font(.caption).foregroundStyle(.white.opacity(0.6))
        }
    }
}

struct SettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var sound = SoundFX.shared.enabled
    @State private var haptics = SoundFX.shared.haptics
    @State private var server = OnlineClient.server
    var body: some View {
        NavigationStack {
            Form {
                Toggle("Sound", isOn: $sound)
                Toggle("Vibration", isOn: $haptics)
                Section("Online server") {
                    TextField("wss://…", text: $server).autocorrectionDisabled().textInputAutocapitalization(.never).font(.caption.monospaced())
                    Button("Default එකට") { server = OnlineClient.defaultServer }
                }
                Section("සෙල්ලම් කරන හැටි") {
                    Text("Tray එකෙන් striker එක තියන්න. Striker එක අල්ලලා පස්සට අදින්න – අදින තරමට වේගය වැඩියි. අතහැරියම ගහනවා.")
                    Text("ඔබේ කෑල්ලක් දැම්මොත් ආයෙත් ඔබේ turn. Queen (රතු) දැම්මාම ඊළඟට ඔබේ කෑල්ලක් දාලා cover කරන්න ඕන. Striker එක වැටුණොත් foul.")
                }
                Section {
                    Text("Swift Carrom \(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "") · Swift Labs")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Settings")
            .toolbar {
                Button("Done") {
                    SoundFX.shared.enabled = sound
                    SoundFX.shared.haptics = haptics
                    OnlineClient.server = server.trimmingCharacters(in: .whitespaces)
                    dismiss()
                }
            }
        }
    }
}
