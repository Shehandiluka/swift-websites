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

struct RootView: View {
    @StateObject private var online = OnlineClient()
    @State private var match: Match?

    var body: some View {
        ZStack {
            if let m = match {
                GameView(controller: m.controller, online: online) { match = nil }
                    .id(m.id)
                    .transition(.move(edge: .trailing))
            } else {
                HomeView(online: online) { mode in start(mode) }
                    .transition(.move(edge: .leading))
            }
        }
        .animation(.easeInOut(duration: 0.3), value: match?.id)
    }

    private func start(_ kind: HomeView.Start) {
        let name = UserDefaults.standard.string(forKey: "name") ?? "Player"
        switch kind {
        case .bot(let level):
            match = Match(controller: GameController(mode: .bot(level), playerName: name))
        case .local:
            match = Match(controller: GameController(mode: .local, playerName: name))
        case .quick:
            let c = GameController(mode: .online, playerName: name, online: online)
            online.quickMatch(name: name)
            match = Match(controller: c)
        case .room(let code):
            let c = GameController(mode: .online, playerName: name, online: online)
            online.join(code: code, name: name)
            match = Match(controller: c)
        }
    }
}

struct HomeView: View {
    enum Start { case bot(BotLevel), local, quick, room(String) }

    @ObservedObject var online: OnlineClient
    var onStart: (Start) -> Void
    @AppStorage("name") private var name = ""
    @AppStorage("botLevel") private var botLevel = BotLevel.normal.rawValue
    @State private var showJoin = false
    @State private var joinCode = ""
    @State private var showSettings = false

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0x0E1220), Color(hex: 0x23305E)], startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            ScrollView {
                VStack(spacing: 18) {
                    HStack {
                        Spacer()
                        Button { showSettings = true } label: {
                            Image(systemName: "gearshape.fill").font(.title3).foregroundStyle(.white.opacity(0.7))
                        }
                    }
                    BoardLogo().frame(width: 150, height: 150).padding(.top, 4)
                    VStack(spacing: 2) {
                        Text("Swift Carrom").font(.system(size: 38, weight: .heavy, design: .rounded)).foregroundStyle(.white)
                        Text("by Swift Labs").font(.footnote).foregroundStyle(.white.opacity(0.5))
                    }

                    TextField("ඔබේ නම", text: $name)
                        .textInputAutocapitalization(.words)
                        .padding(14)
                        .background(.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 14))
                        .foregroundStyle(.white)

                    MenuButton(title: "Online Play", subtitle: "ලෝකයේ ඕනෑම කෙනෙක් එක්ක", icon: "globe.asia.australia.fill", color: 0x3B6CFF) {
                        go(.quick)
                    }
                    MenuButton(title: "යාළුවෙක් එක්ක", subtitle: "Room එකක් හදලා code එක යවන්න", icon: "person.2.fill", color: 0x8E44EC) {
                        go(.room(OnlineClient.makeCode()))
                    }
                    MenuButton(title: "Code එකකින් Join වෙන්න", subtitle: "යාළුවා දුන්න code එක", icon: "number", color: 0x14A38B) {
                        showJoin = true
                    }
                    MenuButton(title: "Computer එක්ක", subtitle: "Offline – \(BotLevel(rawValue: botLevel)?.title ?? "Normal")", icon: "cpu.fill", color: 0xE3802B) {
                        go(.bot(BotLevel(rawValue: botLevel) ?? .normal))
                    }
                    Picker("Level", selection: $botLevel) {
                        ForEach(BotLevel.allCases) { Text($0.title).tag($0.rawValue) }
                    }
                    .pickerStyle(.segmented)
                    MenuButton(title: "එකම phone එකේ දෙන්නා", subtitle: "Pass & Play", icon: "iphone", color: 0xC0392B) {
                        go(.local)
                    }
                    Text("Slider එකෙන් striker එක තියන්න. Striker එක අල්ලලා පස්සට අදින්න, අතහැරලා ගහන්න 🎯")
                        .font(.footnote).foregroundStyle(.white.opacity(0.5)).multilineTextAlignment(.center).padding(.top, 4)
                }
                .padding(22)
            }
        }
        .alert("Room code", isPresented: $showJoin) {
            TextField("ABC123", text: $joinCode).textInputAutocapitalization(.characters).autocorrectionDisabled()
            Button("Join") {
                let code = joinCode.uppercased().filter { $0.isLetter || $0.isNumber }
                if code.count >= 4 { go(.room(code)) }
                joinCode = ""
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("යාළුවා දුන්න code එක දාන්න")
        }
        .sheet(isPresented: $showSettings) { SettingsView() }
    }

    private func go(_ s: Start) {
        if name.trimmingCharacters(in: .whitespaces).isEmpty { name = "Player \(Int.random(in: 100...999))" }
        onStart(s)
    }
}

