// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "VirastarMac",
    platforms: [
        .macOS(.v15)
    ],
    products: [
        .executable(name: "VirastarMac", targets: ["VirastarMac"])
    ],
    targets: [
        .executableTarget(
            name: "VirastarMac",
            resources: [
                .copy("Resources/modes.json"),
                .copy("Resources/models.json"),
                .copy("Resources/Fonts"),
                .copy("Resources/benign-monster-octopus.png")
            ]
        ),
        .testTarget(
            name: "VirastarMacTests",
            dependencies: ["VirastarMac"]
        )
    ]
)
