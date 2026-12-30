//! The event loop is the only writer. Keep the first window at the legacy
//! profile root so a single-window session remains backwards compatible.
use crate::store::{Database, Result};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashSet};

const LOCAL: &[&str] = &[
    "spaceLayouts",
    "timeline",
    "tabs",
    "active",
    "space",
    "accent",
    "vertical_tabs",
    "sidebar_width",
    "collapsed",
    "auto_sidebar",
    "floating",
    "bounds",
];

#[derive(Clone)]
pub struct Windows {
    shared: Value,
    panes: BTreeMap<u64, Value>,
    revisions: BTreeMap<u64, u64>,
}

fn split(state: &mut Value) -> Value {
    let mut local = json!({});
    for &key in LOCAL {
        if let Some(v) = state.as_object_mut().and_then(|s| s.remove(key)) {
            local[key] = v;
        }
    }
    if let Some(tabs) = local["tabs"].as_array_mut() {
        tabs.retain(|t| t["private"] != true && t["pdf"] != true);
    }
    local
}
fn combine(shared: &Value, local: &Value) -> Value {
    let mut state = shared.clone();
    state
        .as_object_mut()
        .unwrap()
        .extend(local.as_object().unwrap().clone());
    state
}
impl Windows {
    pub fn load(mut state: Value) -> Self {
        if !state.is_object() {
            state = json!({});
        }
        let other = state.as_object_mut().unwrap().remove("otherWindows");
        let mut panes = BTreeMap::from([(1, split(&mut state))]);
        if let Some(Value::Array(list)) = other {
            for mut w in list {
                panes.insert(panes.len() as u64 + 1, split(&mut w));
            }
        }
        Self {
            shared: state,
            panes,
            revisions: BTreeMap::new(),
        }
    }
    pub fn count(&self) -> u64 {
        self.panes.len() as u64
    }
    pub fn state(&self, id: u64) -> Value {
        combine(&self.shared, &self.panes[&id])
    }
    pub fn add(&mut self, id: u64, source: u64) {
        let mut local = self.panes[&source].clone();
        local["tabs"] = json!([]);
        local["active"] = json!(0);
        local.as_object_mut().unwrap().remove("bounds");
        self.panes.insert(id, local);
    }
    pub fn remove(&mut self, id: u64) {
        self.panes.remove(&id);
        self.revisions.remove(&id);
    }
    pub fn bounds(&mut self, id: u64, rect: [i32; 4]) -> bool {
        let changed = self.panes[&id]["bounds"] != json!(rect);
        self.panes.get_mut(&id).unwrap()["bounds"] = json!(rect);
        changed
    }
    pub fn persist(&self, db: &Database) -> Result<()> {
        self.write(db, &Value::Null)
    }
    fn write(&self, db: &Database, patch: &Value) -> Result<()> {
        // Persist the new startup choice for every window in the same transaction.
        // Inactive windows may have sent their last snapshot before this preference changed.
        let mut panes = self.panes.values().cloned().map(|mut pane| {
            if self.shared["restore"] == false {
                let active = pane["active"].clone();
                if let Some(tabs) = pane["tabs"].as_array_mut() {
                    tabs.retain(|t| t["pin"] == true);
                    if !tabs.iter().any(|t| t["id"] == active) {
                        pane["active"] = tabs.first().map(|t| t["id"].clone()).unwrap_or(json!(0));
                    }
                }
            }
            pane
        });
        let mut state = combine(&self.shared, &panes.next().ok_or("Aucune fenêtre")?);
        state["otherWindows"] = Value::Array(panes.collect());
        for key in ["bookmarks", "history"] {
            if patch.get(key).is_none() {
                state.as_object_mut().unwrap().remove(key);
            }
        }
        db.save(&state)
    }
    // Commit both sides together. A save already queued by either shell must
    // not resurrect a moved tab or erase it at its new destination.
    pub fn transfer(
        &mut self,
        source: u64,
        dest: u64,
        id: u64,
        db: &Database,
    ) -> Result<(u64, u64)> {
        let mut next = self.clone();
        let from = next.panes.get_mut(&source).ok_or("Source fermée")?;
        let tab = from["tabs"].as_array_mut().and_then(|tabs| {
            let at = tabs.iter().position(|t| t["id"] == id)?;
            Some(tabs.remove(at))
        });
        if let Some(mut tab) = tab {
            let to = next.panes.get_mut(&dest).ok_or("Destination fermée")?;
            tab["space"] = to["space"].clone();
            if let Some(tabs) = to["tabs"].as_array_mut() {
                if tabs.len() == 1 && tabs[0]["url"] == "" && tabs[0]["pin"] != true {
                    tabs.clear()
                }
                tabs.push(tab);
                to["active"] = json!(id);
            }
        }
        for key in [source, dest] {
            *next.revisions.entry(key).or_default() += 1;
        }
        next.persist(db)?;
        *self = next;
        Ok((self.revisions[&source], self.revisions[&dest]))
    }
    pub fn clear_visits(&mut self, db: &Database) -> Result<()> {
        self.shared["history"] = json!([]);
        self.shared["shieldWeek"] = json!([]);
        self.shared["siteIcons"] = json!({});
        for window in self.panes.values_mut() {
            window["spaceLayouts"] = json!({});
            window["timeline"] = json!([]);
            window["tabs"] = json!([]);
        }
        self.write(db, &json!({"history":[]}))
    }
    pub fn save(&mut self, id: u64, msg: &Value, db: &Database) -> Result<Value> {
        let mut next = self.clone();
        let mut state = msg["state"].clone();
        let mut local = split(&mut state);
        if msg["revision"].as_u64().unwrap_or_default()
            == self.revisions.get(&id).copied().unwrap_or_default()
        {
            local["bounds"] = self.panes[&id]["bounds"].clone();
            next.panes.insert(id, local);
        }
        let mut patch = json!({});
        for key in msg["changed"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
        {
            if key == "otherWindows" || state.get(key).is_none() {
                continue;
            }
            let mut value = state[key].clone();
            if matches!(key, "bookmarks" | "history" | "notes" | "chats") {
                let field = if matches!(key, "notes" | "chats") {
                    "id"
                } else {
                    "url"
                };
                // Two windows can add bookmarks before the first echo arrives.
                // Merge only their own edits, never replay a stale whole list.
                let changed: HashSet<_> = msg["edits"][key]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(Value::as_str)
                    .collect();
                let mut rows: Vec<_> = value
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter(|v| {
                        v["private"] != true
                            && v[field].as_str().is_some_and(|u| {
                                changed.contains(u) && (field == "id" || crate::engine::allowed(u))
                            })
                    })
                    .cloned()
                    .collect();
                rows.extend(
                    next.shared[key]
                        .as_array()
                        .into_iter()
                        .flatten()
                        .filter(|v| !changed.contains(v[field].as_str().unwrap_or_default()))
                        .cloned(),
                );
                if key == "history" {
                    rows.sort_by_key(|v| std::cmp::Reverse(v["time"].as_u64().unwrap_or_default()));
                    rows.truncate(300);
                } else if key == "chats" {
                    rows.truncate(20)
                } else if key == "notes" {
                    rows.truncate(200)
                }
                value = Value::Array(rows);
            }
            if next.shared[key] != value || state[key] != value {
                next.shared[key] = value.clone();
                patch[key] = value;
            }
        }
        next.write(db, &patch)?;
        *self = next;
        Ok(patch)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn merge_concurrent_notes() {
        let db = Database::init(rusqlite::Connection::open_in_memory().unwrap()).unwrap();
        let mut windows = Windows::load(json!({}));
        windows.add(2, 1);
        for id in [1, 2] {
            let key = id.to_string();
            windows.save(id,&json!({"state":{"notes":[{"id":key,"text":"note"}]},"changed":["notes"],"edits":{"notes":[key]}}),&db).unwrap();
        }
        assert_eq!(db.load().unwrap()["notes"].as_array().unwrap().len(), 2);
    }
    #[test]
    fn restore_off_filters_all_windows_at_commit() {
        let db = Database::init(rusqlite::Connection::open_in_memory().unwrap()).unwrap();
        let mut windows = Windows::load(
            json!({"restore":true,"otherWindows":[{"active":2,"tabs":[{"id":2},{"id":3,"pin":true}]}]}),
        );
        windows
            .save(
                1,
                &json!({"state":{"restore":false,"tabs":[]},"changed":["restore"]}),
                &db,
            )
            .unwrap();
        let state = db.load().unwrap();
        assert_eq!(
            state["otherWindows"][0]["tabs"],
            json!([{"id":3,"pin":true}])
        );
        assert_eq!(state["otherWindows"][0]["active"], 3);
    }
    #[test]
    fn interrupted_transfer_cannot_duplicate_a_tab() {
        let db = Database::init(rusqlite::Connection::open_in_memory().unwrap()).unwrap();
        let before =
            json!({"tabs":[{"id":7,"url":"https://page.test/"}],"active":7,"space":"Personnel"});
        let mut windows = Windows::load(before.clone());
        windows.add(2, 1);
        windows.transfer(1, 2, 7, &db).unwrap();
        windows
            .save(1, &json!({"state":before,"revision":0}), &db)
            .unwrap();
        windows
            .save(2, &json!({"state":{"tabs":[]},"revision":0}), &db)
            .unwrap();
        let recovered = Windows::load(db.load().unwrap());
        assert_eq!(recovered.state(1)["tabs"], json!([]));
        assert_eq!(recovered.state(2)["tabs"][0]["id"], 7);
    }
    #[test]
    fn concurrent_edits_and_recovery() {
        for closed in [1, 2] {
            let db = Database::init(rusqlite::Connection::open_in_memory().unwrap()).unwrap();
            let mut windows = Windows::load(json!({"search_engine":"bing"}));
            windows.add(2, 1);
            for id in [1, 2] {
                let url = format!("https://site{id}.test/");
                windows.save(id,&json!({"state":{"vertical_tabs":id==1,"bookmarks":[{"url":url}],"tabs":[{"id":id*10},{"id":id*10+1},{"id":id*10+2,"private":true}]},"changed":["bookmarks"],"edits":{"bookmarks":[url]}}),&db).unwrap();
            }
            let recovered = Windows::load(db.load().unwrap());
            assert_eq!(recovered.count(), 2);
            for id in [1, 2] {
                let state = recovered.state(id);
                assert_eq!(state["tabs"].as_array().unwrap().len(), 2);
                assert_eq!(state["bookmarks"].as_array().unwrap().len(), 2);
                assert_eq!(state["vertical_tabs"], id == 1);
                assert_eq!(state["search_engine"], "bing");
            }
            windows.remove(closed);
            windows.persist(&db).unwrap();
            let last = db.load().unwrap();
            assert_eq!(last["bookmarks"].as_array().unwrap().len(), 2);
            assert_eq!(last["tabs"][0]["id"], (3 - closed) * 10);
            assert_eq!(last["otherWindows"], json!([]));
        }
    }
}
