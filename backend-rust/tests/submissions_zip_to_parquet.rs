//! Smoke test for the zip -> parquet path in the vendored `secinfra` crate.
//!
//! Exercises the two dependencies bumped for the Dependabot alerts in #93:
//! `zip` (reading a deflated archive) and `parquet`/`arrow` (writing and reading back).

use std::fs::File;
use std::io::Write;
use std::path::PathBuf;

use parquet::file::reader::{FileReader, SerializedFileReader};
use parquet::record::Field;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

fn scratch_dir(name: &str) -> PathBuf {
    let dir = PathBuf::from(env!("CARGO_TARGET_TMPDIR")).join(name);
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).expect("create scratch dir");
    dir
}

/// `workers == 1` takes the serial route; `workers > 1` takes the parallel route,
/// which lists names with `collect_cik_filenames` and reopens entries by name.
fn deflated_submissions_zip_becomes_parquet_rows(workers: usize) {
    let dir = scratch_dir(&format!("submissions_zip_to_parquet_{workers}"));
    let zip_path = dir.join("submissions.zip");
    let parquet_path = dir.join("submissions.parquet");

    let mut zip = ZipWriter::new(File::create(&zip_path).expect("create zip"));
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    // Main file: rows live under filings.recent.
    zip.start_file("CIK0000000001.json", options).unwrap();
    zip.write_all(
        br#"{"filings":{"recent":{"accessionNumber":["0000000001-26-000001","0000000001-26-000002"],"form":["8-K","10-Q"]}}}"#,
    )
    .unwrap();
    // Overflow file: rows live at the root.
    zip.start_file("CIK0000000002-submissions-001.json", options)
        .unwrap();
    zip.write_all(br#"{"accessionNumber":["0000000002-26-000001"],"form":["10-K"]}"#)
        .unwrap();
    // Not a CIK file: must be ignored.
    zip.start_file("README.txt", options).unwrap();
    zip.write_all(b"not a submission").unwrap();
    zip.finish().unwrap();

    let stats = secinfra::construct_submissions_metadata_from_zip(
        &parquet_path,
        &zip_path,
        Some(vec!["accessionNumber".into(), "form".into()]),
        Some(workers),
    )
    .expect("zip -> parquet");

    assert_eq!(
        stats.files_processed, 2,
        "both CIK files read, README skipped"
    );
    assert_eq!(stats.filings_written, 3);

    let reader =
        SerializedFileReader::new(File::open(&parquet_path).unwrap()).expect("valid parquet");
    let meta = reader.metadata().file_metadata();
    assert_eq!(meta.num_rows(), 3);
    let names: Vec<_> = meta
        .schema_descr()
        .columns()
        .iter()
        .map(|c| c.name().to_string())
        .collect();
    assert!(
        names.iter().any(|n| n == "accessionNumber"),
        "columns: {names:?}"
    );
    assert!(names.iter().any(|n| n == "form"), "columns: {names:?}");

    // Decode every row, not just the counts, so a write-path regression shows up.
    let mut rows: Vec<(String, String)> = reader
        .get_row_iter(None)
        .expect("row iterator")
        .map(|row| {
            let row = row.expect("decode row");
            let mut accession = None;
            let mut form = None;
            for (name, field) in row.get_column_iter() {
                if let Field::Str(v) = field {
                    match name.as_str() {
                        "accessionNumber" => accession = Some(v.clone()),
                        "form" => form = Some(v.clone()),
                        _ => {}
                    }
                }
            }
            (accession.expect("accessionNumber"), form.expect("form"))
        })
        .collect();
    rows.sort();
    assert_eq!(
        rows,
        vec![
            ("0000000001-26-000001".to_string(), "8-K".to_string()),
            ("0000000001-26-000002".to_string(), "10-Q".to_string()),
            ("0000000002-26-000001".to_string(), "10-K".to_string()),
        ]
    );
}

#[test]
fn serial_route() {
    deflated_submissions_zip_becomes_parquet_rows(1);
}

#[test]
fn parallel_route() {
    deflated_submissions_zip_becomes_parquet_rows(2);
}
