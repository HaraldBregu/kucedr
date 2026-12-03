import Foundation
import LocalAuthentication

let context = LAContext()
let reason = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "reset the app lock"
var error: NSError?
guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else { exit(2) }
if CommandLine.arguments.contains("--check") { exit(0) }

let done = DispatchSemaphore(value: 0)
var verified = false
context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { success, _ in
	verified = success
	done.signal()
}
done.wait()
exit(verified ? 0 : 1)
