import AVFoundation
import UIKit

/// Small synthesized sound set (no audio files): wooden "tock" for hits, softer thud for cushions,
/// a drop sound for pockets. Plays through a few player nodes so overlapping hits don't cut each other.
@MainActor
final class SoundFX {
    static let shared = SoundFX()
    var enabled: Bool {
        get { UserDefaults.standard.object(forKey: "sound") as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: "sound") }
    }
    var haptics: Bool {
        get { UserDefaults.standard.object(forKey: "haptics") as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: "haptics") }
    }

    private let engine = AVAudioEngine()
    private var nodes: [AVAudioPlayerNode] = []
    private var next = 0
    private var format: AVAudioFormat!
    private var hit: AVAudioPCMBuffer!
    private var strikerHit: AVAudioPCMBuffer!
    private var wall: AVAudioPCMBuffer!
    private var pocket: AVAudioPCMBuffer!
    private let light = UIImpactFeedbackGenerator(style: .light)
    private let heavy = UIImpactFeedbackGenerator(style: .medium)
    private let notify = UINotificationFeedbackGenerator()
    private var started = false

    private init() {
        format = AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 1)
        hit = synth(freqs: [1850, 2900, 4200], decay: 45, noise: 0.25, length: 0.09)
        strikerHit = synth(freqs: [1300, 2300, 3500], decay: 38, noise: 0.3, length: 0.11)
        wall = synth(freqs: [180, 420, 900], decay: 30, noise: 0.35, length: 0.12)
        pocket = synth(freqs: [140, 260, 520], decay: 9, noise: 0.15, length: 0.35, sweep: -0.5)
        for _ in 0..<6 {
            let n = AVAudioPlayerNode()
            engine.attach(n)
            engine.connect(n, to: engine.mainMixerNode, format: format)
            nodes.append(n)
        }
    }

    private func start() {
        guard !started else { return }
        started = true
        try? AVAudioSession.sharedInstance().setCategory(.ambient, options: [.mixWithOthers])
        try? AVAudioSession.sharedInstance().setActive(true)
        do { try engine.start(); nodes.forEach { $0.play() } } catch { started = false }
    }

    private func synth(freqs: [Double], decay: Double, noise: Double, length: Double, sweep: Double = 0) -> AVAudioPCMBuffer {
        let frames = AVAudioFrameCount(44100 * length)
        let b = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames)!
        b.frameLength = frames
        let d = b.floatChannelData![0]
        var seed: UInt32 = 12345
        for i in 0..<Int(frames) {
            let t = Double(i) / 44100
            let env = exp(-t * decay) * min(1, t * 2000)
            var s = 0.0
            for (k, f) in freqs.enumerated() {
                let ff = f * (1 + sweep * t)
                s += sin(2 * .pi * ff * t) / Double(k + 1)
            }
            seed = seed &* 1664525 &+ 1013904223
            let nz = Double(seed >> 8) / Double(1 << 24) * 2 - 1
            s = s * (1 - noise) + nz * noise * exp(-t * decay * 3)
            d[i] = Float(s * env * 0.5)
        }
        return b
    }

    private func play(_ buf: AVAudioPCMBuffer, volume: Float) {
        guard enabled else { return }
        start()
        guard started else { return }
        let n = nodes[next]; next = (next + 1) % nodes.count
        n.volume = volume
        n.scheduleBuffer(buf, at: nil, options: .interrupts, completionHandler: nil)
        if !n.isPlaying { n.play() }
    }

    func handle(_ events: [PhysicsEvent]) {
        var biggestHit = 0.0, strikerInvolved = false, biggestWall = 0.0
        for e in events {
            switch e {
            case .hit(let s, let st): if s > biggestHit { biggestHit = s; strikerInvolved = st }
            case .wall(let s): biggestWall = max(biggestWall, s)
            case .pocketed(_, let kind):
                play(pocket, volume: 0.9)
                if haptics { if kind == .striker { notify.notificationOccurred(.warning) } else { heavy.impactOccurred() } }
            }
        }
        if biggestHit > 60 {
            play(strikerInvolved ? strikerHit : hit, volume: Float(min(1, 0.15 + biggestHit / 1800)))
            if haptics && biggestHit > 500 { light.impactOccurred(intensity: CGFloat(min(1, biggestHit / 2500))) }
        }
        if biggestWall > 80 { play(wall, volume: Float(min(0.9, 0.1 + biggestWall / 2500))) }
    }

    func tick() { if haptics { light.impactOccurred(intensity: 0.4) } }
    func win() { if haptics { notify.notificationOccurred(.success) } }
}
