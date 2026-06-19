import Foundation
import WatchConnectivity

final class WatchConnectivityManager: NSObject, WCSessionDelegate {
    override init() {
        super.init()
        if WCSession.isSupported() {
            WCSession.default.delegate = self
            WCSession.default.activate()
        }
    }

    func send(type: String) {
        guard WCSession.default.isReachable else { return }
        WCSession.default.sendMessage([
            "type": type,
            "reason": type == "SOS" ? "apple_watch" : "walk",
            "createdAt": ISO8601DateFormatter().string(from: Date())
        ], replyHandler: nil)
    }

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {}
}
