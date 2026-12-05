const Desklet = imports.ui.desklet;
const Settings = imports.ui.settings;
const { FocusView } = require("./focusView");

class HyperforestFocusDesklet extends Desklet.Desklet {
  constructor(metadata, instanceId) {
    super(metadata, instanceId);
    this.view = new FocusView(metadata, true);
    this.setContent(this.view.actor);
    this.view.start(
      new Settings.DeskletSettings(this.view, metadata.uuid, instanceId),
    );
  }

  on_desklet_removed() {
    this.view.stop();
  }
}

function main(metadata, instanceId) {
  return new HyperforestFocusDesklet(metadata, instanceId);
}