struct MenuButton: View {
    let title: String
    let subtitle: String
    let icon: String
    let color: UInt32
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 14) {
                Image(systemName: icon).font(.title2).foregroundStyle(.white)
                    .frame(width: 48, height: 48)
                    .background(Color(hex: color), in: RoundedRectangle(cornerRadius: 13))
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.headline).foregroundStyle(.white)
                    Text(subtitle).font(.caption).foregroundStyle(.white.opacity(0.6))
                }
                Spacer()
                Image(systemName: "chevron.right").foregroundStyle(.white.opacity(0.4))
            }
            .padding(12)
            .background(.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 18))
        }
        .buttonStyle(.plain)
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

/// Small rendered carrom board for the home screen.
struct BoardLogo: View {
    var body: some View {
        Canvas { ctx, size in
            let r = CGRect(origin: .zero, size: size)
            ctx.fill(Path(roundedRect: r, cornerRadius: size.width * 0.16), with: .color(Color(hex: 0x4A250E)))
            let inner = r.insetBy(dx: size.width * 0.09, dy: size.width * 0.09)
            ctx.fill(Path(roundedRect: inner, cornerRadius: 6), with: .linearGradient(Gradient(colors: [Color(hex: 0xF4DDB0), Color(hex: 0xE4BD84)]), startPoint: inner.origin, endPoint: CGPoint(x: inner.maxX, y: inner.maxY)))
            let pr = inner.width * 0.07
            for p in [CGPoint(x: inner.minX + pr * 1.1, y: inner.minY + pr * 1.1), CGPoint(x: inner.maxX - pr * 1.1, y: inner.minY + pr * 1.1),
                      CGPoint(x: inner.minX + pr * 1.1, y: inner.maxY - pr * 1.1), CGPoint(x: inner.maxX - pr * 1.1, y: inner.maxY - pr * 1.1)] {
                ctx.fill(Path(ellipseIn: CGRect(x: p.x - pr, y: p.y - pr, width: pr * 2, height: pr * 2)), with: .color(.black))
            }
            let c = CGPoint(x: r.midX, y: r.midY)
            let cr = inner.width * 0.055
            func coin(_ p: CGPoint, _ col: Color) {
                ctx.fill(Path(ellipseIn: CGRect(x: p.x - cr, y: p.y - cr, width: cr * 2, height: cr * 2)), with: .color(col))
            }
            coin(c, Color(hex: 0xD7261B))
            for k in 0..<6 {
                let a = Double(k) * .pi / 3 + .pi / 6
                coin(CGPoint(x: c.x + cos(a) * cr * 2.1, y: c.y + sin(a) * cr * 2.1), k % 2 == 0 ? Color(hex: 0xFFF8E8) : Color(hex: 0x1A1A1A))
            }
            for k in 0..<6 {
                let a = Double(k) * .pi / 3
                coin(CGPoint(x: c.x + cos(a) * cr * 3.7, y: c.y + sin(a) * cr * 3.7), k % 2 == 0 ? Color(hex: 0x1A1A1A) : Color(hex: 0xFFF8E8))
            }
            let sr = cr * 1.35
            let sp = CGPoint(x: c.x, y: inner.maxY - inner.height * 0.17)
            ctx.fill(Path(ellipseIn: CGRect(x: sp.x - sr, y: sp.y - sr, width: sr * 2, height: sr * 2)), with: .color(Color(hex: 0xDCE6FF)))
            ctx.stroke(Path(ellipseIn: CGRect(x: sp.x - sr, y: sp.y - sr, width: sr * 2, height: sr * 2)), with: .color(Color(hex: 0x2F5BD3)), lineWidth: 2)
        }
        .shadow(color: .black.opacity(0.5), radius: 14, y: 8)
    }
}
