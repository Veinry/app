use veinry_launcher_lib::{bedrock, db::LauncherDb, xbox_auth};

#[test]
fn detects_local_bedrock_runtime_and_xbox_folders_cleanly() {
    let db = LauncherDb::open_in_memory().expect("in-memory SQLite should open");
    let versions = bedrock::scan_and_sync_bedrock_versions(&db).expect("scan should succeed");
    for v in &versions {
        assert!(!v.version.is_empty());
        assert!(!v.install_dir.is_empty());
    }

    #[cfg(target_os = "windows")]
    {
        // On Windows environments with Bedrock installed, verify parsed metadata is valid
        for v in &versions {
            assert!(!v.version.is_empty());
            assert!(!v.install_dir.is_empty());
            println!(
                "DETECTED_BEDROCK: id={} version={} raw={} kind={:?} dir={} com_mojang={:?}",
                v.id, v.version, v.raw_version, v.runtime_kind, v.install_dir, v.com_mojang_dir
            );
        }
    }

    let accounts = xbox_auth::scan_local_windows_xbox_accounts(&db).expect("xbox scan should succeed");
    for a in &accounts {
        println!("DETECTED_XBOX: xuid={} gamertag={}", a.xuid, a.gamertag);
    }

    #[cfg(target_os = "windows")]
    {
        let tmp = tempfile::tempdir().expect("tempdir");
        let dirs = bedrock::ensure_windows_vclibs_for_install_dir(tmp.path());
        if !dirs.is_empty() {
            for dll in [
                "vccorlib140_app.dll",
                "vcruntime140_1_app.dll",
                "msvcp140_app.dll",
                "vcruntime140_app.dll",
            ] {
                assert!(
                    tmp.path().join(dll).is_file(),
                    "Expected VCLibs DLL {} to be copied into isolated runtime dir",
                    dll
                );
            }
        }
    }

    #[cfg(target_os = "linux")]
    {
        if let Some(base) = directories::BaseDirs::new() {
            let msi_game_dir = base
                .data_local_dir()
                .join("veinry/versions/linux-gdk-release-26.65");
            if msi_game_dir.join("Installers/GameInputRedist.msi").is_file() {
                let tmp = tempfile::tempdir().expect("tempdir");
                let ok = bedrock::linux_gameinput::install_gameinput_from_msi(
                    tmp.path(),
                    &msi_game_dir,
                )
                .expect("GameInputRedist.msi extraction should not error");
                assert!(
                    ok,
                    "Expected GameInputRedist.dll and GameInputRedistService.exe to be extracted from real MSI"
                );
            }
        }
    }
}
