const Mainloop = imports.mainloop;
const { Clutter, Gio, Pango, St } = imports.gi;

const SERVICE = "io.github.ogmutlu.hyperforest";
const PATH = "/io/github/ogmutlu/hyperforest/Focus";
const INTERFACE = "io.github.ogmutlu.hyperforest.Focus1";

function describeFocus(state) {
  const active = !!state && (state.running || state.paused);
  return {
    active,
    status: !state
      ? "Offline"
      : state.running
        ? "Focusing"
        : state.paused
          ? "Paused"
          : "Ready",
    color: state?.running ? "#80c9bc" : state?.paused ? "#dfc491" : "#a4b1bb",
    task: active
      ? state.focusName
      : state
        ? "No active focus"
        : "Start Hyperforest to connect",
  };
}

function brandIcon(icon, size) {
  return new St.Icon({
    gicon: icon,
    icon_size: size,
    icon_type: St.IconType.FULLCOLOR,
    y_align: Clutter.ActorAlign.CENTER,
  });
}

function todayBadge(compact = false) {
  return new St.Label({
    style_class: compact
      ? "hyperforest-today-badge compact"
      : "hyperforest-today-badge",
    x_align: Clutter.ActorAlign.CENTER,
    y_align: Clutter.ActorAlign.CENTER,
  });
}

function updateTodayBadge(badge, today) {
  badge.visible = !!today;
  if (!today) return;
  const empty = today.hoursText === "—";
  const color = /^#[0-9a-f]{6}$/i.test(today.color) ? today.color : "#a4a9b3";
  const text = /^#[0-9a-f]{6}$/i.test(today.text) ? today.text : "#0b1017";
  badge.set_text(empty ? "—" : today.hoursText + "h");
  badge.set_accessible_name(
    empty
      ? "Today’s focus: no time yet"
      : "Today’s focus: " + today.hoursText + " hours",
  );
  badge.set_style(
    "background-color: " +
      (empty ? "#222a34" : color) +
      "; border-color: " +
      color +
      "; color: " +
      (empty ? color : text) +
      ";",
  );
}

class FocusView {
  constructor(metadata, desktop, onState = () => {}, onOpen = () => {}) {
    this.icon = Gio.FileIcon.new(
      Gio.File.new_for_path(metadata.path + "/hyperforest.png"),
    );
    this.request = new Gio.Cancellable();
    this.pending = false;
    this.state = null;
    this.showSeconds = false;
    this.showToday = true;
    this.desktop = desktop;
    this.onState = onState;
    this.actor = new St.BoxLayout({
      vertical: true,
      style_class: desktop
        ? "hyperforest-card hyperforest-desktop-card"
        : "hyperforest-card",
    });

    const header = new St.BoxLayout({ style_class: "hyperforest-header" });
    header.add_child(brandIcon(this.icon, desktop ? 32 : 25));
    header.add_child(
      new St.Label({
        text: "hyperforest",
        style_class: "hyperforest-brand",
        x_expand: true,
        y_align: Clutter.ActorAlign.CENTER,
      }),
    );
    this.statusDot = new St.Widget({
      style_class: "hyperforest-status-dot",
      y_align: Clutter.ActorAlign.CENTER,
    });
    this.status = new St.Label({
      style_class: "hyperforest-status",
      y_align: Clutter.ActorAlign.CENTER,
    });
    header.add_child(this.statusDot);
    header.add_child(this.status);
    this.actor.add_child(header);

    const summary = new St.BoxLayout({
      vertical: true,
      style_class: desktop
        ? "hyperforest-desktop-summary-text"
        : "hyperforest-summary",
    });
    this.task = new St.Label({ style_class: "hyperforest-task" });
    this.task.clutter_text.set_ellipsize(Pango.EllipsizeMode.END);
    summary.add_child(this.task);
    this.timer = new St.Label({ style_class: "hyperforest-timer" });
    summary.add_child(this.timer);
    if (desktop) {
      const disc = new St.Widget({
        style_class: "hyperforest-summary hyperforest-focus-disc",
        layout_manager: new Clutter.BinLayout(),
        clip_to_allocation: true,
      });
      disc.add_child(
        new St.Widget({
          style_class: "hyperforest-focus-ring",
          x_align: Clutter.ActorAlign.CENTER,
          y_align: Clutter.ActorAlign.CENTER,
        }),
      );
      disc.add_child(
        new St.Widget({
          style_class: "hyperforest-focus-ring inner",
          x_align: Clutter.ActorAlign.CENTER,
          y_align: Clutter.ActorAlign.CENTER,
        }),
      );
      summary.y_align = Clutter.ActorAlign.CENTER;
      summary.x_expand = true;
      disc.add_child(summary);
      this.actor.add_child(disc);
    } else {
      this.actor.add_child(summary);
    }

    this.todayRow = new St.BoxLayout({ style_class: "hyperforest-today-row" });
    this.todayRow.add_child(
      new St.Label({
        text: "Today’s focus",
        style_class: "hyperforest-today-label",
        y_align: Clutter.ActorAlign.CENTER,
        x_expand: true,
      }),
    );
    this.today = todayBadge();
    this.todayRow.add_child(this.today);
    this.actor.add_child(this.todayRow);

    this.actions = new St.BoxLayout({ style_class: "hyperforest-actions" });
    this.control = this.addAction("Pause", true, () => {
      if (this.state) this.call(this.state.running ? "Pause" : "Resume");
    });
    this.finish = this.addAction("Save & finish", false, () =>
      this.call("Finish"),
    );
    this.addAction("Open app", false, () => {
      this.call("Open");
      onOpen();
    });
    this.actor.add_child(this.actions);
  }

