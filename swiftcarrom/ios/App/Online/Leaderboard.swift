import Foundation

struct LeaderRow: Decodable, Identifiable {
    let pid: String
    let name: String
    let avatar: String
    let color: Int
    let level: Int
    let coins: Int
    let wins: Int
    var id: String { pid }
}

enum Leaderboard {
    static var httpBase: String {
        OnlineClient.server.replacingOccurrences(of: "wss://", with: "https://").replacingOccurrences(of: "ws://", with: "http://")
    }

    /// Sends this player's public stats (name, avatar, level, coins, wins). Fire and forget.
    @MainActor
    static func report(_ p: Profile) {
        guard let url = URL(string: httpBase + "/v1/profile") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        let body: [String: Any] = ["pid": OnlineClient.pid, "name": p.displayName, "avatar": p.avatar, "color": p.avatarColor,
                                   "level": p.level, "coins": p.coins, "wins": p.wins]
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        URLSession.shared.dataTask(with: req).resume()
    }

    static func fetch() async throws -> [LeaderRow] {
        guard let url = URL(string: httpBase + "/v1/leaderboard") else { return [] }
        let (data, _) = try await URLSession.shared.data(from: url)
        struct Resp: Decodable { let rows: [LeaderRow] }
        return try JSONDecoder().decode(Resp.self, from: data).rows
    }
}
