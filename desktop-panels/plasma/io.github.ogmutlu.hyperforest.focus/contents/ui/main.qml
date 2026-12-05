import QtQuick
import QtQuick.Layouts
import QtQuick.Templates as Templates
import org.kde.plasma.core as PlasmaCore
import org.kde.plasma.plasmoid
import org.kde.plasma.workspace.dbus as DBus

PlasmoidItem {
    id: root

    readonly property string service: "io.github.ogmutlu.hyperforest"
    property var focusState: null
    property bool reading: false
    property string actionError: ""
    readonly property bool active: focusState !== null && (focusState.running || focusState.paused)
    readonly property bool onDesktop: Plasmoid.formFactor === PlasmaCore.Types.Planar
    readonly property bool verticalPanel: Plasmoid.formFactor === PlasmaCore.Types.Vertical
    readonly property url brandIcon: Qt.resolvedUrl("../images/hyperforest.png")
    readonly property color surface: "#0b1017"
    readonly property color foreground: "#d7dedf"
    readonly property color muted: "#a4b1bb"
    readonly property color line: "#34404d"
    readonly property color gold: "#dfc491"
    readonly property color statusColor: active
        ? (focusState.running ? "#80c9bc" : gold)
        : muted
    readonly property string statusText: !focusState ? qsTr("Offline")
        : active ? (focusState.running ? qsTr("Focusing") : qsTr("Paused"))
        : qsTr("Ready")

    readonly property bool showSeconds: Plasmoid.configuration.showSeconds
    readonly property string elapsed: !focusState ? "—"
        : showSeconds ? focusState.timer : focusState.timer.slice(0, -3)
    readonly property var today: Plasmoid.configuration.showToday ? focusState?.today : null
    readonly property bool hasTodayHours: !!today && today.hoursText !== "—"
    readonly property string todayLabel: hasTodayHours ? today.hoursText + "h" : "—"
    readonly property string todayDescription: !today ? ""
        : hasTodayHours ? qsTr("Today’s focus: %1 hours").arg(today.hoursText)
        : qsTr("Today’s focus: no time yet")

    preferredRepresentation: onDesktop ? fullRepresentation : compactRepresentation
    Plasmoid.backgroundHints: onDesktop ? PlasmaCore.Types.NoBackground : PlasmaCore.Types.DefaultBackground
    toolTipMainText: qsTr("Hyperforest Focus")
    toolTipSubText: !focusState ? qsTr("Start Hyperforest to connect")
        : ([statusText, todayDescription].filter(Boolean).join(" · "))

    Plasmoid.contextualActions: [
        PlasmaCore.Action {
            text: qsTr("Show seconds")
            checkable: true
            checked: root.showSeconds
            onTriggered: Plasmoid.configuration.showSeconds = !root.showSeconds
        },
        PlasmaCore.Action {
            text: qsTr("Show today’s focus")
            checkable: true
            checked: Plasmoid.configuration.showToday
            onTriggered: Plasmoid.configuration.showToday = !Plasmoid.configuration.showToday
        }
    ]

    function call(method, done) {
        const reply = DBus.SessionBus.asyncCall({
            service: root.service,
            path: "/io/github/ogmutlu/hyperforest/Focus",
            iface: "io.github.ogmutlu.hyperforest.Focus1",
            member: method
        })
        if (reply.isFinished)
            done(reply)
        else
            reply.finished.connect(() => done(reply))
    }

    function refresh() {
        if (reading || !watcher.registered)
            return
        reading = true
        call("GetState", (reply) => {
            reading = false
            if (reply.isError || !watcher.registered) {
                focusState = null
                return
            }
            try {
                focusState = JSON.parse(reply.value)
            } catch (error) {
                focusState = null
            }
        })
    }

    function dispatch(method) {
        actionError = ""
        call(method, (reply) => {
            if (reply.isError)
                actionError = reply.error.message
            refresh()
        })
    }

    DBus.DBusServiceWatcher {
        id: watcher
        busType: DBus.BusType.Session
        watchedService: root.service
        onRegisteredChanged: {
            if (registered)
                root.refresh()
            else
                root.focusState = null
        }
    }

    Timer {
        interval: 1000
        repeat: true
        running: watcher.registered
        triggeredOnStart: true
        onTriggered: root.refresh()
    }

    component FocusAction: Templates.Button {
        id: action
        property bool primary: false
        hoverEnabled: true
        leftPadding: 10
        rightPadding: 10
        topPadding: 8
        bottomPadding: 8
        implicitWidth: implicitContentWidth + leftPadding + rightPadding
        implicitHeight: implicitContentHeight + topPadding + bottomPadding

        contentItem: Text {
            text: action.text
            color: action.primary ? "#211b13" : root.foreground
            font.pixelSize: 12
            font.weight: action.primary ? Font.DemiBold : Font.Normal
            horizontalAlignment: Text.AlignHCenter
            verticalAlignment: Text.AlignVCenter
            textFormat: Text.PlainText
        }

        background: Rectangle {
            radius: 7
            color: action.primary
                ? (action.down || action.hovered ? "#f0d7a8" : root.gold)
                : (action.down || action.hovered ? "#253341" : "#18232c")
            border.color: action.visualFocus ? root.gold : root.line
            border.width: action.visualFocus ? 2 : 1
        }
    }

    component TodayBadge: Rectangle {
        id: badge
        property bool compact: false
        visible: !!root.today
        implicitWidth: Math.max(compact ? 0 : 86, badgeLabel.implicitWidth + (compact ? (root.verticalPanel ? 8 : 12) : 24))
        implicitHeight: badgeLabel.implicitHeight + (compact ? 4 : 14)
        radius: compact ? 4 : 7
        color: root.hasTodayHours ? root.today.color : "#222a34"
        border.color: root.today?.color ?? root.line
        Accessible.role: Accessible.StaticText
        Accessible.name: root.todayDescription

        Text {
            id: badgeLabel
            anchors.centerIn: parent
            text: root.todayLabel
            color: root.hasTodayHours ? root.today.text : root.today?.color ?? root.muted
            font.family: "monospace"
            font.pixelSize: badge.compact ? (root.verticalPanel ? 10 : 11) : 23
            font.weight: Font.DemiBold
        }
    }

    compactRepresentation: Templates.Button {
        id: chip
        hoverEnabled: true
        checkable: true
        checked: root.expanded
        onClicked: root.expanded = !root.expanded
        Accessible.name: qsTr("Hyperforest Focus")
        Accessible.description: root.active
            ? [root.statusText, root.elapsed, root.todayDescription].filter(Boolean).join(" · ")
            : root.toolTipSubText

        Layout.preferredWidth: implicitWidth
        Layout.preferredHeight: implicitHeight
        Layout.fillWidth: root.verticalPanel
        Layout.fillHeight: !root.verticalPanel
        leftPadding: root.verticalPanel ? 2 : 7
        rightPadding: leftPadding
        topPadding: 3
        bottomPadding: 3
        implicitWidth: implicitContentWidth + leftPadding + rightPadding
        implicitHeight: Math.max(28, implicitContentHeight + topPadding + bottomPadding)

        background: Item {
            implicitHeight: 28

            Rectangle {
                anchors.verticalCenter: parent.verticalCenter
                anchors.horizontalCenter: parent.horizontalCenter
                width: root.verticalPanel ? parent.width : Math.min(parent.width, chip.implicitWidth)
                height: root.verticalPanel ? parent.height : Math.min(parent.height, 30)
                radius: 7
                color: chip.hovered || chip.checked ? "#18232c" : root.surface
                border.color: chip.visualFocus ? root.gold : root.line
                border.width: chip.visualFocus ? 2 : 1
            }
        }

        contentItem: Item {
            implicitWidth: chipRow.implicitWidth
            implicitHeight: chipRow.implicitHeight

            GridLayout {
                id: chipRow
                anchors.centerIn: parent
                width: Math.min(implicitWidth, parent.width)
                columns: root.verticalPanel ? 1 : 2
                columnSpacing: 6
                rowSpacing: 2

                RowLayout {
                    Layout.alignment: Qt.AlignHCenter | Qt.AlignVCenter
                    spacing: 5

                    Image {
                        visible: !root.verticalPanel || !root.active
                        source: root.brandIcon
                        Layout.preferredWidth: 17
                        Layout.preferredHeight: 17
                        Layout.alignment: Qt.AlignVCenter | Qt.AlignHCenter
                        smooth: true
                    }

                    Text {
                        visible: !root.verticalPanel || root.active
                        Layout.fillWidth: true
                        Layout.preferredWidth: root.verticalPanel ? 36 : root.showSeconds ? 59 : 44
                        Layout.minimumWidth: 1
                        horizontalAlignment: Text.AlignHCenter
                        verticalAlignment: Text.AlignVCenter
                        color: root.active ? root.statusColor : root.foreground
                        font.family: root.active ? "monospace" : Qt.application.font.family
                        font.pixelSize: root.verticalPanel ? 10 : 12
                        font.weight: Font.DemiBold
                        fontSizeMode: Text.HorizontalFit
                        minimumPixelSize: 8
                        text: !root.active ? qsTr("Focus")
                            : root.verticalPanel ? root.focusState.timer.slice(0, -3)
                            : root.elapsed
                    }

                    Text {
                        visible: !root.verticalPanel
                        Layout.preferredWidth: 8
                        horizontalAlignment: Text.AlignHCenter
                        verticalAlignment: Text.AlignVCenter
                        font.pixelSize: 9
                        color: root.statusColor
                        text: !root.active ? " " : root.focusState.running ? "●" : "Ⅱ"
                    }
                }

                TodayBadge {
                    compact: true
                    Layout.alignment: Qt.AlignHCenter | Qt.AlignVCenter
                }
            }
        }
    }

    fullRepresentation: Item {
        id: focusCard
        readonly property int inset: root.onDesktop ? 18 : 12
        implicitWidth: root.onDesktop ? 390 : 330
        implicitHeight: card.implicitHeight + 2 * inset
        Layout.minimumWidth: root.onDesktop ? 320 : 300
        Layout.minimumHeight: root.onDesktop ? implicitHeight : -1
        Layout.preferredWidth: implicitWidth
        Layout.preferredHeight: implicitHeight

        Rectangle {
            anchors.fill: parent
            color: root.surface
            radius: root.onDesktop ? 16 : 10
            border.color: root.line
        }

        ColumnLayout {
            id: card
            anchors.fill: parent
            anchors.margins: focusCard.inset
            spacing: root.onDesktop ? 14 : 10

            RowLayout {
                Layout.fillWidth: true
                spacing: 6

                Image {
                    source: root.brandIcon
                    Layout.preferredWidth: root.onDesktop ? 32 : 25
                    Layout.preferredHeight: Layout.preferredWidth
                    smooth: true
                }

                Text {
                    Layout.fillWidth: true
                    color: root.foreground
                    font.pixelSize: root.onDesktop ? 17 : 15
                    font.weight: Font.DemiBold
                    text: "hyperforest"
                }

                Rectangle {
                    Layout.preferredWidth: 6
                    Layout.preferredHeight: 6
                    radius: 3
                    color: root.statusColor
                }

                Text {
                    color: root.statusColor
                    text: root.statusText
                    font.pixelSize: 11
                    font.weight: Font.DemiBold
                }
            }

            Rectangle {
                Layout.fillWidth: true
                Layout.preferredHeight: root.onDesktop ? Math.max(184, summary.implicitHeight + 26) : summary.implicitHeight + 26
                Layout.fillHeight: root.onDesktop
                radius: root.onDesktop ? 12 : 9
                border.color: root.line

                gradient: Gradient {
                    GradientStop { position: 0; color: "#182631" }
                    GradientStop { position: 1; color: "#101922" }
                }

                Rectangle {
                    id: outerRing
                    visible: root.onDesktop
                    anchors.centerIn: parent
                    width: Math.min(174, parent.height - 8)
                    height: width
                    radius: width / 2
                    color: "transparent"
                    border.color: Qt.rgba(root.statusColor.r, root.statusColor.g, root.statusColor.b, 0.26)
                }

                Rectangle {
                    visible: root.onDesktop
                    anchors.centerIn: parent
                    width: outerRing.width - 22
                    height: width
                    radius: width / 2
                    color: "transparent"
                    border.color: Qt.rgba(root.statusColor.r, root.statusColor.g, root.statusColor.b, 0.13)
                }

                ColumnLayout {
                    id: summary
                    anchors.centerIn: parent
                    width: parent.width - 26
                    spacing: root.onDesktop ? 7 : 3

                    Text {
                        Layout.fillWidth: true
                        text: root.active ? root.focusState.focusName
                            : root.focusState ? qsTr("No active focus")
                            : qsTr("Start Hyperforest to connect")
                        color: root.foreground
                        font.family: "serif"
                        font.pixelSize: root.onDesktop ? 23 : 20
                        horizontalAlignment: Text.AlignHCenter
                        textFormat: Text.PlainText
                        wrapMode: root.onDesktop ? Text.Wrap : Text.NoWrap
                        maximumLineCount: root.onDesktop ? 2 : 1
                        elide: Text.ElideRight
                    }

                    Text {
                        Layout.fillWidth: true
                        horizontalAlignment: Text.AlignHCenter
                        text: root.elapsed
                        color: root.statusColor
                        font.family: "monospace"
                        font.pixelSize: root.onDesktop ? 49 : 34
                        fontSizeMode: Text.HorizontalFit
                        minimumPixelSize: 18
                    }
                }
            }

            Rectangle {
                Layout.fillWidth: true
                Layout.preferredHeight: todayRow.implicitHeight + 16
                visible: !!root.today
                radius: 9
                color: "#15212b"
                border.color: root.line

                RowLayout {
                    id: todayRow
                    anchors.fill: parent
                    anchors.leftMargin: 13
                    anchors.rightMargin: 8
                    anchors.topMargin: 8
                    anchors.bottomMargin: 8
                    spacing: 10

                    Text {
                        Layout.fillWidth: true
                        text: qsTr("Today’s focus")
                        color: root.foreground
                        font.pixelSize: 14
                        font.weight: Font.DemiBold
                    }

                    TodayBadge {}
                }
            }

            RowLayout {
                Layout.fillWidth: true
                visible: root.focusState !== null
                spacing: 6

                FocusAction {
                    Layout.fillWidth: true
                    visible: root.active
                    text: root.focusState?.paused ? qsTr("Resume") : qsTr("Pause")
                    primary: true
                    onClicked: root.dispatch(root.focusState.paused ? "Resume" : "Pause")
                }

                FocusAction {
                    Layout.fillWidth: true
                    visible: root.active
                    text: qsTr("Save & finish")
                    onClicked: root.dispatch("Finish")
                }

                FocusAction {
                    Layout.fillWidth: true
                    text: qsTr("Open app")
                    onClicked: {
                        root.dispatch("Open")
                        root.expanded = false
                    }
                }
            }

            Text {
                visible: root.actionError.length > 0
                Layout.fillWidth: true
                text: root.actionError
                color: "#dd9689"
                textFormat: Text.PlainText
                wrapMode: Text.Wrap
            }
        }
    }
}
