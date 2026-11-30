#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    io::{self, BufRead, BufReader},
    path::Path,
    process::{Child, Command, Stdio},
    sync::{mpsc, Mutex},
    thread,
    time::Duration,
};
use tauri::{utils::config::FrontendDist, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};

struct DesktopRuntime(Child);

enum Launch {
    Starting,
    Ready(DesktopRuntime),
    Closed,
}

const LAUNCH_HTML: &str = include_str!("launch.html");
const WORKSPACE_LOADING_HTML: &str = include_str!("../../client/workspace-loading.html");
const WORKSPACE_LOADING_CSS: &str = include_str!("../../client/workspace-loading.css");

fn launch_page(failed: bool) -> String {
    let content = if failed {
        "<main class=\"launch-error\" role=\"alert\"><p>Could not open the workspace. Quit other copies of Socratica or its development server, then reopen the app.</p></main>"
    } else {
        WORKSPACE_LOADING_HTML
    };
    LAUNCH_HTML
        .replace("/* workspace-loading.css */", WORKSPACE_LOADING_CSS)
        .replace("__CONTENT__", content)
}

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
        let suffix = std::env::consts::EXE_SUFFIX;
        let mut command = Command::new(binaries.join(format!("socratica-node{suffix}")));
        command
            .arg(resources.join("desktop-runtime.mjs"))
            .arg(binaries.join(format!("socratica-workerd{suffix}")))
            .env("SOCRATICA_APP_DATA", data)
            .env_remove("NODE_OPTIONS")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let mut runtime = Self(command.spawn()?);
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
        .register_uri_scheme_protocol("socratica-start", |_context, request| {
            tauri::http::Response::builder()
                .header(
                    tauri::http::header::CONTENT_TYPE,
                    "text/html; charset=utf-8",
                )
                .header(tauri::http::header::CACHE_CONTROL, "no-store")
                .body(launch_page(request.uri().path() == "/unavailable").into_bytes())
                .expect("static launch response")
        })
        .setup(|app| {
            let config = &app.config().app.windows[0];
            if config.create {
                return Ok(());
            }
            let resources = app.path().resource_dir()?.join("desktop-runtime");
            let data = app.path().app_data_dir()?;
            let Some(FrontendDist::Url(runtime_url)) = &app.config().build.frontend_dist else {
                return Err(io::Error::other("The standalone runtime URL is missing").into());
            };
            let runtime_url = runtime_url.clone();
            app.manage(Mutex::new(Launch::Starting));
            let mut startup = config.clone();
            startup.url = WebviewUrl::CustomProtocol("socratica-start://localhost/".parse()?);
            let unavailable = "socratica-start://localhost/unavailable".parse::<tauri::Url>()?;
            let window = WebviewWindowBuilder::from_config(app, &startup)?
                .on_new_window(|url, _features| {
                    if cfg!(target_os = "macos") && url.as_str() == "https://www.tldraw.com/" {
                        thread::spawn(move || {
                            if let Err(error) =
                                Command::new("/usr/bin/open").arg(url.as_str()).status()
                            {
                                eprintln!("Socratica could not open tldraw: {error}");
                            }
                        });
                    }
                    tauri::webview::NewWindowResponse::Deny
                })
                .build()?;
            thread::spawn(move || {
                let result = DesktopRuntime::start(&resources, &data);
                let state = window.state::<Mutex<Launch>>();
                let Ok(mut launch) = state.lock() else { return };
                if matches!(*launch, Launch::Closed) {
                    return;
                }
                match result {
                    Ok(runtime) => {
                        *launch = Launch::Ready(runtime);
                        drop(launch);
                        if let Err(error) = window.navigate(runtime_url) {
                            eprintln!("Socratica navigation: {error}");
                            let _ = window.navigate(unavailable.clone());
                        }
                    }
                    Err(error) => {
                        drop(launch);
                        eprintln!("Socratica startup: {error}");
                        let _ = window.navigate(unavailable.clone());
                    }
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("could not open Socratica")
        .run(|app, event| {
            if matches!(event, RunEvent::Exit) {
                if let Some(launch) = app.try_state::<Mutex<Launch>>() {
                    if let Ok(mut state) = launch.lock() {
                        if let Launch::Ready(runtime) =
                            std::mem::replace(&mut *state, Launch::Closed)
                        {
                            drop(state);
                            drop(runtime);
                        }
                    }
                }
            }
        });
}
