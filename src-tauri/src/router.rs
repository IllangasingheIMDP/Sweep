use std::path::Path;

use crate::{
    error::AppResult,
    evaluator::matches_rule,
    executor::{execute_rule, RuleExecutionResult},
    models::{Rule, TriggerKind},
};

pub fn select_matching_rule(path: &Path, rules: &[Rule]) -> AppResult<Option<Rule>> {
    for rule in rules {
        if matches_rule(path, rule)? {
            return Ok(Some(rule.clone()));
        }
    }

    Ok(None)
}

pub fn route_and_execute(path: &Path, rules: &[Rule], trigger: TriggerKind) -> AppResult<Option<(Rule, RuleExecutionResult)>> {
    if let Some(rule) = select_matching_rule(path, rules)? {
        let result = execute_rule(path, &rule, trigger);
        return Ok(Some((rule, result)));
    }

    Ok(None)
}
