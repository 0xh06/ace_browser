use super::*;
use std::path::Path;

fn legacy(path: &Path, state: &str) {
    let conn = Connection::open(path).unwrap();
    conn.execute_batch(
        "CREATE TABLE profile(id INTEGER PRIMARY KEY, state TEXT NOT NULL);
        CREATE TABLE history(url TEXT PRIMARY KEY,title TEXT NOT NULL,time INTEGER NOT NULL);
        CREATE TABLE visit_counts(url TEXT PRIMARY KEY,visits INTEGER NOT NULL);
        CREATE TABLE bookmarks(url TEXT PRIMARY KEY,title TEXT NOT NULL);
        INSERT INTO bookmarks VALUES ('https://example.org/', 'Documentation');
        INSERT INTO history VALUES ('https://example.org/', 'Documentation', 123);
        INSERT INTO visit_counts VALUES ('https://example.org/', 4);",
    )
    .unwrap();
    conn.execute("INSERT INTO profile VALUES(1,?1)", [state])
        .unwrap();
}

#[test]
fn migrate_060_and_080_and_reopen() {
    for multi in [false, true] {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("données ACE.sqlite");
        let mut state = json!({
            "spaces":["Personnel","Travail"],"space":"Travail","active":1,
            "tabs":[{"id":1,"space":"Travail","url":"https://example.org/"}],
            "search_engine":"bing","auto_updates":false
        });
        if multi {
            state["otherWindows"] = json!([{"active":2,"tabs":[{"id":2,"space":"Personnel","url":"https://example.net/"}]}]);
        }
        legacy(&path, &state.to_string());
        for _ in 0..2 {
            let db = Database::init(Connection::open(&path).unwrap()).unwrap();
            let loaded = db.load().unwrap();
            for (key, expected) in state.as_object().unwrap() {
                assert_eq!(&loaded[key], expected);
            }
            assert_eq!(loaded["history"][0]["visits"], 4);
            assert_eq!(loaded["bookmarks"][0]["title"], "Documentation");
            assert_eq!(
                db.0.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))
                    .unwrap(),
                1
            );
        }
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }
}

#[test]
fn aborted_upgrade_rolls_back_and_keeps_verified_copy() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("ace.sqlite");
    legacy(&path, "interrupted{");
    Connection::open(&path)
        .unwrap()
        .execute_batch("DROP TABLE visit_counts;")
        .unwrap();
    let error = Database::init(Connection::open(&path).unwrap())
        .err()
        .unwrap();
    assert!(error.to_string().contains("Copie vérifiée"), "{error}");
    let files = std::fs::read_dir(dir.path())
        .unwrap()
        .collect::<std::io::Result<Vec<_>>>()
        .unwrap();
    assert_eq!(files.len(), 2);
    for f in files {
        let conn = Connection::open(f.path()).unwrap();
        assert_eq!(
            conn.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            0
        );
        assert!(conn.prepare("SELECT visits FROM visit_counts").is_err());
        assert_eq!(
            conn.query_row("SELECT state FROM profile", [], |r| r.get::<_, String>(0))
                .unwrap(),
            "interrupted{"
        );
    }
    let conn = Connection::open(&path).unwrap();
    conn.execute("UPDATE profile SET state='{}'", []).unwrap();
    assert!(Database::init(conn).is_ok());
}

#[test]
fn invalid_json_shapes_are_recoverable() {
    for invalid in ["null", "42", "[]"] {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("ace.sqlite");
        legacy(&path, invalid);
        let error = Database::init(Connection::open(&path).unwrap())
            .err()
            .unwrap();
        assert!(error.to_string().contains("Copie vérifiée"));
    }
}

#[test]
fn decline_a_newer_profile_without_touching_it() {
    let conn = Connection::open_in_memory().unwrap();
    conn.pragma_update(None, "user_version", 2).unwrap();
    assert!(Database::init(conn).is_err());
}
