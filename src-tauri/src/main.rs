// No console window beside the app on Windows release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Started by an AI's program to use the studio: no window, no second studio.
    if std::env::args_os().nth(1).is_some_and(|arg| arg == "--mcp") {
        if let Err(error) = studio_lib::run_mcp() {
            eprintln!("{error}");
            std::process::exit(1);
        }
        return;
    }
    studio_lib::run()
}
