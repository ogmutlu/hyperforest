//! Linux session-bus API for the native panel integrations.
use gio::glib::variant::ToVariant;
use std::sync::Mutex;
use tauri::{Emitter, Manager};

const BUS_NAME: &str = "io.github.ogmutlu.hyperforest";
const OBJECT_PATH: &str = "/io/github/ogmutlu/hyperforest/Focus";
const INTERFACE: &str = "io.github.ogmutlu.hyperforest.Focus1";
const XML: &str = r#"
<node>
  <interface name="io.github.ogmutlu.hyperforest.Focus1">
    <method name="GetState">
      <arg name="state_json" type="s" direction="out"/>
    </method>
    <method name="Open"/>
    <method name="Pause"/>
    <method name="Resume"/>
    <method name="Finish"/>
  </interface>
</node>
"#;

struct PanelState(Mutex<String>);

pub fn install(app: &tauri::App) {
    app.manage(PanelState(Mutex::new(
        r#"{"focusName":"No active focus","timer":"00:00:00","running":false,"paused":false}"#
            .into(),
    )));
    let app = app.handle().clone();
    gio::bus_get(
        gio::BusType::Session,
        gio::Cancellable::NONE,
        move |result| {
            if let Err(error) = result.and_then(|bus| register(&bus, app)) {
                eprintln!("Hyperforest panel integration: {error}");
            }
        },
    );
}

fn register(bus: &gio::DBusConnection, app: tauri::AppHandle) -> Result<(), gio::glib::Error> {
    let interface = gio::DBusNodeInfo::for_xml(XML)?
        .lookup_interface(INTERFACE)
        .expect("Focus interface declared in introspection XML");
    bus.register_object(
        OBJECT_PATH,
        &interface,
        move |_, _, _, _, method, _, invocation| {
            let state = app.state::<PanelState>();
            let result = match method {
                "GetState" => state
                    .0
                    .lock()
                    .map(|json| Some((json.as_str(),).to_variant()))
                    .map_err(|error| error.to_string()),
                "Open" => {
                    crate::tray::show_window(&app);
                    Ok(None)
                }
                "Pause" | "Resume" | "Finish" => app
                    .emit_to(
                        "main",
                        "hyperforest-tray-action",
                        method.to_ascii_lowercase(),
                    )
                    .map(|_| None)
                    .map_err(|error| error.to_string()),
                _ => Err("Unknown Hyperforest panel action.".into()),
            };
            match result {
                Ok(reply) => invocation.return_value(reply.as_ref()),
                Err(error) => invocation
                    .return_dbus_error("io.github.ogmutlu.hyperforest.Focus1.Failed", &error),
            }
        },
        |_, _, _, _, _| ().to_variant(),
        |_, _, _, _, _, _| false,
    )?;
    // The exported object and bus name belong to this process for its lifetime.
    gio::bus_own_name_on_connection(
        bus,
        BUS_NAME,
        gio::BusNameOwnerFlags::DO_NOT_QUEUE,
        |_, _| {},
        |_, name| eprintln!("Hyperforest could not own the panel bus name {name}."),
    );
    Ok(())
}

pub fn update(app: &tauri::AppHandle, snapshot: &impl serde::Serialize) {
    if let Ok(mut state) = app.state::<PanelState>().0.lock() {
        if let Ok(json) = serde_json::to_string(snapshot) {
            *state = json;
        }
    }
}
