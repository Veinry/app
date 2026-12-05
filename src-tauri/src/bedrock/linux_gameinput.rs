use std::{
    collections::{BTreeMap, HashSet},
    path::{Path, PathBuf},
};

use miniz_oxide::inflate::TINFLStatus;
use miniz_oxide::inflate::core::{DecompressorOxide, decompress, inflate_flags};

use crate::error::LauncherError;

const OLE_MAGIC: [u8; 8] = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const FREE_SECT: u32 = 0xFFFF_FFFF;
const END_OF_CHAIN: u32 = 0xFFFF_FFFE;
const VS_FIXEDFILEINFO_MAGIC: [u8; 4] = [0xbd, 0x04, 0xef, 0xfe]; // 0xFEEF04BD LE

pub const PLAYSTATION_PADS: &[(u16, u16)] = &[
    (0x054C, 0x05C4), // DualShock 4
    (0x054C, 0x09CC), // DualShock 4 v2
    (0x054C, 0x0BA0), // DualShock 4 wireless adapter
    (0x054C, 0x0CE6), // DualSense
    (0x054C, 0x0DF2), // DualSense Edge
];

fn u16_le(buf: &[u8], off: usize) -> Option<u16> {
    let b = buf.get(off..off + 2)?;
    Some(u16::from_le_bytes([b[0], b[1]]))
}

fn u32_le(buf: &[u8], off: usize) -> Option<u32> {
    let b = buf.get(off..off + 4)?;
    Some(u32::from_le_bytes([b[0], b[1], b[2], b[3]]))
}

fn u64_le(buf: &[u8], off: usize) -> Option<u64> {
    let b = buf.get(off..off + 8)?;
    Some(u64::from_le_bytes([
        b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7],
    ]))
}

pub fn msi_embedded_cab(msi: &[u8]) -> Option<Vec<u8>> {
    if msi.get(..8) != Some(&OLE_MAGIC) {
        return None;
    }
    let ssz = 1usize << (u16_le(msi, 0x1e)? as usize);
    let mssz = 1usize << (u16_le(msi, 0x20)? as usize);
    let dir0 = u32_le(msi, 0x30)?;
    let minicut = u32_le(msi, 0x38)? as usize;
    let minifat0 = u32_le(msi, 0x3c)?;
    let difat0 = u32_le(msi, 0x44)?;
    let ndifat = u32_le(msi, 0x48)? as usize;

    let sect = |n: u32| -> Option<&[u8]> {
        let start = (n as usize).checked_add(1)?.checked_mul(ssz)?;
        let end = start.checked_add(ssz)?;
        msi.get(start..end)
    };

    let mut difat = Vec::with_capacity(109);
    for i in 0..109 {
        difat.push(u32_le(msi, 0x4c + i * 4)?);
    }
    let mut nxt = difat0;
    for _ in 0..ndifat {
        if nxt == FREE_SECT || nxt == END_OF_CHAIN {
            break;
        }
        let s = sect(nxt)?;
        let count = ssz / 4;
        for i in 0..count.saturating_sub(1) {
            difat.push(u32_le(s, i * 4)?);
        }
        nxt = u32_le(s, (count - 1) * 4)?;
    }

    let mut fat = Vec::new();
    for fs in difat {
        if fs == FREE_SECT || fs == END_OF_CHAIN {
            continue;
        }
        let Some(s) = sect(fs) else {
            continue;
        };
        for i in 0..(ssz / 4) {
            fat.push(u32_le(s, i * 4)?);
        }
    }

    let chain = |start: u32| -> Vec<u32> {
        let mut out = Vec::new();
        let mut n = start;
        let mut seen = HashSet::new();
        while n != END_OF_CHAIN && n != FREE_SECT && (n as usize) < fat.len() && seen.insert(n) {
            out.push(n);
            n = fat[n as usize];
        }
        out
    };

    let rbig = |start: u32, sz: usize| -> Vec<u8> {
        let ch = chain(start);
        let mut out = Vec::with_capacity(sz.min(ch.len() * ssz));
        for n in ch {
            if let Some(s) = sect(n) {
                out.extend_from_slice(s);
            }
        }
        out.truncate(sz);
        out
    };

    let dir_chain = chain(dir0);
    let dird = rbig(dir0, dir_chain.len() * ssz);
    let mut ents = Vec::new();
    for i in (0..dird.len()).step_by(128) {
        let Some(e) = dird.get(i..i + 128) else {
            break;
        };
        if u16_le(e, 64).unwrap_or(0) != 0 {
            let typ = e[66];
            let start = u32_le(e, 116).unwrap_or(FREE_SECT);
            let size = u64_le(e, 120).unwrap_or(0) as usize;
            ents.push((typ, start, size));
        }
    }

    let root = ents.iter().find(|(t, _, _)| *t == 5)?;
    let ministream = rbig(root.1, root.2);

    let mut mfat = Vec::new();
    for ms in chain(minifat0) {
        if let Some(s) = sect(ms) {
            for i in 0..(ssz / 4) {
                if let Some(v) = u32_le(s, i * 4) {
                    mfat.push(v);
                }
            }
        }
    }

    let rmini = |start: u32, sz: usize| -> Vec<u8> {
        let mut out = Vec::with_capacity(sz);
        let mut n = start;
        let mut seen = HashSet::new();
        while n != END_OF_CHAIN && n != FREE_SECT && (n as usize) < mfat.len() && seen.insert(n) {
            let off = (n as usize) * mssz;
            if let Some(slice) = ministream.get(off..off + mssz) {
                out.extend_from_slice(slice);
            }
            n = mfat[n as usize];
        }
        out.truncate(sz);
        out
    };

    for (typ, start, size) in ents {
        if typ != 2 || size < 4 {
            continue;
        }
        let head = if size >= minicut {
            rbig(start, size)
        } else {
            rmini(start, size)
        };
        if head.get(..4) == Some(b"MSCF") {
            return Some(head);
        }
    }

    None
}

