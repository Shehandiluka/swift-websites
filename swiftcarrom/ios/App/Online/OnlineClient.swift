import Foundation

/// WebSocket connection to the Swift Carrom relay (Cloudflare Worker + Durable Objects).
@MainActor
final class OnlineClient: ObservableObject {
    nonisolated static let defaultServer = "wss://swiftcarrom.shehandsandeep.workers.dev"

    enum Status: Equatable {
        case idle
        case searching            // quick match: waiting in the lobby
        case waiting(code: String) // in a room, friend not here yet
        case connected            // both seated
        case reconnecting
        case failed(String)
    }

    @Published var status: Status = .idle
    @Published var roomCode: String?
    var onMessage: (@MainActor ([String: Any]) -> Void)?

    nonisolated static var server: String {
        get { UserDefaults.standard.string(forKey: "server") ?? defaultServer }
        set { UserDefaults.standard.set(newValue, forKey: "server") }
    }
    nonisolated static var pid: String {
        if let p = UserDefaults.standard.string(forKey: "pid") { return p }
        let p = UUID().uuidString
        UserDefaults.standard.set(p, forKey: "pid")
        return p
    }

    private var task: URLSessionWebSocketTask?
    private var lobbyTask: URLSessionWebSocketTask?
    private var name = "Player"
    private(set) var arena = "galle"
    private var pingTimer: Timer?
    private var wantConnected = false
    private var retries = 0
    private let session = URLSession(configuration: .default)

    static func makeCode() -> String {
        let a = Array("ABCDEFGHJKLMNPQRSTUVWXYZ23456789")
        return String((0..<6).map { _ in a.randomElement()! })
    }

    private func url(_ path: String) -> URL? {
        var c = URLComponents(string: OnlineClient.server + path)
        let me = Profile.shared
        c?.queryItems = [URLQueryItem(name: "pid", value: OnlineClient.pid), URLQueryItem(name: "name", value: name),
                         URLQueryItem(name: "avatar", value: me.avatar), URLQueryItem(name: "color", value: String(me.avatarColor)),
                         URLQueryItem(name: "level", value: String(me.level)), URLQueryItem(name: "skin", value: me.striker),
                         URLQueryItem(name: "arena", value: arena)]
        return c?.url
    }

    // MARK: quick match

    func quickMatch(name: String, arena: String) {
        disconnect()
        self.name = name
        self.arena = arena
        status = .searching
        guard let u = url("/v1/quick") else { status = .failed("Server URL වැරදියි"); return }
        let t = session.webSocketTask(with: u)
        lobbyTask = t
        t.resume()
        receiveLobby(t)
        startPing()
    }

    private func receiveLobby(_ t: URLSessionWebSocketTask) {
        t.receive { [weak self] result in
            Task { @MainActor in
                guard let self, self.lobbyTask === t else { return }
                switch result {
                case .success(let m):
                    if let d = Self.decode(m), let type = d["t"] as? String {
                        if type == "matched", let room = d["room"] as? String {
                            self.lobbyTask = nil
                            t.cancel(with: .normalClosure, reason: nil)
                            self.join(code: room, name: self.name)
                            return
                        }
                    }
                    self.receiveLobby(t)
                case .failure:
                    if self.status == .searching { self.status = .failed("Server එකට සම්බන්ධ වෙන්න බැහැ. Internet බලන්න.") }
                }
            }
        }
    }

    // MARK: rooms

    func join(code: String, name: String) {
        self.name = name
        roomCode = code.uppercased()
        wantConnected = true
        retries = 0
        if status != .connected { status = .waiting(code: roomCode!) }
        openRoom()
        startPing()
    }

    private func openRoom() {
        guard let code = roomCode, let u = url("/v1/room/\(code)") else { return }
        task?.cancel(with: .normalClosure, reason: nil)
        let t = session.webSocketTask(with: u)
        task = t
        t.resume()
        receive(t)
    }

    private func receive(_ t: URLSessionWebSocketTask) {
        t.receive { [weak self] result in
            Task { @MainActor in
                guard let self, self.task === t else { return }
                switch result {
                case .success(let m):
                    self.retries = 0
                    if let d = Self.decode(m) { self.handle(d) }
                    self.receive(t)
                case .failure:
                    self.connectionLost()
                }
            }
        }
    }

    private func handle(_ d: [String: Any]) {
        switch (d["t"] as? String) ?? "" {
        case "waiting": status = .waiting(code: roomCode ?? "")
        case "start": status = .connected
        case "full":
            wantConnected = false
            status = .failed("මේ room එකේ දැනටමත් දෙන්නෙක් ඉන්නවා")
            return
        case "pong": return
        default: break
        }
        onMessage?(d)
    }

    private func connectionLost() {
        guard wantConnected else { return }
        status = .reconnecting
        retries += 1
        let delay = min(8.0, 0.7 * Double(retries))
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(delay * 1_000_000_000))
            guard let self, self.wantConnected else { return }
            self.openRoom()
        }
    }

    /// Call when the app returns to the foreground – sockets are usually dead after background.
    func refresh() {
        guard wantConnected else { return }
        openRoom()
    }

    func send(_ obj: [String: Any]) {
        guard let t = task, let data = try? JSONSerialization.data(withJSONObject: obj),
              let s = String(data: data, encoding: .utf8) else { return }
        t.send(.string(s)) { _ in }
    }

    func disconnect() {
        wantConnected = false
        pingTimer?.invalidate(); pingTimer = nil
        task?.cancel(with: .normalClosure, reason: nil); task = nil
        lobbyTask?.cancel(with: .normalClosure, reason: nil); lobbyTask = nil
        roomCode = nil
        status = .idle
    }

    private func startPing() {
        pingTimer?.invalidate()
        pingTimer = Timer.scheduledTimer(withTimeInterval: 20, repeats: true) { [weak self] _ in
            Task { @MainActor in
                self?.task?.send(.string("ping")) { _ in }
                self?.lobbyTask?.send(.string("ping")) { _ in }
            }
        }
    }

    private static func decode(_ m: URLSessionWebSocketTask.Message) -> [String: Any]? {
        let data: Data
        switch m {
        case .string(let s): data = Data(s.utf8)
        case .data(let d): data = d
        @unknown default: return nil
        }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }
}
