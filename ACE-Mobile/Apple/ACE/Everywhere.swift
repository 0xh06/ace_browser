import SwiftUI
import LocalAuthentication
import WebKit

@main
struct Everywhere: App {
    var body: some Scene { WindowGroup { Browser() } }
}

private let coral = Color(red: 1, green: 0.43, blue: 0.32)
private func web(_ string: String) -> URL? {
    guard let url = URL(string: string), ["http","https"].contains(url.scheme?.lowercased() ?? ""),
          url.host != nil, url.user == nil, url.password == nil else { return nil }
    return url
}
private func destination(_ text: String) -> URL? {
    let value = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if value.isEmpty { return nil }
    if let direct = web(value) { return direct }
    if value.contains(".") && !value.contains(" "), let domain = web("https://" + value) { return domain }
    var search = URLComponents(string: "https://search.brave.com/search")!
    search.queryItems = [URLQueryItem(name: "q", value: value)]
    return search.url
}

struct Page: Codable, Identifiable {
    var id = UUID()
    var title: String
    var url: String
    var text: String?
}
@MainActor final class Library: ObservableObject {
    @Published var pages: [Page] = []
    private let file = URL.documentsDirectory.appending(path: "readings.json")
    init() {
        if let data = try? Data(contentsOf: file),
           let list = try? JSONDecoder().decode([Page].self, from: data) { pages = list }
    }
    func set(_ list: [Page]) throws {
        try JSONEncoder().encode(list).write(to: file, options: [.atomic, .completeFileProtection])
        pages = list
    }
}

