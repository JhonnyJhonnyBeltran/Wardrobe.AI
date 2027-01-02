import UIKit
import WebKit
import ObjectiveC.runtime
import Capacitor

/// Custom Bridge ViewController that registers Klozet's local native plugins,
/// removes iOS WKWebView's default keyboard Form Assistant Bar (^ v ✓),
/// and reports exact iOS keyboard height to CSS (--kb-height / data-keyboard-open)
/// without mutating WKWebView's Auto Layout frame.
class KlozetBridgeViewController: CAPBridgeViewController {
    override open var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        return .portrait
    }

    override open var shouldAutorotate: Bool {
        return false
    }

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(KlozetWidgetBridge())
    }

    override open func viewDidLoad() {
        super.viewDidLoad()
        lockWebViewZoom()
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleKeyboardWillShow(_:)),
            name: UIResponder.keyboardWillShowNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleKeyboardWillHide(_:)),
            name: UIResponder.keyboardWillHideNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleAppDidBecomeActive),
            name: UIApplication.didBecomeActiveNotification,
            object: nil
        )
    }

    override open func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        hideKeyboardAccessoryBar()
        lockWebViewZoom()
    }

    private func lockWebViewZoom() {
        guard let sv = self.webView?.scrollView else { return }
        sv.bounces = true
        sv.alwaysBounceVertical = true
        sv.alwaysBounceHorizontal = false
        sv.bouncesZoom = false
        sv.minimumZoomScale = 1.0
        sv.maximumZoomScale = 1.0
        sv.pinchGestureRecognizer?.isEnabled = false
        if abs(sv.zoomScale - 1.0) > 0.001 {
            sv.setZoomScale(1.0, animated: false)
        }
    }

    @objc private func handleAppDidBecomeActive() {
        lockWebViewZoom()
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    /// Removes the iOS WKWebView inputAccessoryView (^ v ✓ bar) from WKContentView.
    private func hideKeyboardAccessoryBar() {
        guard let webView = self.webView else { return }
        guard let contentView = webView.scrollView.subviews.first(where: {
            NSStringFromClass(type(of: $0)).hasPrefix("WKContentView")
        }) else { return }

        let currentClass: AnyClass = type(of: contentView)
        let currentName = NSStringFromClass(currentClass)
        if currentName.hasSuffix("_KlozetNoAccessory") { return }

        let subclassName = "\(currentName)_KlozetNoAccessory"
        let noAccessoryClass: AnyClass
        if let existing = objc_lookUpClass(subclassName) {
            noAccessoryClass = existing
        } else if let allocated = objc_allocateClassPair(currentClass, subclassName, 0) {
            let selector = #selector(getter: UIResponder.inputAccessoryView)
            let nilBlock: @convention(block) (AnyObject) -> AnyObject? = { _ in nil }
            let imp = imp_implementationWithBlock(nilBlock)
            class_addMethod(allocated, selector, imp, "@@:")
            objc_registerClassPair(allocated)
            noAccessoryClass = allocated
        } else {
            return
        }

        object_setClass(contentView, noAccessoryClass)
    }

    private func syncKeyboardStateToJS(overlap: CGFloat) {
        guard let webView = self.webView else { return }
        let isOpen = overlap > 40 ? "true" : "false"
        let px = Int(round(overlap))
        let js = "document.documentElement.dataset.keyboardOpen='\(isOpen)';document.documentElement.style.setProperty('--kb-height','\(px)px');"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    @objc private func handleKeyboardWillShow(_ notification: Notification) {
        hideKeyboardAccessoryBar()
        lockWebViewZoom()
        guard let userInfo = notification.userInfo,
              let endFrameValue = userInfo[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue else {
            return
        }

        let endFrame = endFrameValue.cgRectValue
        let localEnd = view.convert(endFrame, from: nil)
        let overlap = max(0, min(view.bounds.height * 0.55, view.bounds.maxY - localEnd.minY))
        syncKeyboardStateToJS(overlap: overlap)
    }

    @objc private func handleKeyboardWillHide(_ notification: Notification) {
        syncKeyboardStateToJS(overlap: 0)
        lockWebViewZoom()
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        let window = UIWindow(windowScene: windowScene)
        window.backgroundColor = .systemBackground
        let bridgeVC = KlozetBridgeViewController()
        bridgeVC.view.backgroundColor = .systemBackground
        window.rootViewController = bridgeVC
        window.makeKeyAndVisible()
        self.window = window

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
