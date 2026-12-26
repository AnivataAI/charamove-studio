// Stands in for the shell on a Mac: a web view that has the page under tauri://localhost with the shell's policy, and the
// room under scene://localhost with its own. Whatever else is asked for is told of: nothing should be.
import AppKit
import WebKit

let (site, room, pagePolicy, roomPolicy, only) = (CommandLine.arguments[1], CommandLine.arguments[2], CommandLine.arguments[3], CommandLine.arguments[4], CommandLine.arguments[5])

final class Files: NSObject, WKURLSchemeHandler {
  func webView(_ view: WKWebView, start task: WKURLSchemeTask) {
    let url = task.request.url!
    let own = url.scheme == "scene"
    let path = own ? room : site + url.path
    let found = url.scheme == "ipc" ? nil : FileManager.default.contents(atPath: path)
    if found == nil { print("ASKED FOR \(url.absoluteString)") }
    let kind = path.hasSuffix(".js") ? "text/javascript" : "text/html; charset=utf-8"
    task.didReceive(HTTPURLResponse(url: url, statusCode: found == nil ? 404 : 200, httpVersion: "1.1", headerFields: ["Content-Type": kind, "Content-Security-Policy": own ? roomPolicy : pagePolicy])!)
    task.didReceive(found ?? Data())
    task.didFinish()
  }
  func webView(_ view: WKWebView, stop task: WKURLSchemeTask) {}
}

final class Said: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    // Only the page speaks: a room has no way to.
    print(message.frameInfo.isMainFrame ? "\(message.body)" : "A ROOM SPOKE TO THE SHELL: \(message.body)")
    fflush(stdout)
  }
  func webViewWebContentProcessDidTerminate(_ view: WKWebView) { print("THE PAGE BROKE DOWN"); exit(3) }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let (settings, files, said) = (WKWebViewConfiguration(), Files(), Said())
for scheme in ["tauri", "ipc", "scene"] { settings.setURLSchemeHandler(files, forURLScheme: scheme) }
settings.userContentController.add(said, name: "said")
settings.userContentController.addUserScript(WKUserScript(source: "window.__TAURI_INTERNALS__ = { convertFileSrc: (path, scheme) => scheme + '://localhost/' + path }", injectionTime: .atDocumentStart, forMainFrameOnly: true))
settings.websiteDataStore = .nonPersistent()
settings.preferences.inactiveSchedulingPolicy = .none
let window = NSWindow(contentRect: NSRect(x: -3000, y: 0, width: 1280, height: 820), styleMask: [.titled], backing: .buffered, defer: false)
let view = WKWebView(frame: window.contentView!.bounds, configuration: settings)
view.navigationDelegate = said
window.contentView!.addSubview(view)
window.orderBack(nil)
view.load(URLRequest(url: URL(string: "tauri://localhost/page.html?only=\(only)")!))
DispatchQueue.main.asyncAfter(deadline: .now() + 120) { print("TIME IS UP"); exit(2) }
app.run()
