import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { createRule, deleteRule, listRules, queryKeys, setRuleActive, updateRule } from "../lib/api";
import { RuleForm } from "../components/rule-form";
import { RuleList } from "../components/rule-list";
import type { Rule, RulePayload } from "../types";

export function RulesPage() {
  const queryClient = useQueryClient();
  const [editingRule, setEditingRule] = useState<Rule | null>(null);
  const [busyRuleId, setBusyRuleId] = useState<number>();

  const rulesQuery = useQuery({
    queryKey: queryKeys.rules,
    queryFn: listRules,
  });

  const saveMutation = useMutation({
    mutationFn: async ({ payload, ruleId }: { payload: RulePayload; ruleId?: number }) => {
      if (ruleId) {
        return updateRule(ruleId, payload);
      }

      return createRule(payload);
    },
    onSuccess: async () => {
      setEditingRule(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.rules });
      await queryClient.invalidateQueries({ queryKey: queryKeys.watchStatus });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async (rule: Rule) => {
      setBusyRuleId(rule.id);
      return setRuleActive(rule.id, !rule.isActive);
    },
    onSettled: async () => {
      setBusyRuleId(undefined);
      await queryClient.invalidateQueries({ queryKey: queryKeys.rules });
      await queryClient.invalidateQueries({ queryKey: queryKeys.watchStatus });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (ruleId: number) => {
      setBusyRuleId(ruleId);
      return deleteRule(ruleId);
    },
    onSettled: async () => {
      setBusyRuleId(undefined);
      setEditingRule(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.rules });
      await queryClient.invalidateQueries({ queryKey: queryKeys.watchStatus });
    },
  });

  return (
    <div className="space-y-6">
      <RuleForm
        initialRule={editingRule}
        isSaving={saveMutation.isPending}
        onCancelEdit={() => setEditingRule(null)}
        onSubmitRule={async (payload, ruleId) => {
          await saveMutation.mutateAsync({ payload, ruleId });
        }}
      />

      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Configured rules</p>
            <h2 className="mt-2 font-display text-3xl font-semibold text-slate">
              Priority-ordered automation
            </h2>
          </div>
        </div>
        <RuleList
          busyRuleId={busyRuleId}
          onDelete={async (ruleId) => {
            await deleteMutation.mutateAsync(ruleId);
          }}
          onEdit={setEditingRule}
          onToggle={async (rule) => {
            await toggleMutation.mutateAsync(rule);
          }}
          rules={rulesQuery.data ?? []}
        />
      </section>
    </div>
  );
}