  addAction(label, primary, activate) {
    const button = new St.Button({
      label,
      style_class: primary
        ? "hyperforest-action hyperforest-primary"
        : "hyperforest-action",
      can_focus: true,
      x_expand: true,
    });
    button.connect("clicked", activate);
    this.actions.add_child(button);
    return button;
  }

  elapsed(compact = false) {
    if (!this.state) return "—";
    return this.showSeconds && !compact
      ? this.state.timer
      : this.state.timer.slice(0, -3);
  }

  showState(state) {
    this.state = state;
    const appearance = describeFocus(state);
    if (this.desktop) {
      const mode = state?.running
        ? "running"
        : state?.paused
          ? "paused"
          : "idle";
      this.actor.set_style_class_name(
        "hyperforest-card hyperforest-desktop-card " + mode,
      );
    }
    this.status.set_text(appearance.status);
    this.status.set_style("color: " + appearance.color + ";");
    this.statusDot.set_style("background-color: " + appearance.color + ";");
    this.task.set_text(appearance.task);
    this.timer.set_text(this.elapsed());
    const today = this.showToday ? state?.today : null;
    this.todayRow.visible = !!today;
    updateTodayBadge(this.today, today);
    this.timer.set_style("color: " + appearance.color + ";");
    this.actions.visible = !!state;
    this.control.visible = appearance.active;
    this.finish.visible = appearance.active;
    this.control.set_label(state?.paused ? "Resume" : "Pause");
    this.onState(state, appearance);
  }

  call(method, onReply) {
    Gio.DBus.session.call(
      SERVICE,
      PATH,
      INTERFACE,
      method,
      null,
      null,
      Gio.DBusCallFlags.NO_AUTO_START,
      2000,
      this.request,
      (connection, result) => {
        if (this.request.is_cancelled()) return;
        let reply;
        try {
          reply = connection.call_finish(result);
        } catch (_error) {
          this.showState(null);
        }
        if (onReply) onReply(reply);
      },
    );
  }

  refresh() {
    if (this.pending) return;
    this.pending = true;
    this.call("GetState", (reply) => {
      this.pending = false;
      if (reply) this.showState(JSON.parse(reply.deep_unpack()[0]));
    });
  }

  start(settings) {
    this.settings = settings;
    const updateDisplay = () => this.showState(this.state);
    settings.bind("showSeconds", "showSeconds", updateDisplay);
    settings.bind("showToday", "showToday", updateDisplay);
    this.showState(null);
    this.refresh();
    this.interval = Mainloop.timeout_add(1000, () => {
      this.refresh();
      return true;
    });
  }

  stop() {
    Mainloop.source_remove(this.interval);
    this.request.cancel();
    this.settings.finalize();
  }
}

module.exports = {
  FocusView,
  brandIcon,
  describeFocus,
  todayBadge,
  updateTodayBadge,
};
