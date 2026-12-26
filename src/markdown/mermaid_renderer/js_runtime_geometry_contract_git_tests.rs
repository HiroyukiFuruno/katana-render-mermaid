use super::*;

#[test]
fn geometry_contract_rejects_git_missing_relationships_and_misassociated_commit_labels()
-> Result<(), String> {
    GeometryContract::git_graph(GIT)?;
    for (old, new) in [
        (r#"class="arrow""#, r#"class="other""#),
        ("M20 20L100 20", "M20 20L60 60"),
        (r#"cx="100""#, r#"cx="20""#),
        (r#"x="47""#, r#"x="12""#),
    ] {
        assert!(
            GeometryContract::git_graph(&GIT.replacen(old, new, 1)).is_err(),
            "corruption {old} accepted"
        );
    }
    Ok(())
}

const INVALID_GIT_COMMIT_GEOMETRY: &[(&str, &str, &str)] = &[
    (
        r#"<g class="branchLabel"><text>feature</text></g>"#,
        "",
        "semantic element must be unique",
    ),
    (
        r#"<g class="branchLabel"><text>feature</text></g>"#,
        r#"<g class="branchLabel"><text>main</text></g>"#,
        "semantic element must be unique",
    ),
    (
        r#"class="commit base" cx="20" cy="20" r="10""#,
        r#"class="commit base" cx="20" cy="20" r="0""#,
        "commit bullet must have area",
    ),
    (
        r#"class="commit merged" cx="100" cy="20""#,
        r#"class="commit merged" cx="25" cy="35""#,
        "commit label nearer a different source commit",
    ),
    (
        "</svg>",
        r#"<circle class="commit extra" cx="145" cy="95" r="3"/></svg>"#,
        "git commit inventory changed",
    ),
];

#[test]
fn geometry_contract_rejects_invalid_git_commit_geometry() -> Result<(), String> {
    GeometryContract::git_graph(GIT)?;
    for (original, replacement, expected) in INVALID_GIT_COMMIT_GEOMETRY {
        let svg = GIT.replacen(*original, replacement, 1);
        assert_eq!(
            GeometryContract::git_graph(&svg).err().as_deref(),
            Some(*expected)
        );
    }
    Ok(())
}

fn shared_git_labels() -> String {
    GIT.replace("base</text></g><g><rect", "base</text><rect")
        .replacen("<g><rect", "<g class=\"commit-labels\"><rect", 1)
}

#[test]
fn geometry_contract_pairs_each_git_label_in_shared_multi_label_group() -> Result<(), String> {
    let svg = shared_git_labels();
    GeometryContract::git_graph(&svg)?;
    for (old, new) in [
        (
            r#"<text class="commit-label" x="47""#,
            r#"<circle/><text class="commit-label" x="47""#,
        ),
        ("commit-label-bkg", "unrelated-background"),
        ("base</text>", "rust-js</text>"),
    ] {
        assert!(
            GeometryContract::git_graph(&svg.replacen(old, new, 1)).is_err(),
            "corruption {old} accepted"
        );
    }
    Ok(())
}
