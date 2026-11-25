#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    io::{self, BufRead, BufReader},
    path::Path,
    process::{Child, Command, Stdio},
    sync::{mpsc, Mutex},
    thread,
    time::Duration,
};
use tauri::{Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};

struct DesktopRuntime(Child);

impl Drop for DesktopRuntime {
    fn drop(&mut self) {
        // EOF also reaches the runtime if the native process is terminated unexpectedly.
        drop(self.0.stdin.take());
        for _ in 0..40 {
            if matches!(self.0.try_wait(), Ok(Some(_))) {
                return;
            }
            thread::sleep(Duration::from_millis(25));
        }
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

impl DesktopRuntime {
    fn start(resources: &Path, data: &Path) -> io::Result<Self> {
        let executable = std::env::current_exe()?;
        let binaries = executable
            .parent()
            .ok_or_else(|| io::Error::other("Missing app binaries"))?;
        std::fs::create_dir_all(data)?;
        let mut runtime = Self(
            Command::new(binaries.join("socratica-node"))
                .arg(resources.join("desktop-runtime.mjs"))
                .arg(binaries.join("socratica-workerd"))
                .env("SOCRATICA_APP_DATA", data)
                .env_remove("NODE_OPTIONS")
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .spawn()?,
        );
        let output = runtime
            .0
            .stdout
            .take()
            .ok_or_else(|| io::Error::other("Missing startup output"))?;
        let (sender, receiver) = mpsc::channel();
        thread::spawn(move || {
            let ready = BufReader::new(output)
                .lines()
                .next()
                .is_some_and(|line| line.is_ok_and(|line| line == "ready"));
            let _ = sender.send(ready);
        });
        if receiver.recv_timeout(Duration::from_secs(12)) == Ok(true) {
            Ok(runtime)
        } else {
            Err(io::Error::other("The local runtime could not start"))
        }
    }
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let config = &app.config().app.windows[0];
            if config.create {
                return Ok(());
            }
            let resources = app.path().resource_dir()?.join("desktop-runtime");
            let data = app.path().app_data_dir()?;
            match DesktopRuntime::start(&resources, &data) {
                Ok(runtime) => {
                    app.manage(Mutex::new(Some(runtime)));
                    WebviewWindowBuilder::from_config(app, config)?.build()?;
                }
                Err(error) => {
                    eprintln!("Socratica startup: {error}");
                    let mut fallback = config.clone();
                    fallback.url = WebviewUrl::External("about:blank".parse()?);
                    WebviewWindowBuilder::from_config(app, &fallback)?
                        .on_page_load(|window, _| {
                            let _ = window.eval("document.body.style = 'max-width:42rem;margin:12vh auto;padding:2rem;font:18px system-ui;color:#241c36'; document.body.innerHTML = '<h1>Socratica could not start</h1><p>Quit other copies of Socratica or its development server, then open the app again.</p>'");
                        })
                        .build()?;
                }
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("could not open Socratica")
        .run(|app, event| {
            if matches!(event, RunEvent::Exit) {
                if let Some(runtime) = app.try_state::<Mutex<Option<DesktopRuntime>>>() {
                    if let Ok(mut slot) = runtime.lock() {
                        drop(slot.take());
                    }
                }
            }
        });
}
