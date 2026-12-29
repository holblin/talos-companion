use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, path::Path};

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Retention {
    pub recovery_keep_last: usize,
    pub snapshot_keep_last: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub calendar: Option<Calendar>,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Calendar {
    pub daily: usize,
    pub weekly: usize,
    pub monthly: usize,
}

impl Default for Calendar {
    fn default() -> Self {
        Self {
            daily: 7,
            weekly: 4,
            monthly: 12,
        }
    }
}

fn archive_time(name: &str) -> Option<time::OffsetDateTime> {
    let (seconds, suffix) = name
        .strip_prefix("companion-")?
        .strip_suffix(".tcb")?
        .split_once('-')?;
    if suffix.len() != 8
        || !suffix.bytes().all(|b| b.is_ascii_hexdigit())
        || !seconds.bytes().all(|b| b.is_ascii_digit())
    {
        return None;
    }
    time::OffsetDateTime::from_unix_timestamp(seconds.parse().ok()?).ok()
}

impl Retention {
    pub fn unlimited(self) -> bool {
        self.calendar.is_none() && self.recovery_keep_last == 0
    }

    /// Input is in destination-specific legacy order, current archive first.
    pub fn expired<T>(self, files: Vec<T>, current: &str, name: impl Fn(&T) -> &str) -> Vec<T> {
        let Some(calendar) = self.calendar else {
            if self.unlimited() {
                return Vec::new();
            }
            return files.into_iter().skip(self.recovery_keep_last).collect();
        };
        let mut dated: Vec<_> = files
            .into_iter()
            .filter_map(|file| {
                let at = archive_time(name(&file))?;
                Some((at, file))
            })
            .collect();
        dated.sort_by(|(a, x), (b, y)| {
            b.cmp(a)
                .then_with(|| (name(y) == current).cmp(&(name(x) == current)))
                .then_with(|| name(y).cmp(name(x)))
        });
        use std::collections::HashSet;
        let (mut days, mut weeks, mut months) = (HashSet::new(), HashSet::new(), HashSet::new());
        dated
            .into_iter()
            .filter_map(|(at, file)| {
                let date = at.date();
                let (year, week, _) = date.to_iso_week_date();
                // All tiers observe the same file even when another tier keeps it.
                let daily = days.len() < calendar.daily && days.insert(date);
                let weekly = weeks.len() < calendar.weekly && weeks.insert((year, week));
                let monthly =
                    months.len() < calendar.monthly && months.insert((date.year(), date.month()));
                (!daily && !weekly && !monthly && name(&file) != current).then_some(file)
            })
            .collect()
    }
}

pub fn recovery_name(name: &str) -> bool {
    name.starts_with("companion-")
        && name.ends_with(".tcb")
        && name
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'.'))
}

/// Only complete, regular recovery files qualify; always protect the file just committed.
pub fn recovery_files(dir: &Path, keep: Retention, current: &str) -> anyhow::Result<usize> {
    if keep.unlimited() {
        return Ok(0);
    }
    let mut files = Vec::new();
    for entry in std::fs::read_dir(dir)? {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if recovery_name(&name) && entry.file_type()?.is_file() {
            files.push((name, entry.metadata()?.modified()?));
        }
    }
    files.sort_by(|(a, at), (b, bt)| {
        (b == current)
            .cmp(&(a == current))
            .then_with(|| bt.cmp(at))
            .then_with(|| b.cmp(a))
    });
    let mut removed = 0;
    for (name, _) in keep.expired(files, current, |file| &file.0) {
        std::fs::remove_file(dir.join(name))?;
        removed += 1;
    }
    Ok(removed)
}

/// Omni uses <cluster-uuid>/<16-hex reverse UNIX timestamp>.snapshot.
/// Unknown objects, symlinks, and multipart staging files are never candidates.
pub type Snapshots = BTreeMap<String, Vec<(u64, String)>>;

pub fn snapshot_time(name: &str) -> Option<u64> {
    let hex = name.strip_suffix(".snapshot")?;
    if hex.len() != 16 || !hex.bytes().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let timestamp = u64::from_str_radix(hex, 16).ok()?.wrapping_neg();
    (timestamp > 0 && timestamp <= crate::runtime::model::now().saturating_add(300))
        .then_some(timestamp)
}

pub fn inventory(root: &Path) -> anyhow::Result<Snapshots> {
    if !root.join("omni").is_dir() {
        return Ok(BTreeMap::new());
    }
    let mut clusters = BTreeMap::new();
    for entry in std::fs::read_dir(root.join("omni"))? {
        let entry = entry?;
        let cluster = entry.file_name().to_string_lossy().into_owned();
        if !entry.file_type()?.is_dir() || uuid::Uuid::parse_str(&cluster).is_err() {
            continue;
        }
        let mut snapshots = Vec::new();
        for entry in std::fs::read_dir(entry.path())? {
            let entry = entry?;
            let name = entry.file_name().to_string_lossy().into_owned();
            let Some(timestamp) = snapshot_time(&name) else {
                continue;
            };
            if !entry.file_type()?.is_file() {
                continue;
            }
            snapshots.push((timestamp, name));
        }
        snapshots.sort_by(|a, b| b.cmp(a));
        clusters.insert(cluster, snapshots);
    }
    Ok(clusters)
}

