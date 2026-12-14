import UIKit
import WebKit
import ObjectiveC.runtime
import Capacitor

/// Custom Bridge ViewController that registers Klozet's local native plugins,
/// removes iOS WKWebView's default keyboard Form Assistant Bar (^ v ✓),
/// and resizes the WKWebView flush to the top of the iOS keyboard.
class KlozetBridgeViewController: CAPBridgeViewController {
    private var currentKeyboardOverlap: CGFloat = 0

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(KlozetWidgetBridge())
    }

    override open func viewDidLoad() {
        super.viewDidLoad()
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleKeyboardWillChangeFrame(_:)),
            name: UIResponder.keyboardWillChangeFrameNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleKeyboardWillHide(_:)),
            name: UIResponder.keyboardWillHideNotification,
            object: nil
        )
    }

    override open func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        hideKeyboardAccessoryBar()
    }

    override open func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        applyWebViewKeyboardFrame()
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

    private func applyWebViewKeyboardFrame() {
        guard let webView = self.webView else { return }
        let targetHeight = max(200, view.bounds.height - currentKeyboardOverlap)
        let targetFrame = CGRect(x: 0, y: 0, width: view.bounds.width, height: targetHeight)
        if webView.frame != targetFrame {
            webView.frame = targetFrame
        }
        if webView.scrollView.contentInset != .zero {
            webView.scrollView.contentInset = .zero
        }
        if webView.scrollView.verticalScrollIndicatorInsets != .zero {
            webView.scrollView.verticalScrollIndicatorInsets = .zero
        }
    }

    private func syncKeyboardStateToJS(overlap: CGFloat) {
        guard let webView = self.webView else { return }
        let isOpen = overlap > 40 ? "true" : "false"
        let px = Int(round(overlap))
        let js = "document.documentElement.dataset.keyboardOpen='\(isOpen)';document.documentElement.style.setProperty('--kb-height','\(px)px');"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    @objc private func handleKeyboardWillChangeFrame(_ notification: Notification) {
        hideKeyboardAccessoryBar()
        guard let userInfo = notification.userInfo,
              let endFrameValue = userInfo[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue else {
            return
        }

        let endFrame = endFrameValue.cgRectValue
        let localEnd = view.convert(endFrame, from: nil)
        let overlap = max(0, view.bounds.maxY - localEnd.minY)
        currentKeyboardOverlap = overlap

        let duration = (userInfo[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double) ?? 0.25
        let curveRaw = (userInfo[UIResponder.keyboardAnimationCurveUserInfoKey] as? UInt) ?? 7
        let options = UIView.AnimationOptions(rawValue: curveRaw << 16)

        syncKeyboardStateToJS(overlap: overlap)
        UIView.animate(withDuration: duration, delay: 0, options: [options, .beginFromCurrentState]) {
            self.applyWebViewKeyboardFrame()
        }
    }

    @objc private func handleKeyboardWillHide(_ notification: Notification) {
        currentKeyboardOverlap = 0
        let duration = (notification.userInfo?[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double) ?? 0.25
        let curveRaw = (notification.userInfo?[UIResponder.keyboardAnimationCurveUserInfoKey] as? UInt) ?? 7
        let options = UIView.AnimationOptions(rawValue: curveRaw << 16)

        syncKeyboardStateToJS(overlap: 0)
        UIView.animate(withDuration: duration, delay: 0, options: [options, .beginFromCurrentState]) {
            self.applyWebViewKeyboardFrame()
        }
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
