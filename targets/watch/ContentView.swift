import SwiftUI

struct ContentView: View {
    private let connectivity = WatchConnectivityManager()

    var body: some View {
        VStack(spacing: 12) {
            Text("Walk")
                .font(.headline)
            Button("Start Walk") {
                connectivity.send(type: "START_WALK")
            }
            Button("Check In") {
                connectivity.send(type: "CHECK_IN")
            }
            Button("SOS") {
                connectivity.send(type: "SOS")
            }
            .tint(.red)
        }
        .padding()
    }
}
