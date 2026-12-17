//! Older workspaces allowed a link to own private children. Move each branch
//! once, retaining vertex identities and the recorded session labels.
use crate::document::Document;
use std::collections::{HashMap, HashSet};

pub fn migrate(document: &mut Document) {
    let links: HashMap<_, _> = document
        .nodes
        .iter()
        .filter_map(|node| Some((node.id.clone(), node.linked_tree_id.clone()?)))
        .collect();
    if links.is_empty() {
        return;
    }
    let branches: Vec<_> = document
        .nodes
        .iter()
        .enumerate()
        .filter_map(|(i, node)| Some((i, links.get(node.parent_id.as_ref()?)?.clone())))
        .collect();
    for (index, target) in branches {
        // A missing target, a new link cycle or a pedantic color conflict
        // must never make the existing workspace unreadable.
        if let Some(next) = move_branch(document, index, &target) {
            *document = next;
        }
    }
}

fn move_branch(original: &Document, index: usize, target: &str) -> Option<Document> {
    let root = &original.nodes[index];
    let destination = original.trees.iter().find(|tree| tree.id == target)?;
    let source = original.trees.iter().find(|tree| tree.id == root.tree_id)?;
    let mut moved = HashSet::from([root.id.as_str()]);
    loop {
        let count = moved.len();
        for node in &original.nodes {
            if node
                .parent_id
                .as_deref()
                .is_some_and(|id| moved.contains(id))
            {
                moved.insert(&node.id);
            }
        }
        if moved.len() == count {
            break;
        }
    }
    let mut next = original.clone();
    let child = &mut next.nodes[index];
    child.parent_id = Some(target.to_owned());
    // Distinct IDs with identical sibling names must remain distinct.
    let mut suffix = 2;
    while child.finished_at.is_none()
        && original.nodes.iter().any(|other| {
            other.parent_id.as_deref() == Some(target)
                && other.finished_at.is_none()
                && other.title == child.title
        })
    {
        let tail = format!(" ({suffix})");
        child.title = root
            .title
            .chars()
            .take(100 - tail.len())
            .collect::<String>()
            + &tail;
        suffix += 1;
    }
    for node in &mut next.nodes {
        let moving = moved.contains(node.id.as_str());
        if moving {
            node.tree_id = target.to_owned();
        }
        if node
            .bucket_id
            .as_deref()
            .is_some_and(|id| moved.contains(id) != moving)
        {
            node.bucket_id = None;
        }
    }
    for session in &mut next.sessions {
        let id = session.credit_node_id.as_ref().unwrap_or(&session.node_id);
        if session.tree_id == source.id && moved.contains(id.as_str()) {
            let at = session.imported_at.unwrap_or(session.started_at);
            if (at >= destination.created_at) != (at >= source.created_at) {
                return None;
            }
            session.tree_id = target.to_owned();
        }
    }
    if let Some(focus) = &mut next.focus {
        if moved.contains(focus.node_id.as_str()) {
            focus.tree_id = target.to_owned();
        }
    }
    // Keep the branch shape and place it clear of the destination's layout.
    let bottom = original
        .nodes
        .iter()
        .filter(|n| n.tree_id == target)
        .map(|n| n.y + n.size.as_ref().map_or(110.0, |s| s.height / 2.0))
        .fold(0.0, f64::max);
    let top = next
        .nodes
        .iter()
        .filter(|n| moved.contains(n.id.as_str()))
        .map(|n| n.y - n.size.as_ref().map_or(40.0, |s| s.height / 2.0))
        .fold(f64::INFINITY, f64::min);
    for node in &mut next.nodes {
        if moved.contains(node.id.as_str()) {
            node.y += bottom + 30.0 - top;
        }
    }
    next.domain().ok()?;
    Some(next)
}