pub fn snapshot_paths(root: &Path, keep: usize) -> anyhow::Result<Vec<std::path::PathBuf>> {
    if keep == 0 {
        return Ok(Vec::new());
    }
    let clusters = inventory(root)?;
    let mut paths = Vec::new();
    for (cluster, snapshots) in clusters {
        for (_, name) in snapshots.into_iter().skip(keep) {
            let key = format!("{cluster}/{name}");
            paths.push(root.join("omni").join(&key));
            let prefix = format!(
                ".bucket-{}.object-{}",
                URL_SAFE_NO_PAD.encode("omni"),
                URL_SAFE_NO_PAD.encode(&key)
            );
            for suffix in [".metadata.json", ".internal.json"] {
                paths.push(root.join(format!("{prefix}{suffix}")));
            }
        }
    }
    Ok(paths)
}

/// Called under the same exclusive source lock as snapshot creation, after its durable commit.
pub fn received_snapshots(root: &Path, keep: usize) -> anyhow::Result<usize> {
    let paths = snapshot_paths(root, keep)?;
    let mut removed = 0;
    for path in paths {
        match std::fs::remove_file(&path) {
            Ok(()) => {
                if path.extension().is_some_and(|e| e == "snapshot") {
                    removed += 1;
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => return Err(e.into()),
        }
    }
    Ok(removed)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn keeps_newest_per_cluster_and_leaves_foreign_and_multipart_files() {
        let root = tempfile::tempdir().unwrap();
        for cluster in [uuid::Uuid::new_v4(), uuid::Uuid::new_v4()] {
            let dir = root.path().join("omni").join(cluster.to_string());
            std::fs::create_dir_all(&dir).unwrap();
            for seconds in [100u64, 200, 300] {
                let name = format!("{:016X}.snapshot", seconds.wrapping_neg());
                std::fs::write(dir.join(&name), b"snapshot").unwrap();
                let prefix = format!(
                    ".bucket-{}.object-{}",
                    URL_SAFE_NO_PAD.encode("omni"),
                    URL_SAFE_NO_PAD.encode(format!("{cluster}/{name}"))
                );
                std::fs::write(root.path().join(format!("{prefix}.metadata.json")), b"{}").unwrap();
            }
            std::fs::write(dir.join("manual.snapshot"), b"foreign file").unwrap();
        }
        std::fs::write(
            root.path().join(".upload_id-example.part-1"),
            b"pending upload",
        )
        .unwrap();
        assert_eq!(received_snapshots(root.path(), 2).unwrap(), 2);
        assert_eq!(received_snapshots(root.path(), 2).unwrap(), 0);
        assert_eq!(received_snapshots(root.path(), 0).unwrap(), 0);
        assert!(root.path().join(".upload_id-example.part-1").exists());
        assert_eq!(
            std::fs::read_dir(root.path())
                .unwrap()
                .filter(|e| e
                    .as_ref()
                    .unwrap()
                    .file_name()
                    .to_string_lossy()
                    .ends_with(".metadata.json"))
                .count(),
            4
        );
        for cluster in std::fs::read_dir(root.path().join("omni")).unwrap() {
            let dir = cluster.unwrap().path();
            assert!(dir.join("manual.snapshot").exists());
            assert!(
                !dir.join(format!("{:016X}.snapshot", 100u64.wrapping_neg()))
                    .exists()
            );
        }
    }
    #[test]
    fn calendar_uses_utc_periods_and_preserves_unrecognized_files() {
        let dir = tempfile::tempdir().unwrap();
        // Monday Jan 4, 2021. Jan 1 and Dec 31 share an ISO week.
        let name = |offset: i64| format!("companion-{}-abcd1234.tcb", 1609718400 + offset);
        let day = 86400;
        for offset in [0, 1, -day, -3 * day, -4 * day, -40 * day, -90 * day] {
            std::fs::write(dir.path().join(name(offset)), b"file").unwrap();
        }
        std::fs::write(dir.path().join("companion-1-manual.tcb"), b"file").unwrap();
        let policy = Retention {
            recovery_keep_last: 0,
            snapshot_keep_last: 30,
            calendar: Some(Calendar {
                daily: 1,
                weekly: 2,
                monthly: 2,
            }),
        };
        assert_eq!(
            recovery_files(dir.path(), policy, &name(-90 * day)).unwrap(),
            3
        );
        for offset in [1, -day, -4 * day, -90 * day] {
            assert!(dir.path().join(name(offset)).exists());
        }
        assert!(dir.path().join("companion-1-manual.tcb").exists());
    }

    #[test]
    fn recovery_retention_protects_current_and_ignores_other_files() {
        let dir = tempfile::tempdir().unwrap();
        for name in [
            "companion-100-a.tcb",
            "companion-200-b.tcb",
            "companion-300-c.tcb",
            "other.txt",
            ".partial",
        ] {
            std::fs::write(dir.path().join(name), b"file").unwrap();
        }
        assert_eq!(
            recovery_files(
                dir.path(),
                Retention {
                    recovery_keep_last: 1,
                    snapshot_keep_last: 30,
                    calendar: None
                },
                "companion-100-a.tcb"
            )
            .unwrap(),
            2
        );
        assert!(dir.path().join("companion-100-a.tcb").exists());
        assert!(dir.path().join("other.txt").exists());
        assert!(dir.path().join(".partial").exists());
    }
}
