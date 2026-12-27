import AppKit
import SwiftUI
import XCTest
@testable import VirastarMac

@MainActor final class WindowChromeTests: XCTestCase {
    func testTransparentChromeDoesNotEnableWholeWindowDrag() async throws {
        _ = NSApplication.shared
        let host = NSHostingView(rootView: Color.clear.background(TransparentWindowAccessor()).overlay(alignment:.top) { WindowDragHandle().frame(width:320,height:14) })
        let panel = NSPanel(contentRect: NSRect(x:-5000,y:-5000,width:400,height:300),
                            styleMask:[.titled,.nonactivatingPanel],backing:.buffered,defer:false)
        panel.isReleasedWhenClosed=false
        panel.alphaValue=0
        panel.ignoresMouseEvents=true
        panel.contentView=host
        panel.orderBack(nil)
        defer { panel.orderOut(nil);panel.close() }
        host.layoutSubtreeIfNeeded()
        try await Task.sleep(for:.milliseconds(150))
        XCTAssertFalse(panel.isOpaque)
        XCTAssertTrue(panel.titlebarAppearsTransparent)
        XCTAssertTrue(panel.styleMask.contains(.fullSizeContentView))
        XCTAssertFalse(panel.isMovableByWindowBackground)
        func dragView(_ root: NSView) -> WindowDragHandle.DragView? {
            (root as? WindowDragHandle.DragView) ?? root.subviews.lazy.compactMap(dragView).first
        }
        let target=try XCTUnwrap(dragView(host))
        XCTAssertEqual(target.bounds.width,320,accuracy:1)
        XCTAssertEqual(target.bounds.height,14,accuracy:1)
        XCTAssertFalse(target.mouseDownCanMoveWindow)
    }
}