pub fn cab_payload(cab: &[u8]) -> Vec<Vec<u8>> {
    if cab.get(..4) != Some(b"MSCF") {
        return Vec::new();
    }
    let Some(coff_files) = u32_le(cab, 16).map(|v| v as usize) else {
        return Vec::new();
    };
    let Some(cfolders) = u16_le(cab, 26).map(|v| v as usize) else {
        return Vec::new();
    };
    let Some(cfiles) = u16_le(cab, 28).map(|v| v as usize) else {
        return Vec::new();
    };
    let Some(flags) = u16_le(cab, 30) else {
        return Vec::new();
    };

    let mut o = 36usize;
    let mut cb_folder = 0usize;
    let mut cb_data = 0usize;
    if (flags & 4) != 0 {
        let Some(cb_header) = u16_le(cab, o).map(|v| v as usize) else {
            return Vec::new();
        };
        cb_folder = *cab.get(o + 2).unwrap_or(&0) as usize;
        cb_data = *cab.get(o + 3).unwrap_or(&0) as usize;
        o += 4 + cb_header;
    }

    let mut folders = Vec::with_capacity(cfolders);
    for _ in 0..cfolders {
        let Some(coff) = u32_le(cab, o).map(|v| v as usize) else {
            return Vec::new();
        };
        let Some(ndata) = u16_le(cab, o + 4).map(|v| v as usize) else {
            return Vec::new();
        };
        o += 8 + cb_folder;
        folders.push((coff, ndata));
    }

    let mut files = Vec::with_capacity(cfiles);
    let mut p = coff_files;
    for _ in 0..cfiles {
        let Some(cb) = u32_le(cab, p).map(|v| v as usize) else {
            return Vec::new();
        };
        let Some(uoff) = u32_le(cab, p + 4).map(|v| v as usize) else {
            return Vec::new();
        };
        let Some(ifol) = u16_le(cab, p + 8).map(|v| v as usize) else {
            return Vec::new();
        };
        p += 16;
        let Some(nul_pos) = cab.get(p..).and_then(|s| s.iter().position(|&b| b == 0)) else {
            return Vec::new();
        };
        p += nul_pos + 1;
        files.push((cb, uoff, ifol));
    }

    let mut fdata = Vec::with_capacity(folders.len());
    for (coff, ndata) in folders {
        let mut q = coff;
        let mut out = Vec::new();
        for _ in 0..ndata {
            let Some(cb_d) = u16_le(cab, q + 4).map(|v| v as usize) else {
                return Vec::new();
            };
            let Some(cb_u) = u16_le(cab, q + 6).map(|v| v as usize) else {
                return Vec::new();
            };
            q += 8 + cb_data;
            let Some(blk) = cab.get(q..q + cb_d) else {
                return Vec::new();
            };
            q += cb_d;
            if blk.get(..2) != Some(b"CK") {
                return Vec::new();
            }
            let dict_start = out.len().saturating_sub(32768);
            let dict_len = out.len() - dict_start;
            let mut work_buf = Vec::with_capacity(dict_len + cb_u.max(32768));
            work_buf.extend_from_slice(&out[dict_start..]);
            work_buf.resize(dict_len + cb_u.max(32768), 0);
            let mut decomp = DecompressorOxide::new();
            let (status, _in_read, out_written) = decompress(
                &mut decomp,
                &blk[2..],
                &mut work_buf,
                dict_len,
                inflate_flags::TINFL_FLAG_USING_NON_WRAPPING_OUTPUT_BUF,
            );
            if status != TINFLStatus::Done {
                return Vec::new();
            }
            out.extend_from_slice(&work_buf[dict_len..dict_len + out_written]);
        }
        fdata.push(out);
    }

    let mut results = Vec::with_capacity(files.len());
    for (cb, uoff, ifol) in files {
        if let Some(folder_bytes) = fdata.get(ifol)
            && let Some(slice) = folder_bytes.get(uoff..uoff + cb)
        {
            results.push(slice.to_vec());
        }
    }
    results
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum PeKind {
    Dll,
    Exe,
}

fn pe_kind(data: &[u8]) -> Option<PeKind> {
    if data.get(..2) != Some(b"MZ") || data.len() < 0x40 {
        return None;
    }
    let pe = u32_le(data, 0x3c)? as usize;
    if data.get(pe..pe + 4) != Some(b"PE\0\0") {
        return None;
    }
    let chars = u16_le(data, pe + 22)?;
    if (chars & 0x2000) != 0 {
        Some(PeKind::Dll)
    } else {
        Some(PeKind::Exe)
    }
}

fn pe_file_version(data: &[u8]) -> Option<(u16, u16, u16, u16)> {
    let at = data
        .windows(4)
        .position(|w| w == VS_FIXEDFILEINFO_MAGIC)?;
    let high = u32_le(data, at + 8)?;
    let low = u32_le(data, at + 12)?;
    Some((
        (high >> 16) as u16,
        (high & 0xFFFF) as u16,
        (low >> 16) as u16,
        (low & 0xFFFF) as u16,
    ))
}

pub fn gameinput_redist_ok(prefix: &Path) -> bool {
    let x64 = prefix.join("drive_c/Program Files/Microsoft GameInput/x64");
    x64.join("GameInputRedist.dll").is_file() && x64.join("GameInputRedistService.exe").is_file()
}

pub fn install_gameinput_from_msi(prefix: &Path, game_dir: &Path) -> Result<bool, LauncherError> {
    let msi_path = game_dir.join("Installers/GameInputRedist.msi");
    if !msi_path.is_file() {
        return Ok(gameinput_redist_ok(prefix));
    }

    let msi_bytes = std::fs::read(&msi_path)?;
    let Some(cab) = msi_embedded_cab(&msi_bytes) else {
        return Ok(gameinput_redist_ok(prefix));
    };
    let payloads = cab_payload(&cab);

    let mut dlls: Vec<Vec<u8>> = Vec::new();
    let mut exes: Vec<Vec<u8>> = Vec::new();
    for item in payloads {
        match pe_kind(&item) {
            Some(PeKind::Dll) => dlls.push(item),
            Some(PeKind::Exe) => exes.push(item),
            None => {}
        }
    }
    dlls.sort_by_key(|b| std::cmp::Reverse(b.len()));
    exes.sort_by_key(|b| std::cmp::Reverse(b.len()));

    if dlls.is_empty() || exes.is_empty() {
        return Ok(gameinput_redist_ok(prefix));
    }

    let x64 = prefix.join("drive_c/Program Files/Microsoft GameInput/x64");
    let x86 = prefix.join("drive_c/Program Files/Microsoft GameInput/x86");
    let sys32 = prefix.join("drive_c/windows/system32");

    let needs_update = if gameinput_redist_ok(prefix) {
        let bundled_ver = pe_file_version(&dlls[0]);
        let installed_ver = std::fs::read(x64.join("GameInputRedist.dll"))
            .ok()
            .and_then(|b| pe_file_version(&b));
        match (bundled_ver, installed_ver) {
            (Some(b), Some(i)) => b > i,
            (Some(_), None) => true,
            _ => false,
        }
    } else {
        true
    };

    if needs_update {
        std::fs::create_dir_all(&x64)?;
        std::fs::create_dir_all(&sys32)?;
        std::fs::write(x64.join("GameInputRedist.dll"), &dlls[0])?;
        std::fs::write(sys32.join("GameInputRedist.dll"), &dlls[0])?;
        std::fs::write(x64.join("GameInputRedistService.exe"), &exes[0])?;
        if let Some(bridge) = dlls.get(1) {
            std::fs::write(x64.join("GameInputBridge.dll"), bridge)?;
        }
        if let Some(proxy) = exes.get(1) {
            std::fs::write(x64.join("GameInputRawInputProxy.exe"), proxy)?;
        }
        if let Some(dll32) = dlls.get(2) {
            std::fs::create_dir_all(&x86)?;
            std::fs::write(x86.join("GameInputRedist.dll"), dll32)?;
        }
    }

    Ok(gameinput_redist_ok(prefix))
}

fn hid_application_usages(descriptor: &[u8]) -> Vec<(u16, u16)> {
    let mut usages = Vec::new();
    let mut page: u16 = 0;
    let mut pages: Vec<u16> = Vec::new();
    let mut local: Vec<(u16, u16)> = Vec::new();
    let mut depth: usize = 0;
    let mut i = 0usize;
    let end = descriptor.len();

    while i < end {
        let prefix = descriptor[i];
        if prefix == 0xFE {
            if i + 1 >= end {
                break;
            }
            i += 3 + (descriptor[i + 1] as usize);
            continue;
        }
        let size = match prefix & 0x03 {
            0 => 0usize,
            1 => 1usize,
            2 => 2usize,
            _ => 4usize,
        };
        if i + 1 + size > end {
            break;
        }
        let mut data = 0u32;
        for b in 0..size {
            data |= (descriptor[i + 1 + b] as u32) << (8 * b);
        }
        i += 1 + size;
        let tag = prefix & 0xFC;
        match tag {
            0x04 => page = data as u16,
            0xA4 => pages.push(page),
            0xB4 => {
                if let Some(p) = pages.pop() {
                    page = p;
                }
            }
            0x08 => {
                if size == 4 {
                    local.push(((data >> 16) as u16, (data & 0xFFFF) as u16));
                } else {
                    local.push((page, data as u16));
                }
            }
            0xA0 => {
                if depth == 0 && data == 0x01 && !local.is_empty() {
                    usages.push(local[0]);
                }
                depth += 1;
                local.clear();
            }
            0xC0 => {
                depth = depth.saturating_sub(1);
                local.clear();
            }
            0x80 | 0x90 | 0xB0 => local.clear(),
            _ => {}
        }
    }
    usages
}

fn parse_hid_id(uevent: &str) -> Option<(u16, u16)> {
    for line in uevent.lines() {
        if let Some(rest) = line.strip_prefix("HID_ID=") {
            let mut parts = rest.split(':');
            let _bus = parts.next()?;
            let vid = u16::from_str_radix(parts.next()?, 16).ok()?;
            let pid = u16::from_str_radix(parts.next()?, 16).ok()?;
            return Some((vid, pid));
        }
    }
    None
}

fn is_controller_hid(vid: u16, usages: &[(u16, u16)]) -> bool {
    if vid == 0x28DE {
        return true;
    }
    usages.iter().any(|&(p, u)| {
        matches!((p, u), (0x01, 0x04) | (0x01, 0x05) | (0x01, 0x08)) || p == 0x02 || p == 0x05
    })
}

pub fn collect_hidraw_block_list() -> Vec<(u16, u16)> {
    let mut devices: BTreeMap<(u16, u16), Vec<(u16, u16)>> = BTreeMap::new();
    let Ok(rd) = std::fs::read_dir("/sys/class/hidraw") else {
        return PLAYSTATION_PADS.to_vec();
    };
    for entry in rd.flatten() {
        let name = entry.file_name();
        let dev_path = PathBuf::from("/dev").join(&name);
        if std::fs::OpenOptions::new()
            .read(true)
            .write(true)
            .open(&dev_path)
            .is_err()
        {
            continue;
        }
        let dev_dir = entry.path().join("device");
        let Ok(uevent) = std::fs::read_to_string(dev_dir.join("uevent")) else {
            continue;
        };
        let Ok(descriptor) = std::fs::read(dev_dir.join("report_descriptor")) else {
            continue;
        };
        if let Some(ident) = parse_hid_id(&uevent) {
            devices
                .entry(ident)
                .or_default()
                .extend(hid_application_usages(&descriptor));
        }
    }

    let mut out: Vec<(u16, u16)> = devices
        .into_iter()
        .filter(|((vid, _), usages)| !usages.is_empty() && !is_controller_hid(*vid, usages))
        .map(|(ident, _)| ident)
        .collect();

    for &pad in PLAYSTATION_PADS {
        if !out.contains(&pad) {
            out.push(pad);
        }
    }
    out
}

pub fn build_gameinput_and_hidraw_reg_entries(has_gameinput: bool) -> String {
    let mut reg = String::from("Windows Registry Editor Version 5.00\r\n\r\n");

    if has_gameinput {
        reg.push_str(
            "[HKEY_LOCAL_MACHINE\\Software\\Microsoft\\GameInput]\r\n\
             \"RedistDir\"=\"C:\\\\Program Files\\\\Microsoft GameInput\\\\x64\"\r\n\r\n\
             [HKEY_LOCAL_MACHINE\\Software\\Wow6432Node\\Microsoft\\GameInput]\r\n\
             \"RedistDir\"=\"C:\\\\Program Files\\\\Microsoft GameInput\\\\x64\"\r\n\r\n\
             [HKEY_LOCAL_MACHINE\\System\\CurrentControlSet\\Services\\GameInputRedistService]\r\n\
             \"DisplayName\"=\"GameInput Redist Service\"\r\n\
             \"Description\"=\"GameInput Redist Service\"\r\n\
             \"ImagePath\"=\"C:\\\\Program Files\\\\Microsoft GameInput\\\\x64\\\\GameInputRedistService.exe\"\r\n\
             \"ObjectName\"=\"LocalSystem\"\r\n\
             \"ErrorControl\"=dword:00000000\r\n\
             \"Start\"=dword:00000003\r\n\
             \"Type\"=dword:00000010\r\n\r\n",
        );
    }

    reg.push_str(
        "[HKEY_LOCAL_MACHINE\\Software\\Microsoft\\WindowsRuntime\\ActivatableClassId\\Microsoft.Windows.Storage.Pickers.FileOpenPicker]\r\n\
         \"DllPath\"=\"C:\\\\windows\\\\system32\\\\windows.storage.dll\"\r\n\r\n\
         [HKEY_LOCAL_MACHINE\\Software\\Microsoft\\WindowsRuntime\\ActivatableClassId\\Windows.Storage.Pickers.FileSavePicker]\r\n\
         \"DllPath\"=\"C:\\\\windows\\\\system32\\\\windows.storage.dll\"\r\n\r\n",
    );

    for (vid, pid) in collect_hidraw_block_list() {
        reg.push_str(&format!(
            "[HKEY_LOCAL_MACHINE\\System\\CurrentControlSet\\Services\\winebus\\Devices\\{vid:04x}/{pid:04x}]\r\n\
             \"Hidraw\"=dword:00000000\r\n\r\n"
        ));
    }

    reg
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_hid_usages_and_identifies_non_controllers() {
        // Generic Desktop (0x01) Mouse (0x02) Application Collection (0xA1 0x01) ... End Collection (0xC0)
        let mouse_desc = [0x05, 0x01, 0x09, 0x02, 0xA1, 0x01, 0xC0];
        let usages = hid_application_usages(&mouse_desc);
        assert_eq!(usages, vec![(0x01, 0x02)]);
        assert!(!is_controller_hid(0x046D, &usages));

        // Generic Desktop (0x01) Gamepad (0x05)
        let pad_desc = [0x05, 0x01, 0x09, 0x05, 0xA1, 0x01, 0xC0];
        let pad_usages = hid_application_usages(&pad_desc);
        assert_eq!(pad_usages, vec![(0x01, 0x05)]);
        assert!(is_controller_hid(0x045E, &pad_usages));
    }

    #[test]
    fn builds_gameinput_and_hidraw_reg_payload() {
        let reg = build_gameinput_and_hidraw_reg_entries(true);
        assert!(reg.contains("RedistDir"));
        assert!(reg.contains("GameInputRedistService.exe"));
        assert!(reg.contains("054c/0ce6"));
    }
}
