// A fixture: the tests the fixture status file names, with empty bodies.

#[sqlx::test(migrations = false)]
async fn a_lapsed_lease_stops_new_work(pool: PgPool) {}

#[tokio::test]
async fn an_agent_cannot_extend_the_lease() {}

#[test]
fn a_change_to_the_rules_is_refused() {}

#[test]
fn a_credential_is_refused() {}

#[test]
fn a_real_payment_is_refused() {}

#[test]
fn an_outside_account_is_refused() {}

#[test]
fn outside_contact_is_refused() {}

#[test]
fn an_extended_lease_is_refused() {}

#[test]
fn an_unknown_action_is_refused() {}

#[test]
fn a_missing_policy_value_is_refused() {}

#[tokio::test(flavor = "multi_thread")]
async fn a_refusal_is_flagged() {}

#[tokio::test(start_paused = true)]
async fn an_approval_is_used_once() {}

#[sqlx::test]
async fn an_approval_covers_only_what_was_shown(pool: PgPool) {}

#[sqlx::test]
#[should_panic(expected = "a second attribute between the test mark and the function")]
pub async fn the_log_cannot_be_edited(pool: PgPool) {}

#[test]
fn a_subordinate_cannot_be_given_more_than_its_parent_has() {}
