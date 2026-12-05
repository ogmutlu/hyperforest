const Applet = imports.ui.applet;
const PopupMenu = imports.ui.popupMenu;
const Settings = imports.ui.settings;
const { Clutter, St } = imports.gi;
const {
  FocusView,
  brandIcon,
  describeFocus,
  todayBadge,
  updateTodayBadge,
} = require("./focusView");

class HyperforestFocusApplet extends Applet.Applet {
  constructor(metadata, orientation, panelHeight, instanceId) {
    super(orientation, panelHeight, instanceId);
    this.menuManager = new PopupMenu.PopupMenuManager(this);
    this.menu = new Applet.AppletPopupMenu(this, orientation);
    this.menuManager.addMenu(this.menu);
    this.view = new FocusView(
      metadata,
      false,
      (state, appearance) => {
        this.showChip(state, appearance);
      },
      () => this.menu.close(),
    );

    const chip = new St.BoxLayout({
      style_class: "hyperforest-chip",
      y_align: Clutter.ActorAlign.CENTER,
    });
    this.chip = chip;
    this.chipIcon = brandIcon(this.view.icon, 17);
    this.chipText = new St.Label({
      style_class: "hyperforest-chip-text",
      y_align: Clutter.ActorAlign.CENTER,
    });
    this.chipStatus = new St.Label({
      style_class: "hyperforest-chip-status",
      y_align: Clutter.ActorAlign.CENTER,
    });
    chip.add_child(this.chipIcon);
    chip.add_child(this.chipText);
    chip.add_child(this.chipStatus);
    this.chipToday = todayBadge(true);
    chip.add_child(this.chipToday);
    this.actor.add_child(chip);
    this.actor.add_style_class_name("hyperforest-panel");
    this.actor.set_accessible_name("Hyperforest Focus");
    this.setAllowedLayout(Applet.AllowedLayout.BOTH);

    this.menu.box.add_child(this.view.actor);
    this.view.start(
      new Settings.AppletSettings(this.view, metadata.uuid, instanceId),
    );
  }

  showChip(state, { active, status, color, task }) {
    const vertical =
      this._orientation === St.Side.LEFT || this._orientation === St.Side.RIGHT;
    this.chip.set_style_class_name(
      vertical ? "hyperforest-chip vertical" : "hyperforest-chip",
    );
    this.chip.set_vertical(vertical);
    this.chipIcon.visible = !vertical || !active;
    const today = this.view.showToday ? state?.today : null;
    updateTodayBadge(this.chipToday, today);
    this.chipText.visible = !vertical || active;
    this.chipStatus.visible = !vertical;
    this.chipStatus.set_text(state?.running ? "●" : state?.paused ? "Ⅱ" : " ");
    this.chipStatus.set_style("color: " + color + ";");
    this.chipText.set_text(active ? this.view.elapsed(vertical) : "Focus");
    this.chipText.set_style(
      active ? "font-family: monospace; color: " + color + ";" : null,
    );
    this.set_applet_tooltip(
      [
        active ? status + " · " + this.view.elapsed() + "\n" + task : task,
        today &&
          (today.hoursText === "—"
            ? "Today: no focus"
            : "Today: " + today.hoursText + "h"),
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }

  on_applet_clicked() {
    this.menu.toggle();
  }

  on_orientation_changed() {
    if (this.chip)
      this.showChip(this.view.state, describeFocus(this.view.state));
  }

  on_applet_removed_from_panel() {
    this.view.stop();
    this.menu.destroy();
  }
}

function main(metadata, orientation, panelHeight, instanceId) {
  return new HyperforestFocusApplet(
    metadata,
    orientation,
    panelHeight,
    instanceId,
  );
}