@MainActor final class Tab: NSObject, ObservableObject, Identifiable, WKNavigationDelegate, WKUIDelegate {
    let id = UUID()
    let view = WKWebView()
    @Published var url = ""
    @Published var title = "Nouvel onglet"
    @Published var problem = ""
    private var observation: NSKeyValueObservation?
    override init() {
        super.init()
        view.allowsBackForwardNavigationGestures = true
        view.navigationDelegate = self
        view.uiDelegate = self
        observation = view.observe(\.url, options: [.new]) { [weak self] view, _ in
            let value = view.url?.absoluteString ?? ""
            Task { @MainActor in self?.url = value }
        }
    }
    func load(_ address: URL) {
        guard web(address.absoluteString) != nil else { return }
        problem = ""
        url = address.absoluteString
        view.load(URLRequest(url: address))
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.targetFrame?.isMainFrame == false { decisionHandler(.allow); return }
        guard let address = action.request.url, web(address.absoluteString) != nil else {
            decisionHandler(.cancel); return
        }
        if action.targetFrame == nil { decisionHandler(.cancel); load(address); return }
        decisionHandler(.allow)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        title = webView.title ?? url
        problem = ""
    }
    func failed(_ error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { problem = error.localizedDescription }
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { failed(error) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { failed(error) }
}
struct Site: UIViewRepresentable {
    let tab: Tab
    func makeUIView(context: Context) -> WKWebView { tab.view }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
struct Browser: View {
    @StateObject private var library = Library()
    @State private var tabs: [Tab] = [Tab()]
    @State private var index = 0
    @AppStorage("lock") private var lock = false
    @Environment(\.scenePhase) private var phase
    @State private var unlocked = false
    @State private var authenticating = false
    @State private var feedback = ""
    var body: some View {
        ZStack {
            if !lock || (unlocked && phase == .active) {
                Desk(tab: tabs[index], tabs: $tabs, index: $index, lock: $lock, enable: { authenticate(true) })
                    .environmentObject(library).id(tabs[index].id)
            } else {
                VStack(spacing: 24) {
                    Image("mark").resizable().frame(width: 74, height: 74)
                    Button("Déverrouiller ACE") { authenticate(false) }.buttonStyle(.borderedProminent)
                }
            }
        }
        .tint(coral)
        .onChange(of: phase) { _, p in if p == .background { unlocked = false } }
        .alert("ACE", isPresented: Binding(get: { !feedback.isEmpty }, set: { _ in feedback = "" })) { Button("OK") {} } message: { Text(feedback) }
    }
    func authenticate(_ enable: Bool) {
        guard !authenticating else { return }
        authenticating = true
        Task {
            defer { authenticating = false }
            do {
                let ok = try await LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Accéder à ACE")
                if ok && phase != .background { unlocked = true; if enable { lock = true } }
            } catch { feedback = error.localizedDescription }
        }
    }
}

struct Desk: View {
    @ObservedObject var tab: Tab
    @Binding var tabs: [Tab]
    @Binding var index: Int
    @Binding var lock: Bool
    let enable: () -> Void
    @EnvironmentObject var library: Library
    @Environment(\.horizontalSizeClass) var size
    @AppStorage("relay") private var relay = ""
    @State private var draft = ""
    @State private var address = ""
    @FocusState private var typing: Bool
    @State private var sheet = false
    @State private var settings = false
    @State private var problem = ""
    var body: some View {
        VStack(spacing: 0) {
            if size == .regular {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack { ForEach(tabs.indices, id: \.self) { i in
                        Button(tabs[i].title) { index = i }.lineLimit(1).frame(maxWidth: 194)
                            .padding(10).background(i == index ? coral.opacity(0.16) : Color.clear, in: Capsule())
                    } }.padding(8)
                }
            }
            HStack {
                Image("mark").resizable().frame(width: 27,height: 27)
                TextField("Adresse ou recherche", text: $address)
                    .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.webSearch)
                    .focused($typing).submitLabel(.go).onSubmit { if let page = destination(address) { tab.load(page) } }
                Button { tab.view.reload() } label: { Image(systemName: "arrow.clockwise") }
            }.padding(12).background(.thinMaterial, in: Capsule()).padding(8)
            if !tab.problem.isEmpty { Text(tab.problem).font(.footnote).padding() }
            if tab.url.isEmpty {
                VStack(spacing: 18) {
                    Spacer()
                    Image("mark").resizable().frame(width: 78,height: 78)
                    Text("ACE").font(.system(size: 56,weight: .black, design: .rounded))
                    Text("E V E R Y W H E R E").font(.caption.bold())
                    Button("Rechercher sur le Web") { typing = true }.buttonStyle(.borderedProminent)
                    Button("Continuity · mes appareils") { companion(false) }
                    Spacer()
                }.frame(maxWidth: .infinity).background(LinearGradient(colors: [coral.opacity(0.12),Color.clear],startPoint:.topLeading,endPoint:.bottomTrailing))
            } else { Site(tab: tab).frame(maxHeight: .infinity) }
            HStack {
                Button { tab.view.goBack() } label: { Image(systemName:"chevron.left") }
                Spacer()
                Button { tab.view.goForward() } label: { Image(systemName:"chevron.right") }
                Spacer()
                Button { newTab(nil) } label: { Image(systemName:"plus.circle.fill").font(.title) }
                Spacer()
                Button { sheet = true } label: { Label("\(tabs.count)",systemImage:"square.on.square") }
                Spacer()
                Menu {
                    Button("Mes appareils") { companion(false) }
                    Button("Envoyer la page ou la vidéo") { companion(true) }.disabled(tab.url.isEmpty)
                    Button("Configurer le relais") { draft = relay; settings = true }
                    Button("Ajouter aux favoris") { store(false) }.disabled(tab.url.isEmpty)
                    Button("Conserver le texte hors ligne") { store(true) }.disabled(tab.url.isEmpty)
                    Button(lock ? "Désactiver le verrou" : "Activer le verrou biométrique") { if lock { lock = false } else { enable() } }
                } label: { Image(systemName:"ellipsis.circle") }
            }.font(.title3).padding(.horizontal,22).frame(height:56)
        }
        .onAppear { address = tab.url }
        .onChange(of: tab.url) { _, value in if !typing { address = value } }
        .alert("Relais ACE Cloud",isPresented:$settings) {
            TextField("https://cloud.exemple.org",text:$draft).textInputAutocapitalization(.never)
            Button("Annuler",role:.cancel){}
            Button("Enregistrer") {
                if let u = web(draft),u.scheme == "https",u.query == nil,u.fragment == nil,u.path.isEmpty || u.path == "/" {
                    relay = u.absoluteString
                } else { problem = "Indique l’origine HTTPS de ton relais." }
            }
        } message: { Text("Utilise uniquement un relais de confiance. Colle ensuite l’invitation dans le compagnon.") }
        .alert("ACE",isPresented: Binding(get:{ !problem.isEmpty },set:{ _ in problem = "" })) { Button("OK") {} } message:{Text(problem)}
        .sheet(isPresented:$sheet) {
            NavigationStack {
                List {
                    Section("Onglets") {
                        ForEach(tabs.indices,id:\.self) { i in
                            Button(tabs[i].title) { sheet = false; index = i }
                        }.onDelete { offsets in
                            var remaining = tabs
                            remaining.remove(atOffsets:offsets)
                            if remaining.isEmpty { remaining = [Tab()] }
                            let selected = remaining.firstIndex { $0.id == tab.id } ?? 0
                            sheet = false
                            index = 0
                            tabs = remaining
                            index = selected
                        }
                    }
                    Section("Favoris et lectures") {
                        ForEach(library.pages) { page in
                            if let text = page.text {
                                NavigationLink(page.title) { ScrollView { Text(text).textSelection(.enabled).padding() }.navigationTitle(page.title) }
                            } else { Button(page.title) { if let u = web(page.url) { tab.load(u); sheet = false } } }
                        }.onDelete { offsets in
                            var pages = library.pages
                            pages.remove(atOffsets:offsets)
                            do { try library.set(pages) } catch { problem = error.localizedDescription }
                        }
                    }
                }.navigationTitle("Bibliothèque")
            }
        }
    }
    func newTab(_ u: URL?) {
        let t = Tab()
        tabs.append(t)
        index = tabs.count - 1
        if let u { t.load(u) }
    }
    func store(_ offline: Bool) {
        Task {
            do {
                let pageURL = tab.url
                let text = offline ? try await tab.view.evaluateJavaScript("document.body.innerText.slice(0,150000)") as? String : nil
                guard pageURL == tab.url else { return }
                try library.set([Page(title:tab.title,url:pageURL,text:text)] + library.pages)
                sheet = true
            } catch { problem = error.localizedDescription }
        }
    }
    func companion(_ share: Bool) {
        guard var target = URLComponents(string: relay),target.scheme == "https" else { draft = relay; settings = true; return }
        if !share { newTab(target.url); return }
        Task {
            let url = tab.url
            let time = (try? await tab.view.evaluateJavaScript("Math.floor(document.querySelector('video')?.currentTime || 0)")) as? Int ?? 0
            guard tab.url == url, web(url) != nil else { return }
            target.fragment = "ace=" + Data(url.utf8).base64EncodedString() + "." + String(max(0,time))
            newTab(target.url)
        }
    }
}
